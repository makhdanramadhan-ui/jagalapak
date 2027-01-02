-- Kuelola Phase 4.1 | Notifikasi | SQL Editor Supabase
-- Untuk skema hasil audit yang belum memiliki migrasi 09 dan 10.
-- Pilih proyek yang sama. Jalankan seluruh berkas sekaligus, satu kali.
-- Langganan push lama menjadi nonaktif hingga pemilik mengaktifkan perangkat.
-- Tidak mengirim notifikasi atau menghapus data. Tidak mengubah riwayat CLI.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Hentikan bila proyek belum siap atau migrasi sudah berjalan sebagian.
do $cek$
begin
  if to_regclass('public.langganan_notifikasi') is null
     or to_regclass('public.toko') is null
     or to_regclass('public.pelanggan') is null
     or to_regclass('public.notifikasi') is null
     or to_regnamespace('private') is null then
    raise exception 'Skema dasar tidak lengkap. Periksa proyek dan jalankan audit ulang.';
  end if;
  if to_regclass('private.preferensi_push') is not null
     or exists (select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'langganan_notifikasi'
         and column_name in ('aktif','perangkat_id'))
     or exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace
         and proname in ('atur_push_v3','catat_perlu_dibalas_v3','tutup_percakapan_v3')) then
    raise exception 'Objek notifikasi sudah ada. Jangan ulang migrasi ini. Jalankan audit baca ulang.';
  end if;
end
$cek$;

-- 08. Hak layanan untuk mengelola langganan.

grant insert, update, delete on public.langganan_notifikasi to service_role;

-- 09. Persetujuan per perangkat.
-- Langganan lama tidak membuktikan persetujuan pemilik browser sekarang.
alter table public.langganan_notifikasi
  add column perangkat_id uuid,
  add column aktif boolean not null default false,
  add constraint push_perangkat_wajib check (not aktif or perangkat_id is not null);
create unique index satu_push_perangkat on public.langganan_notifikasi(toko_id, perangkat_id) where aktif;

create table private.preferensi_push (
  toko_id uuid not null references public.toko(id) on delete cascade,
  perangkat_id uuid not null,
  diizinkan boolean,
  versi integer not null default 0,
  primary key (toko_id, perangkat_id)
);
alter table private.preferensi_push enable row level security;
revoke all on private.preferensi_push from public, anon, authenticated;
grant update (dibaca_pada) on public.notifikasi to service_role;

-- Identitas toko berasal dari sesi terverifikasi di server. Versi menolak
-- permintaan pemulihan yang terlambat sesudah keluar atau mematikan push.
create function public.atur_push_v3(
  p_toko uuid, p_perangkat uuid, p_aksi text, p_versi integer default null,
  p_endpoint text default null, p_p256dh text default null, p_auth text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  pref private.preferensi_push;
  nyala boolean;
begin
  if p_aksi <> 'baca' then
    insert into private.preferensi_push(toko_id,perangkat_id)
      values(p_toko,p_perangkat) on conflict do nothing;
  end if;
  select * into pref from private.preferensi_push
    where toko_id=p_toko and perangkat_id=p_perangkat for update;
  if p_aksi <> 'baca' then
    if p_versi is distinct from pref.versi then raise exception 'versi_berubah'; end if;
    if p_aksi in ('nyalakan','pulihkan') then
      if p_aksi='pulihkan' and pref.diizinkan is not true then raise exception 'asal_ditolak'; end if;
      update public.langganan_notifikasi set aktif=false
        where toko_id=p_toko and perangkat_id=p_perangkat and aktif;
      insert into public.langganan_notifikasi as l (toko_id,perangkat_id,endpoint,p256dh,auth,aktif)
        values(p_toko,p_perangkat,p_endpoint,p_p256dh,p_auth,true)
        on conflict (endpoint) do update set perangkat_id=p_perangkat,
          p256dh=p_p256dh,auth=p_auth,aktif=true
        where l.toko_id=p_toko and (l.perangkat_id=p_perangkat or
          (l.perangkat_id is null and p_aksi='nyalakan'));
      if not found then raise exception 'tidak_ditemukan'; end if;
      pref.diizinkan := true;
    elsif p_aksi in ('keluar','matikan','dicabut') then
      update public.langganan_notifikasi set aktif=false
        where toko_id=p_toko and perangkat_id=p_perangkat and aktif;
      if p_aksi='matikan' then pref.diizinkan := false; end if;
    else
      raise exception 'masukan_tidak_valid';
    end if;
    update private.preferensi_push set diizinkan=pref.diizinkan, versi=versi+1
      where toko_id=p_toko and perangkat_id=p_perangkat returning * into pref;
  end if;
  select exists(select from public.langganan_notifikasi
    where toko_id=p_toko and perangkat_id=p_perangkat and aktif) into nyala;
  return jsonb_build_object('diizinkan',pref.diizinkan,'nyala',nyala,'versi',coalesce(pref.versi,0));
end;
$$;
revoke all on function public.atur_push_v3(uuid,uuid,text,integer,text,text,text) from public,anon,authenticated;
grant execute on function public.atur_push_v3(uuid,uuid,text,integer,text,text,text) to service_role;

-- 10. Percakapan yang memerlukan tindakan.
-- Phase 3. Riwayat percakapan yang perlu dibalas tetap tersimpan meski push mati.

create function public.catat_perlu_dibalas_v3(p_pelanggan_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_toko_id uuid;
begin
  update public.pelanggan set perlu_dibalas = true
    where id = p_pelanggan_id returning toko_id into v_toko_id;
  if not found then raise exception 'tidak_ditemukan'; end if;
  insert into public.notifikasi (toko_id, kategori, kunci_peristiwa, pelanggan_id, perlu_tindakan)
  values (v_toko_id, 'percakapan', 'percakapan:' || p_pelanggan_id, p_pelanggan_id, true)
  on conflict (toko_id, kunci_peristiwa) do update set
    perlu_tindakan = true,
    dibaca_pada = null,
    selesai_pada = null,
    dibuat_pada = clock_timestamp();
end;
$$;

create function public.tutup_percakapan_v3(p_toko_id uuid, p_pelanggan_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.pelanggan set perlu_dibalas = false
    where toko_id = p_toko_id and id = p_pelanggan_id;
  if not found then raise exception 'tidak_ditemukan'; end if;
  update public.notifikasi set selesai_pada = clock_timestamp()
    where toko_id = p_toko_id and kategori = 'percakapan'
      and kunci_peristiwa = 'percakapan:' || p_pelanggan_id
      and selesai_pada is null;
end;
$$;

revoke all on function public.catat_perlu_dibalas_v3(uuid) from public, anon, authenticated;
revoke all on function public.tutup_percakapan_v3(uuid, uuid) from public, anon, authenticated;
grant execute on function public.catat_perlu_dibalas_v3(uuid) to service_role;
grant execute on function public.tutup_percakapan_v3(uuid, uuid) to service_role;

-- Verifikasi hak fungsi sebelum menyimpan. Tidak memanggil fungsi aplikasi.
do $hak$
declare
  f regprocedure;
begin
  foreach f in array array[
    'public.atur_push_v3(uuid,uuid,text,integer,text,text,text)'::regprocedure,
    'public.catat_perlu_dibalas_v3(uuid)'::regprocedure,
    'public.tutup_percakapan_v3(uuid,uuid)'::regprocedure
  ] loop
    if has_function_privilege('anon', f, 'EXECUTE')
       or has_function_privilege('authenticated', f, 'EXECUTE')
       or not has_function_privilege('service_role', f, 'EXECUTE') then
      raise exception 'Hak akses fungsi % tidak sesuai. Transaksi dibatalkan.', f;
    end if;
  end loop;
  if not (select relrowsecurity from pg_class where oid = 'private.preferensi_push'::regclass) then
    raise exception 'RLS preferensi belum aktif. Transaksi dibatalkan.';
  end if;
end
$hak$;

notify pgrst, 'reload schema';
commit;

select 'Migrasi notifikasi 08-10 selesai' as hasil,
       to_regclass('private.preferensi_push') is not null as preferensi_push,
       (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'langganan_notifikasi'
           and column_name in ('aktif', 'perangkat_id')) as kolom_perangkat,
       (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
         and proname in ('atur_push_v3','catat_perlu_dibalas_v3','tutup_percakapan_v3')) as fungsi_notifikasi;

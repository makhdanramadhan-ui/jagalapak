-- Phase 6.3: Notifikasi yang bisa ditindaklanjuti, pengingat 3 jam (maks 2x),
-- pembersihan riwayat 7 hari, serta penutupan otomatis saat pesanan berubah status.
begin;

-- 1. Perbarui buat_notifikasi agar mengatur pengingat 3 jam dan kedaluwarsa 7 hari.
create or replace function private.buat_notifikasi(
  p_toko_id uuid,
  p_kategori text,
  p_kunci text,
  p_pesanan_id uuid,
  p_pelanggan_id uuid,
  p_perlu_tindakan boolean default false
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sekarang timestamptz := clock_timestamp();
begin
  insert into public.notifikasi (
    toko_id, kategori, kunci_peristiwa, pesanan_id, pelanggan_id,
    perlu_tindakan, pengingat_ke, pengingat_berikutnya, kedaluwarsa_pada
  )
  values (
    p_toko_id, p_kategori, p_kunci, p_pesanan_id, p_pelanggan_id,
    p_perlu_tindakan,
    0,
    case when p_perlu_tindakan then v_sekarang + interval '3 hours' else null end,
    case when p_perlu_tindakan then null else v_sekarang + interval '7 days' end
  )
  on conflict (toko_id, kunci_peristiwa) do nothing;
end;
$$;

-- 2. Backfill notifikasi lama agar konsisten dengan aturan 3 jam & 7 hari.
update public.notifikasi
set pengingat_berikutnya = dibuat_pada + interval '3 hours' * (pengingat_ke + 1),
    kedaluwarsa_pada = null
where perlu_tindakan = true
  and selesai_pada is null
  and pengingat_ke < 2
  and pengingat_berikutnya is null;

update public.notifikasi
set pengingat_berikutnya = null,
    kedaluwarsa_pada = coalesce(kedaluwarsa_pada, selesai_pada + interval '7 days')
where perlu_tindakan = true
  and selesai_pada is not null
  and (pengingat_berikutnya is not null or kedaluwarsa_pada is null);

update public.notifikasi
set pengingat_berikutnya = null,
    kedaluwarsa_pada = coalesce(kedaluwarsa_pada, dibuat_pada + interval '7 days')
where perlu_tindakan = false
  and kedaluwarsa_pada is null;

-- 3. Trigger saat insert/update notifikasi: jadwalkan pengingat 3 jam dan retensi 7 hari.
create or replace function private.sinkron_buat_notifikasi() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_dasar timestamptz := coalesce(new.dibuat_pada, clock_timestamp());
begin
  if new.perlu_tindakan then
    if new.selesai_pada is null and new.pengingat_ke < 2 and new.pengingat_berikutnya is null then
      new.pengingat_berikutnya := v_dasar + interval '3 hours';
    end if;
    new.kedaluwarsa_pada := null;
  elsif new.kedaluwarsa_pada is null then
    new.kedaluwarsa_pada := v_dasar + interval '7 days';
  end if;
  return new;
end;
$$;

drop trigger if exists sinkron_buat_notifikasi on public.notifikasi;
create trigger sinkron_buat_notifikasi
before insert on public.notifikasi
for each row execute function private.sinkron_buat_notifikasi();

create or replace function private.sinkron_selesai_notifikasi() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.selesai_pada is not null and old.selesai_pada is null then
    new.pengingat_berikutnya := null;
    new.kedaluwarsa_pada := coalesce(new.kedaluwarsa_pada, new.selesai_pada + interval '7 days');
  elsif new.selesai_pada is null and old.selesai_pada is not null and new.perlu_tindakan then
    new.pengingat_ke := 0;
    new.pengingat_berikutnya := clock_timestamp() + interval '3 hours';
    new.kedaluwarsa_pada := null;
  end if;
  return new;
end;
$$;

drop trigger if exists sinkron_selesai_notifikasi on public.notifikasi;
create trigger sinkron_selesai_notifikasi
before update on public.notifikasi
for each row execute function private.sinkron_selesai_notifikasi();

-- 4. Tutup notifikasi pesanan yang relevan saat pesanan diputuskan/dibatalkan/diselesaikan.
create or replace function private.tutup_notifikasi_pesanan() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sekarang timestamptz := clock_timestamp();
begin
  if old.status = 'menunggu' and new.status in ('disetujui', 'ditolak', 'dibatalkan') then
    update public.notifikasi
    set selesai_pada = v_sekarang
    where toko_id = new.toko_id
      and pesanan_id = new.id
      and selesai_pada is null
      and kategori in ('pesanan_baru', 'menunggu_persetujuan');
  end if;

  if new.status in ('ditolak', 'dibatalkan', 'selesai') and old.status is distinct from new.status then
    update public.notifikasi
    set selesai_pada = v_sekarang
    where toko_id = new.toko_id
      and pesanan_id = new.id
      and selesai_pada is null;
  end if;

  return new;
end;
$$;

drop trigger if exists tutup_notifikasi_pesanan on public.pesanan;
create trigger tutup_notifikasi_pesanan
after update on public.pesanan
for each row execute function private.tutup_notifikasi_pesanan();

-- 5. Pekerjaan berkala: bersihkan riwayat 7 hari dan klaim pengingat yang jatuh tempo (maks 2x).
create or replace function public.proses_pengingat_notifikasi_v3(
  p_sekarang timestamptz default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sekarang timestamptz := coalesce(p_sekarang, clock_timestamp());
  v_hasil jsonb := '[]'::jsonb;
  r record;
  v_ke smallint;
begin
  delete from public.notifikasi
  where (perlu_tindakan = false and coalesce(kedaluwarsa_pada, dibuat_pada + interval '7 days') <= v_sekarang)
     or (perlu_tindakan = true and selesai_pada is not null and coalesce(kedaluwarsa_pada, selesai_pada + interval '7 days') <= v_sekarang);

  for r in
    select n.id, n.toko_id, n.kategori, n.pesanan_id, n.pelanggan_id, n.pengingat_ke, t.preferensi_push
    from public.notifikasi n
    join public.toko t on t.id = n.toko_id
    where n.perlu_tindakan = true
      and n.selesai_pada is null
      and n.pengingat_ke < 2
      and n.pengingat_berikutnya is not null
      and n.pengingat_berikutnya <= v_sekarang
      and t.status = 'aktif'
      and not exists (
        select 1 from public.pelanggan c
        where c.toko_id = n.toko_id and c.id = n.pelanggan_id and c.kanal = 'uji'
      )
    order by n.pengingat_berikutnya, n.id
    limit 20
    for update of n skip locked
  loop
    v_ke := r.pengingat_ke + 1;
    update public.notifikasi
    set pengingat_ke = v_ke,
        pengingat_berikutnya = case when v_ke < 2 then v_sekarang + interval '3 hours' else null end
    where id = r.id;

    v_hasil := v_hasil || jsonb_build_array(
      jsonb_build_object(
        'id', r.id,
        'toko_id', r.toko_id,
        'kategori', r.kategori,
        'pesanan_id', r.pesanan_id,
        'pelanggan_id', r.pelanggan_id,
        'pengingat_ke', v_ke,
        'preferensi_push', r.preferensi_push
      )
    );
  end loop;

  return v_hasil;
end;
$$;

revoke all on function public.proses_pengingat_notifikasi_v3(timestamptz) from public, anon, authenticated;
grant execute on function public.proses_pengingat_notifikasi_v3(timestamptz) to service_role;

notify pgrst, 'reload schema';
commit;

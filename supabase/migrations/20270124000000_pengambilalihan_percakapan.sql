-- Kuelola Phase 6.1: pengambilalihan percakapan oleh penjual (menunggu_penjual, manual 30 menit / 2 menit uji, urutan DB).
begin;

alter table public.pelanggan
  add column if not exists pesan_terakhir_pada timestamptz;

update public.pelanggan c
set pesan_terakhir_pada = sub.terakhir
from (
  select pelanggan_id, max(dibuat_pada) as terakhir
  from public.pesan
  group by pelanggan_id
) sub
where c.id = sub.pelanggan_id
  and c.pesan_terakhir_pada is null;

create index if not exists pelanggan_percakapan_urut
  on public.pelanggan (toko_id, perlu_dibalas desc, pesan_terakhir_pada desc nulls last, id);

create or replace function private.catat_pesan_terakhir_v3()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.pelanggan
  set pesan_terakhir_pada = greatest(coalesce(pesan_terakhir_pada, new.dibuat_pada), new.dibuat_pada)
  where id = new.pelanggan_id;
  return new;
end;
$$;

drop trigger if exists catat_pesan_terakhir on public.pesan;
create trigger catat_pesan_terakhir
after insert on public.pesan
for each row execute function private.catat_pesan_terakhir_v3();

create or replace function public.catat_perlu_dibalas_v3(p_pelanggan_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_toko_id uuid;
begin
  update public.pelanggan set
    perlu_dibalas = true,
    mode_percakapan = 'menunggu_penjual',
    manual_sampai = null
  where id = p_pelanggan_id
  returning toko_id into v_toko_id;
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

create or replace function public.tutup_percakapan_v3(p_toko_id uuid, p_pelanggan_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_kanal text;
  v_sekarang timestamptz := clock_timestamp();
  v_durasi interval;
begin
  select kanal into v_kanal
  from public.pelanggan
  where toko_id = p_toko_id and id = p_pelanggan_id
  for update;
  if not found then raise exception 'tidak_ditemukan'; end if;

  v_durasi := case when v_kanal = 'uji' then interval '2 minutes' else interval '30 minutes' end;

  update public.pelanggan set
    perlu_dibalas = false,
    mode_percakapan = 'manual',
    manual_sampai = v_sekarang + v_durasi,
    balasan_penjual_pada = v_sekarang
  where toko_id = p_toko_id and id = p_pelanggan_id;

  update public.notifikasi set selesai_pada = v_sekarang
  where toko_id = p_toko_id and kategori = 'percakapan'
    and kunci_peristiwa = 'percakapan:' || p_pelanggan_id
    and selesai_pada is null;
end;
$$;

-- Pemeriksaan atomik sesaat sebelum mengirim balasan AI (menutup race condition saat penjual membalas di tengah proses).
create or replace function public.boleh_balas_ai_v3(p_pelanggan_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_c public.pelanggan;
  v_sekarang timestamptz := clock_timestamp();
begin
  select * into v_c from public.pelanggan where id = p_pelanggan_id for update;
  if not found then return false; end if;
  if v_c.perlu_dibalas or v_c.mode_percakapan = 'menunggu_penjual' then
    return false;
  end if;
  if v_c.mode_percakapan = 'manual' then
    if v_c.manual_sampai is not null and v_c.manual_sampai > v_sekarang then
      return false;
    end if;
    update public.pelanggan set
      mode_percakapan = 'ai',
      manual_sampai = null
    where id = p_pelanggan_id;
  end if;
  return true;
end;
$$;

revoke all on function private.catat_pesan_terakhir_v3() from public, anon, authenticated, service_role;
revoke all on function public.catat_perlu_dibalas_v3(uuid) from public, anon, authenticated;
revoke all on function public.tutup_percakapan_v3(uuid, uuid) from public, anon, authenticated;
revoke all on function public.boleh_balas_ai_v3(uuid) from public, anon, authenticated;
grant execute on function public.catat_perlu_dibalas_v3(uuid) to service_role;
grant execute on function public.tutup_percakapan_v3(uuid, uuid) to service_role;
grant execute on function public.boleh_balas_ai_v3(uuid) to service_role;

notify pgrst, 'reload schema';
commit;

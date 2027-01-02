-- Phase 3. Riwayat percakapan yang perlu dibalas tetap tersimpan meski push mati.
begin;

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
commit;

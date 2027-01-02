-- Kuelola Phase 5.6: pelacakan pesanan publik (/lacak/[token]) dan masa berlaku akses dokumen.
begin;

alter table public.pesanan
  add column if not exists token_lacak text unique;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.pesanan'::regclass and conname = 'pesanan_token_lacak_check'
  ) then
    alter table public.pesanan
      add constraint pesanan_token_lacak_check
      check (token_lacak is null or length(token_lacak) >= 32);
  end if;
end $$;

create or replace function private.siapkan_token_lacak_v2()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.token_lacak is not null then
    new.token_lacak := old.token_lacak;
    return new;
  end if;
  if not new.perlu_rekonsiliasi
     and new.status in ('disetujui', 'diproses', 'siap_diambil', 'siap_dikirim', 'selesai', 'ditolak', 'dibatalkan') then
    new.token_lacak := encode(sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())), 'hex');
  end if;
  return new;
end;
$$;

drop trigger if exists siapkan_token_lacak on public.pesanan;
create trigger siapkan_token_lacak
before update of status on public.pesanan
for each row execute function private.siapkan_token_lacak_v2();

create or replace function private.sinkron_akses_lacak_v2()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_uji boolean;
  v_akhir timestamptz;
begin
  if new.token_lacak is null or new.perlu_rekonsiliasi then
    return new;
  end if;

  if new.status in ('disetujui', 'diproses', 'siap_diambil', 'siap_dikirim') then
    insert into private.akses_dokumen (toko_id, pesanan_id, jenis, sidik_token, berlaku_sampai)
    values (
      new.toko_id,
      new.id,
      'lacak',
      encode(sha256(convert_to(new.token_lacak, 'UTF8')), 'hex'),
      null
    )
    on conflict (toko_id, pesanan_id, jenis) where dicabut_pada is null
    do update set berlaku_sampai = null;
  elsif new.status in ('selesai', 'ditolak', 'dibatalkan') then
    select (c.kanal = 'uji') into v_uji
    from public.pelanggan c
    where c.toko_id = new.toko_id and c.id = new.pelanggan_id;

    v_akhir := clock_timestamp() + case when coalesce(v_uji, false) then interval '2 minutes' else interval '30 days' end;

    insert into private.akses_dokumen (toko_id, pesanan_id, jenis, sidik_token, berlaku_sampai)
    values (
      new.toko_id,
      new.id,
      'lacak',
      encode(sha256(convert_to(new.token_lacak, 'UTF8')), 'hex'),
      v_akhir
    )
    on conflict (toko_id, pesanan_id, jenis) where dicabut_pada is null
    do update set berlaku_sampai = coalesce(private.akses_dokumen.berlaku_sampai, excluded.berlaku_sampai);
  end if;
  return new;
end;
$$;

drop trigger if exists sinkron_akses_lacak on public.pesanan;
create trigger sinkron_akses_lacak
after update of status on public.pesanan
for each row execute function private.sinkron_akses_lacak_v2();

-- Backfill pesanan aktif/akhir non-warisan yang belum punya token_lacak.
do $$
declare
  r record;
  v_tok text;
  v_uji boolean;
  v_akhir timestamptz;
begin
  for r in
    select p.id, p.toko_id, p.pelanggan_id, p.status
    from public.pesanan p
    where p.token_lacak is null
      and not p.perlu_rekonsiliasi
      and p.status in ('disetujui', 'diproses', 'siap_diambil', 'siap_dikirim', 'selesai', 'ditolak', 'dibatalkan')
  loop
    v_tok := encode(sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())), 'hex');
    update public.pesanan set token_lacak = v_tok where id = r.id;

    if r.status in ('selesai', 'ditolak', 'dibatalkan') then
      select (c.kanal = 'uji') into v_uji from public.pelanggan c where c.toko_id = r.toko_id and c.id = r.pelanggan_id;
      v_akhir := now() + case when coalesce(v_uji, false) then interval '2 minutes' else interval '30 days' end;
    else
      v_akhir := null;
    end if;

    insert into private.akses_dokumen (toko_id, pesanan_id, jenis, sidik_token, berlaku_sampai)
    values (r.toko_id, r.id, 'lacak', encode(sha256(convert_to(v_tok, 'UTF8')), 'hex'), v_akhir)
    on conflict (toko_id, pesanan_id, jenis) where dicabut_pada is null do nothing;
  end loop;
end $$;

create or replace function public.lacak_pesanan_v2(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'kode', p.kode,
    'status', p.status,
    'tanggal_ambil', p.tanggal_ambil,
    'jam_ambil', to_char(p.jam_ambil, 'HH24:MI'),
    'cara_terima', p.cara_terima,
    'ongkir', p.ongkir,
    'total', p.total,
    'toko', jsonb_build_object(
      'nama', t.nama,
      'slug', t.slug,
      'alamat', t.alamat,
      'jam_buka', t.jam_buka,
      'warna', t.warna
    ),
    'item', coalesce((
      select jsonb_agg(jsonb_build_object(
        'nama_produk', i.nama_produk,
        'harga_satuan', i.harga_satuan,
        'jumlah', i.jumlah,
        'detail', i.detail
      ) order by i.id)
      from public.pesanan_item i
      where i.pesanan_id = p.id
    ), '[]'::jsonb),
    'token_nota', case when public.nota_sah_v2(p.token_nota) then p.token_nota else null end
  )
  from private.akses_dokumen a
  join public.pesanan p on p.toko_id = a.toko_id and p.id = a.pesanan_id
  join public.toko t on t.id = p.toko_id
  where a.jenis = 'lacak'
    and a.dicabut_pada is null
    and (a.berlaku_sampai is null or a.berlaku_sampai > now())
    and a.sidik_token = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
    and p.token_lacak = p_token
    and not p.perlu_rekonsiliasi
    and p.status not in ('draf', 'menunggu')
  limit 1;
$$;

revoke all on function private.siapkan_token_lacak_v2() from public, anon, authenticated, service_role;
revoke all on function private.sinkron_akses_lacak_v2() from public, anon, authenticated, service_role;
revoke all on function public.lacak_pesanan_v2(text) from public, anon, authenticated;
grant execute on function public.lacak_pesanan_v2(text) to service_role;

notify pgrst, 'reload schema';
commit;

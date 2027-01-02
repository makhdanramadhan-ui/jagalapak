-- Pemulihan opsional untuk skema lama dengan kolom satuan buatan manual.
-- Tidak diperlukan pada produksi yang sudah sesuai migrasi 15.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

do $$
declare
  v_tipe text;
begin
  if to_regclass('public.produk') is null then
    raise exception 'public.produk belum ada; jalankan rantai migrasi utama lebih dahulu';
  end if;

  lock table public.produk in access exclusive mode;
  select data_type into v_tipe
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'produk'
    and column_name = 'satuan';

  if v_tipe is null then
    alter table public.produk add column satuan text not null default '';
  elsif v_tipe = 'character varying' then
    alter table public.produk alter column satuan drop default;
    alter table public.produk alter column satuan type text using satuan::text;
  elsif v_tipe <> 'text' then
    raise exception 'Tipe satuan tidak didukung (%). Tinjau skema secara manual.', v_tipe;
  end if;

  if exists (select from public.produk where char_length(satuan) > 20) then
    raise exception 'Satuan melebihi 20 karakter. Tinjau data bersama pemilik sebelum melanjutkan.';
  end if;
end;
$$;

update public.produk set satuan = '' where satuan is null;

alter table public.produk
  alter column satuan set default '',
  alter column satuan set not null;

alter table public.produk
  drop constraint if exists produk_satuan_pendek;
alter table public.produk
  add constraint produk_satuan_pendek check (char_length(satuan) <= 20);

commit;

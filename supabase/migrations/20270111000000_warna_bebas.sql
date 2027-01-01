alter table public.toko drop constraint if exists toko_warna_check;

alter table public.toko
  add constraint toko_warna_check
    check (
      warna in ('cokelat', 'merah', 'hijau', 'biru', 'pink', 'krem', 'ungu')
      or warna ~ '^#[0-9a-f]{6}$'
    );

alter table public.produk
  add column if not exists satuan text not null default ''
  constraint produk_satuan_pendek check (char_length(satuan) <= 20);

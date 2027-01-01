alter table public.pelanggan drop constraint if exists pelanggan_kanal_check;

alter table public.pelanggan
  add constraint pelanggan_kanal_check
    check (kanal in ('whatsapp', 'instagram', 'telegram', 'web', 'uji'));

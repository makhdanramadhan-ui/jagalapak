begin;

alter table public.toko add column ig_account_id text unique;

alter table public.pelanggan drop constraint pelanggan_kanal_check;
alter table public.pelanggan add constraint pelanggan_kanal_check
  check (kanal in ('whatsapp', 'instagram', 'web', 'uji'));

update public.toko set ig_account_id = '17841460508950463' where slug = 'kue-bunda';

commit;

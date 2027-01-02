alter table public.pelanggan
  add column if not exists terakhir_pesan timestamptz;

update public.pelanggan p
set terakhir_pesan = x.terakhir_pesan
from (
  select pelanggan_id, max(coalesce(waktu_kanal, diterima_pada, dibuat_pada)) as terakhir_pesan
  from public.pesan
  group by pelanggan_id
) x
where p.id = x.pelanggan_id
  and (p.terakhir_pesan is null or p.terakhir_pesan < x.terakhir_pesan);

create index if not exists pelanggan_telegram_pilihan_idx
  on public.pelanggan (kanal, id_kanal, terakhir_pesan desc)
  where kanal = 'telegram';

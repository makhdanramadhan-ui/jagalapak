-- Hanya angka per status. Jangan memilih ID, nama, kontak, token atau rincian chat.
begin read only;
set local statement_timeout='10s';
select p.status, count(*) as jumlah,
 count(*) filter(where exists(select from public.pembayaran where toko_id=p.toko_id and pesanan_id=p.id)) as ada_tagihan,
 count(*) filter(where exists(select from public.bukti_bayar where toko_id=p.toko_id and pesanan_id=p.id)) as ada_bukti,
 count(*) filter(where exists(select from public.reservasi where toko_id=p.toko_id and pesanan_id=p.id and status='ditahan')) as ditahan,
 count(*) filter(where exists(select from public.reservasi where toko_id=p.toko_id and pesanan_id=p.id and status='digunakan')) as digunakan,
 count(*) filter(where p.nota_terkirim) as nota_terkirim,
 count(*) filter(where exists(select from public.mutasi_penjualan where toko_id=p.toko_id and pesanan_id=p.id)) as ada_mutasi,
 count(*) filter(where exists(select from private.pekerjaan where toko_id=p.toko_id
   and referensi->>'pesanan_id'=p.id::text and status in ('siap','berjalan'))) as pekerjaan_aktif
from public.pesanan p where p.perlu_rekonsiliasi
group by p.status order by p.status;
rollback;

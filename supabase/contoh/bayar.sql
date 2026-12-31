-- Cara bayar fiktif untuk dua toko contoh. Aman diulang.
begin;

update public.toko
set cara_bayar = 'di_muka',
    rekening = E'BCA 0000000000 a.n. CONTOH KUE BUNDA\nGoPay 000000000000 a.n. CONTOH KUE BUNDA'
where slug = 'kue-bunda';
update public.toko set cara_bayar = 'saat_ambil' where slug = 'dapur-rani';

update public.pengetahuan set isi = 'Pesanan dibayar lunas sebelum diproses.'
where topik = 'DP' and toko_id = (select id from public.toko where slug = 'kue-bunda');

commit;

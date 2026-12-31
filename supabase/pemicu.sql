-- Membangunkan aplikasi tiap 10 detik supaya DM dibalas dan pesanan telat bayar dibatalkan walau dashboard ditutup.
-- Jalankan di SQL Editor Supabase setelah semua migrasi. Aman diulang.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net;

select cron.schedule('kuelola-pemicu', '10 seconds', $$
  select net.http_post(
    url := 'https://kuelola.vercel.app/api/pemicu',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-pemicu', (select kunci from private.pemicu)),
    body := '{}'::jsonb,
    timeout_milliseconds := 5000
  );
$$);
select cron.schedule('kuelola-bersih-log', '0 20 * * *', $$
  delete from cron.job_run_details where end_time < now() - interval '1 day';
$$);

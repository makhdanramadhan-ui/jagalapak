-- Phase 2.1. Migrasi tambahan, tanpa pemicu HTTP atau perubahan data warisan.
begin;

-- Pesan disimpan sebelum unduh dan AI. Timeout memeriksa kotak masuk
-- dalam transaksi yang sama, termasuk bila penerimaan foto masih berjalan.
alter table public.pesan add column foto_masuk boolean not null default false;
create index pesan_foto_masuk on public.pesan(toko_id,pelanggan_id,diterima_pada)
  where foto_masuk and arah='masuk';
create trigger waktu_pesan_tetap before update on public.pesan
for each row execute function private.jaga_identitas('toko_id','id_pesan_kanal','waktu_kanal','diterima_pada','akun_kanal','foto_masuk');

alter table private.pekerjaan add column sewa uuid;
create index pekerjaan_sewa on private.pekerjaan(dikunci_sampai) where status='berjalan';

-- Notifikasi yang menuntut tindakan tetap ada meski push tidak aktif.
create function private.tinjau_v21(p public.pesanan, alasan text, kasus text default null)
returns void language plpgsql set search_path='' as $$
begin
  update public.pelanggan set perlu_dibalas=true where toko_id=p.toko_id and id=p.pelanggan_id;
  if kasus is not null then
    insert into public.kasus_pesanan(toko_id,pesanan_id,jenis,alasan)
    values(p.toko_id,p.id,kasus,alasan)
    on conflict(toko_id,pesanan_id,jenis) where status='terbuka' do nothing;
  end if;
  perform private.buat_notifikasi(p.toko_id,alasan,alasan||':'||p.id||':'||p.versi,p.id,p.pelanggan_id,true);
end;
$$;

-- Kaitkan penerbitan asli dengan token yang benar-benar digunakan aplikasi.
-- Satu INSERT dalam transaksi selesai menghasilkan tepat satu pekerjaan.
create function private.terbit_nota_v21() returns trigger language plpgsql set search_path='' as $$
declare p public.pesanan;
begin
  if new.jenis <> 'nota' then return new; end if;
  select o.* into strict p from public.pesanan o
    join public.pembayaran b on b.toko_id=o.toko_id and b.pesanan_id=o.id
    join public.pelanggan c on c.toko_id=o.toko_id and c.id=o.pelanggan_id
    where o.toko_id=new.toko_id and o.id=new.pesanan_id and o.status='selesai'
      and b.status='lunas' and c.kanal<>'uji' and not o.perlu_rekonsiliasi;
  new.sidik_token := encode(sha256(convert_to(p.token_nota,'UTF8')),'hex');
  insert into private.pekerjaan(toko_id,jenis,kunci_unik,referensi)
  values(p.toko_id,'kirim_nota','nota:'||new.id,jsonb_build_object('pesanan_id',p.id,'akses_id',new.id));
  return new;
end;
$$;
create trigger terbit_nota before insert on private.akses_dokumen
for each row execute function private.terbit_nota_v21();

create function public.nota_sah_v2(p_token text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from private.akses_dokumen a
    join public.pesanan p on p.toko_id=a.toko_id and p.id=a.pesanan_id
    join public.pembayaran b on b.toko_id=p.toko_id and b.pesanan_id=p.id
    where a.jenis='nota' and a.dicabut_pada is null and a.berlaku_sampai>now()
      and a.sidik_token=encode(sha256(convert_to(p_token,'UTF8')),'hex')
      and p.token_nota=p_token and not p.perlu_rekonsiliasi and p.status='selesai' and b.status='lunas');
$$;

-- Mutasi pesanan tetap dicabut dari semua klien. Hanya penerbitan ulang merotasi token.
create or replace function private.jaga_pesanan() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draf' then raise exception 'status_tidak_sesuai'; end if;
    perform private.cek_tanggal(new.toko_id, new.tanggal_ambil, false);
    return new;
  end if;

  if new.nota_terkirim is distinct from old.nota_terkirim
     and (new.status <> 'selesai' or (old.nota_terkirim and new.token_nota=old.token_nota)) then
    raise exception 'status_tidak_sesuai';
  end if;
  if old.diputuskan_pada is not null and new.diputuskan_pada is distinct from old.diputuskan_pada then
    raise exception 'status_tidak_sesuai';
  end if;
  if new.versi < old.versi then
    raise exception 'masukan_tidak_valid';
  end if;

  if new.status = old.status then
    if new.status = 'draf' then
      perform private.cek_tanggal(new.toko_id, new.tanggal_ambil, false);
    end if;
  elsif old.status = 'draf' and new.status = 'menunggu' then
    perform private.cek_tanggal(new.toko_id, new.tanggal_ambil, private.cek_isi(old, true));
  elsif old.status = 'menunggu' and new.status in ('disetujui', 'ditolak') then
    new.diputuskan_pada := coalesce(old.diputuskan_pada, clock_timestamp());
  elsif old.status = 'disetujui' and new.status in ('diproses', 'dibatalkan') then
    null;
  elsif old.status = 'diproses' and new.status in ('siap_diambil', 'siap_dikirim', 'dibatalkan') then
    null;
  elsif old.status in ('siap_diambil', 'siap_dikirim') and new.status in ('selesai', 'dibatalkan') then
    null;
  elsif old.status in ('draf', 'menunggu', 'disetujui', 'diproses', 'siap_diambil', 'siap_dikirim')
    and new.status = 'dibatalkan' then
    null;
  elsif old.status = 'dibatalkan' and new.status = 'disetujui' then
    null;
  else
    raise exception 'status_tidak_sesuai';
  end if;

  if new.status = 'selesai' and new.selesai_pada is null then
    new.selesai_pada := clock_timestamp();
  end if;
  if new.status = 'dibatalkan' and new.dibatalkan_pada is null then
    new.dibatalkan_pada := clock_timestamp();
  end if;
  return new;
end;
$$;
drop trigger identitas on public.pesanan;
create trigger identitas before update on public.pesanan
for each row execute function private.jaga_identitas('id','toko_id','pelanggan_id','kode','dibuat_pada');

create function public.antre_nota_v2(p_toko_id uuid,p_pesanan_id uuid,p_versi int,p_kunci uuid,p_terbit_ulang boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  p public.pesanan; a private.akses_dokumen; j private.pekerjaan;
  aktor text:='penjual:'||p_toko_id;
  sidik text:=md5(jsonb_build_array(p_pesanan_id,p_versi,p_terbit_ulang)::text);
  hasil jsonb;
begin
  perform 1 from public.toko where id=p_toko_id for update;
  select o.* into p from public.pesanan o join public.pelanggan c
    on c.toko_id=o.toko_id and c.id=o.pelanggan_id
    where o.id=p_pesanan_id and o.toko_id=p_toko_id and c.kanal<>'uji' for update of o;
  if not found then raise exception 'tidak_ditemukan'; end if;
  hasil:=private.klaim_operasi(p_toko_id,aktor,'nota',p_kunci::text,sidik);
  if hasil is not null then return hasil; end if;
  if p.versi is distinct from p_versi then raise exception 'versi_berubah'; end if;
  if p.status<>'selesai' or p.perlu_rekonsiliasi or not exists(select from public.pembayaran
      where toko_id=p_toko_id and pesanan_id=p.id and status='lunas') then
    raise exception 'status_tidak_sesuai';
  end if;
  select * into j from private.pekerjaan where toko_id=p_toko_id and jenis='kirim_nota'
    and referensi->>'pesanan_id'=p.id::text order by dibuat_pada desc limit 1 for update;
  if j.status in ('berjalan','siap') or (j.status='perlu_cek' and j.galat='tak_pasti') then
    raise exception 'status_tidak_sesuai';
  end if;
  select * into a from private.akses_dokumen where toko_id=p_toko_id and pesanan_id=p.id
    and jenis='nota' and dicabut_pada is null for update;
  if p_terbit_ulang then
    update private.akses_dokumen set dicabut_pada=now() where id=a.id;
    update public.pesanan set nota_terkirim=false,token_nota=encode(sha256(uuid_send(gen_random_uuid())||uuid_send(gen_random_uuid())),'hex')
      where id=p.id;
    insert into private.akses_dokumen(toko_id,pesanan_id,jenis,berlaku_sampai)
      values(p_toko_id,p.id,'nota',now()+interval '30 days');
  else
    if not public.nota_sah_v2(p.token_nota) then raise exception 'status_tidak_sesuai'; end if;
    insert into private.pekerjaan(toko_id,jenis,kunci_unik,referensi)
      values(p_toko_id,'kirim_nota','ulang:'||p_kunci,jsonb_build_object('pesanan_id',p.id,'akses_id',a.id));
  end if;
  update public.pesanan set versi=versi+1 where id=p.id returning * into p;
  perform private.catat_riwayat(p.toko_id,p.id,p.versi,'antre_nota',aktor,p.status,p.status,null);
  hasil:=jsonb_build_object('versi',p.versi);
  perform private.simpan_operasi(p_toko_id,aktor,'nota',p_kunci::text,sidik,hasil);
  return hasil;
end;
$$;

create function private.lampau_v21(p public.pesanan) returns boolean language sql volatile set search_path='' as $$
  select p.tanggal_ambil+coalesce(p.jam_ambil,time '23:59:59.999999') < timezone('Asia/Jakarta',clock_timestamp());
$$;

-- Kunci pendek. Tidak pernah membuka transaksi selama panggilan jaringan.
create function public.klaim_kiriman_v2() returns jsonb
language plpgsql security definer set search_path='' as $$
declare j private.pekerjaan; p public.pesanan; b public.pembayaran; c public.pelanggan;
begin
  select * into j from private.pekerjaan
    where jenis in ('kirim_instruksi','kirim_nota') and
      ((status='siap' and tersedia_pada<=now()) or (status='berjalan' and dikunci_sampai<now()))
    order by tersedia_pada,id limit 1 for update skip locked;
  if not found then return '{}'::jsonb; end if;
  select * into p from public.pesanan where toko_id=j.toko_id and id=(j.referensi->>'pesanan_id')::uuid;
  select * into b from public.pembayaran where toko_id=j.toko_id and pesanan_id=p.id;
  select * into c from public.pelanggan where toko_id=j.toko_id and id=p.pelanggan_id;
  if p.id is null or p.perlu_rekonsiliasi or c.id is null or b.id is null
    or (j.jenis='kirim_instruksi' and (p.status<>'disetujui' or b.status<>'belum_ditagih'
      or b.metode<>'di_muka' or j.referensi->>'pembayaran_id' is distinct from b.id::text))
    or (j.jenis='kirim_nota' and (c.kanal='uji' or not public.nota_sah_v2(p.token_nota)
      or not exists(select from private.akses_dokumen where toko_id=j.toko_id and pesanan_id=p.id
        and id::text=j.referensi->>'akses_id' and dicabut_pada is null))) then
    update private.pekerjaan set status='perlu_cek',galat='tidak_berlaku',sewa=null where id=j.id;
    if p.id is not null and not p.perlu_rekonsiliasi then perform private.tinjau_v21(p,j.jenis||'_tidak_berlaku'); end if;
    return '{}'::jsonb;
  end if;
  if j.status='berjalan' or (j.jenis='kirim_instruksi' and private.lampau_v21(p)) then
    -- Sewa habis dapat berarti penyedia sudah menerima kiriman. Jangan kirim ulang membabi buta.
    update private.pekerjaan set status='perlu_cek',sewa=null,
      galat=case when j.status='berjalan' then 'tak_pasti' else 'jadwal' end where id=j.id;
    perform private.tinjau_v21(p,j.jenis||'_periksa',case when j.status='siap' then 'jadwal' end);
    return '{}'::jsonb;
  end if;
  update private.pekerjaan set status='berjalan',sewa=gen_random_uuid(),
    dikunci_sampai=now()+interval '90 seconds',diperbarui_pada=now() where id=j.id returning * into j;
  return jsonb_build_object('id',j.id,'toko',p.toko_id,'pelanggan',c.id,'kanal',c.kanal,
    'jenis',j.jenis,'sewa',j.sewa,'kode',p.kode,'total',b.nominal,'durasi',b.durasi_detik,
    'tujuan',b.tujuan_snapshot,'token',case when j.jenis='kirim_nota' then p.token_nota end);
end;
$$;

create function public.hasil_kiriman_v2(p_toko uuid,p_id uuid,p_sewa uuid,p_hasil text,
  p_isi text,p_foto text,p_eksternal text,p_waktu timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  j private.pekerjaan; p public.pesanan; c public.pelanggan;
  ok boolean:=p_hasil='sukses'; waktu timestamptz; pesan uuid:=gen_random_uuid();
begin
  perform 1 from public.toko where id=p_toko for update;
  select * into j from private.pekerjaan where toko_id=p_toko and id=p_id for update;
  if not found or j.jenis not in ('kirim_instruksi','kirim_nota') then raise exception 'tidak_ditemukan'; end if;
  if j.sewa is null or j.sewa is distinct from p_sewa or j.status<>'berjalan' then
    return jsonb_build_object('dicatat',false);
  end if;
  select * into strict p from public.pesanan where toko_id=p_toko and id=(j.referensi->>'pesanan_id')::uuid;
  select * into strict c from public.pelanggan where toko_id=p_toko and id=p.pelanggan_id;
  if p.perlu_rekonsiliasi or p_hasil is null or p_hasil not in ('sukses','ditolak','tak_pasti') then
    raise exception 'status_tidak_sesuai';
  end if;
  if ok then
    if c.kanal in ('web','uji') then waktu:=clock_timestamp();
    else
      if nullif(trim(p_eksternal),'') is null or p_waktu is null then raise exception 'masukan_tidak_valid'; end if;
      waktu:=p_waktu;
    end if;
    insert into public.pesan(id,toko_id,pelanggan_id,arah,isi,foto_url,status_kirim,id_pesan_kanal,akun_kanal,waktu_kanal)
      values(pesan,p_toko,c.id,'keluar',p_isi,p_foto,'terkirim',p_eksternal,c.kanal,waktu);
  end if;
  if j.jenis='kirim_instruksi' then
    perform public.catat_instruksi_v2(p_toko,(j.referensi->>'pembayaran_id')::uuid,'sistem:cron',
      p_sewa::text,ok,waktu,coalesce(p_eksternal,pesan::text),nullif(p_hasil,'sukses'));
  elsif ok then
    if not public.nota_sah_v2(p.token_nota) then raise exception 'status_tidak_sesuai'; end if;
    update public.pesanan set nota_terkirim=true where toko_id=p_toko and id=p.id;
  end if;
  update private.pekerjaan set sewa=null,dikunci_sampai=null,coba=j.coba+1,
    status=case when ok then 'berhasil' when p_hasil='ditolak' and j.coba<2 then 'siap' else 'perlu_cek' end,
    tersedia_pada=now()+interval '30 seconds'*(j.coba+1),
    galat=nullif(p_hasil,'sukses'),id_eksternal=case when ok then coalesce(p_eksternal,pesan::text) end,
    diperbarui_pada=now() where id=j.id returning * into j;
  if j.status='perlu_cek' then perform private.tinjau_v21(p,j.jenis||'_'||j.galat); end if;
  return jsonb_build_object('dicatat',true,'status',j.status);
end;
$$;


-- Penjual dapat membatalkan alokasi yang belum ditagih atau mengulang setelah
-- memastikan pesan tidak diterima. Versi berubah untuk mencegah klik ganda.
create function public.tangani_kiriman_v2(p_toko uuid,p_id uuid,p_versi int,p_aksi text,p_kunci uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.pesanan; j private.pekerjaan; aktor text:='penjual:'||p_toko;
  sidik text:=md5(jsonb_build_array(p_id,p_versi,p_aksi)::text); hasil jsonb;
begin
  perform 1 from public.toko where id=p_toko for update;
  select * into p from public.pesanan where id=p_id and toko_id=p_toko and not perlu_rekonsiliasi for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  hasil:=private.klaim_operasi(p_toko,aktor,'tangani_kiriman',p_kunci::text,sidik);
  if hasil is not null then return hasil; end if;
  if p.versi is distinct from p_versi then raise exception 'versi_berubah'; end if;
  select * into j from private.pekerjaan where toko_id=p_toko and referensi->>'pesanan_id'=p_id::text
    and jenis=case when p.status='selesai' then 'kirim_nota' else 'kirim_instruksi' end
    order by dibuat_pada desc limit 1 for update;
  if not found or j.status<>'perlu_cek' or j.galat is null or j.galat not in ('tak_pasti','ditolak','jadwal')
    or (j.jenis='kirim_instruksi' and (p.status<>'disetujui' or not exists(select from public.pembayaran
      where toko_id=p_toko and pesanan_id=p_id and status='belum_ditagih'))) then
    raise exception 'status_tidak_sesuai';
  end if;
  if p_aksi='konfirmasi_tidak_terkirim' and j.galat<>'jadwal' then
    update private.pekerjaan set status='siap',tersedia_pada=now(),galat=null,coba=0 where id=j.id;
    update public.pesanan set versi=versi+1 where id=p.id;
  elsif p_aksi='batalkan' and j.jenis='kirim_instruksi' then
    update public.pesanan set status='dibatalkan',alasan_batal='instruksi_gagal',versi=versi+1 where id=p.id;
    update public.pembayaran set status='dibatalkan' where toko_id=p_toko and pesanan_id=p.id;
    update public.reservasi set status='dilepas',diubah_pada=now()
      where toko_id=p_toko and pesanan_id=p.id and status='ditahan';
    update private.pekerjaan set galat='dibatalkan_penjual' where id=j.id;
    if j.galat='tak_pasti' then perform private.tinjau_v21(p,'periksa_dana','sengketa_dana'); end if;
  else raise exception 'status_tidak_sesuai';
  end if;
  update public.notifikasi set selesai_pada=now() where toko_id=p_toko and pesanan_id=p.id
    and kategori like j.jenis||'_%' and selesai_pada is null;
  perform private.catat_riwayat(p_toko,p.id,p.versi+1,p_aksi,aktor,p.status,
    case when p_aksi='batalkan' then 'dibatalkan' else p.status end,j.galat);
  hasil:=jsonb_build_object('versi',p.versi+1);
  perform private.simpan_operasi(p_toko,aktor,'tangani_kiriman',p_kunci::text,sidik,hasil);
  return hasil;
end;
$$;

-- Kunci toko, pelanggan, pesanan dan pembayaran sudah dipegang oleh penerimaan.
create function private.pulihkan_v21(p public.pesanan) returns boolean
language plpgsql set search_path='' as $$
declare r record; tersedia int; batas int; uji boolean;
begin
  if p.alasan_batal is distinct from 'waktu_habis' or private.lampau_v21(p)
    or exists(select from public.tanggal_tutup where toko_id=p.toko_id and tanggal=p.tanggal_ambil)
    or exists(select from public.kasus_pesanan where toko_id=p.toko_id and pesanan_id=p.id
      and status='terbuka' and jenis in ('sengketa_dana','pembatalan','jadwal'))
    or exists(select from public.refund where toko_id=p.toko_id and pesanan_id=p.id) then return false; end if;
  select kanal='uji' into uji from public.pelanggan where id=p.pelanggan_id;
  if not uji and not exists(select from public.reservasi where toko_id=p.toko_id and pesanan_id=p.id)
    then return false; end if;
  for r in select * from public.reservasi where toko_id=p.toko_id and pesanan_id=p.id
    order by produk_id for update loop
    if r.status<>'dilepas' then return false; end if;
    if r.jenis='stok' then
      select stok into tersedia from public.produk where toko_id=p.toko_id and id=r.produk_id
        and aktif and cara_jual='siap' for update;
      if not found or tersedia < r.jumlah + (select coalesce(sum(jumlah),0) from public.reservasi
        where toko_id=p.toko_id and produk_id=r.produk_id and status='ditahan') then return false; end if;
    else
      select kapasitas_harian into batas from public.toko where id=p.toko_id;
      if r.tanggal<>p.tanggal_ambil or (select count(*) from public.reservasi where toko_id=p.toko_id
        and jenis='slot' and tanggal=r.tanggal and status in ('ditahan','digunakan'))>=batas then return false; end if;
    end if;
  end loop;
  update public.reservasi set status='ditahan',diubah_pada=now() where toko_id=p.toko_id and pesanan_id=p.id;
  update public.pesanan set status='disetujui',alasan_batal=null,dibatalkan_pada=null,versi=versi+1 where id=p.id;
  perform private.catat_riwayat(p.toko_id,p.id,p.versi+1,'pemulihan','sistem:bukti','dibatalkan','disetujui',null);
  return true;
end;
$$;

-- Lacak foto ambigu atau gangguan teknis tanpa menghitung percobaan AI.
create function public.tinjau_foto_v2(p_toko uuid,p_pesan uuid,p_kandidat uuid[],p_foto text,p_alasan text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.pesan; p public.pesanan; k uuid;
begin
  perform 1 from public.toko where id=p_toko for update;
  select * into strict m from public.pesan where toko_id=p_toko and id=p_pesan and arah='masuk';
  insert into private.pekerjaan(toko_id,jenis,kunci_unik,status,referensi,galat)
    values(p_toko,'tinjau_foto',p_pesan::text,'perlu_cek',
      jsonb_build_object('pesan_id',m.id,'pelanggan_id',m.pelanggan_id,'kandidat',p_kandidat,
        'foto',p_foto,'waktu',coalesce(m.waktu_kanal,m.diterima_pada)),p_alasan)
    on conflict do nothing;
  update public.pelanggan set perlu_dibalas=true where id=m.pelanggan_id;
  perform private.buat_notifikasi(p_toko,p_alasan,'foto:'||m.id,null,m.pelanggan_id,true);
  foreach k in array p_kandidat loop
    select * into strict p from public.pesanan where toko_id=p_toko and id=k
      and pelanggan_id=m.pelanggan_id and not perlu_rekonsiliasi for update;
    if p.status='disetujui' and exists(select from public.pembayaran where toko_id=p_toko
      and pesanan_id=k and coalesce(m.waktu_kanal,m.diterima_pada) between instruksi_terkirim_pada and kedaluwarsa_pada) then
      perform private.tinjau_v21(p,p_alasan,'bukti_ambigu');
      update public.pembayaran set status='perlu_cek' where toko_id=p_toko and pesanan_id=k
        and status in ('menunggu_bayar','memeriksa');
    end if;
  end loop;
  return '{}'::jsonb;
end;
$$;

create or replace function public.terima_bukti_v2(
  p_toko_id uuid, p_pesanan_id uuid, p_aktor text, p_kunci text, p_versi integer,
  p_sidik text, p_foto text default null, p_pesan_id uuid default null,
  p_nomor_referensi text default null, p_dikirim_pada timestamptz default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik_op text;
  v_ada jsonb;
  v_pelanggan_id uuid;
  v_p public.pesanan;
  v_b public.pembayaran;
  v_lama public.bukti_bayar;
  v_bukti public.bukti_bayar;
  v_kirim timestamptz;
  v_tepat boolean;
  v_coba smallint;
  pulih boolean:=false;
  manual boolean:=false;
  v_versi integer;
  v_hasil jsonb;
begin
  if p_versi is null or p_versi < 1 then raise exception 'versi_wajib'; end if;
  if p_sidik is null or length(p_sidik) <> 64 then raise exception 'masukan_tidak_valid'; end if;
  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select pelanggan_id into v_pelanggan_id from public.pesanan
  where id = p_pesanan_id and toko_id = p_toko_id;
  if not found then raise exception 'tidak_ditemukan'; end if;
  perform 1 from public.pelanggan where toko_id = p_toko_id and id = v_pelanggan_id for update;
  select * into v_p from public.pesanan where id = p_pesanan_id and toko_id = p_toko_id for update;
  select * into v_b from public.pembayaran where toko_id = p_toko_id and pesanan_id = p_pesanan_id
  for update;
  if not found then raise exception 'tidak_ditemukan'; end if;

  v_sidik_op := md5(jsonb_build_object('toko', p_toko_id, 'pesanan', p_pesanan_id,
    'versi', p_versi, 'sidik', p_sidik, 'foto', p_foto, 'pesan', p_pesan_id,
    'ref', p_nomor_referensi, 'kirim', p_dikirim_pada)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'terima_bukti', p_kunci, v_sidik_op);
  if v_ada is not null then return v_ada; end if;


  if v_p.perlu_rekonsiliasi or v_b.metode<>'di_muka' or v_b.instruksi_terkirim_pada is null
     then raise exception 'status_tidak_sesuai'; end if;
  if p_pesan_id is not null then
    select coalesce(waktu_kanal,diterima_pada) into v_kirim from public.pesan where
      toko_id=p_toko_id and id=p_pesan_id and pelanggan_id=v_pelanggan_id and arah='masuk';
    if not found or p_aktor is distinct from 'pelanggan:'||v_pelanggan_id then raise exception 'tidak_ditemukan'; end if;
    select * into v_lama from public.bukti_bayar where toko_id=p_toko_id and pesan_id=p_pesan_id;
    if found then
      if v_lama.pesanan_id<>v_p.id then raise exception 'bukti_sudah_dipakai'; end if;
      return jsonb_build_object('duplikat',true,'bukti_id',v_lama.id,'versi',v_p.versi);
    end if;
  else
    -- Panggilan internal lama saja. Jalur pelanggan wajib membawa ID pesan.
    if p_aktor like 'pelanggan:%' then raise exception 'masukan_tidak_valid'; end if;
    v_kirim:=coalesce(p_dikirim_pada,clock_timestamp());
  end if;
  v_tepat:=v_kirim<=v_b.kedaluwarsa_pada;
  -- Satu-satunya perubahan versi yang boleh mendahului bukti adalah timeout.
  if v_p.versi<>p_versi and not (v_p.status='dibatalkan' and v_p.alasan_batal is not distinct from 'waktu_habis'
    and v_p.versi=p_versi+1 and v_b.status='kedaluwarsa') then raise exception 'versi_berubah'; end if;
  if v_p.status not in ('disetujui','dibatalkan') or v_b.status in ('lunas','bukti_cocok','saat_serah') then raise exception 'status_tidak_sesuai'; end if;
  if exists(select from public.bukti_bayar where toko_id=p_toko_id and status='cocok'
    and (sidik=p_sidik or nomor_referensi=p_nomor_referensi)) then raise exception 'bukti_sudah_dipakai'; end if;
  select count(*)+1 into v_coba from public.bukti_bayar where toko_id=p_toko_id
    and pesanan_id=v_p.id and nomor_percobaan is not null;
  if v_coba>5 then raise exception 'status_tidak_sesuai'; end if;

  if not v_tepat and v_p.status='disetujui' then
    perform public.kedaluwarsakan_v2(p_toko_id,v_p.id,'sistem:bukti',gen_random_uuid()::text);
    select * into v_p from public.pesanan where id=p_pesanan_id;
  end if;
  manual:=not v_tepat or v_kirim<v_b.instruksi_terkirim_pada or v_b.status in ('perlu_cek','memeriksa')
    or exists(select from public.kasus_pesanan where toko_id=p_toko_id and pesanan_id=v_p.id and status='terbuka');
  if v_p.status='dibatalkan' and not manual and v_b.status='kedaluwarsa' then
    pulih:=private.pulihkan_v21(v_p);
    select * into v_p from public.pesanan where id=p_pesanan_id;
  end if;
  manual:=manual or v_p.status='dibatalkan' or private.lampau_v21(v_p);
  if manual then
    perform private.tinjau_v21(v_p,'periksa_bukti',case when not v_tepat then 'bukti_telat'
      when v_p.status='dibatalkan' then 'sengketa_dana' when private.lampau_v21(v_p) then 'jadwal'
      else 'bukti_ambigu' end);
    v_coba:=null;
  end if;
  insert into public.bukti_bayar
    (toko_id,pelanggan_id,pesanan_id,status,foto,sidik,nomor_referensi,pesan_id,
     dikirim_pada,diterima_pada,tepat_waktu,nomor_percobaan)
  values(p_toko_id,v_pelanggan_id,v_p.id,'belum_dicek',p_foto,p_sidik,p_nomor_referensi,
    p_pesan_id,v_kirim,clock_timestamp(),v_tepat,v_coba) returning * into v_bukti;
  update public.pembayaran set status=case when manual then 'perlu_cek' else 'memeriksa' end,
    diperbarui_pada=clock_timestamp() where id=v_b.id;
  update public.pesanan set versi=versi+1 where id=v_p.id returning versi into v_versi;
  perform private.catat_riwayat(p_toko_id,v_p.id,v_versi,'bukti_diterima',p_aktor,v_p.status,v_p.status,null);
  perform private.buat_notifikasi(p_toko_id,'pembayaran','bukti_diterima:'||v_bukti.id,v_p.id,v_pelanggan_id,false);
  v_hasil:=jsonb_build_object('bukti_id',v_bukti.id,'pesanan_id',v_p.id,'status','belum_dicek',
    'percobaan',v_coba,'tepat_waktu',v_tepat,'versi',v_versi,'duplikat',false,'manual',manual,'dipulihkan',pulih);
  perform private.simpan_operasi(p_toko_id,p_aktor,'terima_bukti',p_kunci,v_sidik_op,v_hasil);
  return v_hasil;
end;
$$;

create or replace function public.nilai_bukti_v2(
  p_toko_id uuid, p_bukti_id uuid, p_aktor text, p_kunci text, p_versi integer,
  p_keputusan text, p_temuan text[] default '{}'
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_bukti public.bukti_bayar;
  v_pesanan_id uuid;
  v_pelanggan_id uuid;
  v_p public.pesanan;
  v_b public.pembayaran;
  v_pel public.pelanggan;
  v_terblokir boolean;

  v_versi integer;
  v_status_bayar text;
  v_status_pesanan text;
  v_gagal integer;
  v_hasil jsonb;
  v_awal text;

begin
  if p_versi is null or p_versi < 1 then raise exception 'versi_wajib'; end if;
  if p_keputusan not in ('cocok', 'tidak_cocok') then raise exception 'masukan_tidak_valid'; end if;
  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select pesanan_id into v_pesanan_id from public.bukti_bayar
  where id = p_bukti_id and toko_id = p_toko_id;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select pelanggan_id into v_pelanggan_id from public.pesanan
  where id = v_pesanan_id and toko_id = p_toko_id;
  perform 1 from public.pelanggan where toko_id = p_toko_id and id = v_pelanggan_id for update;
  select * into v_p from public.pesanan where id = v_pesanan_id and toko_id = p_toko_id for update;
  select * into v_b from public.pembayaran where toko_id = p_toko_id and pesanan_id = v_pesanan_id
  for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select * into v_bukti from public.bukti_bayar
  where id = p_bukti_id and toko_id = p_toko_id for update;
  select * into v_pel from public.pelanggan where toko_id = p_toko_id and id = v_pelanggan_id;

  v_sidik := md5(jsonb_build_object('toko', p_toko_id, 'bukti', p_bukti_id,
    'versi', p_versi, 'keputusan', p_keputusan, 'temuan', p_temuan)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'nilai_bukti', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  if v_bukti.status <> 'belum_dicek' then raise exception 'status_tidak_sesuai'; end if;
  if v_p.versi <> p_versi then raise exception 'versi_berubah'; end if;

  if v_p.perlu_rekonsiliasi or v_p.status<>'disetujui' or v_b.status<>'memeriksa'
     or v_bukti.tepat_waktu is not true or v_bukti.nomor_percobaan is null
     then raise exception 'status_tidak_sesuai'; end if;
  v_awal := v_p.status;
  update public.bukti_bayar set status = p_keputusan, dinilai_pada = clock_timestamp(),
    temuan = coalesce(p_temuan, '{}')
  where id = p_bukti_id and toko_id = p_toko_id;

  if p_keputusan = 'cocok' then
    v_terblokir := exists (
      select 1 from public.kasus_pesanan k
      where k.toko_id = p_toko_id and k.pesanan_id = v_pesanan_id
        and k.status = 'terbuka' and k.jenis in ('pembatalan', 'sengketa_dana')
    );

    if v_p.status <> 'disetujui' then
      raise exception 'status_tidak_sesuai';
    end if;

    update public.pembayaran set status = 'bukti_cocok', diperbarui_pada = clock_timestamp()
    where id = v_b.id and toko_id = p_toko_id;

    if not v_terblokir then
      perform private.mulai_produksi(p_toko_id, v_pesanan_id);
      update public.pesanan set status = 'diproses', versi = v_p.versi + 1
      where id = v_pesanan_id and toko_id = p_toko_id returning * into v_p;
    else
      update public.pesanan set versi = v_p.versi + 1
      where id = v_pesanan_id and toko_id = p_toko_id returning * into v_p;
    end if;
    v_versi := v_p.versi;
    v_status_bayar := 'bukti_cocok';
    v_status_pesanan := v_p.status;
    perform private.catat_riwayat(p_toko_id, v_pesanan_id, v_versi, 'bukti_cocok', p_aktor,
      v_awal, v_p.status, null);
    perform private.buat_notifikasi(p_toko_id, 'pembayaran', 'bukti_cocok:' || v_pesanan_id,
      v_pesanan_id, v_pelanggan_id, false);
  else
    select count(*)::integer into v_gagal from public.bukti_bayar b
    where b.toko_id = p_toko_id and b.pesanan_id = v_pesanan_id and b.status = 'tidak_cocok';
    if v_gagal >= 5 or clock_timestamp() > v_b.kedaluwarsa_pada then
      v_status_bayar := 'perlu_cek';
      perform private.tinjau_v21(v_p,'periksa_bukti','sengketa_dana');
    else
      v_status_bayar := 'menunggu_bayar';
    end if;
    update public.pembayaran set status = v_status_bayar, diperbarui_pada = clock_timestamp()
    where id = v_b.id and toko_id = p_toko_id;
    update public.pesanan set versi = v_p.versi + 1
    where id = v_pesanan_id and toko_id = p_toko_id returning * into v_p;
    v_versi := v_p.versi;
    v_status_pesanan := v_p.status;
    perform private.catat_riwayat(p_toko_id, v_pesanan_id, v_versi, 'bukti_tidak_cocok', p_aktor,
      v_p.status, v_p.status, null);
  end if;

  v_hasil := jsonb_build_object('bukti_id', p_bukti_id, 'pesanan_id', v_pesanan_id,
    'status', p_keputusan, 'pesanan_status', v_status_pesanan,
    'pembayaran_status', v_status_bayar, 'versi', v_versi, 'dipulihkan', exists(select from private.riwayat_pesanan where toko_id=p_toko_id and pesanan_id=v_pesanan_id and aksi='pemulihan'));
  perform private.simpan_operasi(p_toko_id, p_aktor, 'nilai_bukti', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;


create or replace function public.kedaluwarsakan_v2(
  p_toko_id uuid, p_pesanan_id uuid, p_aktor text, p_kunci text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_pelanggan_id uuid;
  v_p public.pesanan;
  v_b public.pembayaran;
  v_versi integer;
  v_hasil jsonb;
begin
  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select pelanggan_id into v_pelanggan_id from public.pesanan
  where id = p_pesanan_id and toko_id = p_toko_id;
  if not found then raise exception 'tidak_ditemukan'; end if;
  perform 1 from public.pelanggan where toko_id = p_toko_id and id = v_pelanggan_id for update;
  select * into v_p from public.pesanan where id = p_pesanan_id and toko_id = p_toko_id for update;
  select * into v_b from public.pembayaran where toko_id = p_toko_id and pesanan_id = p_pesanan_id
  for update;
  if not found then raise exception 'tidak_ditemukan'; end if;

  v_sidik := md5(jsonb_build_object('toko', p_toko_id, 'pesanan', p_pesanan_id)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'kedaluwarsakan', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  if v_p.perlu_rekonsiliasi or v_p.status <> 'disetujui' or v_b.status not in ('menunggu_bayar', 'memeriksa', 'perlu_cek')
     or v_b.kedaluwarsa_pada is null then
    raise exception 'status_tidak_sesuai';
  end if;
  if clock_timestamp() <= v_b.kedaluwarsa_pada then
    return jsonb_build_object('kedaluwarsa', false, 'id', p_pesanan_id, 'status', v_p.status,
      'pembayaran_status', v_b.status, 'versi', v_p.versi);
  end if;

  if exists(select from public.kasus_pesanan where toko_id=p_toko_id and pesanan_id=v_p.id and status='terbuka'
      and jenis in ('bukti_ambigu','sengketa_dana','pembatalan','jadwal')) then
    return jsonb_build_object('kedaluwarsa',false,'id',v_p.id,'status',v_p.status,'versi',v_p.versi);
  end if;
  if exists(select from public.pesan m where m.toko_id=p_toko_id and m.pelanggan_id=v_pelanggan_id
    and m.foto_masuk and m.arah='masuk'
    and coalesce(m.waktu_kanal,m.diterima_pada) between v_b.instruksi_terkirim_pada and v_b.kedaluwarsa_pada
    and not exists(select from public.bukti_bayar k where k.toko_id=m.toko_id and k.pesan_id=m.id)
    and not exists(select from private.pekerjaan j where j.toko_id=m.toko_id and j.jenis='tinjau_foto' and j.kunci_unik=m.id::text)
    and m.diterima_pada >= clock_timestamp()-interval '2 minutes') then
    return jsonb_build_object('kedaluwarsa',false,'id',v_p.id,'status',v_p.status,'versi',v_p.versi);
  end if;
  if exists(select from public.pesan m where m.toko_id=p_toko_id and m.pelanggan_id=v_pelanggan_id
    and m.foto_masuk and m.arah='masuk'
    and coalesce(m.waktu_kanal,m.diterima_pada) between v_b.instruksi_terkirim_pada and v_b.kedaluwarsa_pada
    and not exists(select from public.bukti_bayar k where k.toko_id=m.toko_id and k.pesan_id=m.id)) then
    perform private.tinjau_v21(v_p,'foto_tertunda','bukti_ambigu');
    update public.pembayaran set status='perlu_cek' where id=v_b.id;
    return jsonb_build_object('kedaluwarsa',false,'id',v_p.id,'status',v_p.status,'versi',v_p.versi);
  end if;
  if exists (select 1 from public.bukti_bayar k
             where k.toko_id = p_toko_id and k.pesanan_id = p_pesanan_id
               and k.status = 'belum_dicek' and k.tepat_waktu is true) then
    if v_b.status <> 'memeriksa' then
      update public.pembayaran set status = 'memeriksa', diperbarui_pada = clock_timestamp()
      where id = v_b.id and toko_id = p_toko_id;
    end if;
    return jsonb_build_object('kedaluwarsa', false, 'id', p_pesanan_id, 'status', v_p.status,
      'pembayaran_status', 'memeriksa', 'versi', v_p.versi);
  end if;

  if exists (select 1 from public.bukti_bayar k
             where k.toko_id = p_toko_id and k.pesanan_id = p_pesanan_id
               and k.status = 'tidak_cocok' and k.tepat_waktu is true) then
    perform private.tinjau_v21(v_p,'periksa_bukti','sengketa_dana');
    if v_b.status <> 'perlu_cek' then
      update public.pembayaran set status = 'perlu_cek', diperbarui_pada = clock_timestamp()
      where id = v_b.id and toko_id = p_toko_id;
    end if;
    return jsonb_build_object('kedaluwarsa', false, 'id', p_pesanan_id, 'status', v_p.status,
      'pembayaran_status', 'perlu_cek', 'versi', v_p.versi);
  end if;

  update public.pesanan set status = 'dibatalkan', alasan_batal = 'waktu_habis',
    versi = v_p.versi + 1
  where id = p_pesanan_id and toko_id = p_toko_id returning * into v_p;
  v_versi := v_p.versi;
  update public.pembayaran set status = 'kedaluwarsa', diperbarui_pada = clock_timestamp()
  where id = v_b.id and toko_id = p_toko_id;
  update public.reservasi set status = 'dilepas', diubah_pada = clock_timestamp()
  where toko_id = p_toko_id and pesanan_id = p_pesanan_id and status = 'ditahan';
  if exists (select 1 from public.bukti_bayar k
             where k.toko_id = p_toko_id and k.pesanan_id = p_pesanan_id
               and k.tepat_waktu is false) then
    insert into public.kasus_pesanan (toko_id, pesanan_id, jenis, alasan)
    values (p_toko_id, p_pesanan_id, 'bukti_telat', 'bukti_datang_setelah_kedaluwarsa')
    on conflict (toko_id, pesanan_id, jenis) where status = 'terbuka' do nothing;
  end if;
  perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'kedaluwarsa', p_aktor,
    'disetujui', 'dibatalkan', 'waktu_habis');
  perform private.buat_notifikasi(p_toko_id, 'pembayaran', 'pesanan_kedaluwarsa:' || p_pesanan_id,
    p_pesanan_id, v_pelanggan_id, false);

  v_hasil := jsonb_build_object('kedaluwarsa', true, 'id', p_pesanan_id, 'status', 'dibatalkan',
    'pembayaran_status', 'kedaluwarsa', 'versi', v_versi);
  perform private.simpan_operasi(p_toko_id, p_aktor, 'kedaluwarsakan', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;
revoke all on function private.tinjau_v21 from public, anon, authenticated, service_role;
revoke all on function private.terbit_nota_v21 from public, anon, authenticated, service_role;
revoke all on function public.nota_sah_v2 from public, anon, authenticated, service_role;
grant execute on function public.nota_sah_v2 to service_role;
revoke all on function public.antre_nota_v2 from public, anon, authenticated, service_role;
grant execute on function public.antre_nota_v2 to service_role;
revoke all on function private.lampau_v21 from public, anon, authenticated, service_role;
revoke all on function public.klaim_kiriman_v2 from public, anon, authenticated, service_role;
grant execute on function public.klaim_kiriman_v2 to service_role;
revoke all on function public.hasil_kiriman_v2 from public, anon, authenticated, service_role;
grant execute on function public.hasil_kiriman_v2 to service_role;
revoke all on function public.tangani_kiriman_v2 from public, anon, authenticated, service_role;
grant execute on function public.tangani_kiriman_v2 to service_role;
revoke all on function private.pulihkan_v21 from public, anon, authenticated, service_role;
revoke all on function public.tinjau_foto_v2 from public, anon, authenticated, service_role;
grant execute on function public.tinjau_foto_v2 to service_role;
notify pgrst,'reload schema';
commit;

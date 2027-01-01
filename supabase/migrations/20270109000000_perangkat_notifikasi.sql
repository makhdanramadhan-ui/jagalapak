-- Langganan lama tidak membuktikan persetujuan pemilik browser sekarang.
alter table public.langganan_notifikasi
  add column perangkat_id uuid,
  add column aktif boolean not null default false,
  add constraint push_perangkat_wajib check (not aktif or perangkat_id is not null);
create unique index satu_push_perangkat on public.langganan_notifikasi(toko_id, perangkat_id) where aktif;

create table private.preferensi_push (
  toko_id uuid not null references public.toko(id) on delete cascade,
  perangkat_id uuid not null,
  diizinkan boolean,
  versi integer not null default 0,
  primary key (toko_id, perangkat_id)
);
alter table private.preferensi_push enable row level security;
revoke all on private.preferensi_push from public, anon, authenticated;
grant update (dibaca_pada) on public.notifikasi to service_role;

-- Identitas toko berasal dari sesi terverifikasi di server. Versi menolak
-- permintaan pemulihan yang terlambat sesudah keluar atau mematikan push.
create function public.atur_push_v3(
  p_toko uuid, p_perangkat uuid, p_aksi text, p_versi integer default null,
  p_endpoint text default null, p_p256dh text default null, p_auth text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  pref private.preferensi_push;
  nyala boolean;
begin
  if p_aksi <> 'baca' then
    insert into private.preferensi_push(toko_id,perangkat_id)
      values(p_toko,p_perangkat) on conflict do nothing;
  end if;
  select * into pref from private.preferensi_push
    where toko_id=p_toko and perangkat_id=p_perangkat for update;
  if p_aksi <> 'baca' then
    if p_versi is distinct from pref.versi then raise exception 'versi_berubah'; end if;
    if p_aksi in ('nyalakan','pulihkan') then
      if p_aksi='pulihkan' and pref.diizinkan is not true then raise exception 'asal_ditolak'; end if;
      update public.langganan_notifikasi set aktif=false
        where toko_id=p_toko and perangkat_id=p_perangkat and aktif;
      insert into public.langganan_notifikasi as l (toko_id,perangkat_id,endpoint,p256dh,auth,aktif)
        values(p_toko,p_perangkat,p_endpoint,p_p256dh,p_auth,true)
        on conflict (endpoint) do update set perangkat_id=p_perangkat,
          p256dh=p_p256dh,auth=p_auth,aktif=true
        where l.toko_id=p_toko and (l.perangkat_id=p_perangkat or
          (l.perangkat_id is null and p_aksi='nyalakan'));
      if not found then raise exception 'tidak_ditemukan'; end if;
      pref.diizinkan := true;
    elsif p_aksi in ('keluar','matikan','dicabut') then
      update public.langganan_notifikasi set aktif=false
        where toko_id=p_toko and perangkat_id=p_perangkat and aktif;
      if p_aksi='matikan' then pref.diizinkan := false; end if;
    else
      raise exception 'masukan_tidak_valid';
    end if;
    update private.preferensi_push set diizinkan=pref.diizinkan, versi=versi+1
      where toko_id=p_toko and perangkat_id=p_perangkat returning * into pref;
  end if;
  select exists(select from public.langganan_notifikasi
    where toko_id=p_toko and perangkat_id=p_perangkat and aktif) into nyala;
  return jsonb_build_object('diizinkan',pref.diizinkan,'nyala',nyala,'versi',coalesce(pref.versi,0));
end;
$$;
revoke all on function public.atur_push_v3(uuid,uuid,text,integer,text,text,text) from public,anon,authenticated;
grant execute on function public.atur_push_v3(uuid,uuid,text,integer,text,text,text) to service_role;

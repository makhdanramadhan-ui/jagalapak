create table if not exists public.akun_pembeli (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  nama text not null default '',
  username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  telegram_chat_id text unique,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.tautan_telegram (
  kode text primary key,
  chat_id text not null,
  toko_id uuid not null references public.toko(id) on delete cascade,
  nama_telegram text not null default '',
  kedaluwarsa_pada timestamptz not null,
  dipakai_pada timestamptz,
  dibuat_pada timestamptz not null default now()
);

alter table public.pelanggan
  add column if not exists user_id uuid references public.akun_pembeli(user_id) on delete set null;

create index if not exists idx_pelanggan_user_toko
  on public.pelanggan(user_id, toko_id);

alter table public.toko
  add column if not exists batas_batal_menit integer
  check (batas_batal_menit is null or batas_batal_menit >= 0);

alter table public.akun_pembeli enable row level security;
alter table public.tautan_telegram enable row level security;

grant select, insert, update, delete on public.akun_pembeli to service_role;
grant select, insert, update, delete on public.tautan_telegram to service_role;

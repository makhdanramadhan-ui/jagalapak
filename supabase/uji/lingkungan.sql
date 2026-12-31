-- Hanya untuk klaster PostgreSQL sementara yang dibuat oleh jalankan.mjs.
create role anon;
create role authenticated;
create role service_role bypassrls;
create role supabase_auth_admin;
create schema auth;
create table auth.users (id uuid primary key);
grant usage on schema auth to authenticated, supabase_auth_admin;
grant insert on auth.users to supabase_auth_admin;
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid;
$$;
create schema storage;
create table storage.buckets (
  id text primary key, name text unique, public boolean, file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (bucket_id text references storage.buckets);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant all on storage.objects to anon, authenticated;
create policy kebijakan_lain on storage.objects for all using (true) with check (true);
create publication supabase_realtime;
-- Uji pencabutan hak meskipun objek baru mendapat izin awal yang longgar.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

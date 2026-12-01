-- Secret Santa Club: run this entire script once in Supabase SQL Editor.
-- The server uses the service-role key; never put that key in browser code.
create extension if not exists pgcrypto;
create table if not exists public.app_admin (id integer primary key check (id = 1), username text not null unique, password_hash text not null, created_at timestamptz not null default now());
create table if not exists public.event_settings (id integer primary key default 1 check (id = 1), name text not null default 'Secret Santa 2026', date date default '2026-12-24', budget text not null default '₹500–₹1000', description text not null default 'A little mystery, a lot of Christmas cheer.', draw_done boolean not null default false, updated_at timestamptz not null default now());
insert into public.event_settings (id) values (1) on conflict (id) do nothing;
create table if not exists public.participants (id uuid primary key default gen_random_uuid(), username text not null unique, name text not null, password_hash text not null, must_change_password boolean not null default true, avatar text not null default '🎄', bio text not null default '', favourite_things text not null default '', wishlist jsonb not null default '{"ideas":[],"likes":"","dislikes":"","notes":""}'::jsonb, created_at timestamptz not null default now());
create table if not exists public.assignments (giver_id uuid primary key references public.participants(id) on delete cascade, recipient_id uuid not null unique references public.participants(id) on delete cascade, created_at timestamptz not null default now(), constraint assignments_no_self check (giver_id <> recipient_id));
create table if not exists public.messages (id uuid primary key default gen_random_uuid(), from_id uuid not null references public.participants(id) on delete cascade, to_id uuid not null references public.participants(id) on delete cascade, body text not null check (char_length(body) between 1 and 500), created_at timestamptz not null default now());
create index if not exists messages_from_idx on public.messages(from_id, created_at);
create index if not exists messages_to_idx on public.messages(to_id, created_at);
create table if not exists public.polls (id uuid primary key default gen_random_uuid(), question text not null check (char_length(question) between 1 and 160), options jsonb not null, created_at timestamptz not null default now());
create table if not exists public.poll_votes (poll_id uuid not null references public.polls(id) on delete cascade, participant_id uuid not null references public.participants(id) on delete cascade, option_id text not null, created_at timestamptz not null default now(), primary key (poll_id, participant_id));
create table if not exists public.challenges (id uuid primary key default gen_random_uuid(), title text not null check (char_length(title) between 1 and 100), description text not null check (char_length(description) between 1 and 240), active boolean not null default true, created_at timestamptz not null default now());
-- All access is through the server API using the service-role key, never the browser.
do $$ declare t text; begin foreach t in array array['app_admin','event_settings','participants','assignments','messages','polls','poll_votes','challenges'] loop execute format('alter table public.%I enable row level security', t); execute format('revoke all on table public.%I from anon, authenticated', t); end loop; end $$;
insert into public.challenges (title, description, active) select 'Spread some Christmas cheer', 'Send someone a thoughtful message today.', true where not exists (select 1 from public.challenges);
insert into public.challenges (title, description, active) select 'The festive fit', 'Wear something red, green or sparkly.', true where (select count(*) from public.challenges) = 1;
insert into public.challenges (title, description, active) select 'Christmas soundtrack', 'Share one song that belongs on the group playlist.', true where (select count(*) from public.challenges) = 2;

-- Atomic draw replacement: either all assignments and the draw flag update, or none do.
create or replace function public.save_secret_santa_draw(p_assignments jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.assignments;
  insert into public.assignments (giver_id, recipient_id)
  select (x->>'giver_id')::uuid, (x->>'recipient_id')::uuid
  from jsonb_array_elements(p_assignments) as item(value);
  update public.event_settings set draw_done = true, updated_at = now() where id = 1;
end;
$$;
revoke all on function public.save_secret_santa_draw(jsonb) from public, anon, authenticated;
grant execute on function public.save_secret_santa_draw(jsonb) to service_role;
grant usage on schema public to service_role;
grant all on table public.app_admin, public.event_settings, public.participants, public.assignments, public.messages, public.polls, public.poll_votes, public.challenges to service_role;

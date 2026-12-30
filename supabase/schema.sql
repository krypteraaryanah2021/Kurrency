-- =====================================================================
-- KURRENCY — Supabase Postgres Schema, RLS, Storage & Realtime
-- Project URL: https://obscurgmbcejswwsqcyj.supabase.co
-- Run this entire script in Supabase Dashboard -> SQL Editor -> New Query
-- =====================================================================

-- 1. Required extensions
create extension if not exists pgcrypto with schema extensions;

-- 2. Private schema for internal RLS helpers (never exposed via PostgREST)
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- =====================================================================
-- 3. CORE TABLES
-- =====================================================================

-- Profiles (linked 1:1 with auth.users from Google OAuth)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  full_name text not null default 'Member',
  avatar_url text not null default '',
  -- Permanent base role (controlled only by Koshanayak)
  role text not null default 'sadasya' check (role in ('sadasya', 'koshpal', 'koshanayak')),
  -- Elevated session mode unlocked via server-verified PIN RPC
  active_mode text not null default 'sadasya' check (active_mode in ('sadasya', 'koshpal', 'koshanayak')),
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected')),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

-- App Settings (global active_year + PIN hashes kept unreadable by clients via RLS)
create table if not exists public.app_settings (
  key text primary key,
  value text not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Expense Categories (managed exclusively by Koshanayak)
create table if not exists public.categories (
  id bigint generated always as identity primary key,
  name text not null unique,
  icon text not null default '🧾',
  color text not null default '#0FADFF',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Expenses (submitted bills, in-chat approval status, receipt URL, Rina (ऋण) & split JSON)
create table if not exists public.expenses (
  id bigint generated always as identity primary key,
  year integer not null check (year >= 2024 and year <= 2100),
  title text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  expense_date date not null default current_date,
  category text not null default 'General',
  paid_by uuid references auth.users(id) on delete set null,
  paid_by_name text not null default 'Member',
  payment_mode text not null default 'UPI',
  notes text not null default '',
  rina_status text not null default 'none' check (rina_status in ('none', 'owed', 'pending', 'settled')),
  rina_ref text not null default '',
  receipt_url text not null default '',
  receipt_path text not null default '',
  split_members jsonb not null default '[]'::jsonb,
  chat_room_id text not null default 'personal',
  vault_folder text not null default '',
  comments jsonb not null default '[]'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Rina (ऋण) Ledger Entries
create table if not exists public.rina_entries (
  id bigint generated always as identity primary key,
  year integer not null check (year >= 2024 and year <= 2100),
  expense_id bigint references public.expenses(id) on delete set null,
  from_name text not null,
  to_name text not null,
  amount numeric(12, 2) not null check (amount > 0),
  reference text not null default '',
  status text not null default 'open' check (status in ('open', 'settled')),
  nudge_count integer not null default 0,
  last_nudged_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Daily Stories (Compulsory daily spend ring + optional custom bonus/win story)
create table if not exists public.daily_stories (
  id bigint generated always as identity primary key,
  year integer not null check (year >= 2024 and year <= 2100),
  story_date date not null default current_date,
  user_id uuid references auth.users(id) on delete cascade,
  user_name text not null default 'Member',
  story_type text not null default 'daily_spend' check (story_type in ('daily_spend', 'bonus')),
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  caption text not null default '',
  color text not null default '#0FADFF',
  created_at timestamptz not null default now()
);

-- Group Chat Messages (linked optionally to submitted bills for "New Snap" approvals)
create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  year integer not null check (year >= 2024 and year <= 2100),
  expense_id bigint references public.expenses(id) on delete cascade,
  sender_id uuid references auth.users(id) on delete set null,
  sender_name text not null default 'Member',
  message_type text not null default 'text' check (message_type in ('text', 'bill', 'status')),
  body text not null,
  created_at timestamptz not null default now()
);

-- User-created Chats & Groups (Personal Chat + custom Chats/Groups)
create table if not exists public.chat_rooms (
  id text primary key,
  name text not null,
  room_type text not null default 'group' check (room_type in ('personal', 'direct', 'group')),
  members jsonb not null default '[]'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Audit Log (visible only to Koshanayak)
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  actor_name text not null default 'System',
  actor_role text not null default 'sadasya',
  action text not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);

-- =====================================================================
-- 4. INDEXES (Performance + RLS Filter Columns)
-- =====================================================================
create index if not exists idx_profiles_approval_status on public.profiles (approval_status);
create index if not exists idx_profiles_role on public.profiles (role);
create index if not exists idx_expenses_year_date on public.expenses (year, expense_date desc);
create index if not exists idx_expenses_status on public.expenses (status);
create index if not exists idx_expenses_paid_by on public.expenses (paid_by);
create index if not exists idx_expenses_category on public.expenses (category);
create index if not exists idx_rina_year_status on public.rina_entries (year, status);
create index if not exists idx_rina_expense_id on public.rina_entries (expense_id);
create index if not exists idx_stories_year_date on public.daily_stories (year, story_date desc);
create index if not exists idx_stories_user_id on public.daily_stories (user_id);
create index if not exists idx_chat_year_created on public.chat_messages (year, created_at desc);
create index if not exists idx_chat_expense_id on public.chat_messages (expense_id);
create index if not exists idx_audit_created on public.audit_log (created_at desc);

-- =====================================================================
-- 5. PRIVATE RLS HELPER FUNCTIONS (SECURITY DEFINER + search_path = '')
-- =====================================================================

create or replace function private.is_approved()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid())
      and approval_status = 'approved'
  );
$$;

create or replace function private.is_koshpal_or_above()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid())
      and approval_status = 'approved'
      and (role in ('koshpal', 'koshanayak') or active_mode in ('koshpal', 'koshanayak'))
  );
$$;

create or replace function private.is_koshanayak()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid())
      and approval_status = 'approved'
      and (role = 'koshanayak' or active_mode = 'koshanayak')
  );
$$;

revoke execute on function private.is_approved() from public, anon;
revoke execute on function private.is_koshpal_or_above() from public, anon;
revoke execute on function private.is_koshanayak() from public, anon;
grant execute on function private.is_approved() to authenticated;
grant execute on function private.is_koshpal_or_above() to authenticated;
grant execute on function private.is_koshanayak() to authenticated;

-- =====================================================================
-- 6. AUTH TRIGGER: New Google OAuth users start as Pending Sadasya
-- =====================================================================
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url, role, active_mode, approval_status)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, 'Member'), '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture', ''),
    'sadasya',
    'sadasya',
    'pending'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Keep expenses.updated_at fresh
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_expenses_updated_at on public.expenses;
create trigger trg_expenses_updated_at
  before update on public.expenses
  for each row execute function public.touch_updated_at();

-- =====================================================================
-- 7. SERVER-SIDE PIN VERIFICATION & ROLE SWITCHING RPCs
--    (PIN hashes in app_settings are NEVER selectable directly by clients)
-- =====================================================================
create or replace function public.verify_and_switch_mode(p_target_mode text, p_pin text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_profile public.profiles;
  v_hash text;
  v_key text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found or v_profile.approval_status <> 'approved' then
    return jsonb_build_object('ok', false, 'error', 'Account pending approval by Koshanayak');
  end if;

  if p_target_mode = 'sadasya' then
    perform set_config('app.pin_verified', 'true', true);
    update public.profiles set active_mode = 'sadasya' where id = v_uid;
    return jsonb_build_object('ok', true, 'active_mode', 'sadasya');
  end if;

  if p_target_mode not in ('koshpal', 'koshanayak') then
    return jsonb_build_object('ok', false, 'error', 'Invalid role mode');
  end if;

  v_key := case when p_target_mode = 'koshpal' then 'koshpal_pin_hash' else 'koshanayak_pin_hash' end;
  select value into v_hash from public.app_settings where key = v_key;

  if v_hash is null or v_hash = '' then
    return jsonb_build_object('ok', false, 'error', 'PIN not configured yet in app_settings');
  end if;

  if extensions.crypt(coalesce(p_pin, ''), v_hash) <> v_hash then
    return jsonb_build_object('ok', false, 'error', 'Incorrect PIN');
  end if;

  perform set_config('app.pin_verified', 'true', true);
  update public.profiles set active_mode = p_target_mode where id = v_uid;

  insert into public.audit_log (actor_id, actor_name, actor_role, action, detail)
  values (v_uid, v_profile.full_name, p_target_mode, 'Mode Unlocked', 'Switched to ' || p_target_mode);

  return jsonb_build_object('ok', true, 'active_mode', p_target_mode);
end;
$$;

revoke execute on function public.verify_and_switch_mode(text, text) from public, anon;
grant execute on function public.verify_and_switch_mode(text, text) to authenticated;

-- Prevent clients from self-escalating role / active_mode / approval_status directly
create or replace function private.guard_profile_columns()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Block direct client self-escalation via PostgREST (role is 'authenticated' or 'anon')
  -- SQL Editor / service_role / migrations bypass cleanly.
  if coalesce(current_setting('role', true), '') in ('authenticated', 'anon') then
    if coalesce(current_setting('app.pin_verified', true), '') <> 'true' then
      new.active_mode := old.active_mode;
    end if;
    if not (select private.is_koshanayak()) then
      new.role := old.role;
      new.approval_status := old.approval_status;
      new.approved_by := old.approved_by;
      new.approved_at := old.approved_at;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_profile_columns on public.profiles;
create trigger trg_guard_profile_columns
  before update on public.profiles
  for each row execute function private.guard_profile_columns();

-- =====================================================================
-- 8. ROW LEVEL SECURITY (RLS) POLICIES — ALL TABLES
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.app_settings enable row level security;
alter table public.categories enable row level security;
alter table public.expenses enable row level security;
alter table public.rina_entries enable row level security;
alter table public.daily_stories enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_rooms enable row level security;
alter table public.audit_log enable row level security;

-- Explicit API grants
grant select, insert, update, delete on public.profiles, public.app_settings, public.categories,
  public.expenses, public.rina_entries, public.daily_stories, public.chat_messages, public.chat_rooms, public.audit_log
  to authenticated;

-- PROFILES
drop policy if exists "profiles_select_self_or_approved" on public.profiles;
create policy "profiles_select_self_or_approved" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.is_approved()));

drop policy if exists "profiles_update_self_or_koshanayak" on public.profiles;
create policy "profiles_update_self_or_koshanayak" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or (select private.is_koshanayak()))
  with check (id = (select auth.uid()) or (select private.is_koshanayak()));

-- APP SETTINGS (Clients can ONLY read non-secret public settings!)
drop policy if exists "settings_select_public_keys" on public.app_settings;
create policy "settings_select_public_keys" on public.app_settings
  for select to authenticated
  using (
    (select private.is_approved())
    and key in ('active_year', 'app_name', 'default_currency', 'available_years')
  );

drop policy if exists "settings_koshanayak_write" on public.app_settings;
create policy "settings_koshanayak_write" on public.app_settings
  for insert to authenticated
  with check ((select private.is_koshanayak()));

drop policy if exists "settings_koshanayak_update" on public.app_settings;
create policy "settings_koshanayak_update" on public.app_settings
  for update to authenticated
  using ((select private.is_koshanayak()))
  with check ((select private.is_koshanayak()));

-- CATEGORIES
drop policy if exists "categories_select_approved" on public.categories;
create policy "categories_select_approved" on public.categories
  for select to authenticated
  using ((select private.is_approved()));

drop policy if exists "categories_insert_koshanayak" on public.categories;
create policy "categories_insert_koshanayak" on public.categories
  for insert to authenticated
  with check ((select private.is_koshanayak()));

drop policy if exists "categories_update_koshanayak" on public.categories;
create policy "categories_update_koshanayak" on public.categories
  for update to authenticated
  using ((select private.is_koshanayak()))
  with check ((select private.is_koshanayak()));

drop policy if exists "categories_delete_koshanayak" on public.categories;
create policy "categories_delete_koshanayak" on public.categories
  for delete to authenticated
  using ((select private.is_koshanayak()));

-- EXPENSES
drop policy if exists "expenses_select_approved" on public.expenses;
create policy "expenses_select_approved" on public.expenses
  for select to authenticated
  using ((select private.is_approved()));

drop policy if exists "expenses_insert_sadasya" on public.expenses;
create policy "expenses_insert_sadasya" on public.expenses
  for insert to authenticated
  with check (
    (select private.is_approved())
    and paid_by = (select auth.uid())
    and status = 'pending'
  );

drop policy if exists "expenses_update_reviewer" on public.expenses;
create policy "expenses_update_reviewer" on public.expenses
  for update to authenticated
  using ((select private.is_koshpal_or_above()))
  with check ((select private.is_koshpal_or_above()));

-- EXCLUSIVE BILL DELETION: ONLY Koshanayak (Level 3)
drop policy if exists "expenses_delete_koshanayak_only" on public.expenses;
create policy "expenses_delete_koshanayak_only" on public.expenses
  for delete to authenticated
  using ((select private.is_koshanayak()));

-- RINA (ऋण) ENTRIES
drop policy if exists "rina_select_approved" on public.rina_entries;
create policy "rina_select_approved" on public.rina_entries
  for select to authenticated
  using ((select private.is_approved()));

drop policy if exists "rina_insert_approved" on public.rina_entries;
create policy "rina_insert_approved" on public.rina_entries
  for insert to authenticated
  with check ((select private.is_approved()));

drop policy if exists "rina_update_approved" on public.rina_entries;
create policy "rina_update_approved" on public.rina_entries
  for update to authenticated
  using ((select private.is_approved()))
  with check ((select private.is_approved()));

drop policy if exists "rina_delete_koshanayak" on public.rina_entries;
create policy "rina_delete_koshanayak" on public.rina_entries
  for delete to authenticated
  using ((select private.is_koshanayak()));

-- DAILY STORIES
drop policy if exists "stories_select_approved" on public.daily_stories;
create policy "stories_select_approved" on public.daily_stories
  for select to authenticated
  using ((select private.is_approved()));

drop policy if exists "stories_insert_approved" on public.daily_stories;
create policy "stories_insert_approved" on public.daily_stories
  for insert to authenticated
  with check ((select private.is_approved()) and user_id = (select auth.uid()));

drop policy if exists "stories_delete_self_or_koshanayak" on public.daily_stories;
create policy "stories_delete_self_or_koshanayak" on public.daily_stories
  for delete to authenticated
  using (user_id = (select auth.uid()) or (select private.is_koshanayak()));

-- CHAT MESSAGES
drop policy if exists "chat_select_approved" on public.chat_messages;
create policy "chat_select_approved" on public.chat_messages
  for select to authenticated
  using ((select private.is_approved()));

drop policy if exists "chat_insert_approved" on public.chat_messages;
create policy "chat_insert_approved" on public.chat_messages
  for insert to authenticated
  with check ((select private.is_approved()) and sender_id = (select auth.uid()));

drop policy if exists "chat_delete_koshanayak" on public.chat_messages;
create policy "chat_delete_koshanayak" on public.chat_messages
  for delete to authenticated
  using ((select private.is_koshanayak()));

-- CHAT ROOMS (Personal Chat + user-created Chats/Groups)
drop policy if exists "chat_rooms_select_approved" on public.chat_rooms;
create policy "chat_rooms_select_approved" on public.chat_rooms
  for select to authenticated
  using ((select private.is_approved()));

drop policy if exists "chat_rooms_insert_approved" on public.chat_rooms;
create policy "chat_rooms_insert_approved" on public.chat_rooms
  for insert to authenticated
  with check ((select private.is_approved()));

drop policy if exists "chat_rooms_update_approved" on public.chat_rooms;
create policy "chat_rooms_update_approved" on public.chat_rooms
  for update to authenticated
  using ((select private.is_approved()))
  with check ((select private.is_approved()));

drop policy if exists "chat_rooms_delete_koshanayak" on public.chat_rooms;
create policy "chat_rooms_delete_koshanayak" on public.chat_rooms
  for delete to authenticated
  using ((select private.is_koshanayak()));

-- AUDIT LOG
drop policy if exists "audit_select_koshanayak" on public.audit_log;
create policy "audit_select_koshanayak" on public.audit_log
  for select to authenticated
  using ((select private.is_koshanayak()));

drop policy if exists "audit_insert_approved" on public.audit_log;
create policy "audit_insert_approved" on public.audit_log
  for insert to authenticated
  with check ((select private.is_approved()) and actor_id = (select auth.uid()));

-- =====================================================================
-- 9. STORAGE BUCKET: public 'receipts' + storage.objects RLS
--    (Upsert requires SELECT + INSERT + UPDATE)
-- =====================================================================
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', true)
on conflict (id) do update set public = true;

drop policy if exists "receipts_public_read" on storage.objects;
create policy "receipts_public_read" on storage.objects
  for select
  using (bucket_id = 'receipts');

drop policy if exists "receipts_approved_upload" on storage.objects;
create policy "receipts_approved_upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'receipts' and (select private.is_approved()));

drop policy if exists "receipts_approved_update" on storage.objects;
create policy "receipts_approved_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'receipts' and (select private.is_approved()))
  with check (bucket_id = 'receipts' and (select private.is_approved()));

drop policy if exists "receipts_koshanayak_delete" on storage.objects;
create policy "receipts_koshanayak_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'receipts' and (select private.is_koshanayak()));

-- =====================================================================
-- 10. REALTIME PUBLICATION
-- =====================================================================
do $$
begin
  alter publication supabase_realtime add table public.expenses;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.chat_messages;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.daily_stories;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.rina_entries;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.categories;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.app_settings;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.profiles;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.chat_rooms;
exception when duplicate_object then null; end $$;

-- Safe column upgrades if an older schema.sql was already executed
alter table public.expenses add column if not exists chat_room_id text not null default 'personal';
alter table public.expenses add column if not exists vault_folder text not null default '';
alter table public.expenses add column if not exists comments jsonb not null default '[]'::jsonb;
create index if not exists idx_expenses_chat_room_id on public.expenses (chat_room_id);

-- =====================================================================
-- 11. DEFAULT SEED ROWS (app_settings + default categories)
--     IMPORTANT: Change the default PINs below immediately after running!
-- =====================================================================
insert into public.app_settings (key, value) values
  ('app_name', 'Kurrency'),
  ('default_currency', 'INR'),
  ('active_year', '2026'),
  ('available_years', '["2026","2027"]'),
  -- Placeholder bcrypt hashes for '2222' (Koshpal) & '3333' (Koshanayak) — CHANGE IMMEDIATELY!
  ('koshpal_pin_hash', extensions.crypt('2222', extensions.gen_salt('bf'))),
  ('koshanayak_pin_hash', extensions.crypt('3333', extensions.gen_salt('bf')))
on conflict (key) do nothing;

insert into public.categories (name, icon, color, sort_order) values
  ('Groceries', '🧺', '#2ED573', 1),
  ('Food & Dining', '🍽️', '#F23C57', 2),
  ('Utilities & Bills', '⚡', '#0FADFF', 3),
  ('Transport & Fuel', '🛵', '#9B51E0', 4),
  ('Health & Medical', '🏥', '#0FADFF', 5),
  ('Education & Books', '📚', '#9B51E0', 6),
  ('Home & Essentials', '🏠', '#2ED573', 7),
  ('Rina (ऋण) Settlement', '🤝', '#FFFC00', 8),
  ('Other', '🧾', '#656E78', 9)
on conflict (name) do nothing;

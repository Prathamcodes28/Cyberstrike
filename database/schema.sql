-- EcoTrace RBAC & E-Waste Lifecycle Schema (Supabase PostgreSQL)
-- Roles: 'seller' | 'admin' | 'buyer'
-- Applied to Supabase project: E-waste manager (kxqsoeyyvpcgaselqbln)

create extension if not exists "pgcrypto";

-- Non-exposed schema for internal RLS security-definer helpers and auth triggers
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

-- 1. User profiles linked 1:1 with auth.users
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  organization text not null,
  city text not null default 'Mumbai, MH',
  role text not null check (role in ('seller', 'admin', 'buyer')),
  is_authorised boolean not null default false,
  license_number text,
  created_at timestamptz not null default now()
);

-- 2. Reference CPCB/MPCB benchmark rates
create table if not exists public.price_benchmarks (
  id text primary key,
  category text not null unique,
  unit text not null check (unit in ('per_kg', 'per_unit')),
  rate_per_unit numeric(10, 2) not null check (rate_per_unit > 0),
  source_name text not null,
  last_updated_at timestamptz not null default now()
);

-- 3. Aggregated 20+ unit collection lots for buyer marketplace
create table if not exists public.collection_lots (
  id text primary key,
  lot_code text not null unique,
  title text not null,
  collector_name text not null,
  collector_location text not null,
  primary_category text not null,
  total_units integer not null default 0 check (total_units >= 0),
  total_estimated_weight_kg numeric(10, 2) not null default 0,
  total_actual_weight_kg numeric(10, 2),
  condition_grade text not null default 'GRADE_A' check (condition_grade in ('GRADE_A', 'GRADE_B', 'GRADE_C')),
  indicative_price numeric(12, 2) not null default 0,
  confirmed_price numeric(12, 2),
  company_cost_inr numeric(12, 2) not null default 0,
  buyer_lot_price numeric(12, 2) not null default 0,
  verified_quantity numeric(10, 2),
  verified_grade text check (verified_grade in ('GRADE_A', 'GRADE_B', 'GRADE_C')),
  deduction_reason text check (deduction_reason in ('WEIGHT_DISCREPANCY', 'MISSING_COMPONENTS', 'HAZARDOUS_DAMAGE', 'NONE')),
  deduction_proof_url text,
  offer_status text not null default 'INDICATIVE_ONLY' check (offer_status in ('INDICATIVE_ONLY', 'CONFIRMED_PENDING_APPROVAL', 'CONFIRMED_ACCEPTED')),
  status text not null default 'OPEN' check (status in ('OPEN', 'OFFER_ACCEPTED', 'HANDOVER_PENDING', 'HANDED_OVER', 'RECYCLED')),
  buyer_id uuid references public.profiles(id),
  handover_otp text,
  otp_expires_at timestamptz,
  created_at timestamptz not null default now(),
  handover_completed_at timestamptz,
  constraint lot_min_20_units_for_marketplace check (status = 'OPEN' or total_units >= 20)
);

-- 4. Individual e-waste device / batch records
create table if not exists public.ewaste_items (
  id text primary key,
  tracking_code text not null unique,
  seller_id uuid references public.profiles(id) default auth.uid(),
  seller_name text not null,
  name text not null,
  brand_model text not null,
  category text not null,
  unit_count integer not null default 1 check (unit_count >= 1),
  estimated_weight_kg numeric(10, 2) not null check (estimated_weight_kg > 0),
  actual_weight_kg numeric(10, 2),
  specifications text not null,
  photo_url text not null,
  hazard_flags text[] not null default '{}',
  condition_grade text not null default 'GRADE_A' check (condition_grade in ('GRADE_A', 'GRADE_B', 'GRADE_C')),
  indicative_price numeric(12, 2) not null,
  confirmed_price numeric(12, 2),
  company_cost_inr numeric(12, 2) not null default 0,
  buyer_price_inr numeric(12, 2) not null default 0,
  recyclability_score integer,
  gemini_summary text,
  verified_quantity numeric(10, 2),
  deduction_reason text check (deduction_reason in ('WEIGHT_DISCREPANCY', 'MISSING_COMPONENTS', 'HAZARDOUS_DAMAGE', 'NONE')),
  deduction_proof_url text,
  offer_status text not null default 'INDICATIVE_ONLY',
  pickup_sla_days text not null default '2-3 business days',
  drop_sla_days text not null default '2-3 business days',
  status text not null default 'REGISTERED',
  location text not null,
  lot_id text references public.collection_lots(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 5. Official CPCB/MPCB Form-6 handover certificates
create table if not exists public.handover_certificates (
  certificate_id text primary key,
  lot_code text not null,
  issued_at timestamptz not null default now(),
  issued_by uuid references public.profiles(id) default auth.uid(),
  collector_name text not null,
  collector_location text not null,
  recycler_name text not null,
  recycler_license text not null,
  issuing_authority text not null,
  estimated_weight_kg numeric(10, 2) not null,
  actual_weight_kg numeric(10, 2) not null,
  variance_kg numeric(10, 2) not null,
  variance_pct numeric(6, 2) not null,
  indicative_price_inr numeric(12, 2),
  confirmed_price_inr numeric(12, 2),
  company_cost_inr numeric(12, 2),
  buyer_invoice_inr numeric(12, 2),
  devices_count integer not null,
  total_units integer,
  deduction_reason text check (deduction_reason in ('WEIGHT_DISCREPANCY', 'MISSING_COMPONENTS', 'HAZARDOUS_DAMAGE', 'NONE')),
  tracking_codes text[] not null default '{}',
  otp_verified boolean not null default true
);

-- Indexes for RLS predicates and foreign keys
create index if not exists profiles_role_auth_idx on public.profiles (role, is_authorised);
create index if not exists collection_lots_buyer_id_idx on public.collection_lots (buyer_id);
create index if not exists collection_lots_status_idx on public.collection_lots (status);
create index if not exists ewaste_items_seller_id_idx on public.ewaste_items (seller_id);
create index if not exists ewaste_items_lot_id_idx on public.ewaste_items (lot_id);
create index if not exists ewaste_items_status_idx on public.ewaste_items (status);
create index if not exists handover_certificates_lot_code_idx on public.handover_certificates (lot_code);
create index if not exists handover_certificates_issued_by_idx on public.handover_certificates (issued_by);

-- Helper functions in private schema (never exposed via PostgREST)
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

create or replace function private.is_authorised_buyer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'buyer'
      and is_authorised = true
  );
$$;

create or replace function private.can_update_own_profile(
  target_id uuid,
  new_role text,
  new_is_authorised boolean
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = target_id
      and id = (select auth.uid())
      and role = new_role
      and is_authorised = new_is_authorised
  );
$$;

revoke all on function private.is_admin() from public, anon, authenticated;
revoke all on function private.is_authorised_buyer() from public, anon, authenticated;
revoke all on function private.can_update_own_profile(uuid, text, boolean) from public, anon, authenticated;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_authorised_buyer() to authenticated;
grant execute on function private.can_update_own_profile(uuid, text, boolean) to authenticated;

-- Auto-provision profile row when a new auth user signs up
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  requested_role text := meta->>'role';
  safe_role text;
begin
  safe_role := case
    when requested_role in ('seller', 'buyer') then requested_role
    else 'seller'
  end;

  insert into public.profiles (
    id,
    full_name,
    email,
    organization,
    city,
    role,
    is_authorised,
    license_number
  )
  values (
    new.id,
    coalesce(nullif(trim(meta->>'full_name'), ''), split_part(coalesce(new.email, 'user@ecotrace.in'), '@', 1)),
    coalesce(new.email, new.id::text || '@users.local'),
    coalesce(nullif(trim(meta->>'organization'), ''), 'EcoTrace Partner'),
    coalesce(nullif(trim(meta->>'city'), ''), 'Mumbai, MH'),
    safe_role,
    false,
    nullif(trim(meta->>'license_number'), '')
  )
  on conflict (id) do update set
    full_name = excluded.full_name,
    email = excluded.email,
    organization = excluded.organization,
    city = excluded.city,
    license_number = coalesce(excluded.license_number, public.profiles.license_number);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Explicit least-privilege table grants for Data API roles
revoke all on table public.profiles from anon;
revoke all on table public.collection_lots from anon;
revoke all on table public.ewaste_items from anon;
revoke all on table public.handover_certificates from anon;
revoke all on table public.price_benchmarks from anon;

grant select on table public.price_benchmarks to anon, authenticated;
grant insert, update, delete on table public.price_benchmarks to authenticated;
grant all on table public.price_benchmarks to service_role;

grant select, insert, update, delete on table public.profiles to authenticated, service_role;
grant select, insert, update, delete on table public.collection_lots to authenticated, service_role;
grant select, insert, update, delete on table public.ewaste_items to authenticated, service_role;
grant select, insert, update, delete on table public.handover_certificates to authenticated, service_role;

-- Enable Row Level Security on every exposed table
alter table public.profiles enable row level security;
alter table public.price_benchmarks enable row level security;
alter table public.collection_lots enable row level security;
alter table public.ewaste_items enable row level security;
alter table public.handover_certificates enable row level security;

-- profiles RLS policies
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id or (select private.is_admin()));

create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (
    (select auth.uid()) = id
    and role in ('seller', 'buyer')
    and is_authorised = false
  );

create policy "profiles_update_own_or_admin"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id or (select private.is_admin()))
  with check (
    (select private.is_admin())
    or private.can_update_own_profile(id, role, is_authorised)
  );

create policy "profiles_delete_admin"
  on public.profiles for delete
  to authenticated
  using ((select private.is_admin()));

-- price_benchmarks RLS policies
create policy "benchmarks_select_public"
  on public.price_benchmarks for select
  to anon, authenticated
  using (true);

create policy "benchmarks_insert_admin"
  on public.price_benchmarks for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "benchmarks_update_admin"
  on public.price_benchmarks for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "benchmarks_delete_admin"
  on public.price_benchmarks for delete
  to authenticated
  using ((select private.is_admin()));

-- collection_lots RLS policies
create policy "lots_select_marketplace_or_admin"
  on public.collection_lots for select
  to authenticated
  using (total_units >= 20 or (select private.is_admin()));

create policy "lots_insert_admin"
  on public.collection_lots for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "lots_update_admin_or_authorised_buyer"
  on public.collection_lots for update
  to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.is_authorised_buyer())
      and total_units >= 20
      and (buyer_id is null or buyer_id = (select auth.uid()))
    )
  )
  with check (
    (select private.is_admin())
    or (
      (select private.is_authorised_buyer())
      and total_units >= 20
      and (buyer_id is null or buyer_id = (select auth.uid()))
    )
  );

create policy "lots_delete_admin"
  on public.collection_lots for delete
  to authenticated
  using ((select private.is_admin()));

-- ewaste_items RLS policies
create policy "items_select_owner_admin_or_lot_buyer"
  on public.ewaste_items for select
  to authenticated
  using (
    seller_id = (select auth.uid())
    or (select private.is_admin())
    or ((select private.is_authorised_buyer()) and lot_id is not null)
  );

create policy "items_insert_owner_or_admin"
  on public.ewaste_items for insert
  to authenticated
  with check (
    seller_id = (select auth.uid())
    or (select private.is_admin())
  );

create policy "items_update_owner_or_admin"
  on public.ewaste_items for update
  to authenticated
  using (seller_id = (select auth.uid()) or (select private.is_admin()))
  with check (seller_id = (select auth.uid()) or (select private.is_admin()));

create policy "items_delete_owner_draft_or_admin"
  on public.ewaste_items for delete
  to authenticated
  using (
    (select private.is_admin())
    or (seller_id = (select auth.uid()) and status = 'REGISTERED')
  );

-- handover_certificates RLS policies
create policy "certs_select_parties_admin_or_buyer"
  on public.handover_certificates for select
  to authenticated
  using (
    issued_by = (select auth.uid())
    or (select private.is_admin())
    or (select private.is_authorised_buyer())
    or exists (
      select 1
      from public.ewaste_items ei
      where ei.tracking_code = any(handover_certificates.tracking_codes)
        and ei.seller_id = (select auth.uid())
    )
  );

create policy "certs_insert_admin_or_authorised_buyer"
  on public.handover_certificates for insert
  to authenticated
  with check (
    (select private.is_admin())
    or (
      (select private.is_authorised_buyer())
      and (issued_by is null or issued_by = (select auth.uid()))
    )
  );

create policy "certs_update_admin"
  on public.handover_certificates for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "certs_delete_admin"
  on public.handover_certificates for delete
  to authenticated
  using ((select private.is_admin()));

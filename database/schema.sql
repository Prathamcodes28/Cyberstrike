-- EcoTrace RBAC & E-Waste Lifecycle Schema (Supabase PostgreSQL)
-- Roles: 'seller' | 'admin' | 'buyer'

create extension if not exists "pgcrypto";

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

create table if not exists public.price_benchmarks (
  id text primary key,
  category text not null unique,
  unit text not null check (unit in ('per_kg', 'per_unit')),
  rate_per_unit numeric(10, 2) not null check (rate_per_unit > 0),
  source_name text not null,
  last_updated_at timestamptz not null default now()
);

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

create table if not exists public.ewaste_items (
  id text primary key,
  tracking_code text not null unique,
  seller_id uuid references public.profiles(id),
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
  lot_id text references public.collection_lots(id),
  created_at timestamptz not null default now()
);

create table if not exists public.handover_certificates (
  certificate_id text primary key,
  lot_code text not null,
  issued_at timestamptz not null default now(),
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
  tracking_codes text[] not null default '{}',
  otp_verified boolean not null default true
);

alter table public.profiles enable row level security;
alter table public.price_benchmarks enable row level security;
alter table public.ewaste_items enable row level security;
alter table public.collection_lots enable row level security;
alter table public.handover_certificates enable row level security;

-- Read access for authenticated users
create policy "benchmarks_read_all" on public.price_benchmarks for select using (true);
create policy "profiles_read_own_or_admin" on public.profiles for select using (auth.uid() = id or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
create policy "items_seller_admin_buyer" on public.ewaste_items for select using (true);
create policy "lots_read_min_20_or_admin" on public.collection_lots for select using (total_units >= 20 or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
create policy "certs_read_all" on public.handover_certificates for select using (true);

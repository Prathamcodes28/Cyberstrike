-- ============================================================================
-- PS 03 — Intelligent E-Waste Lifecycle & Recycling Management Platform
-- Migration: 001_init.sql
-- Architecture: 100% Supabase Backend + Database (Auth Hooks, RLS, RPCs, Storage)
-- ============================================================================

-- 1. Extensions
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Locked Postgres Enums (1:1 TypeScript & SQL Contract)
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM (
    'generator',
    'collector',
    'recycler',
    'admin'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.device_category AS ENUM (
    'IT_TELECOM',
    'CONSUMER_APPLIANCES',
    'SMALL_EQUIPMENT',
    'LARGE_EQUIPMENT',
    'LIGHTING',
    'MEDICAL_LAB'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.device_status AS ENUM (
    'REGISTERED',
    'PICKUP_REQUESTED',
    'IN_COLLECTION_LOT',
    'PICKED_UP',
    'HANDED_OVER_TO_RECYCLER',
    'RECYCLED_CERTIFIED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.verification_status AS ENUM (
    'UNVERIFIED',
    'PENDING_REVIEW',
    'AUTHORISED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.offer_status AS ENUM (
    'PENDING',
    'ACCEPTED',
    'REJECTED',
    'EXPIRED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3. Core Tables
CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL
);

CREATE TABLE IF NOT EXISTS public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  phone text,
  city text,
  address text
);

CREATE TABLE IF NOT EXISTS public.recycler_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  facility_name text NOT NULL,
  city text NOT NULL,
  supported_categories public.device_category[] NOT NULL DEFAULT '{}',
  verification_status public.verification_status NOT NULL DEFAULT 'UNVERIFIED',
  license_number text,
  issuing_authority text,
  license_valid_until date
);

CREATE TABLE IF NOT EXISTS public.collection_lots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lot_code text NOT NULL UNIQUE DEFAULT ('LOT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  collector_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assigned_recycler_id uuid NULL REFERENCES public.recycler_profiles(id) ON DELETE SET NULL,
  total_estimated_weight_kg numeric NOT NULL DEFAULT 0 CHECK (total_estimated_weight_kg >= 0),
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_TRANSIT', 'DELIVERED')),
  handover_otp_hash text,
  otp_expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tracking_code text NOT NULL UNIQUE DEFAULT ('EW-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  category public.device_category NOT NULL,
  estimated_weight_kg numeric NOT NULL CHECK (estimated_weight_kg > 0),
  actual_weight_kg numeric CHECK (actual_weight_kg IS NULL OR actual_weight_kg > 0),
  photo_url text,
  ai_hazard_flags jsonb NOT NULL DEFAULT '[]'::jsonb,
  status public.device_status NOT NULL DEFAULT 'REGISTERED',
  lot_id uuid NULL REFERENCES public.collection_lots(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.indicative_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category public.device_category NOT NULL,
  price_per_unit numeric NOT NULL CHECK (price_per_unit >= 0),
  unit text NOT NULL DEFAULT 'INR/kg',
  source text NOT NULL,
  effective_date date NOT NULL
);

CREATE TABLE IF NOT EXISTS public.confirmed_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lot_id uuid NOT NULL REFERENCES public.collection_lots(id) ON DELETE CASCADE,
  recycler_id uuid NOT NULL REFERENCES public.recycler_profiles(id) ON DELETE CASCADE,
  offered_amount_inr numeric NOT NULL CHECK (offered_amount_inr > 0),
  price_per_kg_inr numeric NOT NULL CHECK (price_per_kg_inr > 0),
  status public.offer_status NOT NULL DEFAULT 'PENDING',
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lifecycle_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES public.devices(id) ON DELETE CASCADE,
  lot_id uuid NULL REFERENCES public.collection_lots(id) ON DELETE SET NULL,
  actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_role public.app_role NOT NULL,
  event_type text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for common query paths
CREATE INDEX IF NOT EXISTS idx_devices_owner_id ON public.devices(owner_id);
CREATE INDEX IF NOT EXISTS idx_devices_status ON public.devices(status);
CREATE INDEX IF NOT EXISTS idx_devices_lot_id ON public.devices(lot_id);
CREATE INDEX IF NOT EXISTS idx_collection_lots_collector_id ON public.collection_lots(collector_id);
CREATE INDEX IF NOT EXISTS idx_collection_lots_assigned_recycler_id ON public.collection_lots(assigned_recycler_id);
CREATE INDEX IF NOT EXISTS idx_collection_lots_status ON public.collection_lots(status);
CREATE INDEX IF NOT EXISTS idx_confirmed_offers_lot_id ON public.confirmed_offers(lot_id);
CREATE INDEX IF NOT EXISTS idx_confirmed_offers_recycler_id ON public.confirmed_offers(recycler_id);
CREATE INDEX IF NOT EXISTS idx_lifecycle_events_device_id ON public.lifecycle_events(device_id, created_at);
CREATE INDEX IF NOT EXISTS idx_lifecycle_events_lot_id ON public.lifecycle_events(lot_id);
CREATE INDEX IF NOT EXISTS idx_indicative_rates_category ON public.indicative_rates(category, effective_date DESC);

-- 4. Auth User Provisioning Trigger
-- Inserts profile + role from signup metadata; defaults to 'generator' and blocks self-assigned 'admin'.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_requested_role text;
  v_role public.app_role;
BEGIN
  v_requested_role := lower(coalesce(NEW.raw_user_meta_data->>'role', 'generator'));
  v_role := CASE
    WHEN v_requested_role IN ('generator', 'collector', 'recycler')
      THEN v_requested_role::public.app_role
    ELSE 'generator'::public.app_role
  END;

  INSERT INTO public.profiles (user_id, full_name, phone, city, address)
  VALUES (
    NEW.id,
    NULLIF(trim(coalesce(NEW.raw_user_meta_data->>'full_name', '')), ''),
    NULLIF(trim(coalesce(NEW.raw_user_meta_data->>'phone', '')), ''),
    NULLIF(trim(coalesce(NEW.raw_user_meta_data->>'city', '')), ''),
    NULLIF(trim(coalesce(NEW.raw_user_meta_data->>'address', '')), '')
  )
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, v_role)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 5. Custom Access Token Hook (Injects `user_role` into JWT claims)
CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  claims jsonb;
  v_user_role public.app_role;
BEGIN
  SELECT role INTO v_user_role
  FROM public.user_roles
  WHERE user_id = (event->>'user_id')::uuid;

  claims := coalesce(event->'claims', '{}'::jsonb);

  IF v_user_role IS NOT NULL THEN
    claims := jsonb_set(claims, '{user_role}', to_jsonb(v_user_role::text));
  ELSE
    claims := jsonb_set(claims, '{user_role}', '"generator"'::jsonb);
  END IF;

  RETURN jsonb_set(event, '{claims}', claims);
END;
$$;

GRANT USAGE ON SCHEMA public TO supabase_auth_admin;
GRANT EXECUTE ON FUNCTION public.custom_access_token_hook(jsonb) TO supabase_auth_admin;
REVOKE EXECUTE ON FUNCTION public.custom_access_token_hook(jsonb) FROM authenticated, anon, public;
GRANT SELECT ON TABLE public.user_roles TO supabase_auth_admin;

-- 6. Guard Trigger: Only admin can change recycler_profiles.verification_status
CREATE OR REPLACE FUNCTION public.protect_recycler_verification_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.verification_status IS DISTINCT FROM OLD.verification_status THEN
    IF current_user NOT IN ('postgres', 'supabase_admin', 'service_role')
       AND coalesce(auth.jwt() ->> 'user_role', '') <> 'admin' THEN
      RAISE EXCEPTION 'Only admin can modify recycler verification_status'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_recycler_verification_status ON public.recycler_profiles;
CREATE TRIGGER trg_protect_recycler_verification_status
  BEFORE UPDATE ON public.recycler_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_recycler_verification_status();

-- 7. Row Level Security (RLS)
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recycler_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.indicative_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.confirmed_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lifecycle_events ENABLE ROW LEVEL SECURITY;

-- 7a. user_roles policies
CREATE POLICY "Auth admin can read user roles"
  ON public.user_roles
  FOR SELECT
  TO supabase_auth_admin
  USING (true);

CREATE POLICY "Users read own role and admin reads all"
  ON public.user_roles
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR (auth.jwt() ->> 'user_role') = 'admin'
  );

CREATE POLICY "Admin manages user roles"
  ON public.user_roles
  FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'user_role') = 'admin')
  WITH CHECK ((auth.jwt() ->> 'user_role') = 'admin');

-- 7b. profiles policies
CREATE POLICY "Users read own profile or operational roles read profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR (auth.jwt() ->> 'user_role') IN ('collector', 'recycler', 'admin')
  );

CREATE POLICY "Users insert own profile"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users update own profile or admin"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    user_id = auth.uid()
    OR (auth.jwt() ->> 'user_role') = 'admin'
  )
  WITH CHECK (
    user_id = auth.uid()
    OR (auth.jwt() ->> 'user_role') = 'admin'
  );

-- 7c. recycler_profiles policies
CREATE POLICY "Anyone can view recycler directory"
  ON public.recycler_profiles
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Recyclers create unverified profile or admin creates any"
  ON public.recycler_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (
      (auth.jwt() ->> 'user_role') = 'recycler'
      AND user_id = auth.uid()
      AND verification_status IN ('UNVERIFIED', 'PENDING_REVIEW')
    )
    OR (auth.jwt() ->> 'user_role') = 'admin'
  );

CREATE POLICY "Recyclers update own profile details without elevating status"
  ON public.recycler_profiles
  FOR UPDATE
  TO authenticated
  USING (
    (auth.jwt() ->> 'user_role') = 'recycler'
    AND user_id = auth.uid()
  )
  WITH CHECK (
    (auth.jwt() ->> 'user_role') = 'recycler'
    AND user_id = auth.uid()
    AND verification_status <> 'AUTHORISED'
  );

CREATE POLICY "Admin updates any recycler profile including verification status"
  ON public.recycler_profiles
  FOR UPDATE
  TO authenticated
  USING ((auth.jwt() ->> 'user_role') = 'admin')
  WITH CHECK ((auth.jwt() ->> 'user_role') = 'admin');

CREATE POLICY "Admin deletes recycler profile"
  ON public.recycler_profiles
  FOR DELETE
  TO authenticated
  USING ((auth.jwt() ->> 'user_role') = 'admin');

-- 7d. collection_lots policies (mutations happen via SECURITY DEFINER RPCs or admin)
CREATE POLICY "Role-scoped read access on collection_lots"
  ON public.collection_lots
  FOR SELECT
  TO authenticated
  USING (
    collector_id = auth.uid()
    OR (auth.jwt() ->> 'user_role') = 'admin'
    OR (
      (auth.jwt() ->> 'user_role') = 'recycler'
      AND (
        status = 'OPEN'
        OR EXISTS (
          SELECT 1
          FROM public.recycler_profiles rp
          WHERE rp.id = collection_lots.assigned_recycler_id
            AND rp.user_id = auth.uid()
        )
      )
    )
    OR EXISTS (
      SELECT 1
      FROM public.devices d
      WHERE d.lot_id = collection_lots.id
        AND d.owner_id = auth.uid()
    )
  );

CREATE POLICY "Admin manages collection lots"
  ON public.collection_lots
  FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'user_role') = 'admin')
  WITH CHECK ((auth.jwt() ->> 'user_role') = 'admin');

-- 7e. devices policies
CREATE POLICY "Role-scoped read access on devices"
  ON public.devices
  FOR SELECT
  TO authenticated
  USING (
    owner_id = auth.uid()
    OR (auth.jwt() ->> 'user_role') IN ('collector', 'admin')
    OR (
      (auth.jwt() ->> 'user_role') = 'recycler'
      AND lot_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.collection_lots cl
        LEFT JOIN public.recycler_profiles rp ON rp.id = cl.assigned_recycler_id
        WHERE cl.id = devices.lot_id
          AND (cl.status = 'OPEN' OR rp.user_id = auth.uid())
      )
    )
  );

CREATE POLICY "Generators register own devices"
  ON public.devices
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (
      (auth.jwt() ->> 'user_role') = 'generator'
      AND owner_id = auth.uid()
      AND status IN ('REGISTERED', 'PICKUP_REQUESTED')
      AND lot_id IS NULL
    )
    OR (auth.jwt() ->> 'user_role') = 'admin'
  );

CREATE POLICY "Generators update own pre-lot devices"
  ON public.devices
  FOR UPDATE
  TO authenticated
  USING (
    (auth.jwt() ->> 'user_role') = 'generator'
    AND owner_id = auth.uid()
    AND status IN ('REGISTERED', 'PICKUP_REQUESTED')
    AND lot_id IS NULL
  )
  WITH CHECK (
    (auth.jwt() ->> 'user_role') = 'generator'
    AND owner_id = auth.uid()
    AND status IN ('REGISTERED', 'PICKUP_REQUESTED')
    AND lot_id IS NULL
  );

CREATE POLICY "Authorised recyclers certify delivered devices"
  ON public.devices
  FOR UPDATE
  TO authenticated
  USING (
    (auth.jwt() ->> 'user_role') = 'recycler'
    AND status = 'HANDED_OVER_TO_RECYCLER'
    AND EXISTS (
      SELECT 1
      FROM public.collection_lots cl
      JOIN public.recycler_profiles rp ON rp.id = cl.assigned_recycler_id
      WHERE cl.id = devices.lot_id
        AND cl.status = 'DELIVERED'
        AND rp.user_id = auth.uid()
        AND rp.verification_status = 'AUTHORISED'
    )
  )
  WITH CHECK (
    (auth.jwt() ->> 'user_role') = 'recycler'
    AND status = 'RECYCLED_CERTIFIED'
  );

CREATE POLICY "Admin updates or deletes devices"
  ON public.devices
  FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'user_role') = 'admin')
  WITH CHECK ((auth.jwt() ->> 'user_role') = 'admin');

CREATE POLICY "Generators delete own unregistered-pickup devices"
  ON public.devices
  FOR DELETE
  TO authenticated
  USING (
    (auth.jwt() ->> 'user_role') = 'generator'
    AND owner_id = auth.uid()
    AND status = 'REGISTERED'
    AND lot_id IS NULL
  );

-- 7f. indicative_rates policies (read-only market benchmarks; admin writes)
CREATE POLICY "Anyone can read indicative rates"
  ON public.indicative_rates
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Admin manages indicative rates"
  ON public.indicative_rates
  FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'user_role') = 'admin')
  WITH CHECK ((auth.jwt() ->> 'user_role') = 'admin');

-- 7g. confirmed_offers policies (strictly blocks UNVERIFIED / PENDING_REVIEW recyclers)
CREATE POLICY "Collectors, offering recyclers, and admins read confirmed offers"
  ON public.confirmed_offers
  FOR SELECT
  TO authenticated
  USING (
    (auth.jwt() ->> 'user_role') = 'admin'
    OR EXISTS (
      SELECT 1
      FROM public.recycler_profiles rp
      WHERE rp.id = confirmed_offers.recycler_id
        AND rp.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.collection_lots cl
      WHERE cl.id = confirmed_offers.lot_id
        AND cl.collector_id = auth.uid()
    )
  );

CREATE POLICY "Only AUTHORISED recyclers can create confirmed offers on OPEN lots"
  ON public.confirmed_offers
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (auth.jwt() ->> 'user_role') = 'recycler'
    AND status = 'PENDING'
    AND EXISTS (
      SELECT 1
      FROM public.recycler_profiles rp
      WHERE rp.id = confirmed_offers.recycler_id
        AND rp.user_id = auth.uid()
        AND rp.verification_status = 'AUTHORISED'
    )
    AND EXISTS (
      SELECT 1
      FROM public.collection_lots cl
      WHERE cl.id = confirmed_offers.lot_id
        AND cl.status = 'OPEN'
        AND cl.assigned_recycler_id IS NULL
    )
  );

CREATE POLICY "Authorised recyclers can update or withdraw own pending offers"
  ON public.confirmed_offers
  FOR UPDATE
  TO authenticated
  USING (
    (auth.jwt() ->> 'user_role') = 'recycler'
    AND status = 'PENDING'
    AND EXISTS (
      SELECT 1
      FROM public.recycler_profiles rp
      WHERE rp.id = confirmed_offers.recycler_id
        AND rp.user_id = auth.uid()
        AND rp.verification_status = 'AUTHORISED'
    )
  )
  WITH CHECK (
    (auth.jwt() ->> 'user_role') = 'recycler'
    AND status IN ('PENDING', 'EXPIRED')
  );

CREATE POLICY "Admin manages confirmed offers"
  ON public.confirmed_offers
  FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'user_role') = 'admin')
  WITH CHECK ((auth.jwt() ->> 'user_role') = 'admin');

-- 7h. lifecycle_events policies (append-only immutable audit log)
CREATE POLICY "Role-scoped read access on lifecycle events"
  ON public.lifecycle_events
  FOR SELECT
  TO authenticated
  USING (
    (auth.jwt() ->> 'user_role') IN ('collector', 'admin')
    OR EXISTS (
      SELECT 1
      FROM public.devices d
      WHERE d.id = lifecycle_events.device_id
        AND d.owner_id = auth.uid()
    )
    OR (
      (auth.jwt() ->> 'user_role') = 'recycler'
      AND EXISTS (
        SELECT 1
        FROM public.devices d
        JOIN public.collection_lots cl ON cl.id = d.lot_id
        LEFT JOIN public.recycler_profiles rp ON rp.id = cl.assigned_recycler_id
        WHERE d.id = lifecycle_events.device_id
          AND (cl.status = 'OPEN' OR rp.user_id = auth.uid())
      )
    )
  );

CREATE POLICY "Actors can append lifecycle events for their own actions"
  ON public.lifecycle_events
  FOR INSERT
  TO authenticated
  WITH CHECK (
    actor_id = auth.uid()
    AND actor_role = (auth.jwt() ->> 'user_role')::public.app_role
    AND (
      (auth.jwt() ->> 'user_role') = 'admin'
      OR (
        (auth.jwt() ->> 'user_role') = 'generator'
        AND EXISTS (
          SELECT 1
          FROM public.devices d
          WHERE d.id = lifecycle_events.device_id
            AND d.owner_id = auth.uid()
        )
      )
      OR (
        (auth.jwt() ->> 'user_role') = 'recycler'
        AND EXISTS (
          SELECT 1
          FROM public.devices d
          JOIN public.collection_lots cl ON cl.id = d.lot_id
          JOIN public.recycler_profiles rp ON rp.id = cl.assigned_recycler_id
          WHERE d.id = lifecycle_events.device_id
            AND rp.user_id = auth.uid()
            AND rp.verification_status = 'AUTHORISED'
        )
      )
    )
  );

-- 8. Transactional Postgres RPC Functions (SECURITY DEFINER)

-- 8a. create_collection_lot(p_device_ids uuid[]) -> jsonb (Role: collector)
CREATE OR REPLACE FUNCTION public.create_collection_lot(p_device_ids uuid[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid;
  v_role text;
  v_unique_ids uuid[];
  v_found_count int;
  v_invalid_count int;
  v_total_weight numeric;
  v_lot public.collection_lots%ROWTYPE;
BEGIN
  v_uid := auth.uid();
  v_role := auth.jwt() ->> 'user_role';

  IF v_uid IS NULL OR v_role <> 'collector' THEN
    RAISE EXCEPTION 'Only authenticated collectors can create collection lots'
      USING ERRCODE = '42501';
  END IF;

  SELECT array_agg(DISTINCT d_id)
  INTO v_unique_ids
  FROM unnest(p_device_ids) AS d_id
  WHERE d_id IS NOT NULL;

  IF v_unique_ids IS NULL OR array_length(v_unique_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'At least one device ID is required'
      USING ERRCODE = '22023';
  END IF;

  -- Lock candidate devices to prevent concurrent batching races
  PERFORM 1
  FROM public.devices
  WHERE id = ANY(v_unique_ids)
  FOR UPDATE;

  SELECT
    count(*),
    count(*) FILTER (WHERE status <> 'PICKUP_REQUESTED' OR lot_id IS NOT NULL),
    coalesce(sum(estimated_weight_kg), 0)
  INTO v_found_count, v_invalid_count, v_total_weight
  FROM public.devices
  WHERE id = ANY(v_unique_ids);

  IF v_found_count <> array_length(v_unique_ids, 1) THEN
    RAISE EXCEPTION 'One or more devices do not exist'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_invalid_count > 0 THEN
    RAISE EXCEPTION 'All devices must be in PICKUP_REQUESTED status and unassigned to any lot'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.collection_lots (collector_id, total_estimated_weight_kg, status)
  VALUES (v_uid, v_total_weight, 'OPEN')
  RETURNING * INTO v_lot;

  UPDATE public.devices
  SET status = 'IN_COLLECTION_LOT',
      lot_id = v_lot.id
  WHERE id = ANY(v_unique_ids);

  INSERT INTO public.lifecycle_events (device_id, lot_id, actor_id, actor_role, event_type, metadata)
  SELECT
    d.id,
    v_lot.id,
    v_uid,
    'collector'::public.app_role,
    'ADDED_TO_LOT',
    jsonb_build_object(
      'lot_code', v_lot.lot_code,
      'total_estimated_weight_kg', v_lot.total_estimated_weight_kg
    )
  FROM public.devices d
  WHERE d.id = ANY(v_unique_ids);

  RETURN to_jsonb(v_lot);
END;
$$;

-- 8b. accept_confirmed_offer(p_offer_id uuid) -> jsonb (Role: collector)
CREATE OR REPLACE FUNCTION public.accept_confirmed_offer(p_offer_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid;
  v_role text;
  v_offer public.confirmed_offers%ROWTYPE;
  v_lot public.collection_lots%ROWTYPE;
  v_recycler public.recycler_profiles%ROWTYPE;
BEGIN
  v_uid := auth.uid();
  v_role := auth.jwt() ->> 'user_role';

  IF v_uid IS NULL OR v_role <> 'collector' THEN
    RAISE EXCEPTION 'Only authenticated collectors can accept confirmed offers'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_offer
  FROM public.confirmed_offers
  WHERE id = p_offer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Confirmed offer not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_offer.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Only PENDING offers can be accepted (current status: %)', v_offer.status
      USING ERRCODE = '22023';
  END IF;

  IF v_offer.expires_at <= now() THEN
    UPDATE public.confirmed_offers SET status = 'EXPIRED' WHERE id = v_offer.id;
    RAISE EXCEPTION 'Offer has expired'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_lot
  FROM public.collection_lots
  WHERE id = v_offer.lot_id
  FOR UPDATE;

  IF NOT FOUND OR v_lot.collector_id <> v_uid THEN
    RAISE EXCEPTION 'You do not own the collection lot for this offer'
      USING ERRCODE = '42501';
  END IF;

  IF v_lot.status <> 'OPEN' OR v_lot.assigned_recycler_id IS NOT NULL THEN
    RAISE EXCEPTION 'Collection lot is not open for offer acceptance'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_recycler
  FROM public.recycler_profiles
  WHERE id = v_offer.recycler_id;

  IF NOT FOUND OR v_recycler.verification_status <> 'AUTHORISED' THEN
    RAISE EXCEPTION 'Cannot accept offer from an unverified or pending recycler'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.confirmed_offers
  SET status = 'ACCEPTED'
  WHERE id = v_offer.id
  RETURNING * INTO v_offer;

  UPDATE public.confirmed_offers
  SET status = 'REJECTED'
  WHERE lot_id = v_lot.id
    AND id <> v_offer.id
    AND status = 'PENDING';

  UPDATE public.collection_lots
  SET assigned_recycler_id = v_recycler.id
  WHERE id = v_lot.id
  RETURNING * INTO v_lot;

  INSERT INTO public.lifecycle_events (device_id, lot_id, actor_id, actor_role, event_type, metadata)
  SELECT
    d.id,
    v_lot.id,
    v_uid,
    'collector'::public.app_role,
    'OFFER_ACCEPTED',
    jsonb_build_object(
      'offer_id', v_offer.id,
      'lot_code', v_lot.lot_code,
      'recycler_id', v_recycler.id,
      'facility_name', v_recycler.facility_name,
      'offered_amount_inr', v_offer.offered_amount_inr,
      'price_per_kg_inr', v_offer.price_per_kg_inr
    )
  FROM public.devices d
  WHERE d.lot_id = v_lot.id;

  RETURN jsonb_build_object(
    'lot', to_jsonb(v_lot),
    'offer', to_jsonb(v_offer),
    'recycler', jsonb_build_object(
      'id', v_recycler.id,
      'facility_name', v_recycler.facility_name,
      'verification_status', v_recycler.verification_status,
      'license_number', v_recycler.license_number
    )
  );
END;
$$;

-- 8c. initiate_handover(p_lot_id uuid) -> jsonb (Role: collector)
CREATE OR REPLACE FUNCTION public.initiate_handover(p_lot_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid;
  v_role text;
  v_lot public.collection_lots%ROWTYPE;
  v_recycler_status public.verification_status;
  v_otp text;
  v_expires_at timestamptz;
BEGIN
  v_uid := auth.uid();
  v_role := auth.jwt() ->> 'user_role';

  IF v_uid IS NULL OR v_role <> 'collector' THEN
    RAISE EXCEPTION 'Only authenticated collectors can initiate handover'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_lot
  FROM public.collection_lots
  WHERE id = p_lot_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Collection lot not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_lot.collector_id <> v_uid THEN
    RAISE EXCEPTION 'You do not own this collection lot'
      USING ERRCODE = '42501';
  END IF;

  IF v_lot.status = 'DELIVERED' THEN
    RAISE EXCEPTION 'Lot has already been delivered'
      USING ERRCODE = '22023';
  END IF;

  IF v_lot.assigned_recycler_id IS NULL THEN
    RAISE EXCEPTION 'Accept an authorised recycler offer before initiating handover'
      USING ERRCODE = '22023';
  END IF;

  SELECT verification_status INTO v_recycler_status
  FROM public.recycler_profiles
  WHERE id = v_lot.assigned_recycler_id;

  IF v_recycler_status IS DISTINCT FROM 'AUTHORISED' THEN
    RAISE EXCEPTION 'Assigned recycler is not AUTHORISED'
      USING ERRCODE = '42501';
  END IF;

  -- Cryptographically random 4-digit OTP (0000 - 9999)
  v_otp := lpad(
    (abs((('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::int)) % 10000)::text,
    4,
    '0'
  );
  v_expires_at := now() + interval '10 minutes';

  UPDATE public.collection_lots
  SET handover_otp_hash = crypt(v_otp, gen_salt('bf')),
      otp_expires_at = v_expires_at,
      status = 'IN_TRANSIT'
  WHERE id = p_lot_id;

  UPDATE public.devices
  SET status = 'PICKED_UP'
  WHERE lot_id = p_lot_id
    AND status = 'IN_COLLECTION_LOT';

  INSERT INTO public.lifecycle_events (device_id, lot_id, actor_id, actor_role, event_type, metadata)
  SELECT
    d.id,
    v_lot.id,
    v_uid,
    'collector'::public.app_role,
    'HANDOVER_INITIATED',
    jsonb_build_object(
      'lot_code', v_lot.lot_code,
      'otp_expires_at', v_expires_at
    )
  FROM public.devices d
  WHERE d.lot_id = v_lot.id;

  RETURN jsonb_build_object(
    'lot_id', p_lot_id,
    'otp', v_otp,
    'expires_at', v_expires_at
  );
END;
$$;

-- 8d. confirm_handover(p_lot_id uuid, p_otp text, p_actual_weight_kg numeric) -> jsonb (Role: recycler)
CREATE OR REPLACE FUNCTION public.confirm_handover(
  p_lot_id uuid,
  p_otp text,
  p_actual_weight_kg numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid;
  v_role text;
  v_recycler public.recycler_profiles%ROWTYPE;
  v_lot public.collection_lots%ROWTYPE;
  v_device_count int;
  v_confirmed_at timestamptz := now();
BEGIN
  v_uid := auth.uid();
  v_role := auth.jwt() ->> 'user_role';

  IF v_uid IS NULL OR v_role <> 'recycler' THEN
    RAISE EXCEPTION 'Only authenticated recyclers can confirm handover'
      USING ERRCODE = '42501';
  END IF;

  IF p_otp IS NULL OR length(trim(p_otp)) <> 4 THEN
    RAISE EXCEPTION 'A 4-digit OTP is required'
      USING ERRCODE = '22023';
  END IF;

  IF p_actual_weight_kg IS NULL OR p_actual_weight_kg <= 0 THEN
    RAISE EXCEPTION 'actual_weight_kg must be greater than zero'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_recycler
  FROM public.recycler_profiles
  WHERE user_id = v_uid;

  IF NOT FOUND OR v_recycler.verification_status <> 'AUTHORISED' THEN
    RAISE EXCEPTION 'Only an AUTHORISED recycler profile can receive handovers'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_lot
  FROM public.collection_lots
  WHERE id = p_lot_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Collection lot not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_lot.assigned_recycler_id IS DISTINCT FROM v_recycler.id THEN
    RAISE EXCEPTION 'This collection lot is not assigned to your facility'
      USING ERRCODE = '42501';
  END IF;

  IF v_lot.status <> 'IN_TRANSIT' THEN
    RAISE EXCEPTION 'Lot must be IN_TRANSIT to confirm handover (current status: %)', v_lot.status
      USING ERRCODE = '22023';
  END IF;

  IF v_lot.handover_otp_hash IS NULL OR v_lot.otp_expires_at IS NULL THEN
    RAISE EXCEPTION 'No active handover OTP found for this lot'
      USING ERRCODE = '22023';
  END IF;

  IF v_confirmed_at >= v_lot.otp_expires_at THEN
    RAISE EXCEPTION 'Handover OTP has expired'
      USING ERRCODE = '22023';
  END IF;

  IF v_lot.handover_otp_hash <> crypt(trim(p_otp), v_lot.handover_otp_hash) THEN
    RAISE EXCEPTION 'Invalid handover OTP'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.collection_lots
  SET status = 'DELIVERED',
      handover_otp_hash = NULL,
      otp_expires_at = NULL
  WHERE id = v_lot.id
  RETURNING * INTO v_lot;

  UPDATE public.devices
  SET status = 'HANDED_OVER_TO_RECYCLER',
      actual_weight_kg = CASE
        WHEN v_lot.total_estimated_weight_kg > 0
          THEN round((estimated_weight_kg / v_lot.total_estimated_weight_kg) * p_actual_weight_kg, 3)
        ELSE actual_weight_kg
      END
  WHERE lot_id = v_lot.id;

  GET DIAGNOSTICS v_device_count = ROW_COUNT;

  INSERT INTO public.lifecycle_events (device_id, lot_id, actor_id, actor_role, event_type, metadata)
  SELECT
    d.id,
    v_lot.id,
    v_uid,
    'recycler'::public.app_role,
    'HANDOVER_CONFIRMED',
    jsonb_build_object(
      'lot_code', v_lot.lot_code,
      'actual_weight_kg', p_actual_weight_kg,
      'device_allocated_weight_kg', d.actual_weight_kg,
      'recycler_id', v_recycler.id,
      'facility_name', v_recycler.facility_name,
      'license_number', v_recycler.license_number,
      'confirmed_at', v_confirmed_at
    )
  FROM public.devices d
  WHERE d.lot_id = v_lot.id;

  RETURN jsonb_build_object(
    'lot_id', v_lot.id,
    'lot_code', v_lot.lot_code,
    'status', v_lot.status,
    'recycler_id', v_recycler.id,
    'facility_name', v_recycler.facility_name,
    'license_number', v_recycler.license_number,
    'total_estimated_weight_kg', v_lot.total_estimated_weight_kg,
    'actual_weight_kg', p_actual_weight_kg,
    'device_count', v_device_count,
    'confirmed_at', v_confirmed_at
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_collection_lot(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_confirmed_offer(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.initiate_handover(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_handover(uuid, text, numeric) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.create_collection_lot(uuid[]) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.accept_confirmed_offer(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.initiate_handover(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.confirm_handover(uuid, text, numeric) FROM anon, public;

-- 9. Storage Bucket: `device-photos` (authenticated upload, public read)
INSERT INTO storage.buckets (id, name, public)
VALUES ('device-photos', 'device-photos', true)
ON CONFLICT (id) DO UPDATE SET public = true;

CREATE POLICY "Public read access for device photos"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'device-photos');

CREATE POLICY "Authenticated users can upload device photos"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'device-photos');

CREATE POLICY "Owners can update their device photos"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'device-photos' AND owner = auth.uid())
  WITH CHECK (bucket_id = 'device-photos' AND owner = auth.uid());

CREATE POLICY "Owners can delete their device photos"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'device-photos' AND owner = auth.uid());

-- 10. Seed Data: Indicative Benchmark Rates (all 6 categories) & Sample Recyclers
INSERT INTO public.indicative_rates (id, category, price_per_unit, unit, source, effective_date)
VALUES
  ('11111111-1111-4111-8111-111111111101', 'IT_TELECOM',          185.00, 'INR/kg', 'CPCB / MAIT E-Waste Market Benchmark',         DATE '2026-12-01'),
  ('11111111-1111-4111-8111-111111111102', 'CONSUMER_APPLIANCES',  75.00, 'INR/kg', 'CPCB / CEAMA Indicative Recovery Index',       DATE '2026-12-01'),
  ('11111111-1111-4111-8111-111111111103', 'SMALL_EQUIPMENT',      95.00, 'INR/kg', 'CPCB Formal Dismantler Price Bulletin',       DATE '2026-12-01'),
  ('11111111-1111-4111-8111-111111111104', 'LARGE_EQUIPMENT',      62.00, 'INR/kg', 'CPCB Hazardous & Other Wastes Benchmark',      DATE '2026-12-01'),
  ('11111111-1111-4111-8111-111111111105', 'LIGHTING',             48.00, 'INR/kg', 'CPCB Lamp & Mercury Recovery Benchmark',       DATE '2026-12-01'),
  ('11111111-1111-4111-8111-111111111106', 'MEDICAL_LAB',         140.00, 'INR/kg', 'CPCB / AIMED Clinical Equipment Recovery Index', DATE '2026-12-01')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.recycler_profiles (
  id,
  user_id,
  facility_name,
  city,
  supported_categories,
  verification_status,
  license_number,
  issuing_authority,
  license_valid_until
)
VALUES
  (
    '22222222-2222-4222-8222-222222222201',
    NULL,
    'EcoCycle Formal Recyclers Pvt. Ltd.',
    'Mumbai',
    ARRAY['IT_TELECOM', 'SMALL_EQUIPMENT', 'CONSUMER_APPLIANCES']::public.device_category[],
    'AUTHORISED',
    'MPCB/CPCB/EW-2026/0419',
    'Maharashtra Pollution Control Board (MPCB)',
    DATE '2028-03-31'
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    NULL,
    'GreenGrid E-Waste Solutions LLP',
    'Bengaluru',
    ARRAY['IT_TELECOM', 'LARGE_EQUIPMENT', 'MEDICAL_LAB', 'LIGHTING']::public.device_category[],
    'AUTHORISED',
    'KSPCB/CPCB/EW-2025/1182',
    'Karnataka State Pollution Control Board (KSPCB)',
    DATE '2027-11-30'
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    NULL,
    'Metro Scrap & Metals Hub',
    'Pune',
    ARRAY['CONSUMER_APPLIANCES', 'SMALL_EQUIPMENT']::public.device_category[],
    'UNVERIFIED',
    NULL,
    NULL,
    NULL
  )
ON CONFLICT (id) DO NOTHING;

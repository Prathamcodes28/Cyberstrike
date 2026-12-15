# Project: PS 03 — Intelligent E-Waste Lifecycle & Recycling Management Platform
# Architecture: 100% Supabase Backend + Database (Zero external Node/Python server)

## 1. Tech Stack & Boundaries
- **Auth & RBAC:** Supabase Auth + `public.user_roles` table + Postgres `custom_access_token_hook` injecting `user_role` into JWT claims + Row Level Security (RLS).
- **Database & CRUD API:** Supabase Postgres accessed directly via `@supabase/supabase-js` under RLS.
- **Transactional Workflows:** Postgres `SECURITY DEFINER` RPC functions (`supabase.rpc(...)`) for atomic multi-table state changes (lot batching, offer acceptance, OTP handover).
- **AI & Secrets:** Supabase Edge Function (`supabase.functions.invoke('analyze-device-photo')`) running on Deno (`Deno.serve`) using `GEMINI_API_KEY` from Supabase Secrets.
- **File Storage:** Public Supabase Storage bucket `device-photos` (authenticated upload, public read).

## 2. Non-Negotiable Domain Rules (Hackathon Judging Criteria)
1. **Separate Indicative Prices from Confirmed Offers:**
   - `indicative_rates` = read-only market benchmarks (must always display `source`, `effective_date`, `unit`, and an "Indicative Benchmark" label).
   - `confirmed_offers` = binding quotes tied to a specific `lot_id` and an `AUTHORISED` recycler. Never mix them in the same DB table or UI card.
2. **Never Imply an Unverified Recycler is Authorised:**
   - `recycler_profiles.verification_status` must be an enum: `'UNVERIFIED' | 'PENDING_REVIEW' | 'AUTHORISED'`.
   - Default directory filter is `AUTHORISED`, with an optional toggle to show all recyclers clearly badged with their exact status.
   - Database RLS and RPCs must block `'UNVERIFIED'` or `'PENDING_REVIEW'` recyclers from creating `confirmed_offers` or receiving handovers.

## 3. Locked Postgres Enums & Schema (1:1 TypeScript & SQL Contract)
- `app_role`: `'generator' | 'collector' | 'recycler' | 'admin'`
- `device_category`: `'IT_TELECOM' | 'CONSUMER_APPLIANCES' | 'SMALL_EQUIPMENT' | 'LARGE_EQUIPMENT' | 'LIGHTING' | 'MEDICAL_LAB'`
- `device_status`: `'REGISTERED' | 'PICKUP_REQUESTED' | 'IN_COLLECTION_LOT' | 'PICKED_UP' | 'HANDED_OVER_TO_RECYCLER' | 'RECYCLED_CERTIFIED'`
- `verification_status`: `'UNVERIFIED' | 'PENDING_REVIEW' | 'AUTHORISED'`
- `offer_status`: `'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED'`

### Tables
1. `public.user_roles`: `id uuid PK`, `user_id uuid UNIQUE FK auth.users`, `role app_role NOT NULL`
2. `public.profiles`: `user_id uuid PK FK auth.users`, `full_name text`, `phone text`, `city text`, `address text`
3. `public.recycler_profiles`: `id uuid PK`, `user_id uuid UNIQUE FK auth.users`, `facility_name text`, `city text`, `supported_categories device_category[]`, `verification_status verification_status DEFAULT 'UNVERIFIED'`, `license_number text`, `issuing_authority text`, `license_valid_until date`
4. `public.devices`: `id uuid PK`, `tracking_code text UNIQUE`, `owner_id uuid FK auth.users`, `title text`, `category device_category`, `estimated_weight_kg numeric`, `actual_weight_kg numeric`, `photo_url text`, `ai_hazard_flags jsonb DEFAULT '[]'`, `status device_status DEFAULT 'REGISTERED'`, `lot_id uuid NULL FK collection_lots`, `created_at timestamptz`
5. `public.collection_lots`: `id uuid PK`, `lot_code text UNIQUE`, `collector_id uuid FK auth.users`, `assigned_recycler_id uuid NULL FK recycler_profiles`, `total_estimated_weight_kg numeric`, `status text CHECK (status IN ('OPEN','IN_TRANSIT','DELIVERED'))`, `handover_otp_hash text`, `otp_expires_at timestamptz`, `created_at timestamptz`
6. `public.indicative_rates`: `id uuid PK`, `category device_category`, `price_per_unit numeric`, `unit text DEFAULT 'INR/kg'`, `source text`, `effective_date date`
7. `public.confirmed_offers`: `id uuid PK`, `lot_id uuid FK collection_lots`, `recycler_id uuid FK recycler_profiles`, `offered_amount_inr numeric`, `price_per_kg_inr numeric`, `status offer_status DEFAULT 'PENDING'`, `expires_at timestamptz`, `created_at timestamptz`
8. `public.lifecycle_events`: `id uuid PK`, `device_id uuid FK devices`, `lot_id uuid NULL`, `actor_id uuid FK auth.users`, `actor_role app_role`, `event_type text`, `metadata jsonb DEFAULT '{}'`, `created_at timestamptz`

## 4. Backend RPC & Edge Function Contracts
- **RPC `create_collection_lot(p_device_ids uuid[]) -> jsonb`** (Role: `collector`):
  Validates all devices are `'PICKUP_REQUESTED'`, inserts a `collection_lots` row summing `estimated_weight_kg`, updates devices to `status = 'IN_COLLECTION_LOT'` and sets `lot_id`, appends `'ADDED_TO_LOT'` rows to `lifecycle_events`, returns the created lot.
- **RPC `accept_confirmed_offer(p_offer_id uuid) -> jsonb`** (Role: `collector`):
  Verifies offer is `'PENDING'` and recycler has `verification_status = 'AUTHORISED'`, sets offer to `'ACCEPTED'`, marks other offers on that lot `'REJECTED'`, sets `collection_lots.assigned_recycler_id`, logs `'OFFER_ACCEPTED'` in `lifecycle_events`.
- **RPC `initiate_handover(p_lot_id uuid) -> jsonb`** (Role: `collector`):
  Generates a 4-digit OTP, stores `crypt(otp, gen_salt('bf'))` in `handover_otp_hash` with 10-minute `otp_expires_at`, sets lot status `'IN_TRANSIT'`, returns `{ lot_id, otp, expires_at }`.
- **RPC `confirm_handover(p_lot_id uuid, p_otp text, p_actual_weight_kg numeric) -> jsonb`** (Role: `recycler`):
  Verifies caller owns an `'AUTHORISED'` `recycler_profile` assigned to `p_lot_id`, checks `handover_otp_hash = crypt(p_otp, handover_otp_hash)` and `now() < otp_expires_at`, marks lot `'DELIVERED'`, updates all lot devices to `'HANDED_OVER_TO_RECYCLER'`, inserts `'HANDOVER_CONFIRMED'` audit events with `actual_weight_kg`, returns receipt JSON.
- **Edge Function `analyze-device-photo`**:
  - **Request:** `{ "photo_url": "https://..." }`
  - **Response:** `{ "suggested_category": "IT_TELECOM", "estimated_weight_kg": 2.4, "hazard_flags": ["li_ion_battery"], "confidence": 0.91 }`
```[cite: 1]

---

## Part 2: Parallel Starter Prompt A — For Supabase DB & Backend AI

Give this prompt + Part 1 to the AI setting up Supabase:

```text
Using SUPABASE_SPEC.md above, generate two complete, ready-to-deploy deliverables for our Supabase project:

1. `supabase/migrations/001_init.sql`:
   - Enable `pgcrypto` extension.
   - Create all enums and tables exactly matching the schema.
   - Create an `auth.users` AFTER INSERT trigger (`handle_new_user`) that inserts into `public.profiles` and `public.user_roles` using `NEW.raw_user_meta_data->>'role'` (defaulting to `'generator'` and blocking self-assignment of `'admin'`).
   - Create `public.custom_access_token_hook(event jsonb)` to inject `user_role` from `public.user_roles` into JWT claims, including the required `GRANT USAGE ON SCHEMA public TO supabase_auth_admin`, `GRANT EXECUTE` on the hook, and `SELECT` grant/policy on `public.user_roles` for `supabase_auth_admin`.
   - Enable RLS on every table and write strict policies using `(auth.jwt() ->> 'user_role')` and `auth.uid()` (including blocking `UNVERIFIED`/`PENDING_REVIEW` recyclers from inserting into `confirmed_offers`, and allowing only `admin` to update `recycler_profiles.verification_status`).
   - Implement all 4 Postgres RPC functions (`create_collection_lot`, `accept_confirmed_offer`, `initiate_handover`, `confirm_handover`).
   - Insert realistic seed data for `indicative_rates` across all 6 categories (with CPCB/industry benchmark sources and dates) plus 3 sample `recycler_profiles` (`2 AUTHORISED`, `1 UNVERIFIED`) for demo purposes.

2. `supabase/functions/analyze-device-photo/index.ts`:
   - Deno Edge Function using `Deno.serve` with CORS headers.
   - Fetches the image from `photo_url` (or accepts base64) and calls the Gemini API (`GEMINI_API_KEY` env var) with structured JSON output matching `{ suggested_category, estimated_weight_kg, hazard_flags, confidence }`.
```[cite: 1]

---

## Part 3: Parallel Starter Prompt B — For Frontend UI AI

Give this prompt + Part 1 to the AI building the React frontend so UI development starts immediately in parallel:

```text
Using SUPABASE_SPEC.md above, build the multi-role React + Vite + Tailwind CSS frontend using `@supabase/supabase-js`.

1. **Data Service Layer (`src/services/ewasteApi.ts`):**
   - Create strongly typed TypeScript interfaces matching the exact Postgres tables, enums, RPC payloads (`create_collection_lot`, `accept_confirmed_offer`, `initiate_handover`, `confirm_handover`), and `analyze-device-photo` Edge Function response.
   - Include a `USE_MOCK_DATA` toggle flag initialized to `true` with realistic seed state so every screen works interactively right now, and flips seamlessly to live Supabase queries/RPCs/Edge Functions once env vars (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) are added.

2. **Role-Aware Dashboards & Core Screens:**
   - **Auth & Role Switcher:** Signup/Login supporting `generator`, `collector`, `recycler`, and `admin` roles (plus a quick demo role-switcher banner when `USE_MOCK_DATA=true`).
   - **Device Catalogue & AI Intake (`generator`):** Photo upload -> calls `analyze-device-photo` to auto-fill category, estimated weight, and hazard badges -> registers device and allows requesting pickup (`PICKUP_REQUESTED`).
   - **Collection Lots & Offers (`collector`):** Select pickup-requested devices to batch into a `collection_lot`, view separated **Indicative Benchmark Prices** (with source, date, unit) vs. **Confirmed Recycler Offers** (only from `AUTHORISED` recyclers), accept an offer, and generate the 4-digit Handover OTP.
   - **Recycler Portal (`recycler`):** Submit binding `confirmed_offers` on open lots (disabled with clear warning if `verification_status !== 'AUTHORISED'`), and enter the 4-digit OTP + actual weight to confirm physical handover.
   - **Recycler Directory & Admin Verification (`all` / `admin`):** Searchable directory defaulting to `AUTHORISED` facilities with explicit verification badges (`AUTHORISED`, `PENDING_REVIEW`, `UNVERIFIED`) and an Admin approval toggle.
   - **Lifecycle Dashboard & Audit Timeline (`all`):** KPI summary cards (total kg diverted, formal recycling %, active lots) and an immutable chronological `lifecycle_events` timeline per device.
```[cite: 1]
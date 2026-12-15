# Supabase Connection & Database Log

## 2026-12-16 — Supabase Integration, Schema Migration & RLS Setup

### 1. Environment & Project Connection
- **Target Project:** `E-waste manager` (`kxqsoeyyvpcgaselqbln`, region `eu-central-1`, Postgres 17)
- **URL:** `https://kxqsoeyyvpcgaselqbln.supabase.co`
- **Configuration:** Created `.env` (gitignored) with `VITE_SUPABASE_URL` and the project's publishable key (`VITE_SUPABASE_ANON_KEY=sb_publishable_...`).
- **Client Verification:** Verified via `@supabase/supabase-js` that `price_benchmarks` is readable by `anon` (`200 OK`) and `profiles`, `collection_lots`, `ewaste_items`, and `handover_certificates` reject unauthenticated `anon` access (`42501 permission denied`).

### 2. Schema Migration Applied (`ecotrace_initial_schema_and_rls`)
- **Non-exposed `private` schema & helpers:**
  - `private.is_admin()` (`SECURITY DEFINER`, `search_path = ''`)
  - `private.is_authorised_buyer()` (`SECURITY DEFINER`, `search_path = ''`)
  - `private.can_update_own_profile(target_id, new_role, new_is_authorised)` (`SECURITY DEFINER`, `search_path = ''`) — prevents self-escalation of `role` or `is_authorised` without RLS recursion.
  - `private.handle_new_user()` + trigger `on_auth_user_created` on `auth.users` — auto-provisions `public.profiles` on sign-up (clamping self-signup roles to `'seller'` or `'buyer'` and `is_authorised = false`).
- **Tables created in `public`:**
  - `public.profiles`
  - `public.price_benchmarks`
  - `public.collection_lots`
  - `public.ewaste_items` (with `seller_id default auth.uid()`)
  - `public.handover_certificates` (with `issued_by default auth.uid()`, `total_units`, `deduction_reason`)
- **Indexes added:**
  - `profiles_role_auth_idx`, `collection_lots_buyer_id_idx`, `collection_lots_status_idx`, `ewaste_items_seller_id_idx`, `ewaste_items_lot_id_idx`, `ewaste_items_status_idx`, `handover_certificates_lot_code_idx`, `handover_certificates_issued_by_idx`

### 3. Grants & Row-Level Security (RLS)
- **Grants:** Revoked `anon` privileges on `profiles`, `collection_lots`, `ewaste_items`, and `handover_certificates`. Granted `SELECT` on `price_benchmarks` to `anon, authenticated` and CRUD on all 5 tables to `authenticated, service_role` (enforced by RLS).
- **RLS Policies (`TO authenticated` / `TO anon, authenticated`):**
  - `profiles`: own row or admin (`SELECT`/`UPDATE`), self-insert constrained to `'seller'`/`'buyer'` with `is_authorised = false`, admin-only `DELETE`.
  - `price_benchmarks`: public `SELECT`, admin-only `INSERT`/`UPDATE`/`DELETE`.
  - `collection_lots`: `SELECT` for `total_units >= 20` or admin, admin-only `INSERT`/`DELETE`, `UPDATE` for admin or authorised buyers (`is_authorised = true` and `total_units >= 20`).
  - `ewaste_items`: `SELECT` for owner (`seller_id = auth.uid()`), admin, or authorised buyers for lot-assigned items; `INSERT`/`UPDATE` for owner or admin; `DELETE` for admin or owner while `REGISTERED`.
  - `handover_certificates`: `SELECT` for issuer, admin, authorised buyers, or sellers whose `tracking_codes` appear on the certificate; `INSERT` for admin or authorised buyers; `UPDATE`/`DELETE` for admin.

### 4. Client Code Updates
- Updated `database/schema.sql` to match the applied migration.
- Updated `src/services/supabaseClient.ts`:
  - Fixed `signUpUnified` so `is_authorised` cannot be self-escalated and profile upsert only runs when an active session is present.
  - Updated `signInUnified` to read authoritative role & profile attributes from `public.profiles` before falling back to `user_metadata`.
  - Guarded `persist*Supabase` helpers with `hasAuthenticatedSession()` and surfaced warnings on write errors.

### 5. Remaining Note
- `public.price_benchmarks` seed data in `database/seed.sql` still needs to be executed in the Supabase SQL Editor (or via MCP `execute_sql` once reconnected) if you want those 4 initial benchmark rows populated in the remote table.

### 6. Full Session Restore, Hydration & Lifecycle Sync
- **`src/services/supabaseClient.ts`:**
  - Added `is_authorised` to `UnifiedAuthUser`, `getCurrentAuthenticatedUser()`, `subscribeSupabaseAuthChanges()`, `persistDevicesBatchSupabase()`, and `hydratePlatformStateFromSupabase()` (loading `price_benchmarks`, `collection_lots`, `ewaste_items`, and `handover_certificates` from Supabase and merging with initial showcase data).
  - Updated `signUpUnified()` to return `requiresEmailVerification` when email confirmation is enabled (`session === null`).
- **`src/services/ewasteApi.ts`:**
  - Synced `ewaste_items` batch updates in `createCollectionLot`, `acceptConfirmedOffer`, `confirmHandover`, and `markLotRecycled`, and synced `collection_lots` updates in `initiateHandover`, `confirmHandover`, and `markLotRecycled`.
- **`src/components/AuthPortal.tsx`:**
  - Stopped bypassing email verification on signup when `requiresEmailVerification` is true; shows confirmation instructions and switches to Sign In.
  - Stopped local account cache from overriding live Supabase `profiles` metadata.
- **`src/App.tsx`:**
  - Restores active Supabase sessions on page reload via `getCurrentAuthenticatedUser()` and hydrates state via `hydratePlatformStateFromSupabase()`.
  - Maps signed-in buyer's `is_authorised` flag accurately to `Verified Buyer` vs `Pending Buyer` in `activePersona` and `activeRecycler`.
  - Added `Sign Out` button and `onAuthStateChange` cleanup.

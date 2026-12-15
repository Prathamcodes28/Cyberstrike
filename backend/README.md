# Backend — PS 03 E-Waste Lifecycle & Recycling Platform

Per [`supabase_spec.md`](./supabase_spec.md), this project uses a **100% Supabase Backend + Database** architecture (zero external Node/Python HTTP server).

## Structure

- `supabase/migrations/001_init.sql` — `pgcrypto`, locked Postgres enums & 8 tables, `handle_new_user` trigger, `custom_access_token_hook`, strict RLS policies, 4 `SECURITY DEFINER` RPCs (`create_collection_lot`, `accept_confirmed_offer`, `initiate_handover`, `confirm_handover`), `device-photos` storage bucket, and seed data (`indicative_rates` + sample `recycler_profiles`).
- `supabase/functions/analyze-device-photo/index.ts` — Deno Edge Function (`Deno.serve`) calling the Gemini API with structured JSON output (`{ suggested_category, estimated_weight_kg, hazard_flags, confidence }`).
- `supabase/config.toml` — Supabase CLI configuration enabling `custom_access_token_hook`.
- `src/types.ts`, `src/ewasteBackend.ts`, `src/index.ts` — Strongly typed Supabase backend workflow & data layer (auth, AI photo analysis, storage upload, RPCs, indicative vs. confirmed offer separation, recycler directory/verification, and lifecycle KPIs).

## Quick Deploy

```powershell
cd backend
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push
npx supabase secrets set GEMINI_API_KEY=<your-gemini-api-key>
npx supabase functions deploy analyze-device-photo
```

Then enable **Authentication → Hooks → Custom Access Token** (`public.custom_access_token_hook`) in the Supabase Dashboard.

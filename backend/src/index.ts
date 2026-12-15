import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export * from "./types.ts";
export { createEwasteBackend } from "./ewasteBackend.ts";

export function createSupabaseBackendClient(
  supabaseUrl: string,
  supabaseAnonKey: string,
): SupabaseClient {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are required",
    );
  }
  return createClient(supabaseUrl, supabaseAnonKey);
}

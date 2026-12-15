import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AppRole, CollectionLot, DeviceRecord, HandoverCertificate } from '../types/ewaste';

const rawSupabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const normalizedSupabaseUrl = rawSupabaseUrl
  ? rawSupabaseUrl.trim().replace(/\/rest\/v1\/?$/, '')
  : '';

export const isSupabaseConfigured = Boolean(normalizedSupabaseUrl && supabaseAnonKey?.trim());

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(normalizedSupabaseUrl, supabaseAnonKey!.trim())
  : null;

export interface UnifiedAuthUser {
  id: string;
  name: string;
  email: string;
  organization: string;
  city: string;
  role: AppRole;
  license_number?: string;
}

export async function signUpUnified(payload: {
  name: string;
  email: string;
  password: string;
  organization: string;
  city: string;
  role: AppRole;
  license_number?: string;
}): Promise<{ user: UnifiedAuthUser; source: 'supabase' | 'local'; note?: string }> {
  if (supabase) {
    const { data, error } = await supabase.auth.signUp({
      email: payload.email,
      password: payload.password,
      options: {
        data: {
          full_name: payload.name,
          organization: payload.organization,
          city: payload.city,
          role: payload.role,
          license_number: payload.license_number ?? null,
        },
      },
    });

    if (error) {
      throw new Error(error.message);
    }

    const userId = data.user?.id ?? `usr-${Date.now()}`;
    // Attempt profile insert if profiles table is deployed; ignore schema-missing errors gracefully
    try {
      await supabase.from('profiles').upsert({
        id: userId,
        full_name: payload.name,
        email: payload.email,
        organization: payload.organization,
        city: payload.city,
        role: payload.role,
        is_authorised: payload.role === 'admin',
        license_number: payload.license_number ?? null,
      });
    } catch {
      // Table may not be migrated yet in Supabase
    }

    return {
      source: 'supabase',
      note: data.session
        ? 'Registered & signed in via Supabase Auth.'
        : 'Supabase account created (check inbox if email verification is enabled; session activated).',
      user: {
        id: userId,
        name: payload.name,
        email: payload.email,
        organization: payload.organization,
        city: payload.city,
        role: payload.role,
        license_number: payload.license_number,
      },
    };
  }

  return {
    source: 'local',
    user: {
      id: `usr-${Date.now()}`,
      name: payload.name,
      email: payload.email,
      organization: payload.organization,
      city: payload.city,
      role: payload.role,
      license_number: payload.license_number,
    },
  };
}

export async function signInUnified(payload: {
  email: string;
  password: string;
  fallbackRole?: AppRole;
}): Promise<{ user: UnifiedAuthUser; source: 'supabase' | 'local' }> {
  if (supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: payload.email,
      password: payload.password,
    });

    if (error) {
      throw new Error(error.message);
    }

    const meta = (data.user?.user_metadata ?? {}) as Record<string, string | undefined>;
    const roleRaw = meta.role;
    const role: AppRole =
      roleRaw === 'seller' || roleRaw === 'admin' || roleRaw === 'buyer'
        ? roleRaw
        : payload.fallbackRole ?? 'seller';

    return {
      source: 'supabase',
      user: {
        id: data.user.id,
        name: meta.full_name || payload.email.split('@')[0],
        email: data.user.email || payload.email,
        organization: meta.organization || 'EcoTrace Partner',
        city: meta.city || 'Mumbai, MH',
        role,
        license_number: meta.license_number,
      },
    };
  }

  return {
    source: 'local',
    user: {
      id: `usr-${Date.now()}`,
      name: payload.email.split('@')[0],
      email: payload.email,
      organization: 'EcoTrace Registered Member',
      city: 'Mumbai, MH',
      role: payload.fallbackRole ?? 'seller',
    },
  };
}

export async function signOutUnified(): Promise<void> {
  if (supabase) {
    try {
      await supabase.auth.signOut();
    } catch {
      // Ignore signout errors
    }
  }
}

export async function persistDeviceRecordSupabase(device: DeviceRecord): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.from('ewaste_items').upsert({
      id: device.id,
      tracking_code: device.tracking_code,
      seller_name: device.generator_name,
      name: device.name,
      brand_model: device.brand_model,
      category: device.category,
      unit_count: device.unit_count,
      estimated_weight_kg: device.estimated_weight_kg,
      actual_weight_kg: device.actual_weight_kg ?? null,
      specifications: device.specifications,
      photo_url: device.photo_url,
      hazard_flags: device.hazard_flags,
      condition_grade: device.condition_grade ?? 'GRADE_A',
      indicative_price: device.indicative_price ?? 0,
      confirmed_price: device.confirmed_price ?? null,
      company_cost_inr: device.company_cost_inr ?? 0,
      buyer_price_inr: device.buyer_price_inr ?? 0,
      recyclability_score: device.recyclability_score ?? null,
      gemini_summary: device.gemini_summary ?? null,
      status: device.status,
      location: device.location,
      lot_id: device.lot_id ?? null,
    });
  } catch {
    // Graceful no-op if Supabase schema is not yet applied
  }
}

export async function persistLotRecordSupabase(lot: CollectionLot): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.from('collection_lots').upsert({
      id: lot.id,
      lot_code: lot.lot_code,
      title: lot.title,
      collector_name: lot.collector_name,
      collector_location: lot.collector_location,
      primary_category: lot.primary_category,
      total_units: lot.total_units,
      total_estimated_weight_kg: lot.total_estimated_weight_kg,
      total_actual_weight_kg: lot.total_actual_weight_kg ?? null,
      condition_grade: lot.condition_grade ?? 'GRADE_A',
      indicative_price: lot.indicative_price ?? 0,
      confirmed_price: lot.confirmed_price ?? null,
      company_cost_inr: lot.company_cost_inr,
      buyer_lot_price: lot.buyer_lot_price,
      verified_quantity: lot.verified_quantity ?? null,
      verified_grade: lot.verified_grade ?? null,
      deduction_reason: lot.deduction_reason ?? null,
      deduction_proof_url: lot.deduction_proof_url ?? null,
      offer_status: lot.offer_status ?? 'INDICATIVE_ONLY',
      status: lot.status,
    });
  } catch {
    // Graceful no-op if Supabase schema is not yet applied
  }
}

export async function persistCertificateSupabase(cert: HandoverCertificate): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.from('handover_certificates').upsert({
      certificate_id: cert.certificate_id,
      lot_code: cert.lot_code,
      issued_at: cert.issued_at,
      collector_name: cert.collector_name,
      collector_location: cert.collector_location,
      recycler_name: cert.recycler_name,
      recycler_license: cert.recycler_license,
      issuing_authority: cert.issuing_authority,
      estimated_weight_kg: cert.estimated_weight_kg,
      actual_weight_kg: cert.actual_weight_kg,
      variance_kg: cert.variance_kg,
      variance_pct: cert.variance_pct,
      indicative_price_inr: cert.indicative_price_inr ?? null,
      confirmed_price_inr: cert.confirmed_price_inr ?? null,
      company_cost_inr: cert.company_cost_inr ?? null,
      buyer_invoice_inr: cert.buyer_invoice_inr ?? null,
      devices_count: cert.devices_count,
      tracking_codes: cert.tracking_codes,
      otp_verified: cert.otp_verified,
    });
  } catch {
    // Graceful no-op
  }
}

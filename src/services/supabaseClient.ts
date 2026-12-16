import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AppRole,
  CollectionLot,
  ConditionGrade,
  DeductionReason,
  DeviceCategory,
  DeviceRecord,
  DeviceStatus,
  DualOfferStatus,
  EwastePlatformState,
  HandoverCertificate,
  LotStatus,
  PriceBenchmark,
  RecyclerFacility,
} from '../types/ewaste';

const rawSupabaseUrl = (
  import.meta.env.VITE_SUPABASE_URL ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_URL
) as string | undefined;
const supabaseAnonKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
) as string | undefined;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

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
  is_authorised: boolean;
  license_number?: string;
}

function normalizeRole(value: unknown, fallback: AppRole = 'seller'): AppRole {
  return value === 'seller' || value === 'admin' || value === 'buyer' ? value : fallback;
}

async function resolveAuthUserFromSupabase(
  authUser: {
    id: string;
    email?: string;
    user_metadata?: Record<string, unknown>;
  },
  fallbackRole: AppRole = 'seller'
): Promise<UnifiedAuthUser> {
  const meta = (authUser.user_metadata ?? {}) as Record<string, string | undefined>;
  let profile: {
    full_name?: string;
    email?: string;
    organization?: string;
    city?: string;
    role?: string;
    is_authorised?: boolean;
    license_number?: string | null;
  } | null = null;

  if (supabase) {
    const { data, error } = await supabase
      .from('profiles')
      .select('full_name, email, organization, city, role, is_authorised, license_number')
      .eq('id', authUser.id)
      .maybeSingle();
    if (error) {
      console.warn('Supabase profile read warning:', error.message);
    }
    profile = data;

    // Auto-heal missing public.profiles row (e.g. if user signed up before trigger or with email verification)
    if (!profile && authUser.email) {
      const safeRole: Extract<AppRole, 'seller' | 'buyer'> =
        meta.role === 'buyer' ? 'buyer' : 'seller';
      const fallbackRow = {
        id: authUser.id,
        full_name:
          meta.full_name ||
          meta.name ||
          (authUser.email ? authUser.email.split('@')[0] : 'EcoTrace Partner'),
        email: authUser.email,
        organization: meta.organization || 'EcoTrace Partner',
        city: meta.city || 'Mumbai, MH',
        role: safeRole,
        is_authorised: false,
        license_number: meta.license_number ?? null,
      };
      const { error: insertErr } = await supabase
        .from('profiles')
        .upsert(fallbackRow, { onConflict: 'id' });
      if (insertErr) {
        console.warn('Supabase profile auto-create warning:', insertErr.message);
      } else {
        profile = fallbackRow;
      }
    }
  }

  const role = normalizeRole(profile?.role ?? meta.role, fallbackRole);
  const isAuthorised =
    profile?.is_authorised !== undefined
      ? Boolean(profile.is_authorised)
      : role === 'admin';

  return {
    id: authUser.id,
    name:
      profile?.full_name ||
      meta.full_name ||
      meta.name ||
      (authUser.email ? authUser.email.split('@')[0] : 'EcoTrace Partner'),
    email: profile?.email || authUser.email || '',
    organization: profile?.organization || meta.organization || 'EcoTrace Partner',
    city: profile?.city || meta.city || 'Mumbai, MH',
    role,
    is_authorised: isAuthorised,
    license_number: profile?.license_number ?? meta.license_number ?? undefined,
  };
}

export async function getCurrentAuthenticatedUser(): Promise<UnifiedAuthUser | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.user) return null;
  return resolveAuthUserFromSupabase(data.session.user);
}

export function subscribeSupabaseAuthChanges(
  onSignedOut: () => void,
  onSignedIn?: (user: UnifiedAuthUser) => void
): () => void {
  if (!supabase) return () => {};
  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') {
      onSignedOut();
    } else if ((event === 'SIGNED_IN' || event === 'USER_UPDATED') && session?.user && onSignedIn) {
      void resolveAuthUserFromSupabase(session.user).then((resolved) => {
        onSignedIn(resolved);
      });
    }
  });
  return () => subscription.unsubscribe();
}

export async function signUpUnified(payload: {
  name: string;
  email: string;
  password: string;
  organization: string;
  city: string;
  role: AppRole;
  license_number?: string;
}): Promise<{
  user: UnifiedAuthUser;
  source: 'supabase' | 'local';
  requiresEmailVerification: boolean;
  note?: string;
}> {
  if (supabase) {
    const safeRole: AppRole = payload.role === 'buyer' ? 'buyer' : 'seller';
    const { data, error } = await supabase.auth.signUp({
      email: payload.email,
      password: payload.password,
      options: {
        emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
        data: {
          full_name: payload.name,
          organization: payload.organization,
          city: payload.city,
          role: safeRole,
          license_number: payload.license_number ?? null,
        },
      },
    });

    if (error) {
      throw new Error(error.message);
    }

    const userId = data.user?.id ?? `usr-${Date.now()}`;
    const hasSession = Boolean(data.session);

    // Sync profile when an active session is issued immediately; otherwise the auth.users trigger creates it.
    if (hasSession && data.user?.id) {
      const { error: profileError } = await supabase.from('profiles').upsert({
        id: data.user.id,
        full_name: payload.name,
        email: payload.email,
        organization: payload.organization,
        city: payload.city,
        role: safeRole,
        is_authorised: false,
        license_number: payload.license_number ?? null,
      });
      if (profileError) {
        console.warn('Supabase profile sync warning:', profileError.message);
      }
    }

    return {
      source: 'supabase',
      requiresEmailVerification: !hasSession,
      note: hasSession
        ? 'Account created and signed in.'
        : 'Account created! Please check your email inbox to confirm your address, then sign in.',
      user: {
        id: userId,
        name: payload.name,
        email: payload.email,
        organization: payload.organization,
        city: payload.city,
        role: safeRole,
        is_authorised: false,
        license_number: payload.license_number,
      },
    };
  }

  return {
    source: 'local',
    requiresEmailVerification: false,
    user: {
      id: `usr-${Date.now()}`,
      name: payload.name,
      email: payload.email,
      organization: payload.organization,
      city: payload.city,
      role: payload.role,
      is_authorised: payload.role !== 'buyer',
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

    const user = await resolveAuthUserFromSupabase(
      data.user,
      payload.fallbackRole ?? 'seller'
    );

    return {
      source: 'supabase',
      user,
    };
  }

  const fallbackRole = payload.fallbackRole ?? 'seller';
  return {
    source: 'local',
    user: {
      id: `usr-${Date.now()}`,
      name: payload.email.split('@')[0],
      email: payload.email,
      organization: 'EcoTrace Registered Member',
      city: 'Mumbai, MH',
      role: fallbackRole,
      is_authorised: fallbackRole !== 'buyer',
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

export async function signInWithGoogleOAuth(): Promise<void> {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured in this build. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to use Google Sign-In.'
    );
  }
  const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) {
    throw new Error(error.message);
  }
}

export async function resendVerificationEmail(email: string): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase is not configured in this build.');
  }
  const emailRedirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: {
      emailRedirectTo,
    },
  });
  if (error) {
    throw new Error(error.message);
  }
}

async function hasAuthenticatedSession(): Promise<boolean> {
  if (!supabase) return false;
  const { data } = await supabase.auth.getSession();
  return Boolean(data.session?.user);
}

function toDeviceUpsertRow(device: DeviceRecord) {
  return {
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
    verified_quantity: device.verified_quantity ?? null,
    deduction_reason: device.deduction_reason ?? null,
    deduction_proof_url: device.deduction_proof_url ?? null,
    offer_status: device.offer_status ?? 'INDICATIVE_ONLY',
    status: device.status,
    location: device.location,
    lot_id: device.lot_id ?? null,
  };
}

export async function persistDeviceRecordSupabase(device: DeviceRecord): Promise<void> {
  if (!supabase || !(await hasAuthenticatedSession())) return;
  const { error } = await supabase
    .from('ewaste_items')
    .upsert(toDeviceUpsertRow(device));
  if (error) {
    console.warn('Supabase ewaste_items upsert warning:', error.message);
  }
}

export async function persistDevicesBatchSupabase(devices: DeviceRecord[]): Promise<void> {
  if (!supabase || devices.length === 0 || !(await hasAuthenticatedSession())) return;
  const { error } = await supabase
    .from('ewaste_items')
    .upsert(devices.map(toDeviceUpsertRow));
  if (error) {
    console.warn('Supabase ewaste_items batch upsert warning:', error.message);
  }
}

export async function persistLotRecordSupabase(lot: CollectionLot): Promise<void> {
  if (!supabase || !(await hasAuthenticatedSession())) return;
  const { error } = await supabase.from('collection_lots').upsert({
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
    ...(isUuid(lot.recycler_id) ? { buyer_id: lot.recycler_id } : {}),
    handover_otp: lot.handover_otp ?? null,
    otp_expires_at: lot.otp_expires_at ?? null,
    handover_completed_at: lot.handover_completed_at ?? null,
  });
  if (error) {
    console.warn('Supabase collection_lots upsert warning:', error.message);
  }
}

export async function persistCertificateSupabase(cert: HandoverCertificate): Promise<void> {
  if (!supabase || !(await hasAuthenticatedSession())) return;
  const { error } = await supabase.from('handover_certificates').upsert({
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
    total_units: cert.total_units ?? null,
    deduction_reason: cert.deduction_reason ?? null,
    tracking_codes: cert.tracking_codes,
    otp_verified: cert.otp_verified,
  });
  if (error) {
    console.warn('Supabase handover_certificates upsert warning:', error.message);
  }
}

export async function updateBuyerProfileAuthorisationSupabase(
  profileId: string,
  isAuthorised: boolean
): Promise<void> {
  if (!supabase || !isUuid(profileId) || !(await hasAuthenticatedSession())) return;
  const { error } = await supabase
    .from('profiles')
    .update({ is_authorised: isAuthorised })
    .eq('id', profileId);
  if (error) {
    console.warn('Supabase profiles verification update warning:', error.message);
  }
}

function mergeByKey<T>(
  remote: T[],
  local: T[],
  getKey: (item: T) => string
): T[] {
  const map = new Map<string, T>();
  for (const item of remote) {
    map.set(getKey(item), item);
  }
  for (const item of local) {
    const k = getKey(item);
    if (!map.has(k)) {
      map.set(k, item);
    }
  }
  return Array.from(map.values());
}

export async function hydratePlatformStateFromSupabase(
  baseState: EwastePlatformState
): Promise<EwastePlatformState> {
  if (!supabase) return baseState;

  const isAuthed = await hasAuthenticatedSession();
  const [benchmarksRes, lotsRes, itemsRes, certsRes, buyerProfilesRes] = await Promise.all([
    supabase.from('price_benchmarks').select('*'),
    isAuthed
      ? supabase.from('collection_lots').select('*').order('created_at', { ascending: false })
      : Promise.resolve({ data: null, error: null }),
    isAuthed
      ? supabase.from('ewaste_items').select('*').order('created_at', { ascending: false })
      : Promise.resolve({ data: null, error: null }),
    isAuthed
      ? supabase.from('handover_certificates').select('*').order('issued_at', { ascending: false })
      : Promise.resolve({ data: null, error: null }),
    isAuthed
      ? supabase
          .from('profiles')
          .select('id, full_name, email, organization, city, role, is_authorised, license_number')
          .eq('role', 'buyer')
      : Promise.resolve({ data: null, error: null }),
  ]);

  let nextPriceBenchmarks = baseState.priceBenchmarks;
  if (!benchmarksRes.error && benchmarksRes.data && benchmarksRes.data.length > 0) {
    const remoteBenchmarks: PriceBenchmark[] = benchmarksRes.data.map((row) => ({
      id: String(row.id),
      category: String(row.category),
      unit: row.unit === 'per_unit' ? 'per_unit' : 'per_kg',
      rate_per_unit: Number(row.rate_per_unit),
      source_name: String(row.source_name),
      last_updated_at: String(row.last_updated_at),
    }));
    nextPriceBenchmarks = mergeByKey(
      remoteBenchmarks,
      baseState.priceBenchmarks,
      (b) => b.category
    );
  }

  const lotDeviceMap = new Map<string, DeviceRecord[]>();
  const lotCodeMap = new Map<string, string>();
  if (!lotsRes.error && lotsRes.data) {
    for (const row of lotsRes.data) {
      lotCodeMap.set(String(row.id), String(row.lot_code));
    }
  }

  let nextDevices = baseState.devices;
  if (!itemsRes.error && itemsRes.data && itemsRes.data.length > 0) {
    const remoteDevices: DeviceRecord[] = itemsRes.data.map((row) => {
      const lotId = row.lot_id ? String(row.lot_id) : undefined;
      const mapped: DeviceRecord = {
        id: String(row.id),
        tracking_code: String(row.tracking_code),
        name: String(row.name),
        brand_model: String(row.brand_model),
        category: row.category as DeviceCategory,
        unit_count: Number(row.unit_count) || 1,
        estimated_weight_kg: Number(row.estimated_weight_kg) || 0,
        actual_weight_kg:
          row.actual_weight_kg !== null && row.actual_weight_kg !== undefined
            ? Number(row.actual_weight_kg)
            : undefined,
        specifications: String(row.specifications ?? ''),
        hazard_flags: Array.isArray(row.hazard_flags) ? row.hazard_flags.map(String) : [],
        photo_url: String(row.photo_url ?? ''),
        status: row.status as DeviceStatus,
        location: String(row.location ?? ''),
        generator_name: String(row.seller_name ?? 'EcoTrace Seller'),
        lot_id: lotId,
        lot_code: lotId ? lotCodeMap.get(lotId) : undefined,
        created_at: String(row.created_at),
        recyclability_score:
          row.recyclability_score !== null && row.recyclability_score !== undefined
            ? Number(row.recyclability_score)
            : undefined,
        gemini_summary: row.gemini_summary ? String(row.gemini_summary) : undefined,
        pickup_sla: row.pickup_sla_days ? String(row.pickup_sla_days) : '2–3 Business Days',
        drop_sla: row.drop_sla_days ? String(row.drop_sla_days) : '2–3 Business Days',
        condition_grade: (row.condition_grade as ConditionGrade) || 'GRADE_A',
        indicative_price: Number(row.indicative_price ?? 0),
        confirmed_price:
          row.confirmed_price !== null && row.confirmed_price !== undefined
            ? Number(row.confirmed_price)
            : null,
        company_cost_inr: Number(row.company_cost_inr ?? 0),
        buyer_price_inr: Number(row.buyer_price_inr ?? 0),
        verified_quantity:
          row.verified_quantity !== null && row.verified_quantity !== undefined
            ? Number(row.verified_quantity)
            : null,
        deduction_reason: (row.deduction_reason as DeductionReason | null) ?? null,
        deduction_proof_url: row.deduction_proof_url ? String(row.deduction_proof_url) : null,
        offer_status: (row.offer_status as DualOfferStatus) || 'INDICATIVE_ONLY',
      };
      if (lotId) {
        const list = lotDeviceMap.get(lotId) ?? [];
        list.push(mapped);
        lotDeviceMap.set(lotId, list);
      }
      return mapped;
    });
    nextDevices = mergeByKey(remoteDevices, baseState.devices, (d) => d.id);
  }

  let nextLots = baseState.lots;
  if (!lotsRes.error && lotsRes.data && lotsRes.data.length > 0) {
    const remoteLots: CollectionLot[] = lotsRes.data.map((row) => {
      const lotId = String(row.id);
      const linkedDevices = lotDeviceMap.get(lotId) ?? [];
      const fallbackExisting = baseState.lots.find((l) => l.id === lotId);
      return {
        id: lotId,
        lot_code: String(row.lot_code),
        title: String(row.title),
        collector_name: String(row.collector_name),
        collector_location: String(row.collector_location),
        primary_category: row.primary_category as DeviceCategory,
        device_ids:
          linkedDevices.length > 0
            ? linkedDevices.map((d) => d.id)
            : fallbackExisting?.device_ids ?? [],
        total_units: Number(row.total_units) || 0,
        total_estimated_weight_kg: Number(row.total_estimated_weight_kg) || 0,
        total_actual_weight_kg:
          row.total_actual_weight_kg !== null && row.total_actual_weight_kg !== undefined
            ? Number(row.total_actual_weight_kg)
            : undefined,
        specifications_summary:
          linkedDevices.length > 0
            ? linkedDevices
                .map((d) => `${d.unit_count}x ${d.brand_model}: ${d.specifications}`)
                .join(' | ')
            : fallbackExisting?.specifications_summary ?? String(row.title),
        images:
          linkedDevices.length > 0
            ? Array.from(new Set(linkedDevices.map((d) => d.photo_url).filter(Boolean)))
            : fallbackExisting?.images ?? [],
        status: row.status as LotStatus,
        handover_otp: row.handover_otp ? String(row.handover_otp) : undefined,
        otp_expires_at: row.otp_expires_at ? String(row.otp_expires_at) : undefined,
        accepted_offer_id: fallbackExisting?.accepted_offer_id,
        recycler_id: fallbackExisting?.recycler_id,
        created_at: String(row.created_at),
        handover_completed_at: row.handover_completed_at
          ? String(row.handover_completed_at)
          : undefined,
        condition_grade: (row.condition_grade as ConditionGrade) || 'GRADE_A',
        indicative_price: Number(row.indicative_price ?? 0),
        confirmed_price:
          row.confirmed_price !== null && row.confirmed_price !== undefined
            ? Number(row.confirmed_price)
            : null,
        company_cost_inr: Number(row.company_cost_inr ?? 0),
        buyer_lot_price: Number(row.buyer_lot_price ?? 0),
        verified_quantity:
          row.verified_quantity !== null && row.verified_quantity !== undefined
            ? Number(row.verified_quantity)
            : null,
        verified_grade: (row.verified_grade as ConditionGrade | null) ?? null,
        deduction_reason: (row.deduction_reason as DeductionReason | null) ?? null,
        deduction_proof_url: row.deduction_proof_url ? String(row.deduction_proof_url) : null,
        offer_status: (row.offer_status as DualOfferStatus) || 'INDICATIVE_ONLY',
      };
    });
    nextLots = mergeByKey(remoteLots, baseState.lots, (l) => l.id);
  }

  let nextCertificates = baseState.certificates;
  if (!certsRes.error && certsRes.data && certsRes.data.length > 0) {
    const remoteCerts: HandoverCertificate[] = certsRes.data.map((row) => ({
      certificate_id: String(row.certificate_id),
      lot_code: String(row.lot_code),
      issued_at: String(row.issued_at),
      collector_name: String(row.collector_name),
      collector_location: String(row.collector_location),
      recycler_name: String(row.recycler_name),
      recycler_license: String(row.recycler_license),
      issuing_authority: String(row.issuing_authority),
      estimated_weight_kg: Number(row.estimated_weight_kg),
      actual_weight_kg: Number(row.actual_weight_kg),
      variance_kg: Number(row.variance_kg),
      variance_pct: Number(row.variance_pct),
      devices_count: Number(row.devices_count),
      total_units:
        row.total_units !== null && row.total_units !== undefined
          ? Number(row.total_units)
          : undefined,
      tracking_codes: Array.isArray(row.tracking_codes)
        ? row.tracking_codes.map(String)
        : [],
      otp_verified: Boolean(row.otp_verified),
      indicative_price_inr:
        row.indicative_price_inr !== null && row.indicative_price_inr !== undefined
          ? Number(row.indicative_price_inr)
          : undefined,
      confirmed_price_inr:
        row.confirmed_price_inr !== null && row.confirmed_price_inr !== undefined
          ? Number(row.confirmed_price_inr)
          : null,
      company_cost_inr:
        row.company_cost_inr !== null && row.company_cost_inr !== undefined
          ? Number(row.company_cost_inr)
          : undefined,
      buyer_invoice_inr:
        row.buyer_invoice_inr !== null && row.buyer_invoice_inr !== undefined
          ? Number(row.buyer_invoice_inr)
          : null,
      deduction_reason: (row.deduction_reason as DeductionReason | null) ?? null,
    }));
    nextCertificates = mergeByKey(
      remoteCerts,
      baseState.certificates,
      (c) => c.certificate_id
    );
  }

  let nextRecyclers = baseState.recyclers;
  if (!buyerProfilesRes.error && buyerProfilesRes.data && buyerProfilesRes.data.length > 0) {
    const remoteRecyclers: RecyclerFacility[] = buyerProfilesRes.data.map((row) => ({
      id: String(row.id),
      name: String(row.organization || row.full_name || 'Registered Recycler'),
      city: String(row.city || 'Mumbai, MH'),
      state: 'India',
      address: String(row.city || 'Mumbai, MH'),
      verification_status: row.is_authorised ? 'AUTHORISED' : 'PENDING_REVIEW',
      is_authorised: Boolean(row.is_authorised),
      license_number: row.license_number ? String(row.license_number) : 'PENDING-VERIFICATION',
      issuing_authority: 'CPCB',
      license_valid_until: row.is_authorised ? '2028-12-31' : 'Pending',
      supported_categories: ['IT_TELECOM', 'SMALL_EQUIPMENT', 'CONSUMER_APPLIANCES'],
      capacity_tpa: 1500,
      contact_email: String(row.email || ''),
    }));
    nextRecyclers = mergeByKey(remoteRecyclers, baseState.recyclers, (r) => r.id);
  }

  return {
    ...baseState,
    priceBenchmarks: nextPriceBenchmarks,
    devices: nextDevices,
    lots: nextLots,
    certificates: nextCertificates,
    recyclers: nextRecyclers,
  };
}

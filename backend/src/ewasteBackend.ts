import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AcceptConfirmedOfferResult,
  AnalyzeDevicePhotoRequest,
  AnalyzeDevicePhotoResponse,
  AppRole,
  CollectionLot,
  ConfirmHandoverReceipt,
  ConfirmedOffer,
  Device,
  DeviceCategory,
  DeviceStatus,
  IndicativeRate,
  InitiateHandoverResult,
  LifecycleEvent,
  LifecycleSummary,
  Profile,
  RecyclerProfile,
  RegisterDeviceInput,
  SubmitConfirmedOfferInput,
  VerificationStatus,
} from "./types.ts";

const DEVICE_PHOTOS_BUCKET = "device-photos";

function unwrap<T>(
  result: { data: T | null; error: { message: string } | null },
  context: string,
): T {
  if (result.error) {
    throw new Error(`${context}: ${result.error.message}`);
  }
  if (result.data === null) {
    throw new Error(`${context}: unexpected empty response`);
  }
  return result.data;
}

/**
 * Typed Supabase backend workflow & data layer for PS 03.
 * All privileged state transitions run via Postgres RLS + SECURITY DEFINER RPCs
 * and Supabase Edge Functions (zero external Node/Python server).
 */
export function createEwasteBackend(supabase: SupabaseClient) {
  async function requireAuthSession(): Promise<{
    userId: string;
    role: AppRole;
  }> {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      throw new Error("Authentication required");
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const jwtRole = sessionData.session?.user?.app_metadata?.user_role as
      | AppRole
      | undefined;

    if (jwtRole) {
      return { userId: data.user.id, role: jwtRole };
    }

    const { data: roleRow, error: roleErr } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", data.user.id)
      .single();

    if (roleErr || !roleRow) {
      return { userId: data.user.id, role: "generator" };
    }

    return { userId: data.user.id, role: roleRow.role as AppRole };
  }

  async function appendLifecycleEvent(params: {
    device_id: string;
    lot_id?: string | null;
    event_type: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    const { userId, role } = await requireAuthSession();
    const { error } = await supabase.from("lifecycle_events").insert({
      device_id: params.device_id,
      lot_id: params.lot_id ?? null,
      actor_id: userId,
      actor_role: role,
      event_type: params.event_type,
      metadata: params.metadata ?? {},
    });
    if (error) {
      throw new Error(`appendLifecycleEvent failed: ${error.message}`);
    }
  }

  return {
    // ------------------------------------------------------------------------
    // Auth & Profiles
    // ------------------------------------------------------------------------
    async signUpWithRole(params: {
      email: string;
      password: string;
      role: Exclude<AppRole, "admin">;
      full_name?: string;
      phone?: string;
      city?: string;
      address?: string;
    }) {
      const { data, error } = await supabase.auth.signUp({
        email: params.email,
        password: params.password,
        options: {
          data: {
            role: params.role,
            full_name: params.full_name ?? "",
            phone: params.phone ?? "",
            city: params.city ?? "",
            address: params.address ?? "",
          },
        },
      });
      if (error) throw new Error(`Sign up failed: ${error.message}`);
      return data;
    },

    async signIn(email: string, password: string) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw new Error(`Sign in failed: ${error.message}`);
      return data;
    },

    async signOut() {
      const { error } = await supabase.auth.signOut();
      if (error) throw new Error(`Sign out failed: ${error.message}`);
    },

    getCurrentIdentity: requireAuthSession,

    async getMyProfile(): Promise<Profile> {
      const { userId } = await requireAuthSession();
      const res = await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", userId)
        .single();
      return unwrap(res, "getMyProfile");
    },

    async updateMyProfile(
      patch: Partial<Omit<Profile, "user_id">>,
    ): Promise<Profile> {
      const { userId } = await requireAuthSession();
      const res = await supabase
        .from("profiles")
        .update(patch)
        .eq("user_id", userId)
        .select("*")
        .single();
      return unwrap(res, "updateMyProfile");
    },

    // ------------------------------------------------------------------------
    // Storage & AI Photo Analysis (Edge Function)
    // ------------------------------------------------------------------------
    async uploadDevicePhoto(
      file: Blob | ArrayBuffer | Uint8Array,
      fileName: string,
      contentType = "image/jpeg",
    ): Promise<string> {
      const { userId } = await requireAuthSession();
      const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
      const objectPath = `${userId}/${Date.now()}-${safeName}`;

      const { error } = await supabase.storage
        .from(DEVICE_PHOTOS_BUCKET)
        .upload(objectPath, file, { contentType, upsert: false });

      if (error) {
        throw new Error(`uploadDevicePhoto failed: ${error.message}`);
      }

      const { data } = supabase.storage
        .from(DEVICE_PHOTOS_BUCKET)
        .getPublicUrl(objectPath);

      return data.publicUrl;
    },

    async analyzeDevicePhoto(
      payload: AnalyzeDevicePhotoRequest,
    ): Promise<AnalyzeDevicePhotoResponse> {
      const { data, error } =
        await supabase.functions.invoke<AnalyzeDevicePhotoResponse>(
          "analyze-device-photo",
          { body: payload },
        );
      if (error) {
        throw new Error(`analyzeDevicePhoto failed: ${error.message}`);
      }
      if (!data) {
        throw new Error("analyzeDevicePhoto returned empty payload");
      }
      return data;
    },

    // ------------------------------------------------------------------------
    // Generator / Device Catalogue
    // ------------------------------------------------------------------------
    async listDevices(filters?: {
      status?: DeviceStatus;
      category?: DeviceCategory;
      lot_id?: string;
    }): Promise<Device[]> {
      let query = supabase
        .from("devices")
        .select("*")
        .order("created_at", { ascending: false });

      if (filters?.status) query = query.eq("status", filters.status);
      if (filters?.category) query = query.eq("category", filters.category);
      if (filters?.lot_id) query = query.eq("lot_id", filters.lot_id);

      return unwrap(await query, "listDevices");
    },

    async registerDevice(input: RegisterDeviceInput): Promise<Device> {
      const { userId } = await requireAuthSession();
      const initialStatus: DeviceStatus = input.request_pickup_immediately
        ? "PICKUP_REQUESTED"
        : "REGISTERED";

      const device = unwrap(
        await supabase
          .from("devices")
          .insert({
            owner_id: userId,
            title: input.title,
            category: input.category,
            estimated_weight_kg: input.estimated_weight_kg,
            photo_url: input.photo_url ?? null,
            ai_hazard_flags: input.ai_hazard_flags ?? [],
            status: initialStatus,
          })
          .select("*")
          .single(),
        "registerDevice",
      );

      await appendLifecycleEvent({
        device_id: device.id,
        event_type:
          initialStatus === "PICKUP_REQUESTED"
            ? "PICKUP_REQUESTED"
            : "DEVICE_REGISTERED",
        metadata: {
          tracking_code: device.tracking_code,
          category: device.category,
          estimated_weight_kg: device.estimated_weight_kg,
        },
      });

      return device;
    },

    async requestPickup(deviceId: string): Promise<Device> {
      const device = unwrap(
        await supabase
          .from("devices")
          .update({ status: "PICKUP_REQUESTED" })
          .eq("id", deviceId)
          .eq("status", "REGISTERED")
          .select("*")
          .single(),
        "requestPickup",
      );

      await appendLifecycleEvent({
        device_id: device.id,
        event_type: "PICKUP_REQUESTED",
        metadata: { tracking_code: device.tracking_code },
      });

      return device;
    },

    // ------------------------------------------------------------------------
    // Indicative Market Benchmarks (Strictly Separate from Confirmed Offers)
    // ------------------------------------------------------------------------
    async listIndicativeRates(
      category?: DeviceCategory,
    ): Promise<IndicativeRate[]> {
      let query = supabase
        .from("indicative_rates")
        .select("*")
        .order("effective_date", { ascending: false });

      if (category) query = query.eq("category", category);
      return unwrap(await query, "listIndicativeRates");
    },

    // ------------------------------------------------------------------------
    // Collector Workflows (Transactional SECURITY DEFINER RPCs)
    // ------------------------------------------------------------------------
    async createCollectionLot(deviceIds: string[]): Promise<CollectionLot> {
      const res = await supabase.rpc("create_collection_lot", {
        p_device_ids: deviceIds,
      });
      return unwrap(res, "createCollectionLot");
    },

    async listCollectionLots(): Promise<CollectionLot[]> {
      const res = await supabase
        .from("collection_lots")
        .select("*")
        .order("created_at", { ascending: false });
      return unwrap(res, "listCollectionLots");
    },

    async listConfirmedOffersForLot(lotId: string): Promise<ConfirmedOffer[]> {
      const res = await supabase
        .from("confirmed_offers")
        .select("*")
        .eq("lot_id", lotId)
        .order("created_at", { ascending: false });
      return unwrap(res, "listConfirmedOffersForLot");
    },

    async acceptConfirmedOffer(
      offerId: string,
    ): Promise<AcceptConfirmedOfferResult> {
      const res = await supabase.rpc("accept_confirmed_offer", {
        p_offer_id: offerId,
      });
      return unwrap(res, "acceptConfirmedOffer");
    },

    async initiateHandover(lotId: string): Promise<InitiateHandoverResult> {
      const res = await supabase.rpc("initiate_handover", {
        p_lot_id: lotId,
      });
      return unwrap(res, "initiateHandover");
    },

    // ------------------------------------------------------------------------
    // Recycler Portal & Verification Guardrails
    // ------------------------------------------------------------------------
    async listRecyclers(options?: {
      includeUnverified?: boolean;
      city?: string;
    }): Promise<RecyclerProfile[]> {
      let query = supabase
        .from("recycler_profiles")
        .select("*")
        .order("facility_name", { ascending: true });

      // Non-negotiable rule: default filter is AUTHORISED unless caller opts in
      if (!options?.includeUnverified) {
        query = query.eq("verification_status", "AUTHORISED");
      }
      if (options?.city) {
        query = query.ilike("city", `%${options.city}%`);
      }

      return unwrap(await query, "listRecyclers");
    },

    async getMyRecyclerProfile(): Promise<RecyclerProfile | null> {
      const { userId } = await requireAuthSession();
      const { data, error } = await supabase
        .from("recycler_profiles")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) {
        throw new Error(`getMyRecyclerProfile failed: ${error.message}`);
      }
      return data;
    },

    async submitConfirmedOffer(
      input: SubmitConfirmedOfferInput,
    ): Promise<ConfirmedOffer> {
      // Defense-in-depth alongside Postgres RLS policy
      const { data: recycler, error: rErr } = await supabase
        .from("recycler_profiles")
        .select("id, verification_status")
        .eq("id", input.recycler_id)
        .single();

      if (rErr || !recycler) {
        throw new Error("Recycler profile not found");
      }
      if (recycler.verification_status !== "AUTHORISED") {
        throw new Error(
          `Only AUTHORISED recyclers can submit confirmed offers (current status: ${recycler.verification_status})`,
        );
      }

      const res = await supabase
        .from("confirmed_offers")
        .insert({
          lot_id: input.lot_id,
          recycler_id: input.recycler_id,
          offered_amount_inr: input.offered_amount_inr,
          price_per_kg_inr: input.price_per_kg_inr,
          expires_at: input.expires_at,
          status: "PENDING",
        })
        .select("*")
        .single();

      return unwrap(res, "submitConfirmedOffer");
    },

    async confirmHandover(
      lotId: string,
      otp: string,
      actualWeightKg: number,
    ): Promise<ConfirmHandoverReceipt> {
      const res = await supabase.rpc("confirm_handover", {
        p_lot_id: lotId,
        p_otp: otp,
        p_actual_weight_kg: actualWeightKg,
      });
      return unwrap(res, "confirmHandover");
    },

    async certifyDeviceRecycled(deviceId: string): Promise<Device> {
      const device = unwrap(
        await supabase
          .from("devices")
          .update({ status: "RECYCLED_CERTIFIED" })
          .eq("id", deviceId)
          .eq("status", "HANDED_OVER_TO_RECYCLER")
          .select("*")
          .single(),
        "certifyDeviceRecycled",
      );

      await appendLifecycleEvent({
        device_id: device.id,
        lot_id: device.lot_id,
        event_type: "RECYCLED_CERTIFIED",
        metadata: {
          tracking_code: device.tracking_code,
          actual_weight_kg: device.actual_weight_kg,
        },
      });

      return device;
    },

    // ------------------------------------------------------------------------
    // Admin Verification
    // ------------------------------------------------------------------------
    async setRecyclerVerificationStatus(
      recyclerId: string,
      verificationStatus: VerificationStatus,
    ): Promise<RecyclerProfile> {
      const res = await supabase
        .from("recycler_profiles")
        .update({ verification_status: verificationStatus })
        .eq("id", recyclerId)
        .select("*")
        .single();
      return unwrap(res, "setRecyclerVerificationStatus");
    },

    // ------------------------------------------------------------------------
    // Lifecycle Audit Timeline & KPIs
    // ------------------------------------------------------------------------
    async getDeviceLifecycleEvents(
      deviceId: string,
    ): Promise<LifecycleEvent[]> {
      const res = await supabase
        .from("lifecycle_events")
        .select("*")
        .eq("device_id", deviceId)
        .order("created_at", { ascending: true });
      return unwrap(res, "getDeviceLifecycleEvents");
    },

    async getLifecycleSummary(): Promise<LifecycleSummary> {
      const [devicesRes, lotsRes] = await Promise.all([
        supabase
          .from("devices")
          .select("status, estimated_weight_kg, actual_weight_kg"),
        supabase
          .from("collection_lots")
          .select("status")
          .in("status", ["OPEN", "IN_TRANSIT"]),
      ]);

      const devices = unwrap(devicesRes, "getLifecycleSummary(devices)");
      const activeLots = unwrap(lotsRes, "getLifecycleSummary(lots)");

      const totalDevices = devices.length;
      const certifiedDevices = devices.filter(
        (d) => d.status === "RECYCLED_CERTIFIED",
      ).length;
      const handedOverOrCertifiedDevices = devices.filter(
        (d) =>
          d.status === "HANDED_OVER_TO_RECYCLER" ||
          d.status === "RECYCLED_CERTIFIED",
      ).length;

      const totalEstimatedKg = devices.reduce(
        (sum, d) => sum + Number(d.estimated_weight_kg ?? 0),
        0,
      );
      const totalActualDivertedKg = devices
        .filter(
          (d) =>
            d.status === "HANDED_OVER_TO_RECYCLER" ||
            d.status === "RECYCLED_CERTIFIED",
        )
        .reduce(
          (sum, d) =>
            sum + Number(d.actual_weight_kg ?? d.estimated_weight_kg ?? 0),
          0,
        );

      const formalRecyclingPercent =
        totalDevices > 0
          ? Math.round((handedOverOrCertifiedDevices / totalDevices) * 1000) /
            10
          : 0;

      return {
        totalDevices,
        certifiedDevices,
        handedOverOrCertifiedDevices,
        totalEstimatedKg: Math.round(totalEstimatedKg * 100) / 100,
        totalActualDivertedKg: Math.round(totalActualDivertedKg * 100) / 100,
        formalRecyclingPercent,
        activeLotsCount: activeLots.length,
      };
    },
  };
}

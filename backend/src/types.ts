// 1:1 TypeScript contract matching backend/supabase/migrations/001_init.sql

export type AppRole = "generator" | "collector" | "recycler" | "admin";

export type DeviceCategory =
  | "IT_TELECOM"
  | "CONSUMER_APPLIANCES"
  | "SMALL_EQUIPMENT"
  | "LARGE_EQUIPMENT"
  | "LIGHTING"
  | "MEDICAL_LAB";

export type DeviceStatus =
  | "REGISTERED"
  | "PICKUP_REQUESTED"
  | "IN_COLLECTION_LOT"
  | "PICKED_UP"
  | "HANDED_OVER_TO_RECYCLER"
  | "RECYCLED_CERTIFIED";

export type VerificationStatus = "UNVERIFIED" | "PENDING_REVIEW" | "AUTHORISED";

export type OfferStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "EXPIRED";

export type CollectionLotStatus = "OPEN" | "IN_TRANSIT" | "DELIVERED";

export interface UserRoleRecord {
  id: string;
  user_id: string;
  role: AppRole;
}

export interface Profile {
  user_id: string;
  full_name: string | null;
  phone: string | null;
  city: string | null;
  address: string | null;
}

export interface RecyclerProfile {
  id: string;
  user_id: string | null;
  facility_name: string;
  city: string;
  supported_categories: DeviceCategory[];
  verification_status: VerificationStatus;
  license_number: string | null;
  issuing_authority: string | null;
  license_valid_until: string | null;
}

export interface Device {
  id: string;
  tracking_code: string;
  owner_id: string;
  title: string;
  category: DeviceCategory;
  estimated_weight_kg: number;
  actual_weight_kg: number | null;
  photo_url: string | null;
  ai_hazard_flags: string[];
  status: DeviceStatus;
  lot_id: string | null;
  created_at: string;
}

export interface CollectionLot {
  id: string;
  lot_code: string;
  collector_id: string;
  assigned_recycler_id: string | null;
  total_estimated_weight_kg: number;
  status: CollectionLotStatus;
  handover_otp_hash: string | null;
  otp_expires_at: string | null;
  created_at: string;
}

export interface IndicativeRate {
  id: string;
  category: DeviceCategory;
  price_per_unit: number;
  unit: string;
  source: string;
  effective_date: string;
}

export interface ConfirmedOffer {
  id: string;
  lot_id: string;
  recycler_id: string;
  offered_amount_inr: number;
  price_per_kg_inr: number;
  status: OfferStatus;
  expires_at: string;
  created_at: string;
}

export interface LifecycleEvent {
  id: string;
  device_id: string;
  lot_id: string | null;
  actor_id: string;
  actor_role: AppRole;
  event_type: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AnalyzeDevicePhotoRequest {
  photo_url?: string;
  image_base64?: string;
  mime_type?: string;
}

export interface AnalyzeDevicePhotoResponse {
  suggested_category: DeviceCategory;
  estimated_weight_kg: number;
  hazard_flags: string[];
  confidence: number;
}

export interface AcceptConfirmedOfferResult {
  lot: CollectionLot;
  offer: ConfirmedOffer;
  recycler: {
    id: string;
    facility_name: string;
    verification_status: VerificationStatus;
    license_number: string | null;
  };
}

export interface InitiateHandoverResult {
  lot_id: string;
  otp: string;
  expires_at: string;
}

export interface ConfirmHandoverReceipt {
  lot_id: string;
  lot_code: string;
  status: CollectionLotStatus;
  recycler_id: string;
  facility_name: string;
  license_number: string | null;
  total_estimated_weight_kg: number;
  actual_weight_kg: number;
  device_count: number;
  confirmed_at: string;
}

export interface RegisterDeviceInput {
  title: string;
  category: DeviceCategory;
  estimated_weight_kg: number;
  photo_url?: string | null;
  ai_hazard_flags?: string[];
  request_pickup_immediately?: boolean;
}

export interface SubmitConfirmedOfferInput {
  lot_id: string;
  recycler_id: string;
  offered_amount_inr: number;
  price_per_kg_inr: number;
  expires_at: string;
}

export interface LifecycleSummary {
  totalDevices: number;
  certifiedDevices: number;
  handedOverOrCertifiedDevices: number;
  totalEstimatedKg: number;
  totalActualDivertedKg: number;
  formalRecyclingPercent: number;
  activeLotsCount: number;
}

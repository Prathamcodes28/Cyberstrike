export type AppRole = 'seller' | 'admin' | 'buyer';

export type DeviceCategory =
  | 'IT_TELECOM'
  | 'CONSUMER_APPLIANCES'
  | 'SMALL_EQUIPMENT'
  | 'LARGE_EQUIPMENT'
  | 'LIGHTING'
  | 'MEDICAL_LAB';

export type DeviceStatus =
  | 'REGISTERED'
  | 'PICKUP_REQUESTED'
  | 'IN_COLLECTION_LOT'
  | 'PICKED_UP'
  | 'HANDED_OVER_TO_RECYCLER'
  | 'RECYCLED_CERTIFIED';

export type VerificationStatus = 'UNVERIFIED' | 'PENDING_REVIEW' | 'AUTHORISED';

export type OfferStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED';

export type LotStatus =
  | 'OPEN'
  | 'OFFER_ACCEPTED'
  | 'HANDOVER_PENDING'
  | 'HANDED_OVER'
  | 'RECYCLED';

export type NavSectionId =
  | 'dashboard'
  | 'intake'
  | 'lots'
  | 'handover'
  | 'directory';

export type DemoPersonaId =
  | 'seller'
  | 'admin'
  | 'buyer_authorised'
  | 'buyer_unverified';

export interface DemoPersona {
  id: DemoPersonaId;
  role: AppRole;
  label: string;
  shortLabel: string;
  actorName: string;
  organization: string;
  city: string;
  recyclerId?: string;
  recommendedSection: NavSectionId;
}

export type ConditionGrade = 'GRADE_A' | 'GRADE_B' | 'GRADE_C';

export type DeductionReason =
  | 'WEIGHT_DISCREPANCY'
  | 'MISSING_COMPONENTS'
  | 'HAZARDOUS_DAMAGE'
  | 'NONE';

export type DualOfferStatus =
  | 'INDICATIVE_ONLY'
  | 'CONFIRMED_PENDING_APPROVAL'
  | 'CONFIRMED_ACCEPTED';

export interface PriceBenchmark {
  id: string;
  category: DeviceCategory | string;
  unit: 'per_kg' | 'per_unit';
  rate_per_unit: number;
  source_name: string;
  last_updated_at: string;
  is_stale?: boolean;
}

export interface DeviceRecord {
  id: string;
  tracking_code: string;
  name: string;
  brand_model: string;
  category: DeviceCategory;
  unit_count: number;
  estimated_weight_kg: number;
  actual_weight_kg?: number;
  specifications: string;
  hazard_flags: string[];
  photo_url: string;
  status: DeviceStatus;
  location: string;
  generator_name: string;
  lot_id?: string;
  lot_code?: string;
  created_at: string;
  ai_confidence?: number;
  recyclability_score?: number;
  gemini_summary?: string;
  pickup_sla?: string;
  drop_sla?: string;
  condition_grade?: ConditionGrade;
  indicative_price?: number;
  confirmed_price?: number | null;
  company_cost_inr?: number;
  buyer_price_inr?: number;
  verified_quantity?: number | null;
  deduction_reason?: DeductionReason | null;
  deduction_proof_url?: string | null;
  offer_status?: DualOfferStatus;
}

export interface LifecycleEvent {
  id: string;
  device_id: string;
  tracking_code: string;
  status: DeviceStatus;
  actor_name: string;
  actor_role: AppRole;
  timestamp: string;
  location: string;
  weight_kg?: number;
  notes: string;
}

export interface CollectionLot {
  id: string;
  lot_code: string;
  title: string;
  collector_name: string;
  collector_location: string;
  primary_category: DeviceCategory;
  device_ids: string[];
  total_units: number;
  total_estimated_weight_kg: number;
  total_actual_weight_kg?: number;
  specifications_summary: string;
  images: string[];
  status: LotStatus;
  handover_otp?: string;
  otp_expires_at?: string;
  accepted_offer_id?: string;
  recycler_id?: string;
  created_at: string;
  handover_completed_at?: string;
  condition_grade?: ConditionGrade;
  indicative_price?: number;
  confirmed_price?: number | null;
  company_cost_inr: number;
  buyer_lot_price: number;
  verified_quantity?: number | null;
  verified_grade?: ConditionGrade | null;
  deduction_reason?: DeductionReason | null;
  deduction_proof_url?: string | null;
  offer_status?: DualOfferStatus;
}

export interface IndicativeBenchmark {
  id: string;
  category: DeviceCategory;
  min_rate_inr_kg: number;
  max_rate_inr_kg: number;
  median_rate_inr_kg: number;
  source: string;
  effective_date: string;
  unit: 'INR/kg';
  notes: string;
}

export interface ConfirmedOffer {
  id: string;
  lot_id: string;
  lot_code: string;
  recycler_id: string;
  recycler_name: string;
  recycler_license: string;
  verification_status: VerificationStatus;
  rate_per_kg_inr: number;
  total_offer_inr: number;
  valid_until: string;
  status: OfferStatus;
  notes: string;
  created_at: string;
}

export interface RecyclerFacility {
  id: string;
  name: string;
  city: string;
  state: string;
  address: string;
  verification_status: VerificationStatus;
  is_authorised: boolean;
  license_number: string;
  issuing_authority: 'CPCB' | 'MPCB' | 'GPCB';
  license_valid_until: string;
  supported_categories: DeviceCategory[];
  capacity_tpa: number;
  contact_email: string;
}

export interface HandoverCertificate {
  certificate_id: string;
  lot_code: string;
  issued_at: string;
  collector_name: string;
  collector_location: string;
  recycler_name: string;
  recycler_license: string;
  issuing_authority: string;
  estimated_weight_kg: number;
  actual_weight_kg: number;
  variance_kg: number;
  variance_pct: number;
  devices_count: number;
  total_units?: number;
  tracking_codes: string[];
  otp_verified: boolean;
  indicative_price_inr?: number;
  confirmed_price_inr?: number | null;
  company_cost_inr?: number;
  buyer_invoice_inr?: number | null;
  deduction_reason?: DeductionReason | null;
}

export interface PhotoAnalysisResult {
  suggested_category: DeviceCategory;
  estimated_weight_kg: number;
  condition_grade?: ConditionGrade;
  recyclability_score?: number;
  hazard_flags: string[];
  confidence: number;
  detected_label: string;
  suggested_brand_model: string;
  estimated_company_cost_inr?: number;
  indicative_price?: number;
  buyer_estimated_price_inr?: number;
  benchmark_rate?: number;
  multiplier?: number;
  analysis_summary?: string;
  model_used?: string;
}

export interface EwastePlatformState {
  devices: DeviceRecord[];
  lifecycleEvents: LifecycleEvent[];
  lots: CollectionLot[];
  benchmarks: IndicativeBenchmark[];
  priceBenchmarks: PriceBenchmark[];
  offers: ConfirmedOffer[];
  recyclers: RecyclerFacility[];
  certificates: HandoverCertificate[];
}

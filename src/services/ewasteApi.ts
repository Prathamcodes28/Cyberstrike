import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AppRole,
  CollectionLot,
  ConfirmedOffer,
  DemoPersona,
  DeviceCategory,
  DeviceRecord,
  DeviceStatus,
  EwastePlatformState,
  HandoverCertificate,
  IndicativeBenchmark,
  LifecycleEvent,
  PhotoAnalysisResult,
  RecyclerFacility,
  VerificationStatus,
} from '../types/ewaste';
import { SAMPLE_DEVICE_PHOTOS } from '../utils/deviceGraphics';

export const USE_MOCK_DATA = true;

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseClient: SupabaseClient | null =
  !USE_MOCK_DATA && supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null;

export const DEMO_PERSONAS: DemoPersona[] = [
  {
    id: 'generator',
    role: 'generator',
    label: 'Generator (Household/IT)',
    shortLabel: 'Generator',
    actorName: 'Aarav Mehta',
    organization: 'BKC FinTech Campus',
    city: 'Mumbai, MH',
    recommendedSection: 'intake',
  },
  {
    id: 'collector',
    role: 'collector',
    label: 'Collector (Aggregator)',
    shortLabel: 'Collector',
    actorName: 'Rohan Kulkarni',
    organization: 'Sahyadri E-Waste Aggregators',
    city: 'Andheri East, Mumbai',
    recommendedSection: 'lots',
  },
  {
    id: 'recycler_authorised',
    role: 'recycler',
    label: 'Recycler (Authorised — GreenCycle CPCB)',
    shortLabel: 'Recycler · Authorised',
    actorName: 'Dr. Kavita Deshmukh',
    organization: 'GreenCycle Recovery Pvt. Ltd.',
    city: 'Taloja MIDC, Navi Mumbai',
    recyclerId: 'rec-greencycle',
    recommendedSection: 'handover',
  },
  {
    id: 'recycler_unverified',
    role: 'recycler',
    label: 'Recycler (Unverified — Metro Scrap Co.)',
    shortLabel: 'Recycler · Unverified',
    actorName: 'Imran Shaikh',
    organization: 'Metro Scrap Co.',
    city: 'Kurla West, Mumbai',
    recyclerId: 'rec-metro-scrap',
    recommendedSection: 'handover',
  },
  {
    id: 'admin',
    role: 'admin',
    label: 'Admin (CPCB Verifier)',
    shortLabel: 'Admin',
    actorName: 'Suresh Iyer',
    organization: 'CPCB / MPCB Compliance Desk',
    city: 'Mumbai Regional Office',
    recommendedSection: 'directory',
  },
];

const INITIAL_RECYCLERS: RecyclerFacility[] = [
  {
    id: 'rec-greencycle',
    name: 'GreenCycle Recovery Pvt. Ltd.',
    city: 'Navi Mumbai',
    state: 'Maharashtra',
    address: 'Plot E-42, Taloja MIDC Phase II, Navi Mumbai 410208',
    verification_status: 'AUTHORISED',
    license_number: 'CPCB/EW-R/2026/MH-0142',
    issuing_authority: 'CPCB',
    license_valid_until: '2028-09-30',
    supported_categories: ['IT_TELECOM', 'SMALL_EQUIPMENT', 'CONSUMER_APPLIANCES', 'MEDICAL_LAB'],
    capacity_tpa: 4800,
    contact_email: 'compliance@greencycle.in',
  },
  {
    id: 'rec-sahyog-pune',
    name: 'Sahyog Circular Metals LLP',
    city: 'Pune',
    state: 'Maharashtra',
    address: 'Sector 7, Bhosari MIDC, Pimpri-Chinchwad, Pune 411026',
    verification_status: 'AUTHORISED',
    license_number: 'MPCB/RO-PUNE/EW-2025/0419',
    issuing_authority: 'MPCB',
    license_valid_until: '2027-12-31',
    supported_categories: ['IT_TELECOM', 'LARGE_EQUIPMENT', 'CONSUMER_APPLIANCES'],
    capacity_tpa: 3200,
    contact_email: 'desk@sahyogmetals.in',
  },
  {
    id: 'rec-deccan-lamps',
    name: 'Deccan Hazardous & Lamp Recovery',
    city: 'Thane',
    state: 'Maharashtra',
    address: 'Unit 14, TTC Industrial Area, Rabale, Thane 400701',
    verification_status: 'PENDING_REVIEW',
    license_number: 'MPCB/APP-2026/TH-7712',
    issuing_authority: 'MPCB',
    license_valid_until: '2027-03-15',
    supported_categories: ['LIGHTING', 'SMALL_EQUIPMENT', 'MEDICAL_LAB'],
    capacity_tpa: 1200,
    contact_email: 'audit@deccanrecovery.in',
  },
  {
    id: 'rec-metro-scrap',
    name: 'Metro Scrap Co.',
    city: 'Mumbai',
    state: 'Maharashtra',
    address: 'Gala 9, Bail Bazaar Yard, Kurla West, Mumbai 400070',
    verification_status: 'UNVERIFIED',
    license_number: 'NOT-REGISTERED',
    issuing_authority: 'MPCB',
    license_valid_until: 'Unverified',
    supported_categories: ['IT_TELECOM', 'SMALL_EQUIPMENT', 'LARGE_EQUIPMENT'],
    capacity_tpa: 600,
    contact_email: 'ops@metroscrap.example',
  },
];

const INITIAL_BENCHMARKS: IndicativeBenchmark[] = [
  {
    id: 'bm-it',
    category: 'IT_TELECOM',
    min_rate_inr_kg: 165,
    max_rate_inr_kg: 245,
    median_rate_inr_kg: 205,
    source: 'CPCB Benchmark Q4 2026',
    effective_date: '2026-10-01',
    unit: 'INR/kg',
    notes: 'High precious-metal PCB & copper yield; battery packs segregated prior to shredding.',
  },
  {
    id: 'bm-consumer',
    category: 'CONSUMER_APPLIANCES',
    min_rate_inr_kg: 62,
    max_rate_inr_kg: 94,
    median_rate_inr_kg: 78,
    source: 'MPCB Circular Price Index Q4 2026',
    effective_date: '2026-10-15',
    unit: 'INR/kg',
    notes: 'Includes CRT, LCD displays, and audio hardware; leaded glass recovery deduction applies.',
  },
  {
    id: 'bm-small',
    category: 'SMALL_EQUIPMENT',
    min_rate_inr_kg: 88,
    max_rate_inr_kg: 135,
    median_rate_inr_kg: 112,
    source: 'CPCB Benchmark Q4 2026',
    effective_date: '2026-10-01',
    unit: 'INR/kg',
    notes: 'Power banks, UPS units, routers, and Li-ion battery modules subject to hazard surcharge.',
  },
  {
    id: 'bm-large',
    category: 'LARGE_EQUIPMENT',
    min_rate_inr_kg: 48,
    max_rate_inr_kg: 74,
    median_rate_inr_kg: 61,
    source: 'EPR Portal Reference Schedule 2026',
    effective_date: '2026-11-01',
    unit: 'INR/kg',
    notes: 'Heavy steel chassis & compressor units; refrigerant recovery required before baling.',
  },
  {
    id: 'bm-lighting',
    category: 'LIGHTING',
    min_rate_inr_kg: 34,
    max_rate_inr_kg: 52,
    median_rate_inr_kg: 42,
    source: 'CPCB Mercury Lamp Schedule 2026',
    effective_date: '2026-09-20',
    unit: 'INR/kg',
    notes: 'CFL/fluorescent tubes require sealed mercury vapor distillation chambers.',
  },
  {
    id: 'bm-medical',
    category: 'MEDICAL_LAB',
    min_rate_inr_kg: 190,
    max_rate_inr_kg: 280,
    median_rate_inr_kg: 235,
    source: 'Maharashtra MedTech Circularity Index 2026',
    effective_date: '2026-11-10',
    unit: 'INR/kg',
    notes: 'Requires bio-decontamination clearance certificate prior to formal handover.',
  },
];

const INITIAL_DEVICES: DeviceRecord[] = [
  {
    id: 'dev-1',
    tracking_code: 'EW-2026-8492',
    name: 'Dell Latitude 5430 Fleet Batch (x4)',
    brand_model: 'Dell Latitude 5430',
    category: 'IT_TELECOM',
    estimated_weight_kg: 7.4,
    actual_weight_kg: 7.2,
    hazard_flags: ['Li-ion Battery', 'Brominated Flame Retardants'],
    photo_url: SAMPLE_DEVICE_PHOTOS.enterprise_laptop,
    status: 'RECYCLED_CERTIFIED',
    location: 'BKC FinTech Campus, Mumbai',
    generator_name: 'Aarav Mehta · BKC FinTech',
    lot_id: 'lot-101',
    lot_code: 'LOT-2026-101',
    created_at: '2026-12-02T09:15:00Z',
    ai_confidence: 0.96,
  },
  {
    id: 'dev-2',
    tracking_code: 'EW-2026-8510',
    name: 'Cisco Catalyst 2960X Rack Switch',
    brand_model: 'Cisco 2960X-48FPS',
    category: 'IT_TELECOM',
    estimated_weight_kg: 5.8,
    actual_weight_kg: 5.9,
    hazard_flags: ['Lead Solder PCB'],
    photo_url: SAMPLE_DEVICE_PHOTOS.server_rack,
    status: 'HANDED_OVER_TO_RECYCLER',
    location: 'Hinjewadi Phase II, Pune',
    generator_name: 'Neha Joshi · Deccan Cloud Ops',
    lot_id: 'lot-102',
    lot_code: 'LOT-2026-102',
    created_at: '2026-12-06T11:30:00Z',
    ai_confidence: 0.94,
  },
  {
    id: 'dev-3',
    tracking_code: 'EW-2026-8538',
    name: 'APC Smart-UPS 1500VA Battery Module',
    brand_model: 'APC SMT1500I',
    category: 'SMALL_EQUIPMENT',
    estimated_weight_kg: 18.6,
    hazard_flags: ['Li-ion Battery', 'Thermal Runaway Risk'],
    photo_url: SAMPLE_DEVICE_PHOTOS.lithium_ups,
    status: 'IN_COLLECTION_LOT',
    location: 'Lower Parel, Mumbai',
    generator_name: 'Aarav Mehta · BKC FinTech',
    lot_id: 'lot-104',
    lot_code: 'LOT-2026-104',
    created_at: '2026-12-10T14:20:00Z',
    ai_confidence: 0.97,
  },
  {
    id: 'dev-4',
    tracking_code: 'EW-2026-8541',
    name: 'HPE ProLiant DL360 Gen10 Blade',
    brand_model: 'HPE DL360 Gen10',
    category: 'IT_TELECOM',
    estimated_weight_kg: 14.2,
    hazard_flags: ['CMOS Lithium Cell', 'Heavy Metal Capacitor'],
    photo_url: SAMPLE_DEVICE_PHOTOS.server_rack,
    status: 'IN_COLLECTION_LOT',
    location: 'Andheri East, Mumbai',
    generator_name: 'Vikram Rao · Western Logistics',
    lot_id: 'lot-104',
    lot_code: 'LOT-2026-104',
    created_at: '2026-12-11T08:45:00Z',
    ai_confidence: 0.95,
  },
  {
    id: 'dev-5',
    tracking_code: 'EW-2026-8564',
    name: 'ViewSonic 17" CRT Industrial Monitor',
    brand_model: 'ViewSonic E70f',
    category: 'CONSUMER_APPLIANCES',
    estimated_weight_kg: 15.5,
    hazard_flags: ['Lead Glass', 'Phosphor Coating'],
    photo_url: SAMPLE_DEVICE_PHOTOS.crt_monitor,
    status: 'PICKUP_REQUESTED',
    location: 'Powai Tech Park, Mumbai',
    generator_name: 'Aarav Mehta · BKC FinTech',
    created_at: '2026-12-12T10:10:00Z',
    ai_confidence: 0.93,
  },
  {
    id: 'dev-6',
    tracking_code: 'EW-2026-8579',
    name: 'ThinkPad X1 Carbon Gen 9 (x3)',
    brand_model: 'Lenovo X1 Carbon',
    category: 'IT_TELECOM',
    estimated_weight_kg: 3.6,
    hazard_flags: ['Li-ion Battery'],
    photo_url: SAMPLE_DEVICE_PHOTOS.enterprise_laptop,
    status: 'PICKUP_REQUESTED',
    location: 'BKC FinTech Campus, Mumbai',
    generator_name: 'Aarav Mehta · BKC FinTech',
    created_at: '2026-12-13T16:05:00Z',
    ai_confidence: 0.98,
  },
  {
    id: 'dev-7',
    tracking_code: 'EW-2026-8592',
    name: 'Sysmex Hematology Lab Analyzer',
    brand_model: 'Sysmex XP-100',
    category: 'MEDICAL_LAB',
    estimated_weight_kg: 26.4,
    hazard_flags: ['Bio-Decontamination Cleared', 'PCB Heavy Metals'],
    photo_url: SAMPLE_DEVICE_PHOTOS.lab_analyzer,
    status: 'PICKUP_REQUESTED',
    location: 'Parel Clinical Hub, Mumbai',
    generator_name: 'Dr. Meera Nair · Sahyadri Diagnostics',
    created_at: '2026-12-14T07:50:00Z',
    ai_confidence: 0.91,
  },
  {
    id: 'dev-8',
    tracking_code: 'EW-2026-8604',
    name: 'Commercial Split AC Inverter Unit',
    brand_model: 'Daikin FTKM50',
    category: 'LARGE_EQUIPMENT',
    estimated_weight_kg: 38.0,
    hazard_flags: ['Refrigerant Recovery Needed', 'Capacitor Oil'],
    photo_url: SAMPLE_DEVICE_PHOTOS.server_rack,
    status: 'REGISTERED',
    location: 'Vashi Sector 17, Navi Mumbai',
    generator_name: 'Aarav Mehta · BKC FinTech',
    created_at: '2026-12-14T15:30:00Z',
    ai_confidence: 0.89,
  },
];

const INITIAL_LOTS: CollectionLot[] = [
  {
    id: 'lot-101',
    lot_code: 'LOT-2026-101',
    collector_name: 'Sahyadri E-Waste Aggregators',
    collector_location: 'Andheri East Hub, Mumbai',
    primary_category: 'IT_TELECOM',
    device_ids: ['dev-1'],
    total_estimated_weight_kg: 7.4,
    total_actual_weight_kg: 7.2,
    status: 'RECYCLED',
    accepted_offer_id: 'off-101',
    recycler_id: 'rec-greencycle',
    created_at: '2026-12-03T10:00:00Z',
    handover_completed_at: '2026-12-05T14:20:00Z',
  },
  {
    id: 'lot-102',
    lot_code: 'LOT-2026-102',
    collector_name: 'Sahyadri E-Waste Aggregators',
    collector_location: 'Hinjewadi Hub, Pune',
    primary_category: 'IT_TELECOM',
    device_ids: ['dev-2'],
    total_estimated_weight_kg: 5.8,
    total_actual_weight_kg: 5.9,
    status: 'HANDED_OVER',
    accepted_offer_id: 'off-102',
    recycler_id: 'rec-sahyog-pune',
    created_at: '2026-12-07T09:00:00Z',
    handover_completed_at: '2026-12-09T17:15:00Z',
  },
  {
    id: 'lot-104',
    lot_code: 'LOT-2026-104',
    collector_name: 'Sahyadri E-Waste Aggregators',
    collector_location: 'Andheri East Hub, Mumbai',
    primary_category: 'IT_TELECOM',
    device_ids: ['dev-3', 'dev-4'],
    total_estimated_weight_kg: 32.8,
    status: 'OPEN',
    created_at: '2026-12-12T12:30:00Z',
  },
];

const INITIAL_OFFERS: ConfirmedOffer[] = [
  {
    id: 'off-101',
    lot_id: 'lot-101',
    lot_code: 'LOT-2026-101',
    recycler_id: 'rec-greencycle',
    recycler_name: 'GreenCycle Recovery Pvt. Ltd.',
    recycler_license: 'CPCB/EW-R/2026/MH-0142',
    verification_status: 'AUTHORISED',
    rate_per_kg_inr: 215,
    total_offer_inr: 1591,
    valid_until: '2026-12-10T18:00:00Z',
    status: 'ACCEPTED',
    notes: 'Includes sealed battery containment & CPCB Form-6 manifest.',
    created_at: '2026-12-03T13:00:00Z',
  },
  {
    id: 'off-102',
    lot_id: 'lot-102',
    lot_code: 'LOT-2026-102',
    recycler_id: 'rec-sahyog-pune',
    recycler_name: 'Sahyog Circular Metals LLP',
    recycler_license: 'MPCB/RO-PUNE/EW-2025/0419',
    verification_status: 'AUTHORISED',
    rate_per_kg_inr: 220,
    total_offer_inr: 1276,
    valid_until: '2026-12-12T18:00:00Z',
    status: 'ACCEPTED',
    notes: 'Same-day Pune MIDC weighbridge settlement.',
    created_at: '2026-12-07T11:30:00Z',
  },
  {
    id: 'off-104-a',
    lot_id: 'lot-104',
    lot_code: 'LOT-2026-104',
    recycler_id: 'rec-greencycle',
    recycler_name: 'GreenCycle Recovery Pvt. Ltd.',
    recycler_license: 'CPCB/EW-R/2026/MH-0142',
    verification_status: 'AUTHORISED',
    rate_per_kg_inr: 185,
    total_offer_inr: 6068,
    valid_until: new Date(Date.now() + 18 * 3600 * 1000).toISOString(),
    status: 'PENDING',
    notes: 'Binding pickup from Andheri East; Li-ion thermal drums included.',
    created_at: '2026-12-13T09:40:00Z',
  },
  {
    id: 'off-104-b',
    lot_id: 'lot-104',
    lot_code: 'LOT-2026-104',
    recycler_id: 'rec-sahyog-pune',
    recycler_name: 'Sahyog Circular Metals LLP',
    recycler_license: 'MPCB/RO-PUNE/EW-2025/0419',
    verification_status: 'AUTHORISED',
    rate_per_kg_inr: 178,
    total_offer_inr: 5838,
    valid_until: new Date(Date.now() + 26 * 3600 * 1000).toISOString(),
    status: 'PENDING',
    notes: 'Linehaul pickup every Tuesday/Friday; net 24h NEFT payout.',
    created_at: '2026-12-13T14:10:00Z',
  },
];

const INITIAL_EVENTS: LifecycleEvent[] = [
  {
    id: 'evt-1',
    device_id: 'dev-1',
    tracking_code: 'EW-2026-8492',
    status: 'REGISTERED',
    actor_name: 'Aarav Mehta',
    actor_role: 'generator',
    timestamp: '2026-12-02T09:15:00Z',
    location: '19.0653° N, 72.8681° E · BKC, Mumbai',
    weight_kg: 7.4,
    notes: 'AI Vision scanned Dell Latitude 5430 batch; Li-ion hazard tagged.',
  },
  {
    id: 'evt-2',
    device_id: 'dev-1',
    tracking_code: 'EW-2026-8492',
    status: 'PICKUP_REQUESTED',
    actor_name: 'Aarav Mehta',
    actor_role: 'generator',
    timestamp: '2026-12-02T10:05:00Z',
    location: 'BKC FinTech Campus, Mumbai',
    weight_kg: 7.4,
    notes: 'Generator scheduled formal collector pickup.',
  },
  {
    id: 'evt-3',
    device_id: 'dev-1',
    tracking_code: 'EW-2026-8492',
    status: 'IN_COLLECTION_LOT',
    actor_name: 'Rohan Kulkarni',
    actor_role: 'collector',
    timestamp: '2026-12-03T10:00:00Z',
    location: 'Andheri East Hub, Mumbai',
    weight_kg: 7.4,
    notes: 'Aggregated into Collection Lot LOT-2026-101.',
  },
  {
    id: 'evt-4',
    device_id: 'dev-1',
    tracking_code: 'EW-2026-8492',
    status: 'HANDED_OVER_TO_RECYCLER',
    actor_name: 'Dr. Kavita Deshmukh',
    actor_role: 'recycler',
    timestamp: '2026-12-05T14:20:00Z',
    location: 'Taloja MIDC Gate 2 · Weighbridge #04',
    weight_kg: 7.2,
    notes: 'OTP custody transfer verified; digital Form-6 receipt issued.',
  },
  {
    id: 'evt-5',
    device_id: 'dev-1',
    tracking_code: 'EW-2026-8492',
    status: 'RECYCLED_CERTIFIED',
    actor_name: 'Dr. Kavita Deshmukh',
    actor_role: 'recycler',
    timestamp: '2026-12-07T16:45:00Z',
    location: 'GreenCycle Taloja MIDC Recovery Line',
    weight_kg: 7.2,
    notes: 'Copper, gold PCB & lithium cells formally recovered; EPR credit logged.',
  },
  {
    id: 'evt-6',
    device_id: 'dev-3',
    tracking_code: 'EW-2026-8538',
    status: 'REGISTERED',
    actor_name: 'Aarav Mehta',
    actor_role: 'generator',
    timestamp: '2026-12-10T14:20:00Z',
    location: '19.0022° N, 72.8300° E · Lower Parel, Mumbai',
    weight_kg: 18.6,
    notes: 'UPS Lithium Battery Pack registered via Gemini Vision intake.',
  },
  {
    id: 'evt-7',
    device_id: 'dev-3',
    tracking_code: 'EW-2026-8538',
    status: 'PICKUP_REQUESTED',
    actor_name: 'Aarav Mehta',
    actor_role: 'generator',
    timestamp: '2026-12-10T14:25:00Z',
    location: 'Lower Parel, Mumbai',
    weight_kg: 18.6,
    notes: 'Priority hazard pickup flagged for thermal containment.',
  },
  {
    id: 'evt-8',
    device_id: 'dev-3',
    tracking_code: 'EW-2026-8538',
    status: 'IN_COLLECTION_LOT',
    actor_name: 'Rohan Kulkarni',
    actor_role: 'collector',
    timestamp: '2026-12-12T12:30:00Z',
    location: 'Andheri East Hub, Mumbai',
    weight_kg: 18.6,
    notes: 'Bundled into LOT-2026-104 awaiting confirmed recycler offer acceptance.',
  },
  {
    id: 'evt-9',
    device_id: 'dev-4',
    tracking_code: 'EW-2026-8541',
    status: 'IN_COLLECTION_LOT',
    actor_name: 'Rohan Kulkarni',
    actor_role: 'collector',
    timestamp: '2026-12-12T12:30:00Z',
    location: 'Andheri East Hub, Mumbai',
    weight_kg: 14.2,
    notes: 'Bundled into LOT-2026-104 with thermal battery unit.',
  },
  {
    id: 'evt-10',
    device_id: 'dev-5',
    tracking_code: 'EW-2026-8564',
    status: 'PICKUP_REQUESTED',
    actor_name: 'Aarav Mehta',
    actor_role: 'generator',
    timestamp: '2026-12-12T10:25:00Z',
    location: 'Powai Tech Park, Mumbai',
    weight_kg: 15.5,
    notes: 'Lead-glass CRT monitor awaiting collector lot assignment.',
  },
];

const INITIAL_CERTIFICATES: HandoverCertificate[] = [
  {
    certificate_id: 'CERT-MH-2026-0101',
    lot_code: 'LOT-2026-101',
    issued_at: '2026-12-05T14:20:00Z',
    collector_name: 'Sahyadri E-Waste Aggregators',
    collector_location: 'Andheri East Hub, Mumbai',
    recycler_name: 'GreenCycle Recovery Pvt. Ltd.',
    recycler_license: 'CPCB/EW-R/2026/MH-0142',
    issuing_authority: 'CPCB',
    estimated_weight_kg: 7.4,
    actual_weight_kg: 7.2,
    variance_kg: -0.2,
    variance_pct: -2.7,
    devices_count: 1,
    tracking_codes: ['EW-2026-8492'],
    otp_verified: true,
  },
  {
    certificate_id: 'CERT-MH-2026-0102',
    lot_code: 'LOT-2026-102',
    issued_at: '2026-12-09T17:15:00Z',
    collector_name: 'Sahyadri E-Waste Aggregators',
    collector_location: 'Hinjewadi Hub, Pune',
    recycler_name: 'Sahyog Circular Metals LLP',
    recycler_license: 'MPCB/RO-PUNE/EW-2025/0419',
    issuing_authority: 'MPCB',
    estimated_weight_kg: 5.8,
    actual_weight_kg: 5.9,
    variance_kg: 0.1,
    variance_pct: 1.7,
    devices_count: 1,
    tracking_codes: ['EW-2026-8510'],
    otp_verified: true,
  },
];

export function createInitialPlatformState(): EwastePlatformState {
  return {
    devices: structuredClone(INITIAL_DEVICES),
    lifecycleEvents: structuredClone(INITIAL_EVENTS),
    lots: structuredClone(INITIAL_LOTS),
    benchmarks: structuredClone(INITIAL_BENCHMARKS),
    offers: structuredClone(INITIAL_OFFERS),
    recyclers: structuredClone(INITIAL_RECYCLERS),
    certificates: structuredClone(INITIAL_CERTIFICATES),
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function analyzeDevicePhoto(
  photoUrl: string,
  hint?: 'enterprise_laptop' | 'lithium_ups' | 'crt_monitor' | string
): Promise<PhotoAnalysisResult> {
  if (!USE_MOCK_DATA && supabaseClient) {
    const { data, error } = await supabaseClient.functions.invoke('analyze-device-photo', {
      body: { photoUrl },
    });
    if (error) throw new Error(error.message);
    return data as PhotoAnalysisResult;
  }

  await delay(1150);

  const lower = `${hint ?? ''} ${photoUrl}`.toLowerCase();

  if (lower.includes('lithium') || lower.includes('ups') || lower.includes('battery')) {
    return {
      suggested_category: 'SMALL_EQUIPMENT',
      estimated_weight_kg: 18.4,
      hazard_flags: ['Li-ion Battery', 'Thermal Runaway Risk', 'Electrolyte Seal'],
      confidence: 0.96,
      detected_label: 'Uninterruptible Power Supply (Lithium Battery Pack)',
      suggested_brand_model: 'APC Smart-UPS 1500VA',
    };
  }

  if (lower.includes('crt') || lower.includes('monitor') || lower.includes('cathode')) {
    return {
      suggested_category: 'CONSUMER_APPLIANCES',
      estimated_weight_kg: 15.8,
      hazard_flags: ['Lead Glass', 'Barium Oxide Funnel', 'Phosphor Coating'],
      confidence: 0.94,
      detected_label: 'Cathode Ray Tube (CRT) Display Terminal',
      suggested_brand_model: 'ViewSonic E70f 17" CRT',
    };
  }

  if (lower.includes('laptop') || lower.includes('enterprise') || lower.includes('latitude')) {
    return {
      suggested_category: 'IT_TELECOM',
      estimated_weight_kg: 2.1,
      hazard_flags: ['Li-ion Battery', 'Lead-Free Solder PCB'],
      confidence: 0.97,
      detected_label: 'Enterprise Notebook Computer (Aluminum Chassis)',
      suggested_brand_model: 'Dell Latitude 5430',
    };
  }

  if (lower.includes('medical') || lower.includes('lab') || lower.includes('analyzer')) {
    return {
      suggested_category: 'MEDICAL_LAB',
      estimated_weight_kg: 22.5,
      hazard_flags: ['Bio-Decontamination Required', 'Heavy Metal Sensor'],
      confidence: 0.91,
      detected_label: 'Clinical Diagnostic Benchtop Instrument',
      suggested_brand_model: 'Sysmex Bench Analyzer',
    };
  }

  if (lower.includes('lamp') || lower.includes('light') || lower.includes('cfl')) {
    return {
      suggested_category: 'LIGHTING',
      estimated_weight_kg: 1.4,
      hazard_flags: ['Mercury Vapor', 'Fragile Borosilicate Tube'],
      confidence: 0.92,
      detected_label: 'Industrial Fluorescent / LED Luminaire Assembly',
      suggested_brand_model: 'Philips T8 Industrial Array',
    };
  }

  return {
    suggested_category: 'IT_TELECOM',
    estimated_weight_kg: 4.2,
    hazard_flags: ['Li-ion Battery', 'Printed Circuit Board'],
    confidence: 0.93,
    detected_label: 'Electronic Hardware Assembly (AI Vision Scan)',
    suggested_brand_model: 'Scanned IT Asset',
  };
}

export async function registerDevice(
  state: EwastePlatformState,
  input: {
    name: string;
    brand_model: string;
    category: DeviceCategory;
    estimated_weight_kg: number;
    hazard_flags: string[];
    photo_url: string;
    location: string;
    ai_confidence?: number;
  },
  actor: { name: string; role: AppRole }
): Promise<{ nextState: EwastePlatformState; device: DeviceRecord }> {
  await delay(250);
  const seq = 8610 + state.devices.length;
  const trackingCode = `EW-2026-${seq}`;
  const now = new Date().toISOString();

  const newDevice: DeviceRecord = {
    id: `dev-${Date.now()}`,
    tracking_code: trackingCode,
    name: input.name,
    brand_model: input.brand_model,
    category: input.category,
    estimated_weight_kg: Number(input.estimated_weight_kg.toFixed(1)),
    hazard_flags: input.hazard_flags,
    photo_url: input.photo_url,
    status: 'REGISTERED',
    location: input.location,
    generator_name: actor.name,
    created_at: now,
    ai_confidence: input.ai_confidence,
  };

  const newEvent: LifecycleEvent = {
    id: `evt-${Date.now()}`,
    device_id: newDevice.id,
    tracking_code: trackingCode,
    status: 'REGISTERED',
    actor_name: actor.name,
    actor_role: actor.role,
    timestamp: now,
    location: input.location,
    weight_kg: newDevice.estimated_weight_kg,
    notes: `Device passport created via EcoTrace AI Intake (${Math.round((input.ai_confidence ?? 0.9) * 100)}% scan confidence).`,
  };

  return {
    device: newDevice,
    nextState: {
      ...state,
      devices: [newDevice, ...state.devices],
      lifecycleEvents: [newEvent, ...state.lifecycleEvents],
    },
  };
}

export async function requestPickup(
  state: EwastePlatformState,
  deviceId: string,
  actor: { name: string; role: AppRole }
): Promise<EwastePlatformState> {
  await delay(180);
  const target = state.devices.find((d) => d.id === deviceId);
  if (!target || target.status !== 'REGISTERED') {
    throw new Error('Pickup can only be requested for newly registered devices.');
  }

  const now = new Date().toISOString();
  const nextDevices = state.devices.map((d) =>
    d.id === deviceId ? { ...d, status: 'PICKUP_REQUESTED' as DeviceStatus } : d
  );

  const evt: LifecycleEvent = {
    id: `evt-${Date.now()}`,
    device_id: target.id,
    tracking_code: target.tracking_code,
    status: 'PICKUP_REQUESTED',
    actor_name: actor.name,
    actor_role: actor.role,
    timestamp: now,
    location: target.location,
    weight_kg: target.estimated_weight_kg,
    notes: 'Pickup requested for formal collector aggregation.',
  };

  return {
    ...state,
    devices: nextDevices,
    lifecycleEvents: [evt, ...state.lifecycleEvents],
  };
}

export async function createCollectionLot(
  state: EwastePlatformState,
  deviceIds: string[],
  actor: { name: string; organization: string; city: string }
): Promise<{ nextState: EwastePlatformState; lot: CollectionLot }> {
  await delay(240);
  if (deviceIds.length === 0) {
    throw new Error('Select at least one pickup-requested device to create a lot.');
  }

  const selected = state.devices.filter(
    (d) => deviceIds.includes(d.id) && d.status === 'PICKUP_REQUESTED'
  );
  if (selected.length === 0) {
    throw new Error('Selected devices are no longer eligible for collection lot creation.');
  }

  const lotSeq = 105 + state.lots.length;
  const lotCode = `LOT-2026-${lotSeq}`;
  const lotId = `lot-${Date.now()}`;
  const now = new Date().toISOString();
  const totalWeight = Number(
    selected.reduce((sum, d) => sum + d.estimated_weight_kg, 0).toFixed(1)
  );

  const newLot: CollectionLot = {
    id: lotId,
    lot_code: lotCode,
    collector_name: actor.organization,
    collector_location: actor.city,
    primary_category: selected[0].category,
    device_ids: selected.map((d) => d.id),
    total_estimated_weight_kg: totalWeight,
    status: 'OPEN',
    created_at: now,
  };

  const nextDevices = state.devices.map((d) =>
    deviceIds.includes(d.id)
      ? {
          ...d,
          status: 'IN_COLLECTION_LOT' as DeviceStatus,
          lot_id: lotId,
          lot_code: lotCode,
        }
      : d
  );

  const newEvents: LifecycleEvent[] = selected.map((d, idx) => ({
    id: `evt-${Date.now()}-${idx}`,
    device_id: d.id,
    tracking_code: d.tracking_code,
    status: 'IN_COLLECTION_LOT',
    actor_name: actor.name,
    actor_role: 'collector',
    timestamp: now,
    location: actor.city,
    weight_kg: d.estimated_weight_kg,
    notes: `Consolidated into Collection Lot ${lotCode} (${totalWeight.toFixed(1)} kg total).`,
  }));

  return {
    lot: newLot,
    nextState: {
      ...state,
      devices: nextDevices,
      lots: [newLot, ...state.lots],
      lifecycleEvents: [...newEvents, ...state.lifecycleEvents],
    },
  };
}

export async function submitConfirmedOffer(
  state: EwastePlatformState,
  lotId: string,
  offerData: { rate_per_kg_inr: number; valid_hours: number; notes: string },
  recyclerFacility: RecyclerFacility
): Promise<{ nextState: EwastePlatformState; offer: ConfirmedOffer }> {
  await delay(220);

  if (recyclerFacility.verification_status !== 'AUTHORISED') {
    throw new Error(
      `Compliance Lock: ${recyclerFacility.name} has status ${recyclerFacility.verification_status}. Only CPCB/SPCB AUTHORISED recyclers may submit binding offers.`
    );
  }

  const lot = state.lots.find((l) => l.id === lotId);
  if (!lot) throw new Error('Collection lot not found.');
  if (lot.status !== 'OPEN') {
    throw new Error('This collection lot already has an accepted offer or completed handover.');
  }

  const rate = Number(offerData.rate_per_kg_inr);
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error('Enter a valid INR/kg offer rate.');
  }

  const now = new Date();
  const validUntil = new Date(now.getTime() + offerData.valid_hours * 3600 * 1000).toISOString();
  const totalOfferInr = Math.round(rate * lot.total_estimated_weight_kg);

  const newOffer: ConfirmedOffer = {
    id: `off-${Date.now()}`,
    lot_id: lot.id,
    lot_code: lot.lot_code,
    recycler_id: recyclerFacility.id,
    recycler_name: recyclerFacility.name,
    recycler_license: recyclerFacility.license_number,
    verification_status: recyclerFacility.verification_status,
    rate_per_kg_inr: rate,
    total_offer_inr: totalOfferInr,
    valid_until: validUntil,
    status: 'PENDING',
    notes: offerData.notes || 'Binding pickup & CPCB Form-6 manifest settlement.',
    created_at: now.toISOString(),
  };

  return {
    offer: newOffer,
    nextState: {
      ...state,
      offers: [newOffer, ...state.offers],
    },
  };
}

export async function acceptConfirmedOffer(
  state: EwastePlatformState,
  offerId: string,
  actor: { name: string; city: string }
): Promise<EwastePlatformState> {
  await delay(220);
  const offer = state.offers.find((o) => o.id === offerId);
  if (!offer) throw new Error('Confirmed offer not found.');

  const recycler = state.recyclers.find((r) => r.id === offer.recycler_id);
  if (!recycler || recycler.verification_status !== 'AUTHORISED') {
    throw new Error('Cannot accept offer from an unverified or revoked recycler facility.');
  }

  const lot = state.lots.find((l) => l.id === offer.lot_id);
  if (!lot) throw new Error('Target lot not found.');

  const now = new Date().toISOString();

  const nextOffers = state.offers.map((o) => {
    if (o.lot_id !== offer.lot_id) return o;
    if (o.id === offerId) return { ...o, status: 'ACCEPTED' as const };
    return { ...o, status: 'REJECTED' as const };
  });

  const nextLots = state.lots.map((l) =>
    l.id === offer.lot_id
      ? {
          ...l,
          status: 'OFFER_ACCEPTED' as const,
          accepted_offer_id: offer.id,
          recycler_id: offer.recycler_id,
        }
      : l
  );

  const nextDevices = state.devices.map((d) =>
    lot.device_ids.includes(d.id) ? { ...d, status: 'PICKED_UP' as DeviceStatus } : d
  );

  const newEvents: LifecycleEvent[] = state.devices
    .filter((d) => lot.device_ids.includes(d.id))
    .map((d, idx) => ({
      id: `evt-${Date.now()}-${idx}`,
      device_id: d.id,
      tracking_code: d.tracking_code,
      status: 'PICKED_UP',
      actor_name: actor.name,
      actor_role: 'collector',
      timestamp: now,
      location: actor.city,
      weight_kg: d.estimated_weight_kg,
      notes: `Binding offer accepted from ${offer.recycler_name} (${offer.recycler_license}) at ₹${offer.rate_per_kg_inr}/kg.`,
    }));

  return {
    ...state,
    offers: nextOffers,
    lots: nextLots,
    devices: nextDevices,
    lifecycleEvents: [...newEvents, ...state.lifecycleEvents],
  };
}

export async function initiateHandover(
  state: EwastePlatformState,
  lotId: string
): Promise<{ nextState: EwastePlatformState; otp: string; expiresAt: string }> {
  await delay(180);
  const lot = state.lots.find((l) => l.id === lotId);
  if (!lot) throw new Error('Collection lot not found.');
  if (lot.status !== 'OFFER_ACCEPTED' && lot.status !== 'HANDOVER_PENDING') {
    throw new Error('Accept an authorised recycler binding offer before initiating handover.');
  }

  const otp = String(Math.floor(1000 + Math.random() * 9000));
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  const nextLots = state.lots.map((l) =>
    l.id === lotId
      ? {
          ...l,
          status: 'HANDOVER_PENDING' as const,
          handover_otp: otp,
          otp_expires_at: expiresAt,
        }
      : l
  );

  return {
    otp,
    expiresAt,
    nextState: {
      ...state,
      lots: nextLots,
    },
  };
}

export async function confirmHandover(
  state: EwastePlatformState,
  lotId: string,
  otp: string,
  actualWeightKg: number,
  recyclerFacility: RecyclerFacility,
  actorName: string
): Promise<{ nextState: EwastePlatformState; certificate: HandoverCertificate }> {
  await delay(260);

  if (recyclerFacility.verification_status !== 'AUTHORISED') {
    throw new Error(
      `Facility Unverified: ${recyclerFacility.name} cannot confirm custody handover until CPCB/SPCB authorization is approved.`
    );
  }

  const lot = state.lots.find((l) => l.id === lotId);
  if (!lot) throw new Error('Collection lot not found.');
  if (lot.status !== 'HANDOVER_PENDING' || !lot.handover_otp) {
    throw new Error('Collector must initiate handover and generate an active OTP first.');
  }
  if (lot.recycler_id && lot.recycler_id !== recyclerFacility.id) {
    const assigned = state.recyclers.find((r) => r.id === lot.recycler_id);
    throw new Error(
      `This lot is assigned to ${assigned?.name ?? 'another authorised recycler'} via accepted binding offer.`
    );
  }
  if (lot.otp_expires_at && new Date(lot.otp_expires_at).getTime() < Date.now()) {
    throw new Error('Handover OTP has expired. Ask the collector to regenerate a fresh 4-digit OTP.');
  }
  if (otp.replace(/\s+/g, '') !== lot.handover_otp) {
    throw new Error('Invalid 4-digit Handover OTP. Verify the code with the collector.');
  }
  if (!Number.isFinite(actualWeightKg) || actualWeightKg <= 0) {
    throw new Error('Enter a valid weighed mass in kg.');
  }

  const now = new Date().toISOString();
  const lotDevices = state.devices.filter((d) => lot.device_ids.includes(d.id));
  const estTotal = lot.total_estimated_weight_kg;
  const actualTotal = Number(actualWeightKg.toFixed(1));
  const varianceKg = Number((actualTotal - estTotal).toFixed(1));
  const variancePct = Number(((varianceKg / estTotal) * 100).toFixed(1));

  const scaleFactor = estTotal > 0 ? actualTotal / estTotal : 1;

  const nextDevices = state.devices.map((d) =>
    lot.device_ids.includes(d.id)
      ? {
          ...d,
          status: 'HANDED_OVER_TO_RECYCLER' as DeviceStatus,
          actual_weight_kg: Number((d.estimated_weight_kg * scaleFactor).toFixed(1)),
        }
      : d
  );

  const nextLots = state.lots.map((l) =>
    l.id === lotId
      ? {
          ...l,
          status: 'HANDED_OVER' as const,
          total_actual_weight_kg: actualTotal,
          handover_completed_at: now,
          handover_otp: undefined,
          otp_expires_at: undefined,
        }
      : l
  );

  const certificate: HandoverCertificate = {
    certificate_id: `CERT-MH-2026-${String(103 + state.certificates.length).padStart(4, '0')}`,
    lot_code: lot.lot_code,
    issued_at: now,
    collector_name: lot.collector_name,
    collector_location: lot.collector_location,
    recycler_name: recyclerFacility.name,
    recycler_license: recyclerFacility.license_number,
    issuing_authority: recyclerFacility.issuing_authority,
    estimated_weight_kg: estTotal,
    actual_weight_kg: actualTotal,
    variance_kg: varianceKg,
    variance_pct: variancePct,
    devices_count: lotDevices.length,
    tracking_codes: lotDevices.map((d) => d.tracking_code),
    otp_verified: true,
  };

  const newEvents: LifecycleEvent[] = lotDevices.map((d, idx) => ({
    id: `evt-${Date.now()}-${idx}`,
    device_id: d.id,
    tracking_code: d.tracking_code,
    status: 'HANDED_OVER_TO_RECYCLER',
    actor_name: actorName,
    actor_role: 'recycler',
    timestamp: now,
    location: `${recyclerFacility.city} Weighbridge · ${recyclerFacility.license_number}`,
    weight_kg: Number((d.estimated_weight_kg * scaleFactor).toFixed(1)),
    notes: `OTP custody verified. Lot ${lot.lot_code} weighed at ${actualTotal.toFixed(1)} kg (Cert ${certificate.certificate_id}).`,
  }));

  return {
    certificate,
    nextState: {
      ...state,
      devices: nextDevices,
      lots: nextLots,
      lifecycleEvents: [...newEvents, ...state.lifecycleEvents],
      certificates: [certificate, ...state.certificates],
    },
  };
}

export async function markLotRecycled(
  state: EwastePlatformState,
  lotId: string,
  recyclerFacility: RecyclerFacility,
  actorName: string
): Promise<EwastePlatformState> {
  await delay(200);
  if (recyclerFacility.verification_status !== 'AUTHORISED') {
    throw new Error('Only AUTHORISED facilities can certify formal material recovery.');
  }
  const lot = state.lots.find((l) => l.id === lotId);
  if (!lot || lot.status !== 'HANDED_OVER') {
    throw new Error('Lot must complete custody handover before certification.');
  }

  const now = new Date().toISOString();
  const nextLots = state.lots.map((l) =>
    l.id === lotId ? { ...l, status: 'RECYCLED' as const } : l
  );
  const nextDevices = state.devices.map((d) =>
    lot.device_ids.includes(d.id) ? { ...d, status: 'RECYCLED_CERTIFIED' as DeviceStatus } : d
  );

  const newEvents: LifecycleEvent[] = state.devices
    .filter((d) => lot.device_ids.includes(d.id))
    .map((d, idx) => ({
      id: `evt-${Date.now()}-${idx}`,
      device_id: d.id,
      tracking_code: d.tracking_code,
      status: 'RECYCLED_CERTIFIED',
      actor_name: actorName,
      actor_role: 'recycler',
      timestamp: now,
      location: recyclerFacility.address,
      weight_kg: d.actual_weight_kg ?? d.estimated_weight_kg,
      notes: `Formal material recovery certified under ${recyclerFacility.license_number}.`,
    }));

  return {
    ...state,
    lots: nextLots,
    devices: nextDevices,
    lifecycleEvents: [...newEvents, ...state.lifecycleEvents],
  };
}

export async function updateRecyclerVerification(
  state: EwastePlatformState,
  recyclerId: string,
  status: VerificationStatus,
  adminActorName: string
): Promise<EwastePlatformState> {
  await delay(180);

  const target = state.recyclers.find((r) => r.id === recyclerId);
  if (!target) throw new Error('Recycler facility not found.');

  const nextLicense =
    status === 'AUTHORISED' && target.license_number === 'NOT-REGISTERED'
      ? `CPCB/EW-R/2026/MH-${String(Math.floor(200 + Math.random() * 799))}`
      : target.license_number;

  const nextValidUntil =
    status === 'AUTHORISED' && target.license_valid_until === 'Unverified'
      ? '2028-12-31'
      : target.license_valid_until;

  const nextRecyclers = state.recyclers.map((r) =>
    r.id === recyclerId
      ? {
          ...r,
          verification_status: status,
          license_number: nextLicense,
          license_valid_until: nextValidUntil,
        }
      : r
  );

  const nextOffers = state.offers.map((o) =>
    o.recycler_id === recyclerId ? { ...o, verification_status: status } : o
  );

  const auditNote =
    status === 'AUTHORISED'
      ? `Admin ${adminActorName} approved CPCB/SPCB authorization for ${target.name} (${nextLicense}).`
      : `Admin ${adminActorName} changed verification status for ${target.name} to ${status}.`;

  // Log audit visibility if desired, without mutating unrelated device rows
  void auditNote;

  return {
    ...state,
    recyclers: nextRecyclers,
    offers: nextOffers,
  };
}

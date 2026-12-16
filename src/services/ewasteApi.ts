import type {
  AppRole,
  CollectionLot,
  ConditionGrade,
  ConfirmedOffer,
  DeductionReason,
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
import {
  acceptLotDualConfirmedOffer,
  calculateIndicativePrice,
  seedPriceBenchmarks,
  submitLotDualConfirmedOffer,
} from './pricingModule';
import {
  persistCertificateSupabase,
  persistDeviceRecordSupabase,
  persistDevicesBatchSupabase,
  persistLotRecordSupabase,
  updateBuyerProfileAuthorisationSupabase,
} from './supabaseClient';

export const MIN_UNITS_PER_LOT = 20;

export const DEMO_PERSONAS: DemoPersona[] = [
  {
    id: 'seller',
    role: 'seller',
    label: 'Seller · BKC FinTech',
    shortLabel: 'Seller',
    actorName: 'Aarav Mehta',
    organization: 'BKC FinTech Campus',
    city: 'Mumbai, MH',
    recommendedSection: 'intake',
  },
  {
    id: 'admin',
    role: 'admin',
    label: 'Operations Desk',
    shortLabel: 'Operations',
    actorName: 'Suresh Iyer',
    organization: 'EcoTrace Hub & Compliance Desk',
    city: 'Andheri East Hub, Mumbai',
    recommendedSection: 'lots',
  },
  {
    id: 'buyer_authorised',
    role: 'buyer',
    label: 'Verified Buyer · GreenCycle',
    shortLabel: 'Verified Buyer',
    actorName: 'Dr. Kavita Deshmukh',
    organization: 'GreenCycle Recovery Pvt. Ltd.',
    city: 'Taloja MIDC, Navi Mumbai',
    recyclerId: 'rec-greencycle',
    recommendedSection: 'lots',
  },
  {
    id: 'buyer_unverified',
    role: 'buyer',
    label: 'Pending Buyer · Metro Scrap',
    shortLabel: 'Unverified Buyer',
    actorName: 'Imran Shaikh',
    organization: 'Metro Scrap Co.',
    city: 'Kurla West, Mumbai',
    recyclerId: 'rec-metro-scrap',
    recommendedSection: 'handover',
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
    is_authorised: true,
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
    is_authorised: true,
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
    is_authorised: false,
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
    is_authorised: false,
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
    name: 'Dell Latitude 5430 Enterprise Laptops',
    brand_model: 'Dell Latitude 5430',
    category: 'IT_TELECOM',
    unit_count: 22,
    estimated_weight_kg: 40.0,
    actual_weight_kg: 39.0,
    specifications:
      'Intel Core i5 12th Gen, 16GB DDR4 RAM, 512GB NVMe SSD, BIOS unlocked, batteries 80%+ health',
    hazard_flags: ['Li-ion Battery', 'Brominated Flame Retardants'],
    photo_url: SAMPLE_DEVICE_PHOTOS.enterprise_laptop,
    status: 'RECYCLED_CERTIFIED',
    location: 'BKC FinTech Campus, Mumbai',
    generator_name: 'Aarav Mehta · BKC FinTech',
    lot_id: 'lot-101',
    lot_code: 'LOT-2026-101',
    created_at: '2026-12-02T09:15:00Z',
    ai_confidence: 0.96,
    recyclability_score: 88,
    pickup_sla: '2–3 Business Days',
    drop_sla: '2–3 Business Days',
    condition_grade: 'GRADE_A',
    indicative_price: 8200,
    confirmed_price: 7995,
    company_cost_inr: 1650,
    buyer_price_inr: 9645,
    verified_quantity: 39.0,
    deduction_reason: 'WEIGHT_DISCREPANCY',
    deduction_proof_url: SAMPLE_DEVICE_PHOTOS.enterprise_laptop,
    offer_status: 'CONFIRMED_ACCEPTED',
  },
  {
    id: 'dev-2',
    tracking_code: 'EW-2026-8510',
    name: 'Cisco Catalyst 2960X Rack Switches',
    brand_model: 'Cisco 2960X-48FPS',
    category: 'IT_TELECOM',
    unit_count: 20,
    estimated_weight_kg: 35.0,
    actual_weight_kg: 36.0,
    specifications:
      '48-Port PoE+ Managed Gigabit Switch, dual PSU bays, intact gold-finger PCBs & chassis',
    hazard_flags: ['Lead Solder PCB'],
    photo_url: SAMPLE_DEVICE_PHOTOS.server_rack,
    status: 'HANDED_OVER_TO_RECYCLER',
    location: 'Hinjewadi Phase II, Pune',
    generator_name: 'Neha Joshi · Deccan Cloud Ops',
    lot_id: 'lot-102',
    lot_code: 'LOT-2026-102',
    created_at: '2026-12-06T11:30:00Z',
    ai_confidence: 0.94,
    recyclability_score: 91,
    pickup_sla: '2–3 Business Days',
    drop_sla: '2–3 Business Days',
    condition_grade: 'GRADE_A',
    indicative_price: 7175,
    confirmed_price: 7380,
    company_cost_inr: 1500,
    buyer_price_inr: 8880,
    verified_quantity: 36.0,
    deduction_reason: 'NONE',
    deduction_proof_url: null,
    offer_status: 'CONFIRMED_ACCEPTED',
  },
  {
    id: 'dev-3',
    tracking_code: 'EW-2026-8538',
    name: 'APC Smart-UPS 1500VA Battery Modules',
    brand_model: 'APC SMT1500I',
    category: 'SMALL_EQUIPMENT',
    unit_count: 12,
    estimated_weight_kg: 26.4,
    specifications:
      '1500VA Smart-UPS units, Li-ion cartridge intact, LCD panel functional, copper transformer core',
    hazard_flags: ['Li-ion Battery', 'Thermal Runaway Risk'],
    photo_url: SAMPLE_DEVICE_PHOTOS.lithium_ups,
    status: 'IN_COLLECTION_LOT',
    location: 'Lower Parel, Mumbai',
    generator_name: 'Aarav Mehta · BKC FinTech',
    lot_id: 'lot-104',
    lot_code: 'LOT-2026-104',
    created_at: '2026-12-10T14:20:00Z',
    ai_confidence: 0.97,
    recyclability_score: 79,
    pickup_sla: '2–3 Business Days',
    drop_sla: '2–3 Business Days',
    condition_grade: 'GRADE_B',
    indicative_price: 2217.6,
    confirmed_price: null,
    company_cost_inr: 620,
    buyer_price_inr: 2837.6,
    verified_quantity: null,
    deduction_reason: null,
    deduction_proof_url: null,
    offer_status: 'INDICATIVE_ONLY',
  },
  {
    id: 'dev-4',
    tracking_code: 'EW-2026-8541',
    name: 'HPE ProLiant DL360 Gen10 Blades',
    brand_model: 'HPE DL360 Gen10',
    category: 'IT_TELECOM',
    unit_count: 12,
    estimated_weight_kg: 34.2,
    specifications:
      'Dual Xeon Silver 4210, 64GB ECC DDR4, SAS RAID backplane, drives wiped & removed',
    hazard_flags: ['CMOS Lithium Cell', 'Heavy Metal Capacitor'],
    photo_url: SAMPLE_DEVICE_PHOTOS.server_rack,
    status: 'IN_COLLECTION_LOT',
    location: 'Andheri East, Mumbai',
    generator_name: 'Vikram Rao · Western Logistics',
    lot_id: 'lot-104',
    lot_code: 'LOT-2026-104',
    created_at: '2026-12-11T08:45:00Z',
    ai_confidence: 0.95,
    recyclability_score: 92,
    pickup_sla: '2–3 Business Days',
    drop_sla: '2–3 Business Days',
    condition_grade: 'GRADE_B',
    indicative_price: 5254.65,
    confirmed_price: null,
    company_cost_inr: 1230,
    buyer_price_inr: 6484.65,
    verified_quantity: null,
    deduction_reason: null,
    deduction_proof_url: null,
    offer_status: 'INDICATIVE_ONLY',
  },
  {
    id: 'dev-5',
    tracking_code: 'EW-2026-8564',
    name: 'ViewSonic 17" CRT & Office Monitors',
    brand_model: 'ViewSonic E70f',
    category: 'CONSUMER_APPLIANCES',
    unit_count: 10,
    estimated_weight_kg: 42.0,
    specifications:
      '17-inch CRT displays with VGA cables intact, copper deflection yokes & leaded funnel glass',
    hazard_flags: ['Lead Glass', 'Phosphor Coating'],
    photo_url: SAMPLE_DEVICE_PHOTOS.crt_monitor,
    status: 'PICKUP_REQUESTED',
    location: 'Powai Tech Park, Mumbai',
    generator_name: 'Aarav Mehta · BKC FinTech',
    created_at: '2026-12-12T10:10:00Z',
    ai_confidence: 0.93,
    recyclability_score: 68,
    pickup_sla: '2–3 Business Days',
    drop_sla: '2–3 Business Days',
    condition_grade: 'GRADE_B',
    indicative_price: 2457,
    confirmed_price: null,
    company_cost_inr: 780,
    buyer_price_inr: 3237,
    verified_quantity: null,
    deduction_reason: null,
    deduction_proof_url: null,
    offer_status: 'INDICATIVE_ONLY',
  },
  {
    id: 'dev-6',
    tracking_code: 'EW-2026-8579',
    name: 'ThinkPad X1 Carbon Gen 9 Workstation Batch',
    brand_model: 'Lenovo X1 Carbon',
    category: 'IT_TELECOM',
    unit_count: 12,
    estimated_weight_kg: 15.6,
    specifications:
      'Intel Core i7 11th Gen, 16GB LPDDR4x, 512GB SSD, FHD IPS panels, minor hinge scuffs',
    hazard_flags: ['Li-ion Battery'],
    photo_url: SAMPLE_DEVICE_PHOTOS.enterprise_laptop,
    status: 'PICKUP_REQUESTED',
    location: 'BKC FinTech Campus, Mumbai',
    generator_name: 'Aarav Mehta · BKC FinTech',
    created_at: '2026-12-13T16:05:00Z',
    ai_confidence: 0.98,
    recyclability_score: 90,
    pickup_sla: '2–3 Business Days',
    drop_sla: '2–3 Business Days',
    condition_grade: 'GRADE_A',
    indicative_price: 3198,
    confirmed_price: null,
    company_cost_inr: 740,
    buyer_price_inr: 3938,
    verified_quantity: null,
    deduction_reason: null,
    deduction_proof_url: null,
    offer_status: 'INDICATIVE_ONLY',
  },
  {
    id: 'dev-7',
    tracking_code: 'EW-2026-8592',
    name: 'Sysmex Hematology Lab Analyzers',
    brand_model: 'Sysmex XP-100',
    category: 'MEDICAL_LAB',
    unit_count: 2,
    estimated_weight_kg: 26.4,
    specifications:
      'Benchtop CBC hematology analyzer, bio-decontaminated, intact precision optical sensors & PCB',
    hazard_flags: ['Bio-Decontamination Cleared', 'PCB Heavy Metals'],
    photo_url: SAMPLE_DEVICE_PHOTOS.lab_analyzer,
    status: 'PICKUP_REQUESTED',
    location: 'Parel Clinical Hub, Mumbai',
    generator_name: 'Dr. Meera Nair · Sahyadri Diagnostics',
    created_at: '2026-12-14T07:50:00Z',
    ai_confidence: 0.91,
    recyclability_score: 84,
    pickup_sla: '2–3 Business Days',
    drop_sla: '2–3 Business Days',
    condition_grade: 'GRADE_A',
    indicative_price: 7700,
    confirmed_price: null,
    company_cost_inr: 1650,
    buyer_price_inr: 9350,
    verified_quantity: null,
    deduction_reason: null,
    deduction_proof_url: null,
    offer_status: 'INDICATIVE_ONLY',
  },
  {
    id: 'dev-8',
    tracking_code: 'EW-2026-8604',
    name: 'Commercial Split AC Inverter Units',
    brand_model: 'Daikin FTKM50',
    category: 'LARGE_EQUIPMENT',
    unit_count: 4,
    estimated_weight_kg: 38.0,
    specifications:
      '1.5T inverter condenser & copper coil units; refrigerant recovery required at hub',
    hazard_flags: ['Refrigerant Recovery Needed', 'Capacitor Oil'],
    photo_url: SAMPLE_DEVICE_PHOTOS.server_rack,
    status: 'REGISTERED',
    location: 'Vashi Sector 17, Navi Mumbai',
    generator_name: 'Aarav Mehta · BKC FinTech',
    created_at: '2026-12-14T15:30:00Z',
    ai_confidence: 0.89,
    recyclability_score: 76,
    pickup_sla: '2–3 Business Days',
    drop_sla: '2–3 Business Days',
    condition_grade: 'GRADE_B',
    indicative_price: 1738.5,
    confirmed_price: null,
    company_cost_inr: 520,
    buyer_price_inr: 2258.5,
    verified_quantity: null,
    deduction_reason: null,
    deduction_proof_url: null,
    offer_status: 'INDICATIVE_ONLY',
  },
];

const INITIAL_LOTS: CollectionLot[] = [
  {
    id: 'lot-101',
    lot_code: 'LOT-2026-101',
    title: 'Dell Latitude 5430 Enterprise Laptop Lot (22 Units)',
    collector_name: 'EcoTrace Hub & Logistics',
    collector_location: 'Andheri East Hub, Mumbai',
    primary_category: 'IT_TELECOM',
    device_ids: ['dev-1'],
    total_units: 22,
    total_estimated_weight_kg: 40.0,
    total_actual_weight_kg: 39.0,
    specifications_summary:
      '22x Dell Latitude 5430 · Core i5 12th Gen, 16GB RAM, 512GB NVMe SSD, tested & BIOS unlocked',
    images: [SAMPLE_DEVICE_PHOTOS.enterprise_laptop],
    status: 'RECYCLED',
    accepted_offer_id: 'off-101',
    recycler_id: 'rec-greencycle',
    created_at: '2026-12-03T10:00:00Z',
    handover_completed_at: '2026-12-05T14:20:00Z',
    condition_grade: 'GRADE_A',
    indicative_price: 8200,
    confirmed_price: 7995,
    company_cost_inr: 1650,
    buyer_lot_price: 9645,
    verified_quantity: 39.0,
    verified_grade: 'GRADE_A',
    deduction_reason: 'WEIGHT_DISCREPANCY',
    deduction_proof_url: SAMPLE_DEVICE_PHOTOS.enterprise_laptop,
    offer_status: 'CONFIRMED_ACCEPTED',
  },
  {
    id: 'lot-102',
    lot_code: 'LOT-2026-102',
    title: 'Cisco Catalyst 2960X Rack Switch Lot (20 Units)',
    collector_name: 'EcoTrace Hub & Logistics',
    collector_location: 'Hinjewadi Hub, Pune',
    primary_category: 'IT_TELECOM',
    device_ids: ['dev-2'],
    total_units: 20,
    total_estimated_weight_kg: 35.0,
    total_actual_weight_kg: 36.0,
    specifications_summary:
      '20x Cisco 2960X-48FPS Managed Gigabit PoE+ Switches · intact gold-finger PCBs & dual PSU',
    images: [SAMPLE_DEVICE_PHOTOS.server_rack],
    status: 'HANDED_OVER',
    accepted_offer_id: 'off-102',
    recycler_id: 'rec-sahyog-pune',
    created_at: '2026-12-07T09:00:00Z',
    handover_completed_at: '2026-12-09T17:15:00Z',
    condition_grade: 'GRADE_A',
    indicative_price: 7175,
    confirmed_price: 7380,
    company_cost_inr: 1500,
    buyer_lot_price: 8880,
    verified_quantity: 36.0,
    verified_grade: 'GRADE_A',
    deduction_reason: 'NONE',
    deduction_proof_url: null,
    offer_status: 'CONFIRMED_ACCEPTED',
  },
  {
    id: 'lot-104',
    lot_code: 'LOT-2026-104',
    title: 'HPE Server Blade & Smart-UPS Bulk Lot (24 Units)',
    collector_name: 'EcoTrace Hub & Logistics',
    collector_location: 'Andheri East Hub, Mumbai',
    primary_category: 'IT_TELECOM',
    device_ids: ['dev-3', 'dev-4'],
    total_units: 24,
    total_estimated_weight_kg: 60.6,
    specifications_summary:
      '12x HPE ProLiant DL360 Gen10 (Dual Xeon, 64GB ECC) + 12x APC Smart-UPS 1500VA Li-ion packs',
    images: [SAMPLE_DEVICE_PHOTOS.server_rack, SAMPLE_DEVICE_PHOTOS.lithium_ups],
    status: 'OPEN',
    created_at: '2026-12-12T12:30:00Z',
    condition_grade: 'GRADE_B',
    indicative_price: 7472.25,
    confirmed_price: null,
    company_cost_inr: 1850,
    buyer_lot_price: 9322.25,
    verified_quantity: null,
    verified_grade: null,
    deduction_reason: null,
    deduction_proof_url: null,
    offer_status: 'INDICATIVE_ONLY',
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
    rate_per_kg_inr: 247,
    total_offer_inr: 9645,
    valid_until: '2026-12-10T18:00:00Z',
    status: 'ACCEPTED',
    notes: 'Includes sealed battery containment, hub logistics margin & CPCB Form-6 manifest.',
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
    rate_per_kg_inr: 247,
    total_offer_inr: 8880,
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
    rate_per_kg_inr: 158,
    total_offer_inr: 9575,
    valid_until: new Date(Date.now() + 18 * 3600 * 1000).toISOString(),
    status: 'PENDING',
    notes: 'Binding bulk purchase offer for 24-unit lot including Li-ion thermal drums.',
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
    rate_per_kg_inr: 154,
    total_offer_inr: 9332,
    valid_until: new Date(Date.now() + 26 * 3600 * 1000).toISOString(),
    status: 'PENDING',
    notes: 'Bulk lot linehaul pickup every Tuesday/Friday; net 24h NEFT payout.',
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
    actor_role: 'seller',
    timestamp: '2026-12-02T09:15:00Z',
    location: '19.0653° N, 72.8681° E · BKC, Mumbai',
    weight_kg: 40.0,
    notes: 'Inspection & photo verified for 22x Dell Latitude 5430 batch; lithium battery handling tagged.',
  },
  {
    id: 'evt-2',
    device_id: 'dev-1',
    tracking_code: 'EW-2026-8492',
    status: 'PICKUP_REQUESTED',
    actor_name: 'Aarav Mehta',
    actor_role: 'seller',
    timestamp: '2026-12-02T10:05:00Z',
    location: 'BKC FinTech Campus, Mumbai',
    weight_kg: 40.0,
    notes: 'Pickup scheduled (2–3 business days for doorstep collection & hub arrival).',
  },
  {
    id: 'evt-3',
    device_id: 'dev-1',
    tracking_code: 'EW-2026-8492',
    status: 'IN_COLLECTION_LOT',
    actor_name: 'Suresh Iyer',
    actor_role: 'admin',
    timestamp: '2026-12-03T10:00:00Z',
    location: 'Andheri East Hub, Mumbai',
    weight_kg: 40.0,
    notes: 'Grouped 22 units into Verified Bulk Lot LOT-2026-101.',
  },
  {
    id: 'evt-4',
    device_id: 'dev-1',
    tracking_code: 'EW-2026-8492',
    status: 'HANDED_OVER_TO_RECYCLER',
    actor_name: 'Dr. Kavita Deshmukh',
    actor_role: 'buyer',
    timestamp: '2026-12-05T14:20:00Z',
    location: 'Taloja MIDC Gate 2 · Weighbridge #04',
    weight_kg: 39.0,
    notes: 'Pickup verification code confirmed; Form-6 invoice issued.',
  },
  {
    id: 'evt-5',
    device_id: 'dev-1',
    tracking_code: 'EW-2026-8492',
    status: 'RECYCLED_CERTIFIED',
    actor_name: 'Dr. Kavita Deshmukh',
    actor_role: 'buyer',
    timestamp: '2026-12-07T16:45:00Z',
    location: 'GreenCycle Taloja MIDC Recovery Line',
    weight_kg: 39.0,
    notes: 'Copper, gold PCB & lithium cells formally recovered; EPR credit logged.',
  },
  {
    id: 'evt-6',
    device_id: 'dev-3',
    tracking_code: 'EW-2026-8538',
    status: 'REGISTERED',
    actor_name: 'Aarav Mehta',
    actor_role: 'seller',
    timestamp: '2026-12-10T14:20:00Z',
    location: '19.0022° N, 72.8300° E · Lower Parel, Mumbai',
    weight_kg: 26.4,
    notes: '12x UPS Lithium Battery Packs listed with specifications and photo.',
  },
  {
    id: 'evt-7',
    device_id: 'dev-3',
    tracking_code: 'EW-2026-8538',
    status: 'PICKUP_REQUESTED',
    actor_name: 'Aarav Mehta',
    actor_role: 'seller',
    timestamp: '2026-12-10T14:25:00Z',
    location: 'Lower Parel, Mumbai',
    weight_kg: 26.4,
    notes: 'Pickup & hub sorting scheduled (2–3 business days).',
  },
  {
    id: 'evt-8',
    device_id: 'dev-3',
    tracking_code: 'EW-2026-8538',
    status: 'IN_COLLECTION_LOT',
    actor_name: 'Suresh Iyer',
    actor_role: 'admin',
    timestamp: '2026-12-12T12:30:00Z',
    location: 'Andheri East Hub, Mumbai',
    weight_kg: 26.4,
    notes: 'Included in 24-unit Verified Bulk Lot LOT-2026-104.',
  },
  {
    id: 'evt-9',
    device_id: 'dev-4',
    tracking_code: 'EW-2026-8541',
    status: 'IN_COLLECTION_LOT',
    actor_name: 'Suresh Iyer',
    actor_role: 'admin',
    timestamp: '2026-12-12T12:30:00Z',
    location: 'Andheri East Hub, Mumbai',
    weight_kg: 34.2,
    notes: 'Bundled into 24-unit Bulk Lot LOT-2026-104.',
  },
  {
    id: 'evt-10',
    device_id: 'dev-5',
    tracking_code: 'EW-2026-8564',
    status: 'PICKUP_REQUESTED',
    actor_name: 'Aarav Mehta',
    actor_role: 'seller',
    timestamp: '2026-12-12T10:25:00Z',
    location: 'Powai Tech Park, Mumbai',
    weight_kg: 42.0,
    notes: '10x CRT monitors queued for 2–3 day hub pickup.',
  },
];

const INITIAL_CERTIFICATES: HandoverCertificate[] = [
  {
    certificate_id: 'CERT-MH-2026-0101',
    lot_code: 'LOT-2026-101',
    issued_at: '2026-12-05T14:20:00Z',
    collector_name: 'EcoTrace Hub & Logistics',
    collector_location: 'Andheri East Hub, Mumbai',
    recycler_name: 'GreenCycle Recovery Pvt. Ltd.',
    recycler_license: 'CPCB/EW-R/2026/MH-0142',
    issuing_authority: 'CPCB',
    estimated_weight_kg: 40.0,
    actual_weight_kg: 39.0,
    variance_kg: -1.0,
    variance_pct: -2.5,
    devices_count: 1,
    total_units: 22,
    tracking_codes: ['EW-2026-8492'],
    otp_verified: true,
    indicative_price_inr: 8200,
    confirmed_price_inr: 7995,
    company_cost_inr: 1650,
    buyer_invoice_inr: 9645,
    deduction_reason: 'WEIGHT_DISCREPANCY',
  },
  {
    certificate_id: 'CERT-MH-2026-0102',
    lot_code: 'LOT-2026-102',
    issued_at: '2026-12-09T17:15:00Z',
    collector_name: 'EcoTrace Hub & Logistics',
    collector_location: 'Hinjewadi Hub, Pune',
    recycler_name: 'Sahyog Circular Metals LLP',
    recycler_license: 'MPCB/RO-PUNE/EW-2025/0419',
    issuing_authority: 'MPCB',
    estimated_weight_kg: 35.0,
    actual_weight_kg: 36.0,
    variance_kg: 1.0,
    variance_pct: 2.9,
    devices_count: 1,
    total_units: 20,
    tracking_codes: ['EW-2026-8510'],
    otp_verified: true,
    indicative_price_inr: 7175,
    confirmed_price_inr: 7380,
    company_cost_inr: 1500,
    buyer_invoice_inr: 8880,
    deduction_reason: 'NONE',
  },
];

export function createInitialPlatformState(): EwastePlatformState {
  return {
    devices: structuredClone(INITIAL_DEVICES),
    lifecycleEvents: structuredClone(INITIAL_EVENTS),
    lots: structuredClone(INITIAL_LOTS),
    benchmarks: structuredClone(INITIAL_BENCHMARKS),
    priceBenchmarks: seedPriceBenchmarks(),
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
  options?: {
    hint?: string;
    category?: DeviceCategory;
    weight_kg?: number;
    unit_count?: number;
    specifications?: string;
    condition_grade?: ConditionGrade;
  }
): Promise<PhotoAnalysisResult> {
  const response = await fetch('/api/gemini/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      photo_url: photoUrl,
      category: options?.category,
      weight_kg: options?.weight_kg,
      unit_count: options?.unit_count,
      specifications: options?.specifications || options?.hint || '',
      condition_grade: options?.condition_grade,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(
      typeof payload.error === 'string'
        ? payload.error
        : `Gemini analysis failed (HTTP ${response.status}).`
    );
  }

  return {
    suggested_category: payload.suggested_category as DeviceCategory,
    estimated_weight_kg: Number(payload.estimated_weight_kg) || options?.weight_kg || 2.1,
    condition_grade: payload.condition_grade as ConditionGrade | undefined,
    recyclability_score: Number(payload.recyclability_score) || 85,
    hazard_flags: Array.isArray(payload.hazard_flags)
      ? (payload.hazard_flags as string[])
      : ['Li-ion Battery'],
    confidence: Number(payload.confidence) || 0.92,
    detected_label: String(payload.detected_label || 'Analyzed Electronic Device'),
    suggested_brand_model: String(payload.suggested_brand_model || 'Verified Specs'),
    estimated_company_cost_inr: Number(payload.estimated_company_cost_inr) || 0,
    indicative_price: Number(payload.indicative_price) || 0,
    buyer_estimated_price_inr: Number(payload.buyer_estimated_price_inr) || 0,
    benchmark_rate: Number(payload.benchmark_rate) || 0,
    multiplier: Number(payload.multiplier) || 1,
    analysis_summary:
      typeof payload.analysis_summary === 'string' ? payload.analysis_summary : undefined,
    model_used: typeof payload.model_used === 'string' ? payload.model_used : undefined,
  };
}

export async function registerDevice(
  state: EwastePlatformState,
  input: {
    name: string;
    brand_model: string;
    category: DeviceCategory;
    unit_count: number;
    estimated_weight_kg: number;
    specifications: string;
    hazard_flags: string[];
    photo_url: string;
    location: string;
    ai_confidence?: number;
    recyclability_score?: number;
    gemini_summary?: string;
    condition_grade?: ConditionGrade;
    indicative_price?: number;
    company_cost_inr?: number;
  },
  actor: { name: string; role: AppRole }
): Promise<{ nextState: EwastePlatformState; device: DeviceRecord }> {
  await delay(220);
  const seq = 8610 + state.devices.length;
  const trackingCode = `EW-2026-${seq}`;
  const now = new Date().toISOString();
  const units = Math.max(1, Math.round(input.unit_count || 1));
  const grade: ConditionGrade = input.condition_grade ?? 'GRADE_A';
  const calculated = calculateIndicativePrice(state.priceBenchmarks, {
    category: input.category,
    quantity:
      calculatedQtyForCategory(input.category, input.estimated_weight_kg, units),
    condition_grade: grade,
  });
  const lockedIndicativePrice =
    input.indicative_price !== undefined ? input.indicative_price : calculated.indicative_price;
  const companyCost =
    input.company_cost_inr && input.company_cost_inr > 0
      ? Math.round(input.company_cost_inr)
      : Math.max(180, Math.round(lockedIndicativePrice * 0.24 + units * 25));
  const buyerPrice = Number((lockedIndicativePrice + companyCost).toFixed(2));

  const newDevice: DeviceRecord = {
    id: `dev-${Date.now()}`,
    tracking_code: trackingCode,
    name: input.name,
    brand_model: input.brand_model,
    category: input.category,
    unit_count: units,
    estimated_weight_kg: Number(input.estimated_weight_kg.toFixed(1)),
    specifications: input.specifications.trim() || `${input.brand_model} · Standard hardware specs`,
    hazard_flags: input.hazard_flags,
    photo_url: input.photo_url,
    status: 'REGISTERED',
    location: input.location,
    generator_name: actor.name,
    created_at: now,
    ai_confidence: input.ai_confidence,
    recyclability_score: input.recyclability_score,
    gemini_summary: input.gemini_summary,
    pickup_sla: '2–3 Business Days',
    drop_sla: '2–3 Business Days',
    condition_grade: grade,
    indicative_price: lockedIndicativePrice,
    confirmed_price: null,
    company_cost_inr: companyCost,
    buyer_price_inr: buyerPrice,
    verified_quantity: null,
    deduction_reason: null,
    deduction_proof_url: null,
    offer_status: 'INDICATIVE_ONLY',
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
    notes: `Seller registered ${units} unit(s) with specs & photo. Locked indicative estimate: ₹${lockedIndicativePrice.toFixed(0)} (${grade}). Pickup SLA: 2–3 business days.`,
  };

  void persistDeviceRecordSupabase(newDevice);

  return {
    device: newDevice,
    nextState: {
      ...state,
      devices: [newDevice, ...state.devices],
      lifecycleEvents: [newEvent, ...state.lifecycleEvents],
    },
  };
}

function calculatedQtyForCategory(
  category: DeviceCategory,
  weightKg: number,
  units: number
): number {
  return category === 'MEDICAL_LAB' ? Math.max(1, units) : weightKg;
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
    notes: 'Pickup scheduled (2–3 business days).',
  };

  const updatedDevice = nextDevices.find((d) => d.id === deviceId);
  if (updatedDevice) void persistDeviceRecordSupabase(updatedDevice);

  return {
    ...state,
    devices: nextDevices,
    lifecycleEvents: [evt, ...state.lifecycleEvents],
  };
}

export async function createCollectionLot(
  state: EwastePlatformState,
  deviceIds: string[],
  actor: { name: string; organization: string; city: string },
  customTitle?: string
): Promise<{ nextState: EwastePlatformState; lot: CollectionLot }> {
  await delay(240);
  if (deviceIds.length === 0) {
    throw new Error('Select pickup-requested items totaling at least 20 units to create a Buyer lot.');
  }

  const selected = state.devices.filter(
    (d) => deviceIds.includes(d.id) && d.status === 'PICKUP_REQUESTED'
  );
  if (selected.length === 0) {
    throw new Error('Selected items are no longer eligible for collection lot creation.');
  }

  const totalUnits = selected.reduce((sum, d) => sum + (d.unit_count || 1), 0);
  if (totalUnits < MIN_UNITS_PER_LOT) {
    throw new Error(
      `Minimum ${MIN_UNITS_PER_LOT} units required per lot for Buyer marketplace listing (selected ${totalUnits} units). Add more items or increase unit batch.`
    );
  }

  const lotSeq = 105 + state.lots.length;
  const lotCode = `LOT-2026-${lotSeq}`;
  const lotId = `lot-${Date.now()}`;
  const now = new Date().toISOString();
  const totalWeight = Number(
    selected.reduce((sum, d) => sum + d.estimated_weight_kg, 0).toFixed(1)
  );
  const lotGrade: ConditionGrade = selected[0].condition_grade ?? 'GRADE_A';
  const lockedIndicativeTotal = Number(
    selected
      .reduce((sum, d) => {
        if (d.indicative_price !== undefined) return sum + d.indicative_price;
        return (
          sum +
          calculateIndicativePrice(state.priceBenchmarks, {
            category: d.category,
            quantity: calculatedQtyForCategory(d.category, d.estimated_weight_kg, d.unit_count || 1),
            condition_grade: d.condition_grade ?? 'GRADE_A',
          }).indicative_price
        );
      }, 0)
      .toFixed(2)
  );
  const companyCost = Number(
    selected
      .reduce(
        (sum, d) =>
          sum +
          (d.company_cost_inr ?? Math.round((d.indicative_price ?? 0) * 0.24 + 180)),
        0
      )
      .toFixed(2)
  );
  const buyerLotPrice = Number((lockedIndicativeTotal + companyCost).toFixed(2));
  const specsSummary = selected
    .map((d) => `${d.unit_count}x ${d.brand_model}: ${d.specifications}`)
    .join(' | ');
  const images = Array.from(new Set(selected.map((d) => d.photo_url)));
  const title =
    customTitle?.trim() ||
    `${selected[0].brand_model} & Mixed Hardware Lot (${totalUnits} Units)`;

  const newLot: CollectionLot = {
    id: lotId,
    lot_code: lotCode,
    title,
    collector_name: actor.organization,
    collector_location: actor.city,
    primary_category: selected[0].category,
    device_ids: selected.map((d) => d.id),
    total_units: totalUnits,
    total_estimated_weight_kg: totalWeight,
    specifications_summary: specsSummary,
    images,
    status: 'OPEN',
    created_at: now,
    condition_grade: lotGrade,
    indicative_price: lockedIndicativeTotal,
    confirmed_price: null,
    company_cost_inr: companyCost,
    buyer_lot_price: buyerLotPrice,
    verified_quantity: null,
    verified_grade: null,
    deduction_reason: null,
    deduction_proof_url: null,
    offer_status: 'INDICATIVE_ONLY',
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
    actor_role: 'admin',
    timestamp: now,
    location: actor.city,
    weight_kg: d.estimated_weight_kg,
    notes: `Grouped ${d.unit_count} unit(s) into Bulk Lot ${lotCode} (${totalUnits} units total, ${totalWeight.toFixed(1)} kg).`,
  }));

  void persistLotRecordSupabase(newLot);
  void persistDevicesBatchSupabase(
    nextDevices.filter((d) => deviceIds.includes(d.id))
  );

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

  if (recyclerFacility.verification_status !== 'AUTHORISED' || !recyclerFacility.is_authorised) {
    throw new Error(
      `Compliance Lock: ${recyclerFacility.name} has status ${recyclerFacility.verification_status}. Only CPCB/SPCB AUTHORISED buyers may submit binding lot offers.`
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
  const totalOfferInr = Math.max(
    Math.round(rate * lot.total_estimated_weight_kg),
    Math.round(lot.buyer_lot_price)
  );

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
    notes: offerData.notes || 'Binding bulk lot purchase & CPCB Form-6 manifest settlement.',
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
  if (!recycler || recycler.verification_status !== 'AUTHORISED' || !recycler.is_authorised) {
    throw new Error('Cannot accept offer from an unverified or revoked buyer facility.');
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
          buyer_lot_price: Math.max(l.buyer_lot_price, offer.total_offer_inr),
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
      actor_role: 'admin',
      timestamp: now,
      location: actor.city,
      weight_kg: d.estimated_weight_kg,
      notes: `Binding lot order accepted for ${offer.recycler_name} (${offer.recycler_license}) at ₹${offer.total_offer_inr.toLocaleString('en-IN')}.`,
    }));

  const updatedLot = nextLots.find((l) => l.id === offer.lot_id);
  if (updatedLot) void persistLotRecordSupabase(updatedLot);
  void persistDevicesBatchSupabase(
    nextDevices.filter((d) => lot.device_ids.includes(d.id))
  );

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
    throw new Error('Accept an authorised buyer offer before initiating handover.');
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

  const updatedLot = nextLots.find((l) => l.id === lotId);
  if (updatedLot) void persistLotRecordSupabase(updatedLot);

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

  if (recyclerFacility.verification_status !== 'AUTHORISED' || !recyclerFacility.is_authorised) {
    throw new Error(
      `Facility Unverified: ${recyclerFacility.name} cannot confirm custody handover until CPCB/SPCB authorization is approved.`
    );
  }

  const lot = state.lots.find((l) => l.id === lotId);
  if (!lot) throw new Error('Collection lot not found.');
  if (lot.status !== 'HANDOVER_PENDING' || !lot.handover_otp) {
    throw new Error('Admin/Hub must initiate handover and generate an active OTP first.');
  }
  if (lot.recycler_id && lot.recycler_id !== recyclerFacility.id) {
    const assigned = state.recyclers.find((r) => r.id === lot.recycler_id);
    throw new Error(
      `This lot is assigned to ${assigned?.name ?? 'another authorised buyer'} via accepted binding offer.`
    );
  }
  if (lot.otp_expires_at && new Date(lot.otp_expires_at).getTime() < Date.now()) {
    throw new Error('Handover OTP has expired. Regenerate a fresh 4-digit OTP.');
  }
  if (otp.replace(/\s+/g, '') !== lot.handover_otp) {
    throw new Error('Invalid 4-digit Handover OTP. Verify the code with the dispatch hub.');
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

  const confirmedPayout =
    lot.confirmed_price ??
    calculateIndicativePrice(state.priceBenchmarks, {
      category: lot.primary_category,
      quantity: actualTotal,
      condition_grade: lot.verified_grade ?? lot.condition_grade ?? 'GRADE_A',
    }).indicative_price;
  const buyerInvoice = Number((confirmedPayout + lot.company_cost_inr).toFixed(2));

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
          confirmed_price: l.confirmed_price ?? confirmedPayout,
          buyer_lot_price: buyerInvoice,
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
    total_units: lot.total_units,
    tracking_codes: lotDevices.map((d) => d.tracking_code),
    otp_verified: true,
    indicative_price_inr: lot.indicative_price,
    confirmed_price_inr: lot.confirmed_price ?? confirmedPayout,
    company_cost_inr: lot.company_cost_inr,
    buyer_invoice_inr: buyerInvoice,
    deduction_reason: lot.deduction_reason,
  };

  const newEvents: LifecycleEvent[] = lotDevices.map((d, idx) => ({
    id: `evt-${Date.now()}-${idx}`,
    device_id: d.id,
    tracking_code: d.tracking_code,
    status: 'HANDED_OVER_TO_RECYCLER',
    actor_name: actorName,
    actor_role: 'buyer',
    timestamp: now,
    location: `${recyclerFacility.city} Weighbridge · ${recyclerFacility.license_number}`,
    weight_kg: Number((d.estimated_weight_kg * scaleFactor).toFixed(1)),
    notes: `Pickup verification code confirmed for Lot ${lot.lot_code} (${actualTotal.toFixed(1)} kg). Invoice ${certificate.certificate_id} issued for INR ${buyerInvoice.toLocaleString('en-IN')}.`,
  }));

  const updatedLot = nextLots.find((l) => l.id === lotId);
  if (updatedLot) void persistLotRecordSupabase(updatedLot);
  void persistDevicesBatchSupabase(
    nextDevices.filter((d) => lot.device_ids.includes(d.id))
  );
  void persistCertificateSupabase(certificate);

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
  if (recyclerFacility.verification_status !== 'AUTHORISED' || !recyclerFacility.is_authorised) {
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
      actor_role: 'buyer',
      timestamp: now,
      location: recyclerFacility.address,
      weight_kg: d.actual_weight_kg ?? d.estimated_weight_kg,
      notes: `Formal material recovery certified under ${recyclerFacility.license_number}.`,
    }));

  const updatedLot = nextLots.find((l) => l.id === lotId);
  if (updatedLot) void persistLotRecordSupabase(updatedLot);
  void persistDevicesBatchSupabase(
    nextDevices.filter((d) => lot.device_ids.includes(d.id))
  );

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
  if (!target) throw new Error('Buyer facility not found.');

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
          is_authorised: status === 'AUTHORISED',
          license_number: nextLicense,
          license_valid_until: nextValidUntil,
        }
      : r
  );

  const nextOffers = state.offers.map((o) =>
    o.recycler_id === recyclerId ? { ...o, verification_status: status } : o
  );

  void adminActorName;
  void updateBuyerProfileAuthorisationSupabase(recyclerId, status === 'AUTHORISED');

  return {
    ...state,
    recyclers: nextRecyclers,
    offers: nextOffers,
  };
}

export async function submitDualOfferForLot(
  state: EwastePlatformState,
  lotId: string,
  payload: {
    verified_quantity: number;
    verified_grade: ConditionGrade;
    deduction_reason: DeductionReason | null;
    deduction_proof_url: string | null;
  },
  recyclerFacility: RecyclerFacility | null
): Promise<{ nextState: EwastePlatformState; lot: CollectionLot }> {
  await delay(180);
  const targetLot = state.lots.find((l) => l.id === lotId);
  if (!targetLot) {
    throw new Error('Collection lot not found.');
  }

  const updatedCore = submitLotDualConfirmedOffer(
    targetLot,
    state.priceBenchmarks,
    recyclerFacility,
    payload
  );

  const updatedLot: CollectionLot = {
    ...updatedCore,
    buyer_lot_price: Number(
      ((updatedCore.confirmed_price ?? 0) + targetLot.company_cost_inr).toFixed(2)
    ),
  };

  void persistLotRecordSupabase(updatedLot);

  return {
    lot: updatedLot,
    nextState: {
      ...state,
      lots: state.lots.map((l) => (l.id === lotId ? updatedLot : l)),
    },
  };
}

export async function acceptDualOfferForLot(
  state: EwastePlatformState,
  lotId: string
): Promise<{ nextState: EwastePlatformState; lot: CollectionLot }> {
  await delay(180);
  const targetLot = state.lots.find((l) => l.id === lotId);
  if (!targetLot) {
    throw new Error('Collection lot not found.');
  }

  const updatedLot = acceptLotDualConfirmedOffer(targetLot);
  void persistLotRecordSupabase(updatedLot);

  return {
    lot: updatedLot,
    nextState: {
      ...state,
      lots: state.lots.map((l) => (l.id === lotId ? updatedLot : l)),
    },
  };
}

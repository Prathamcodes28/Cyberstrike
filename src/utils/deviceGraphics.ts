import type { DeviceCategory, DeviceStatus, DualOfferStatus, LotStatus } from '../types/ewaste';

export const CATEGORY_LABELS: Record<DeviceCategory, string> = {
  IT_TELECOM: 'IT & Telecom Equipment',
  CONSUMER_APPLIANCES: 'Consumer Appliances',
  SMALL_EQUIPMENT: 'Small Equipment',
  LARGE_EQUIPMENT: 'Large Equipment',
  LIGHTING: 'Lighting & Lamps',
  MEDICAL_LAB: 'Medical & Lab Devices',
};

export const CATEGORY_SHORT_LABELS: Record<DeviceCategory, string> = {
  IT_TELECOM: 'IT & Telecom',
  CONSUMER_APPLIANCES: 'Consumer',
  SMALL_EQUIPMENT: 'Small Equip.',
  LARGE_EQUIPMENT: 'Large Equip.',
  LIGHTING: 'Lighting',
  MEDICAL_LAB: 'Medical/Lab',
};

export const STATUS_STEPS: DeviceStatus[] = [
  'REGISTERED',
  'PICKUP_REQUESTED',
  'IN_COLLECTION_LOT',
  'PICKED_UP',
  'HANDED_OVER_TO_RECYCLER',
  'RECYCLED_CERTIFIED',
];

export const STATUS_LABELS: Record<DeviceStatus, string> = {
  REGISTERED: 'Listed',
  PICKUP_REQUESTED: 'Pickup Scheduled',
  IN_COLLECTION_LOT: 'Grouped in Lot',
  PICKED_UP: 'Picked Up',
  HANDED_OVER_TO_RECYCLER: 'Handed to Recycler',
  RECYCLED_CERTIFIED: 'Recycled & Certified',
};

export const LOT_STATUS_LABELS: Record<LotStatus, string> = {
  OPEN: 'Open for Quotes',
  OFFER_ACCEPTED: 'Quote Accepted',
  HANDOVER_PENDING: 'Ready for Pickup',
  HANDED_OVER: 'Handed Over',
  RECYCLED: 'Recycled & Certified',
};

export const DUAL_OFFER_STATUS_LABELS: Record<DualOfferStatus, string> = {
  INDICATIVE_ONLY: 'Initial Estimate',
  CONFIRMED_PENDING_APPROVAL: 'Awaiting Seller Approval',
  CONFIRMED_ACCEPTED: 'Final Price Confirmed',
};

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatWeight(kg: number): string {
  return `${kg.toFixed(1)} kg`;
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function encodeSvg(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

export const SAMPLE_DEVICE_PHOTOS = {
  enterprise_laptop: encodeSvg(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260" fill="none">
      <rect width="400" height="260" fill="#F1F5F9"/>
      <path d="M0 205 L400 205" stroke="#CBD5E1" stroke-width="1.5"/>
      <rect x="92" y="42" width="216" height="132" rx="10" fill="#0F172A" stroke="#334155" stroke-width="3"/>
      <rect x="104" y="54" width="192" height="106" rx="4" fill="#1E293B"/>
      <path d="M124 84 L175 84 M124 98 L240 98 M124 112 L212 112" stroke="#10B981" stroke-width="3" stroke-linecap="round"/>
      <rect x="124" y="128" width="54" height="16" rx="3" fill="#059669" opacity="0.3" stroke="#10B981" stroke-width="1.5"/>
      <path d="M68 176 L332 176 L354 202 L46 202 Z" fill="#CBD5E1" stroke="#64748B" stroke-width="2"/>
      <rect x="166" y="188" width="68" height="8" rx="2" fill="#94A3B8"/>
      <text x="200" y="236" text-anchor="middle" font-family="monospace" font-size="12" fill="#475569">LAPTOP · LI-ION 58Wh</text>
    </svg>
  `),
  lithium_ups: encodeSvg(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260" fill="none">
      <rect width="400" height="260" fill="#F1F5F9"/>
      <path d="M0 212 L400 212" stroke="#CBD5E1" stroke-width="1.5"/>
      <rect x="120" y="44" width="160" height="164" rx="8" fill="#1E293B" stroke="#0F172A" stroke-width="3"/>
      <rect x="136" y="62" width="128" height="44" rx="4" fill="#0F172A" stroke="#334155" stroke-width="1.5"/>
      <rect x="150" y="76" width="56" height="16" rx="2" fill="#F59E0B" opacity="0.22" stroke="#F59E0B" stroke-width="1.5"/>
      <circle cx="242" cy="84" r="7" fill="#F59E0B"/>
      <path d="M196 130 L184 152 L198 152 L192 174 L214 146 L199 146 Z" fill="#F59E0B"/>
      <rect x="142" y="186" width="116" height="10" rx="2" fill="#334155"/>
      <text x="200" y="238" text-anchor="middle" font-family="monospace" font-size="12" fill="#475569">LITHIUM UPS BATTERY PACK · 1500VA</text>
    </svg>
  `),
  crt_monitor: encodeSvg(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260" fill="none">
      <rect width="400" height="260" fill="#F1F5F9"/>
      <path d="M0 212 L400 212" stroke="#CBD5E1" stroke-width="1.5"/>
      <rect x="108" y="42" width="184" height="138" rx="12" fill="#E2E8F0" stroke="#64748B" stroke-width="3"/>
      <rect x="124" y="58" width="152" height="102" rx="8" fill="#0F172A" stroke="#475569" stroke-width="2"/>
      <path d="M142 94 Q200 76 258 94" stroke="#64748B" stroke-width="2" fill="none"/>
      <path d="M142 126 Q200 110 258 126" stroke="#475569" stroke-width="2" fill="none"/>
      <path d="M168 180 L232 180 L246 206 L154 206 Z" fill="#CBD5E1" stroke="#64748B" stroke-width="2"/>
      <circle cx="264" cy="170" r="4" fill="#EF4444"/>
      <text x="200" y="238" text-anchor="middle" font-family="monospace" font-size="12" fill="#475569">CRT DISPLAY UNIT · LEADED GLASS</text>
    </svg>
  `),
  server_rack: encodeSvg(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260" fill="none">
      <rect width="400" height="260" fill="#F1F5F9"/>
      <rect x="85" y="54" width="230" height="150" rx="8" fill="#0F172A" stroke="#334155" stroke-width="2.5"/>
      <rect x="102" y="72" width="196" height="28" rx="3" fill="#1E293B" stroke="#475569" stroke-width="1"/>
      <rect x="102" y="112" width="196" height="28" rx="3" fill="#1E293B" stroke="#475569" stroke-width="1"/>
      <rect x="102" y="152" width="196" height="28" rx="3" fill="#1E293B" stroke="#475569" stroke-width="1"/>
      <circle cx="116" cy="86" r="4" fill="#10B981"/>
      <circle cx="116" cy="126" r="4" fill="#10B981"/>
      <circle cx="116" cy="166" r="4" fill="#F59E0B"/>
      <text x="200" y="234" text-anchor="middle" font-family="monospace" font-size="12" fill="#475569">RACK SWITCH · 2U</text>
    </svg>
  `),
  lab_analyzer: encodeSvg(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260" fill="none">
      <rect width="400" height="260" fill="#F1F5F9"/>
      <rect x="96" y="56" width="208" height="142" rx="8" fill="#FFFFFF" stroke="#64748B" stroke-width="2.5"/>
      <rect x="118" y="76" width="96" height="62" rx="4" fill="#0F172A"/>
      <path d="M126 112 L144 112 L152 92 L164 126 L176 102 L188 112 L206 112" stroke="#10B981" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="258" cy="96" r="14" fill="#E2E8F0" stroke="#64748B" stroke-width="2"/>
      <rect x="234" y="128" width="48" height="12" rx="2" fill="#EF4444" opacity="0.2" stroke="#EF4444" stroke-width="1.2"/>
      <text x="200" y="234" text-anchor="middle" font-family="monospace" font-size="12" fill="#475569">DIAGNOSTIC LAB ANALYZER</text>
    </svg>
  `),
};

export interface PresetDeviceOption {
  id: 'enterprise_laptop' | 'lithium_ups' | 'crt_monitor';
  title: string;
  subtitle: string;
  photoUrl: string;
  brandModel: string;
}

export const SAMPLE_PRESETS: PresetDeviceOption[] = [
  {
    id: 'enterprise_laptop',
    title: 'Laptop',
    subtitle: 'Dell Latitude 5430 · IT Fleet',
    photoUrl: SAMPLE_DEVICE_PHOTOS.enterprise_laptop,
    brandModel: 'Dell Latitude 5430',
  },
  {
    id: 'lithium_ups',
    title: 'Lithium UPS Battery',
    subtitle: 'APC Smart-UPS 1500VA · High Hazard',
    photoUrl: SAMPLE_DEVICE_PHOTOS.lithium_ups,
    brandModel: 'APC Smart-UPS 1500VA',
  },
  {
    id: 'crt_monitor',
    title: 'CRT Monitor',
    subtitle: '17" Industrial Cathode Display',
    photoUrl: SAMPLE_DEVICE_PHOTOS.crt_monitor,
    brandModel: 'ViewSonic E70f CRT',
  },
];

import type {
  CollectionLot,
  ConditionGrade,
  DeductionReason,
  PriceBenchmark,
  RecyclerFacility,
} from '../types/ewaste';

export const GRADE_MULTIPLIERS: Record<ConditionGrade, number> = {
  GRADE_A: 1.0,
  GRADE_B: 0.75,
  GRADE_C: 0.55,
};

export const GRADE_LABELS: Record<ConditionGrade, string> = {
  GRADE_A: 'Grade A (1.0x)',
  GRADE_B: 'Grade B (0.75x)',
  GRADE_C: 'Grade C (0.55x)',
};

export const DEDUCTION_REASON_LABELS: Record<DeductionReason, string> = {
  NONE: 'No Deduction',
  WEIGHT_DISCREPANCY: 'Weight Discrepancy at Scale',
  MISSING_COMPONENTS: 'Missing Components / PCB Stripped',
  HAZARDOUS_DAMAGE: 'Hazardous Damage / Swollen Cell',
};

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function seedPriceBenchmarks(): PriceBenchmark[] {
  const now = Date.now();
  return [
    {
      id: 'pb-it-telecom',
      category: 'IT_TELECOM',
      unit: 'per_kg',
      rate_per_unit: 205,
      source_name: 'CPCB Benchmark Index Q4',
      last_updated_at: new Date(now - 2 * 24 * 3600 * 1000).toISOString(),
    },
    {
      id: 'pb-small-equip',
      category: 'SMALL_EQUIPMENT',
      unit: 'per_kg',
      rate_per_unit: 112,
      source_name: 'CPCB Benchmark Index Q4',
      last_updated_at: new Date(now - 3 * 24 * 3600 * 1000).toISOString(),
    },
    {
      id: 'pb-consumer-app',
      category: 'CONSUMER_APPLIANCES',
      unit: 'per_kg',
      rate_per_unit: 78,
      source_name: 'MPCB Regional Circular Desk',
      last_updated_at: new Date(now - 12 * 24 * 3600 * 1000).toISOString(),
    },
    {
      id: 'pb-medical-lab',
      category: 'MEDICAL_LAB',
      unit: 'per_unit',
      rate_per_unit: 3850,
      source_name: 'MH MedTech Recovery Index',
      last_updated_at: new Date(now - 1 * 24 * 3600 * 1000).toISOString(),
    },
  ];
}

export function getPricingBenchmarks(
  benchmarks: PriceBenchmark[]
): Array<PriceBenchmark & { is_stale: boolean }> {
  const now = Date.now();
  return benchmarks.map((row) => ({
    ...row,
    is_stale: now - new Date(row.last_updated_at).getTime() > SEVEN_DAYS_MS,
  }));
}

export function findBenchmarkForCategory(
  benchmarks: PriceBenchmark[],
  category: string
): PriceBenchmark & { is_stale: boolean } {
  const enriched = getPricingBenchmarks(benchmarks);
  const exact = enriched.find((b) => b.category === category);
  if (exact) return exact;
  return {
    id: `pb-fallback-${category}`,
    category,
    unit: 'per_kg',
    rate_per_unit: category === 'LARGE_EQUIPMENT' ? 61 : category === 'LIGHTING' ? 42 : 110,
    source_name: 'CPCB Benchmark Index Q4',
    last_updated_at: new Date().toISOString(),
    is_stale: false,
  };
}

export function calculateIndicativePrice(
  benchmarks: PriceBenchmark[],
  params: {
    category: string;
    quantity: number;
    condition_grade: ConditionGrade;
  }
): {
  benchmark: PriceBenchmark & { is_stale: boolean };
  multiplier: number;
  indicative_price: number;
} {
  const benchmark = findBenchmarkForCategory(benchmarks, params.category);
  const multiplier = GRADE_MULTIPLIERS[params.condition_grade];
  const qty = Math.max(0, Number(params.quantity) || 0);
  const indicative_price = Number((benchmark.rate_per_unit * qty * multiplier).toFixed(2));
  return {
    benchmark,
    multiplier,
    indicative_price,
  };
}

export class PricingModuleError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function submitLotDualConfirmedOffer(
  lot: CollectionLot,
  benchmarks: PriceBenchmark[],
  recycler: RecyclerFacility | null,
  payload: {
    verified_quantity: number;
    verified_grade: ConditionGrade;
    deduction_reason: DeductionReason | null;
    deduction_proof_url: string | null;
  }
): CollectionLot {
  if (!recycler || recycler.is_authorised !== true) {
    throw new PricingModuleError(
      403,
      'Unauthorised facility: Only CPCB/SPCB authorised recyclers (is_authorised === true) may submit a confirmed offer.'
    );
  }

  const verifiedQty = Number(payload.verified_quantity);
  if (!Number.isFinite(verifiedQty) || verifiedQty <= 0) {
    throw new PricingModuleError(400, 'Verified scale quantity must be greater than zero.');
  }

  const benchmark = findBenchmarkForCategory(benchmarks, lot.primary_category);
  const verifiedMultiplier = GRADE_MULTIPLIERS[payload.verified_grade];
  const confirmedPrice = Number(
    (benchmark.rate_per_unit * verifiedQty * verifiedMultiplier).toFixed(2)
  );
  const indicativePrice = lot.indicative_price ?? 0;

  if (confirmedPrice < indicativePrice) {
    if (!payload.deduction_reason || payload.deduction_reason === 'NONE') {
      throw new PricingModuleError(
        400,
        'Confirmed offer is below the locked indicative estimate. Select a valid deduction reason.'
      );
    }
    if (!payload.deduction_proof_url || payload.deduction_proof_url.trim().length === 0) {
      throw new PricingModuleError(
        400,
        'Confirmed offer is below the locked indicative estimate. Provide deduction proof photo URL or upload.'
      );
    }
  }

  return {
    ...lot,
    // Domain Rule 1: NEVER overwrite indicative_price
    indicative_price: lot.indicative_price,
    confirmed_price: confirmedPrice,
    verified_quantity: verifiedQty,
    verified_grade: payload.verified_grade,
    deduction_reason: confirmedPrice < indicativePrice ? payload.deduction_reason : 'NONE',
    deduction_proof_url:
      confirmedPrice < indicativePrice ? payload.deduction_proof_url?.trim() ?? null : null,
    offer_status: 'CONFIRMED_PENDING_APPROVAL',
    recycler_id: recycler.id,
  };
}

export function acceptLotDualConfirmedOffer(lot: CollectionLot): CollectionLot {
  if (lot.confirmed_price === undefined || lot.confirmed_price === null) {
    throw new PricingModuleError(400, 'No confirmed offer is available to accept on this lot.');
  }
  return {
    ...lot,
    // Preserve indicative_price untouched
    indicative_price: lot.indicative_price,
    offer_status: 'CONFIRMED_ACCEPTED',
  };
}

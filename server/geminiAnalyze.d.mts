export interface BenchmarkRow {
  id: string;
  category: string;
  unit: 'per_kg' | 'per_unit';
  rate_per_unit: number;
  source_name: string;
  last_updated_at: string;
  is_stale?: boolean;
}

export const GRADE_MULTIPLIERS: Record<string, number>;
export const priceBenchmarks: BenchmarkRow[];
export function enrichBenchmark(row: BenchmarkRow): BenchmarkRow & { is_stale: boolean };
export function getBenchmarkForCategory(category: string): BenchmarkRow & { is_stale: boolean };
export function analyzeDeviceWithGemini(
  rawBody: Record<string, unknown>
): Promise<{ status: number; body: Record<string, unknown> }>;

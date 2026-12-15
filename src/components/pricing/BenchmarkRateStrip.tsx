import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import type { DeviceCategory, PriceBenchmark } from '../../types/ewaste';
import { getPricingBenchmarks } from '../../services/pricingModule';
import { CATEGORY_SHORT_LABELS, formatINR } from '../../utils/deviceGraphics';

function formatBenchmarkDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function BenchmarkRateStrip({
  benchmarks,
  activeCategory,
}: {
  benchmarks: PriceBenchmark[];
  activeCategory?: DeviceCategory | string;
}) {
  const rows = getPricingBenchmarks(benchmarks);

  return (
    <section
      className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
      aria-label="Provenance-Backed Price Benchmarks"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Current Market Reference Rates
          </h2>
          <p className="text-xs text-slate-500">
            Transparent benchmark rates verified against published CPCB &amp; market schedules
          </p>
        </div>
        <span className="text-[11px] font-medium text-slate-500">
          {rows.length} active categories · Updated weekly
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {rows.map((bm) => {
          const isSelected = activeCategory === bm.category;
          const catLabel =
            CATEGORY_SHORT_LABELS[bm.category as DeviceCategory] ?? bm.category;
          const unitLabel = bm.unit === 'per_unit' ? '₹/unit' : '₹/kg';

          return (
            <div
              key={bm.id}
              className={`rounded-lg border p-3.5 space-y-2 transition-colors ${
                isSelected
                  ? 'border-emerald-500 bg-emerald-50/40'
                  : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-bold text-slate-900">{catLabel}</span>
                {bm.is_stale ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 rounded shrink-0">
                    <AlertTriangle className="h-3 w-3 text-amber-600" />
                    Rate &gt; 7 Days Old
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded shrink-0">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                    Verified Current
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-1.5">
                <span className="text-xl font-mono font-bold text-slate-900 tabular-nums">
                  {formatINR(bm.rate_per_unit)}
                </span>
                <span className="text-xs font-mono font-medium text-slate-600">
                  {unitLabel}
                </span>
              </div>

              <div className="pt-2 border-t border-slate-200/80 space-y-1 text-[11px] text-slate-600">
                <div className="truncate">
                  <span className="text-slate-400">Source:</span>{' '}
                  <span className="font-medium text-slate-700">{bm.source_name}</span>
                </div>
                <div className="flex items-center gap-1 font-mono text-slate-500">
                  <Clock className="h-3 w-3 text-slate-400 shrink-0" />
                  <span>Updated {formatBenchmarkDate(bm.last_updated_at)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

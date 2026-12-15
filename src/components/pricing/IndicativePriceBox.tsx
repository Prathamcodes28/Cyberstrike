import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calculator, CheckSquare, Square } from 'lucide-react';
import type { ConditionGrade, DeviceCategory, PriceBenchmark } from '../../types/ewaste';
import {
  calculateIndicativePrice,
  GRADE_LABELS,
} from '../../services/pricingModule';
import { formatINR } from '../../utils/deviceGraphics';

const CONDITION_CHECKS = [
  { id: 'chassis', label: 'Intact outer chassis & frame' },
  { id: 'internals', label: 'Complete internal PCB & copper' },
  { id: 'battery', label: 'Dry / non-leaking battery seal' },
] as const;

export function IndicativePriceBox({
  benchmarks,
  category,
  quantity,
  onChange,
}: {
  benchmarks: PriceBenchmark[];
  category: DeviceCategory | string;
  quantity: number;
  onChange: (result: {
    condition_grade: ConditionGrade;
    indicative_price: number;
  }) => void;
}) {
  const [checks, setChecks] = useState<Record<string, boolean>>({
    chassis: true,
    internals: true,
    battery: true,
  });

  const checkedCount = Object.values(checks).filter(Boolean).length;
  const conditionGrade: ConditionGrade =
    checkedCount === 3 ? 'GRADE_A' : checkedCount === 2 ? 'GRADE_B' : 'GRADE_C';

  const calculation = useMemo(() => {
    const effectiveQty = category === 'MEDICAL_LAB' ? Math.max(1, Math.round(quantity || 1)) : quantity;
    return calculateIndicativePrice(benchmarks, {
      category,
      quantity: effectiveQty,
      condition_grade: conditionGrade,
    });
  }, [benchmarks, category, quantity, conditionGrade]);

  useEffect(() => {
    onChange({
      condition_grade: conditionGrade,
      indicative_price: calculation.indicative_price,
    });
  }, [conditionGrade, calculation.indicative_price, onChange]);

  const toggleCheck = (id: string) => {
    setChecks((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const unitLabel = calculation.benchmark.unit === 'per_unit' ? 'unit' : 'kg';
  const effectiveQty =
    calculation.benchmark.unit === 'per_unit'
      ? Math.max(1, Math.round(quantity || 1))
      : Math.max(0, quantity || 0);

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
          <Calculator className="h-3.5 w-3.5 text-emerald-600" />
          <span>Condition Grade &amp; Indicative Valuation</span>
        </div>
        <span className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-white border border-slate-200 rounded text-slate-800">
          {GRADE_LABELS[conditionGrade]}
        </span>
      </div>

      {/* 3 Quick Condition Checkboxes */}
      <div className="space-y-1.5">
        {CONDITION_CHECKS.map((item) => {
          const active = Boolean(checks[item.id]);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => toggleCheck(item.id)}
              className="w-full flex items-center gap-2 text-left text-xs text-slate-700 hover:text-slate-900 py-0.5"
            >
              {active ? (
                <CheckSquare className="h-4 w-4 text-emerald-600 shrink-0" />
              ) : (
                <Square className="h-4 w-4 text-slate-400 shrink-0" />
              )}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Live Formula Breakdown */}
      <div className="rounded-lg bg-white border border-slate-200 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-600 tabular-nums">
          <span>Formula</span>
          <span>
            {formatINR(calculation.benchmark.rate_per_unit)}/{unitLabel} × {effectiveQty}{' '}
            {unitLabel} × {calculation.multiplier}x
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2 pt-1.5 border-t border-slate-100">
          <span className="text-[11px] font-semibold text-slate-600">
            Indicative Estimate (Subject to Physical Inspection)
          </span>
          <span className="text-lg font-mono font-bold text-slate-900 tabular-nums">
            {formatINR(calculation.indicative_price)}
          </span>
        </div>

        {calculation.benchmark.is_stale && (
          <div className="flex items-center gap-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
            <span>Benchmark rate is &gt; 7 days old ({calculation.benchmark.source_name}).</span>
          </div>
        )}
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Eye,
  Leaf,
  Package,
  Recycle,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type {
  DeviceCategory,
  DeviceRecord,
  DeviceStatus,
  EwastePlatformState,
  NavSectionId,
} from '../types/ewaste';
import {
  CATEGORY_LABELS,
  CATEGORY_SHORT_LABELS,
  STATUS_LABELS,
  STATUS_STEPS,
} from '../utils/deviceGraphics';
import { DeviceStatusBadge } from './StatusIndicators';

const CATEGORY_ORDER: DeviceCategory[] = [
  'IT_TELECOM',
  'LARGE_EQUIPMENT',
  'MEDICAL_LAB',
  'SMALL_EQUIPMENT',
  'CONSUMER_APPLIANCES',
  'LIGHTING',
];

export function DashboardView({
  state,
  onOpenAudit,
  onNavigate,
}: {
  state: EwastePlatformState;
  onOpenAudit: (device: DeviceRecord) => void;
  onNavigate: (section: NavSectionId) => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<DeviceStatus | 'ALL'>('ALL');

  const metrics = useMemo(() => {
    const totalWeight = state.devices.reduce(
      (sum, d) => sum + (d.actual_weight_kg ?? d.estimated_weight_kg),
      0
    );
    const formalWeight = state.devices
      .filter(
        (d) =>
          d.status === 'HANDED_OVER_TO_RECYCLER' ||
          d.status === 'RECYCLED_CERTIFIED' ||
          d.status === 'PICKED_UP'
      )
      .reduce((sum, d) => sum + (d.actual_weight_kg ?? d.estimated_weight_kg), 0);

    const inPipelineWeight = state.devices
      .filter((d) => d.status === 'IN_COLLECTION_LOT' || d.status === 'PICKUP_REQUESTED')
      .reduce((sum, d) => sum + d.estimated_weight_kg, 0);

    const formalRate = totalWeight > 0 ? Math.round(((formalWeight + inPipelineWeight * 0.5) / totalWeight) * 100) : 0;
    const co2Saved = Math.round(totalWeight * 1.44);
    const activeLotsCount = state.lots.filter((l) => l.status !== 'RECYCLED').length;

    const categoryTotals = CATEGORY_ORDER.map((cat) => {
      const catWeight = state.devices
        .filter((d) => d.category === cat)
        .reduce((sum, d) => sum + (d.actual_weight_kg ?? d.estimated_weight_kg), 0);
      return {
        category: cat,
        label: CATEGORY_SHORT_LABELS[cat],
        weight: catWeight,
        pct: totalWeight > 0 ? Math.round((catWeight / totalWeight) * 100) : 0,
      };
    });

    return {
      totalWeight,
      formalWeight,
      formalRate: Math.min(formalRate, 100),
      co2Saved,
      activeLotsCount,
      categoryTotals,
    };
  }, [state.devices, state.lots]);

  const filteredDevices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.devices.filter((d) => {
      const matchesStatus = statusFilter === 'ALL' || d.status === statusFilter;
      const matchesQuery =
        !q ||
        d.tracking_code.toLowerCase().includes(q) ||
        d.name.toLowerCase().includes(q) ||
        d.location.toLowerCase().includes(q) ||
        CATEGORY_LABELS[d.category].toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [state.devices, searchQuery, statusFilter]);

  const maxCategoryWeight = Math.max(
    ...metrics.categoryTotals.map((c) => c.weight),
    1
  );

  const formalShare = metrics.totalWeight > 0 ? Math.round((metrics.formalWeight / metrics.totalWeight) * 100) : 0;
  const scheduledShare = 100 - formalShare;
  const donutCircumference = 2 * Math.PI * 44;
  const formalStroke = (formalShare / 100) * donutCircumference;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Lifecycle Impact Dashboard
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Real-time traceability from e-waste intake to CPCB-authorised material recovery.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => onNavigate('intake')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Scan New Device</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => onNavigate('lots')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Open Price Discovery</span>
          </button>
        </div>
      </div>

      {/* 4 Hero KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" aria-label="Key Performance Metrics">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total E-Waste Diverted</span>
            <Recycle className="h-4 w-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {metrics.totalWeight.toFixed(1)} kg
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {state.devices.length} tracked device passports across MH
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Formal Recycling Rate</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-600 mt-2">
            {metrics.formalRate}%
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {metrics.formalWeight.toFixed(1)} kg verified with CPCB/MPCB facilities
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Estimated CO₂e Saved</span>
            <Leaf className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {metrics.co2Saved.toLocaleString('en-IN')} kg
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            Avoided virgin mining &amp; open-burn emissions
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Active Collection Lots</span>
            <Package className="h-4 w-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {metrics.activeLotsCount}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {state.offers.filter((o) => o.status === 'PENDING').length} binding recycler quotes pending
          </p>
        </div>
      </section>

      {/* Visual Analytics */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Collected Mass by Device Category
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Classified per India E-Waste Management Rules Schedule I
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">Unit: kg</span>
          </div>

          <div className="space-y-3.5">
            {metrics.categoryTotals.map((item) => {
              const widthPct = Math.max((item.weight / maxCategoryWeight) * 100, item.weight > 0 ? 6 : 0);
              return (
                <div key={item.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{item.label}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {item.weight.toFixed(1)} kg ({item.pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Formal vs. In-Transit Diversion
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Chain-of-custody verification split across active volume
            </p>
          </div>

          <div className="my-4 flex items-center gap-6">
            <div className="relative h-32 w-32 shrink-0">
              <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
                <circle
                  cx="56"
                  cy="56"
                  r="44"
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="12"
                />
                <circle
                  cx="56"
                  cy="56"
                  r="44"
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="12"
                  strokeDasharray={`${formalStroke} ${donutCircumference}`}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
                  {formalShare}%
                </span>
                <span className="text-[11px] text-slate-500">Handed Over</span>
              </div>
            </div>

            <div className="space-y-3 flex-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-700">Authorised Custody Completed</span>
                <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                  {metrics.formalWeight.toFixed(1)} kg
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-700">Awaiting Lot / Handover</span>
                <span className="font-mono font-semibold text-slate-700 tabular-nums">
                  {(metrics.totalWeight - metrics.formalWeight).toFixed(1)} kg ({scheduledShare}%)
                </span>
              </div>
              <div className="pt-2 border-t border-slate-100 text-slate-500">
                0% diverted to unverified informal scrap channels.
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-100 text-center">
            {[
              { month: 'Sep', pct: 58 },
              { month: 'Oct', pct: 69 },
              { month: 'Nov', pct: 81 },
              { month: 'Dec', pct: metrics.formalRate },
            ].map((bar) => (
              <div key={bar.month} className="flex flex-col items-center gap-1">
                <div className="w-full h-12 bg-slate-100 rounded flex items-end overflow-hidden p-0.5">
                  <div
                    className="w-full bg-slate-800 rounded-xs"
                    style={{ height: `${bar.pct}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                  {bar.month} · {bar.pct}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Live Device Passport Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Live Device Passport Ledger</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Inspect any asset&apos;s cryptographic custody trail and weighbridge history
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, device, city..."
                className="pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 w-56"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as DeviceStatus | 'ALL')}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              aria-label="Filter devices by lifecycle status"
            >
              <option value="ALL">All Statuses</option>
              {STATUS_STEPS.map((st) => (
                <option key={st} value={st}>
                  {STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">Tracking ID</th>
                <th className="py-3 px-4">Device &amp; Category</th>
                <th className="py-3 px-4 text-right">Mass (kg)</th>
                <th className="py-3 px-4">Hazard Flags</th>
                <th className="py-3 px-4">Current Status</th>
                <th className="py-3 px-4 text-right">Audit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredDevices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    No matching device passports found. Adjust filters or register a new device.
                  </td>
                </tr>
              ) : (
                filteredDevices.map((device) => (
                  <tr key={device.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {device.tracking_code}
                      {device.lot_code && (
                        <div className="text-[11px] font-normal text-slate-500 mt-0.5">
                          {device.lot_code}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{device.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {CATEGORY_LABELS[device.category]} · {device.location}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {(device.actual_weight_kg ?? device.estimated_weight_kg).toFixed(1)} kg
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        {device.hazard_flags.map((flag) => (
                          <span
                            key={flag}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200 rounded"
                          >
                            <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />
                            {flag}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <DeviceStatusBadge status={device.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => onOpenAudit(device)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:border-slate-300 transition-colors whitespace-nowrap"
                      >
                        <Eye className="h-3.5 w-3.5 text-slate-500" />
                        View Audit Trail
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

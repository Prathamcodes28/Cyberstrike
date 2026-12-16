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
  DemoPersona,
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
import { ThreeDeviceInspector, type ThreeModelKind } from './ThreeDeviceInspector';
import {
  ThreeAnalyticsGraphs,
  ThreeCustodyFlow3D,
} from './ThreeAnalyticsCharts';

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
  persona,
  onOpenAudit,
  onNavigate,
}: {
  state: EwastePlatformState;
  persona: DemoPersona;
  onOpenAudit: (device: DeviceRecord) => void;
  onNavigate: (section: NavSectionId) => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<DeviceStatus | 'ALL'>('ALL');
  const [heroModel, setHeroModel] = useState<ThreeModelKind>('enterprise_laptop');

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

    const formalRate =
      totalWeight > 0
        ? Math.round(((formalWeight + inPipelineWeight * 0.5) / totalWeight) * 100)
        : 0;
    const co2Saved = Math.round(totalWeight * 1.44);
    const activeLotsCount = state.lots.filter((l) => l.status !== 'RECYCLED').length;

    const categoryTotals = CATEGORY_ORDER.map((cat) => {
      const catWeight = state.devices
        .filter((d) => d.category === cat)
        .reduce((sum, d) => sum + (d.actual_weight_kg ?? d.estimated_weight_kg), 0);
      return {
        category: cat,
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

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sustainability &amp; Recovery Overview
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track certified e-waste diversion, hardware material value, and full custody history
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {persona.role === 'seller' ? (
            <>
              <button
                onClick={() => onNavigate('intake')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Sell E-Waste</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => onNavigate('handover')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <span>My Pickups &amp; Invoices</span>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => onNavigate('lots')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
              >
                <span>
                  {persona.role === 'admin' ? 'Manage Bulk Lots' : 'Browse Bulk Lots'}
                </span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => onNavigate('handover')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <span>
                  {persona.role === 'buyer' ? 'Weighbridge & Bidding' : 'Handover Desk'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Role-Specific Quick Start Guide */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3" aria-label="Quick Workflow Guide">
        {(persona.role === 'seller'
          ? [
              {
                step: '1',
                title: 'Get Instant Valuation',
                desc: 'Upload a device photo or specs in Sell E-Waste to lock your estimated payout.',
                action: () => onNavigate('intake'),
                cta: 'Go to Sell E-Waste',
              },
              {
                step: '2',
                title: 'Schedule 2–3 Day Pickup',
                desc: 'Request doorstep pickup for your listed items and track progress in real time.',
                action: () => onNavigate('intake'),
                cta: 'View My Items',
              },
              {
                step: '3',
                title: 'Approve Offer & Get PDF',
                desc: 'Review any final inspection offer, share your 4-digit pickup code, and download Form-6 PDF.',
                action: () => onNavigate('handover'),
                cta: 'Open Pickups & Invoices',
              },
            ]
          : persona.role === 'buyer'
          ? [
              {
                step: '1',
                title: 'Check CPCB Verification',
                desc: 'Ensure your recycling license is approved to unlock bulk lot bidding.',
                action: () => onNavigate('directory'),
                cta: 'Check License Status',
              },
              {
                step: '2',
                title: 'Bid on 20+ Unit Lots',
                desc: 'Review verified bulk hardware lots and submit a binding INR/kg quote.',
                action: () => onNavigate('lots'),
                cta: 'Open Marketplace',
              },
              {
                step: '3',
                title: 'Weigh & Issue Form-6 PDF',
                desc: 'Submit post-inspection offer, enter the 4-digit pickup code, and certify recovery.',
                action: () => onNavigate('handover'),
                cta: 'Open Weighbridge',
              },
            ]
          : [
              {
                step: '1',
                title: 'Group Pickup Requests',
                desc: 'Consolidate seller pickup requests (20+ units) into verified bulk lots.',
                action: () => onNavigate('lots'),
                cta: 'Open Lot Queue',
              },
              {
                step: '2',
                title: 'Approve Verified Recyclers',
                desc: 'Review CPCB/SPCB licenses and accept the best authorised recycler quote.',
                action: () => onNavigate('directory'),
                cta: 'Compliance Directory',
              },
              {
                step: '3',
                title: 'Issue Pickup Codes',
                desc: 'Generate 4-digit handover OTPs and verify weighbridge Form-6 certificates.',
                action: () => onNavigate('handover'),
                cta: 'Open Handover Desk',
              },
            ]
        ).map((item) => (
          <button
            key={item.step}
            type="button"
            onClick={item.action}
            className="text-left bg-white border border-slate-200 hover:border-emerald-400 rounded-xl p-4 transition-colors flex flex-col justify-between gap-2.5"
          >
            <div className="flex items-start gap-3">
              <span className="h-6 w-6 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                {item.step}
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900">{item.title}</h2>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{item.desc}</p>
              </div>
            </div>
            <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1 pl-9">
              {item.cta}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </button>
        ))}
      </section>

      {/* Section 1: 4 Hero KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Key Metrics">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total E-Waste Diverted</span>
            <Recycle className="h-4 w-4 text-slate-400" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {metrics.totalWeight.toFixed(1)}
            <span className="text-sm font-medium text-slate-500 ml-1">kg</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">{state.devices.length} device batches</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Formal Recycling Rate</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-emerald-600 mt-2">
            {metrics.formalRate}%
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {metrics.formalWeight.toFixed(1)} kg verified CPCB
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Estimated CO₂e Saved</span>
            <Leaf className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {metrics.co2Saved.toLocaleString('en-IN')}
            <span className="text-sm font-medium text-slate-500 ml-1">kg</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">Avoided primary mining</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Active Collection Lots</span>
            <Package className="h-4 w-4 text-slate-400" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {metrics.activeLotsCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {state.offers.filter((o) => o.status === 'PENDING').length} open buyer quotes
          </p>
        </div>
      </section>

      {/* Section 2: Full-Width 3D Hardware Twin Inspector */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Interactive Hardware Material Inspector
          </h2>
          <span className="text-xs text-slate-500">
            Explore recyclable components and hazardous parts across device types
          </span>
        </div>
        <ThreeDeviceInspector
          modelKind={heroModel}
          onModelChange={setHeroModel}
          showModelSwitcher
          heightClass="h-[460px]"
        />
      </section>

      {/* Section 3: Full-Width 3D Visual Chain of Custody */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            End-to-End Custody &amp; Material Flow
          </h2>
          <span className="text-xs text-slate-500">
            Live tracking from pickup request through certified material recovery
          </span>
        </div>
        <ThreeCustodyFlow3D devices={state.devices} />
      </section>

      {/* Section 4: Full-Width 3D Analytics Graphs */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Recovery &amp; Diversion Analytics
          </h2>
          <span className="text-xs text-slate-500">
            Switch between category weight breakdown and monthly recycling rates
          </span>
        </div>
        <ThreeAnalyticsGraphs
          categoryTotals={metrics.categoryTotals}
          currentFormalRate={metrics.formalRate}
        />
      </section>

      {/* Section 5: Device Passport Ledger */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Device Custody Ledger</h2>
            <p className="text-xs text-slate-500">
              View verified pickup, handover, and recycling records for every registered asset
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tracking ID, device, city..."
                className="pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 w-52"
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
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Device</th>
                <th className="py-3 px-4 text-right">Weight</th>
                <th className="py-3 px-4">Hazards</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">History</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredDevices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                    No matching device passports found.
                  </td>
                </tr>
              ) : (
                filteredDevices.map((device) => (
                  <tr key={device.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {device.tracking_code}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 text-sm">{device.name}</div>
                      <div className="text-xs text-slate-500">
                        {CATEGORY_SHORT_LABELS[device.category]} · {device.location}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {(device.actual_weight_kg ?? device.estimated_weight_kg).toFixed(1)} kg
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1">
                        {device.hazard_flags.slice(0, 2).map((flag) => (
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
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        <Eye className="h-3.5 w-3.5 text-slate-500" />
                        Audit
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

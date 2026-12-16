import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Layers,
  PackageCheck,
  PackagePlus,
  ShieldCheck,
} from 'lucide-react';
import { MIN_UNITS_PER_LOT } from '../services/ewasteApi';
import type {
  DemoPersona,
  EwastePlatformState,
  NavSectionId,
} from '../types/ewaste';
import { CATEGORY_SHORT_LABELS, LOT_STATUS_LABELS, formatINR } from '../utils/deviceGraphics';
import { VerificationBadge } from './StatusIndicators';

function formatCountdown(isoDate: string, nowMs: number): string {
  const diff = new Date(isoDate).getTime() - nowMs;
  if (diff <= 0) return 'Expired';
  const totalMins = Math.floor(diff / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${hrs}h ${String(mins).padStart(2, '0')}m left`;
}

export function LotsPriceDiscoveryView({
  state,
  persona,
  onCreateLot,
  onAcceptOffer,
  onNavigate,
}: {
  state: EwastePlatformState;
  persona: DemoPersona;
  onCreateLot: (deviceIds: string[], customTitle?: string) => Promise<void>;
  onAcceptOffer: (offerId: string) => Promise<void>;
  onNavigate: (section: NavSectionId) => void;
}) {
  const [selectedDeviceIds, setSelectedDeviceIds] = useState<string[]>([]);
  const [customLotTitle, setCustomLotTitle] = useState('');
  const [activeLotId, setActiveLotId] = useState<string>(
    state.lots.find((l) => l.status === 'OPEN')?.id ?? state.lots[0]?.id ?? ''
  );
  const [isCreatingLot, setIsCreatingLot] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const pickupRequestedDevices = useMemo(
    () => state.devices.filter((d) => d.status === 'PICKUP_REQUESTED'),
    [state.devices]
  );

  const selectedDevices = useMemo(
    () => pickupRequestedDevices.filter((d) => selectedDeviceIds.includes(d.id)),
    [pickupRequestedDevices, selectedDeviceIds]
  );

  const selectedWeight = useMemo(
    () => selectedDevices.reduce((sum, d) => sum + d.estimated_weight_kg, 0),
    [selectedDevices]
  );

  const selectedUnits = useMemo(
    () => selectedDevices.reduce((sum, d) => sum + (d.unit_count || 1), 0),
    [selectedDevices]
  );

  const meetsMinLotUnits = selectedUnits >= MIN_UNITS_PER_LOT;

  // Buyers only see bulk lots with >= 20 units (cannot buy 1-2 single units)
  const marketplaceLots = useMemo(
    () => state.lots.filter((l) => l.total_units >= MIN_UNITS_PER_LOT),
    [state.lots]
  );

  const activeLot =
    marketplaceLots.find((l) => l.id === activeLotId) ?? marketplaceLots[0] ?? null;

  const lotOffers = useMemo(() => {
    if (!activeLot) return [];
    return state.offers.filter((o) => o.lot_id === activeLot.id);
  }, [state.offers, activeLot]);

  const toggleDevice = (id: string) => {
    setSelectedDeviceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBuildLot = async () => {
    if (!meetsMinLotUnits) return;
    setIsCreatingLot(true);
    try {
      await onCreateLot(selectedDeviceIds, customLotTitle);
      setSelectedDeviceIds([]);
      setCustomLotTitle('');
    } finally {
      setIsCreatingLot(false);
    }
  };

  const maxBenchmarkCeiling = Math.max(
    ...state.benchmarks.map((b) => b.max_rate_inr_kg),
    300
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Bulk E-Waste Marketplace
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Verified bulk lots (minimum {MIN_UNITS_PER_LOT} units per lot) · Pricing includes pickup, sorting &amp; quality inspection
          </p>
        </div>
        <button
          onClick={() => onNavigate('handover')}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          Open Handover &amp; Invoices
        </button>
      </div>

      {/* Operations Lot Consolidation Queue (Only shown for Operations) */}
      {persona.role === 'admin' && (
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Lot Consolidation Queue ({pickupRequestedDevices.length} batches awaiting grouping)
            </h2>
            <p className="text-xs text-slate-500">
              Group seller pickups totaling at least {MIN_UNITS_PER_LOT} units to publish a verified lot for recycler bidding
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div
              className={`px-3 py-1.5 rounded-lg border text-xs font-mono tabular-nums ${
                meetsMinLotUnits
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {selectedUnits} / {MIN_UNITS_PER_LOT} min units · {selectedWeight.toFixed(1)} kg
            </div>
            <button
              onClick={handleBuildLot}
              disabled={!meetsMinLotUnits || isCreatingLot}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <PackagePlus className="h-4 w-4" />
              <span>
                {isCreatingLot
                  ? 'Publishing...'
                  : meetsMinLotUnits
                  ? 'Publish Verified Bulk Lot'
                  : `Select ${Math.max(0, MIN_UNITS_PER_LOT - selectedUnits)} More Units`}
              </span>
            </button>
          </div>
        </div>

        <input
          type="text"
          value={customLotTitle}
          onChange={(e) => setCustomLotTitle(e.target.value)}
          placeholder="Optional lot title (e.g. Q4 Enterprise ThinkPad & Monitor Bulk Lot)"
          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />

        {pickupRequestedDevices.length === 0 ? (
          <div className="p-5 rounded-lg bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
            No pending pickups in the queue. New seller pickup requests will appear here for lot grouping.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {pickupRequestedDevices.map((device) => {
              const checked = selectedDeviceIds.includes(device.id);
              return (
                <label
                  key={device.id}
                  className={`flex items-start gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                    checked
                      ? 'border-emerald-600 bg-emerald-50/60'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleDevice(device.id)}
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900">
                        {device.tracking_code} · {device.unit_count} units
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-800 tabular-nums">
                        {device.estimated_weight_kg.toFixed(1)} kg
                      </span>
                    </div>
                    <div className="text-sm font-medium text-slate-900 truncate mt-0.5">
                      {device.name}
                    </div>
                    <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">
                      {device.specifications}
                    </div>
                    <div className="text-[11px] font-mono text-emerald-700 mt-1 tabular-nums">
                      Seller Est {formatINR(device.indicative_price ?? 0)} → Buyer Est{' '}
                      {formatINR(device.buyer_price_inr ?? 0)}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </section>
      )}

      {/* Buyer Bulk Lot Marketplace Cards (Minimum 20 Units) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <PackageCheck className="h-4 w-4 text-emerald-600" />
            Available Bulk Lots ({marketplaceLots.length} verified lots · {MIN_UNITS_PER_LOT}+ units)
          </h2>
          <span className="text-xs text-slate-500">
            Includes hardware specs, inspection photos, and all-inclusive lot pricing
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {marketplaceLots.map((lot) => {
            const isSelected = activeLot?.id === lot.id;
            return (
              <article
                key={lot.id}
                onClick={() => setActiveLotId(lot.id)}
                className={`rounded-xl border bg-white p-4 space-y-3 cursor-pointer transition-colors ${
                  isSelected
                    ? 'border-emerald-600 ring-1 ring-emerald-500/30'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono font-semibold text-slate-500">
                      {lot.lot_code} · {lot.total_units} Units ({lot.total_estimated_weight_kg.toFixed(1)} kg)
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 mt-0.5">{lot.title}</h3>
                  </div>
                  <span className="px-2 py-0.5 text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 rounded shrink-0">
                    {LOT_STATUS_LABELS[lot.status] ?? lot.status.replaceAll('_', ' ')}
                  </span>
                </div>

                {/* Lot Images */}
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-100 rounded-lg p-2 overflow-x-auto">
                  {lot.images.map((imgSrc, idx) => (
                    <img
                      key={idx}
                      src={imgSrc}
                      alt={`${lot.title} preview ${idx + 1}`}
                      className="h-16 w-24 object-contain rounded bg-white border border-slate-200 shrink-0"
                    />
                  ))}
                </div>

                {/* Specifications */}
                <div className="text-xs text-slate-600 bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                  <span className="font-semibold text-slate-800">Specifications: </span>
                  {lot.specifications_summary}
                </div>

                {/* Buyer Price vs Seller Base */}
                <div className="flex items-end justify-between gap-2 pt-2 border-t border-slate-100">
                  <div>
                    <div className="text-[10px] font-semibold text-slate-500">
                      All-Inclusive Lot Price
                    </div>
                    <div className="text-lg font-mono font-bold text-emerald-700 tabular-nums">
                      {formatINR(lot.buyer_lot_price)}
                    </div>
                  </div>
                  {persona.role !== 'buyer' && (
                    <div className="text-right text-[11px] font-mono text-slate-500 tabular-nums">
                      <div>Seller Payout: {formatINR(lot.indicative_price ?? 0)}</div>
                      <div>Handling &amp; QC: +{formatINR(lot.company_cost_inr)}</div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Active Lots Selector Strip */}
      <section className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-600 mr-1 flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5" />
          Active Lot Quotes:
        </span>
        {marketplaceLots.map((lot) => {
          const isSelected = activeLot?.id === lot.id;
          return (
            <button
              key={lot.id}
              onClick={() => setActiveLotId(lot.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors whitespace-nowrap ${
                isSelected
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {lot.lot_code} · {lot.total_units} units · {formatINR(lot.buyer_lot_price)}
            </button>
          );
        })}
      </section>

      {/* STRICT TWO-COLUMN PRICE DISCOVERY */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* LEFT COLUMN — Indicative Market Benchmarks (Non-Binding) */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 bg-slate-50 border-b border-slate-200">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold bg-sky-100 text-sky-900 border border-sky-200 rounded">
              <BookOpen className="h-3 w-3" />
              MARKET REFERENCE RATES
            </span>
            <h2 className="text-base font-bold text-slate-900 mt-1.5">
              Indicative Material Benchmarks
            </h2>
          </div>

          <div className="divide-y divide-slate-100">
            {state.benchmarks.map((bm) => {
              const leftPct = (bm.min_rate_inr_kg / maxBenchmarkCeiling) * 100;
              const widthPct =
                ((bm.max_rate_inr_kg - bm.min_rate_inr_kg) / maxBenchmarkCeiling) * 100;
              const medianPct = (bm.median_rate_inr_kg / maxBenchmarkCeiling) * 100;

              return (
                <div key={bm.id} className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        {CATEGORY_SHORT_LABELS[bm.category]}
                      </h3>
                      <div className="text-[11px] text-slate-500">
                        {bm.source} · <span className="font-mono">{bm.effective_date}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-mono font-bold text-slate-900 tabular-nums">
                        ₹{bm.min_rate_inr_kg}–₹{bm.max_rate_inr_kg}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {bm.unit} (Avg ₹{bm.median_rate_inr_kg})
                      </div>
                    </div>
                  </div>

                  <div className="relative h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="absolute top-0 bottom-0 bg-sky-400/70 rounded-full"
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-1 bg-slate-900 rounded-full"
                      style={{ left: `${medianPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN — Confirmed Buyer Offers (Binding Quotes) */}
        <div className="bg-white border border-emerald-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 bg-emerald-50/60 border-b border-emerald-200">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold bg-emerald-600 text-white rounded">
                <ShieldCheck className="h-3 w-3" />
                VERIFIED RECYCLER OFFERS
              </span>
              {activeLot && (
                <span className="font-mono text-xs font-semibold text-slate-700">
                  {activeLot.lot_code} · {activeLot.total_units} units
                </span>
              )}
            </div>
            <h2 className="text-base font-bold text-slate-900 mt-1.5">
              Confirmed Buyer Quotes
            </h2>
          </div>

          <div className="p-4 space-y-3.5">
            {persona.id === 'buyer_unverified' && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-center gap-2 text-xs text-red-800">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                <span>
                  Your CPCB/SPCB license verification is pending. Once approved, you can bid on bulk lots.
                </span>
              </div>
            )}

            {!activeLot ? (
              <p className="text-sm text-slate-500">Select an available bulk lot to view quotes.</p>
            ) : lotOffers.length === 0 ? (
              <div className="p-6 rounded-lg bg-slate-50 border border-dashed border-slate-200 text-center space-y-2.5 text-xs text-slate-500">
                <p>
                  No quotes submitted yet for {activeLot.lot_code}.
                  {persona.role === 'buyer'
                    ? ' Verified recyclers can place a binding quote in the Bidding Desk.'
                    : ' Verified recyclers can submit a binding offer in Pickups & Invoices.'}
                </p>
                {persona.role === 'buyer' && activeLot.status === 'OPEN' && (
                  <button
                    type="button"
                    onClick={() => onNavigate('handover')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
                  >
                    Place Quote on {activeLot.lot_code}
                  </button>
                )}
              </div>
            ) : (
              lotOffers.map((offer) => {
                const isAccepted = offer.status === 'ACCEPTED';
                const isAuthorised = offer.verification_status === 'AUTHORISED';

                return (
                  <div
                    key={offer.id}
                    className={`p-4 rounded-xl border space-y-3 ${
                      isAccepted
                        ? 'border-emerald-500 bg-emerald-50/40'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-slate-900">
                            {offer.recycler_name}
                          </h3>
                          <VerificationBadge status={offer.verification_status} />
                        </div>
                        <p className="text-xs font-mono text-slate-500 mt-1">
                          {offer.recycler_license}
                        </p>
                      </div>

                      <div className="text-right">
                        <div className="text-xl font-mono font-bold text-emerald-700 tabular-nums">
                          {formatINR(offer.total_offer_inr)}
                        </div>
                        <div className="text-xs font-mono text-slate-600 tabular-nums">
                          ₹{offer.rate_per_kg_inr}/kg
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-500">
                        <Clock className="h-3.5 w-3.5" />
                        {isAccepted ? 'Accepted' : formatCountdown(offer.valid_until, nowMs)}
                      </span>

                      {isAccepted ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-100 rounded-lg">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Binding Offer Accepted
                        </span>
                      ) : offer.status === 'REJECTED' ? (
                        <span className="text-xs font-medium text-slate-400">Superseded</span>
                      ) : persona.role === 'admin' ? (
                        <button
                          onClick={() => onAcceptOffer(offer.id)}
                          disabled={!isAuthorised || activeLot.status !== 'OPEN'}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Accept Binding Offer
                        </button>
                      ) : (
                        <span className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                          Awaiting Operations Approval
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

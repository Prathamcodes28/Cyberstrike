import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Layers,
  PackagePlus,
  ShieldCheck,
} from 'lucide-react';
import type {
  DemoPersona,
  EwastePlatformState,
  NavSectionId,
} from '../types/ewaste';
import { CATEGORY_LABELS, formatINR } from '../utils/deviceGraphics';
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
  onCreateLot: (deviceIds: string[]) => Promise<void>;
  onAcceptOffer: (offerId: string) => Promise<void>;
  onNavigate: (section: NavSectionId) => void;
}) {
  const [selectedDeviceIds, setSelectedDeviceIds] = useState<string[]>([]);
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

  const selectedWeight = useMemo(
    () =>
      pickupRequestedDevices
        .filter((d) => selectedDeviceIds.includes(d.id))
        .reduce((sum, d) => sum + d.estimated_weight_kg, 0),
    [pickupRequestedDevices, selectedDeviceIds]
  );

  const activeLot =
    state.lots.find((l) => l.id === activeLotId) ?? state.lots[0] ?? null;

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
    if (selectedDeviceIds.length === 0) return;
    setIsCreatingLot(true);
    try {
      await onCreateLot(selectedDeviceIds);
      setSelectedDeviceIds([]);
    } finally {
      setIsCreatingLot(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Collection Lots &amp; Price Discovery
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Consolidate pickup-ready devices into lots and compare non-binding benchmarks strictly
            against binding offers from CPCB-authorised recyclers.
          </p>
        </div>
        <button
          onClick={() => onNavigate('handover')}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          Go to Handover Terminal
        </button>
      </div>

      {/* Lot Builder */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Lot Builder — Pickup Requested Queue ({pickupRequestedDevices.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select devices waiting for aggregation to bundle into a formal Collection Lot
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono tabular-nums text-slate-700">
              Selected: <strong className="text-slate-900">{selectedDeviceIds.length}</strong>{' '}
              devices · <strong className="text-emerald-700">{selectedWeight.toFixed(1)} kg</strong>
            </div>
            <button
              onClick={handleBuildLot}
              disabled={selectedDeviceIds.length === 0 || isCreatingLot}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <PackagePlus className="h-4 w-4" />
              <span>{isCreatingLot ? 'Creating Lot...' : 'Create Collection Lot'}</span>
            </button>
          </div>
        </div>

        {pickupRequestedDevices.length === 0 ? (
          <div className="p-6 rounded-lg bg-slate-50 border border-dashed border-slate-200 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700">
              No devices are currently awaiting lot consolidation.
            </p>
            <p className="text-xs text-slate-500">
              Go to AI Device Intake and click &ldquo;Request Pickup&rdquo; on a registered device
              to queue it here.
            </p>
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
                        {device.tracking_code}
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-800 tabular-nums">
                        {device.estimated_weight_kg.toFixed(1)} kg
                      </span>
                    </div>
                    <div className="text-sm font-medium text-slate-900 truncate mt-0.5">
                      {device.name}
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">
                      {CATEGORY_LABELS[device.category]} · {device.location}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </section>

      {/* Active Lots Selector Strip */}
      <section className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-600 mr-1 flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5" />
          Inspect Lot:
        </span>
        {state.lots.map((lot) => {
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
              {lot.lot_code} · {lot.total_estimated_weight_kg.toFixed(1)} kg ·{' '}
              {lot.status.replaceAll('_', ' ')}
            </button>
          );
        })}
      </section>

      {/* STRICT TWO-COLUMN PRICE DISCOVERY ARCHITECTURE */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* LEFT COLUMN — Indicative Market Benchmarks (Non-Binding) */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide bg-sky-100 text-sky-900 border border-sky-200 rounded">
                <BookOpen className="h-3 w-3" />
                INDICATIVE BENCHMARK
              </span>
              <h2 className="text-base font-bold text-slate-900 mt-1.5">
                Indicative Market Benchmarks (Non-Binding)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Read-only reference rates published for price transparency. Not a payable quote.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {state.benchmarks.map((bm) => (
              <div key={bm.id} className="p-4 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {CATEGORY_LABELS[bm.category]}
                    </h3>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Source: <span className="font-medium text-slate-700">{bm.source}</span> ·
                      Effective: <span className="font-mono">{bm.effective_date}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-mono font-bold text-slate-900 tabular-nums">
                      ₹{bm.min_rate_inr_kg}–₹{bm.max_rate_inr_kg}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {bm.unit} (Median ₹{bm.median_rate_inr_kg})
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-600">{bm.notes}</p>
              </div>
            ))}
          </div>
        </div>

        {/* RIGHT COLUMN — Confirmed Recycler Offers (Binding Quotes) */}
        <div className="bg-white border border-emerald-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 bg-emerald-50/60 border-b border-emerald-200">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide bg-emerald-600 text-white rounded">
                <ShieldCheck className="h-3 w-3" />
                BINDING OFFER · AUTHORISED RECYCLER
              </span>
              {activeLot && (
                <span className="font-mono text-xs font-semibold text-slate-700">
                  {activeLot.lot_code} ({activeLot.total_estimated_weight_kg.toFixed(1)} kg)
                </span>
              )}
            </div>
            <h2 className="text-base font-bold text-slate-900 mt-1.5">
              Confirmed Recycler Offers (Binding Quotes)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Firm commercial quotes accepted only from CPCB/SPCB verified facilities.
            </p>
          </div>

          <div className="p-4 space-y-4">
            {persona.id === 'recycler_unverified' && (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-800">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Unverified Facility Notice:</span> Metro Scrap Co.
                  cannot submit binding offers here. Only CPCB/SPCB authorised recyclers appear in
                  Confirmed Offers.
                </div>
              </div>
            )}

            {!activeLot ? (
              <p className="text-sm text-slate-500">Create a collection lot to receive offers.</p>
            ) : lotOffers.length === 0 ? (
              <div className="p-6 rounded-lg bg-slate-50 border border-dashed border-slate-200 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700">
                  No confirmed offers submitted yet for {activeLot.lot_code}.
                </p>
                <p className="text-xs text-slate-500">
                  Switch to &ldquo;Recycler (Authorised — GreenCycle CPCB)&rdquo; in the top bar
                  and open the Handover Terminal to submit a binding quote.
                </p>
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
                          License: {offer.recycler_license}
                        </p>
                      </div>

                      <div className="text-right">
                        <div className="text-lg font-mono font-bold text-emerald-700 tabular-nums">
                          {formatINR(offer.total_offer_inr)}
                        </div>
                        <div className="text-xs font-mono text-slate-600 tabular-nums">
                          ₹{offer.rate_per_kg_inr}/kg binding rate
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600">{offer.notes}</p>

                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-500">
                        <Clock className="h-3.5 w-3.5" />
                        {isAccepted
                          ? 'Offer Locked & Accepted'
                          : formatCountdown(offer.valid_until, nowMs)}
                      </span>

                      {isAccepted ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-100 rounded-lg">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Binding Offer Accepted
                        </span>
                      ) : offer.status === 'REJECTED' ? (
                        <span className="text-xs font-medium text-slate-400">Superseded</span>
                      ) : (
                        <button
                          onClick={() => onAcceptOffer(offer.id)}
                          disabled={!isAuthorised || activeLot.status !== 'OPEN'}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Accept Binding Offer
                        </button>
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

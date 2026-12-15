import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  FileText,
  KeyRound,
  Lock,
  Scale,
  Send,
  ShieldCheck,
} from 'lucide-react';
import type {
  DemoPersona,
  EwastePlatformState,
  HandoverCertificate,
  NavSectionId,
  RecyclerFacility,
} from '../types/ewaste';
import { CATEGORY_LABELS, formatINR } from '../utils/deviceGraphics';
import { VerificationBadge } from './StatusIndicators';

function formatTimer(expiresAtIso: string | undefined, nowMs: number): string {
  if (!expiresAtIso) return '00:00';
  const diff = Math.max(0, new Date(expiresAtIso).getTime() - nowMs);
  const mins = Math.floor(diff / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function HandoverTerminalView({
  state,
  persona,
  activeRecycler,
  onSubmitOffer,
  onInitiateHandover,
  onConfirmHandover,
  onMarkRecycled,
  onOpenCertificate,
  onNavigate,
}: {
  state: EwastePlatformState;
  persona: DemoPersona;
  activeRecycler: RecyclerFacility | null;
  onSubmitOffer: (
    lotId: string,
    offerData: { rate_per_kg_inr: number; valid_hours: number; notes: string },
    recycler: RecyclerFacility
  ) => Promise<void>;
  onInitiateHandover: (lotId: string) => Promise<void>;
  onConfirmHandover: (
    lotId: string,
    otp: string,
    actualWeightKg: number,
    recycler: RecyclerFacility
  ) => Promise<void>;
  onMarkRecycled: (lotId: string, recycler: RecyclerFacility) => Promise<void>;
  onOpenCertificate: (cert: HandoverCertificate) => void;
  onNavigate: (section: NavSectionId) => void;
}) {
  const [selectedLotId, setSelectedLotId] = useState<string>(
    state.lots.find((l) => l.status === 'HANDOVER_PENDING' || l.status === 'OFFER_ACCEPTED')?.id ??
      state.lots[0]?.id ??
      ''
  );
  const [offerRate, setOfferRate] = useState('192');
  const [offerNotes, setOfferNotes] = useState(
    'Direct MIDC fleet pickup with sealed Li-ion drums & CPCB Form-6 manifest.'
  );
  const [otpInput, setOtpInput] = useState('');
  const [actualWeightInput, setActualWeightInput] = useState('32.4');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const selectedLot =
    state.lots.find((l) => l.id === selectedLotId) ?? state.lots[0] ?? null;

  useEffect(() => {
    if (selectedLot) {
      setActualWeightInput(selectedLot.total_estimated_weight_kg.toFixed(1));
    }
  }, [selectedLot?.id]);

  const lotDevices = useMemo(() => {
    if (!selectedLot) return [];
    return state.devices.filter((d) => selectedLot.device_ids.includes(d.id));
  }, [state.devices, selectedLot]);

  const acceptedOffer = useMemo(() => {
    if (!selectedLot?.accepted_offer_id) return null;
    return state.offers.find((o) => o.id === selectedLot.accepted_offer_id) ?? null;
  }, [state.offers, selectedLot]);

  const openLots = state.lots.filter((l) => l.status === 'OPEN');
  const isUnverifiedRecycler =
    persona.role === 'recycler' &&
    activeRecycler &&
    activeRecycler.verification_status !== 'AUTHORISED';

  const handleOfferSubmit = async (e: React.FormEvent, lotId: string) => {
    e.preventDefault();
    if (!activeRecycler) return;
    setBusyAction(true);
    try {
      await onSubmitOffer(
        lotId,
        {
          rate_per_kg_inr: Number(offerRate),
          valid_hours: 24,
          notes: offerNotes,
        },
        activeRecycler
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLot || !activeRecycler) return;
    setBusyAction(true);
    try {
      await onConfirmHandover(
        selectedLot.id,
        otpInput,
        Number(actualWeightInput),
        activeRecycler
      );
      setOtpInput('');
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Handover &amp; Verification Terminal
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Dual-party OTP custody verification, weighbridge reconciliation, and digital Form-6
            handover certificate issuance.
          </p>
        </div>
        {activeRecycler && (
          <div className="flex items-center gap-2.5 bg-white border border-slate-200 rounded-lg px-3.5 py-2">
            <span className="text-xs font-semibold text-slate-800">{activeRecycler.name}</span>
            <VerificationBadge status={activeRecycler.verification_status} />
          </div>
        )}
      </div>

      {/* UNVERIFIED RECYCLER COMPLIANCE BANNER */}
      {isUnverifiedRecycler && activeRecycler && (
        <div
          className="p-5 rounded-xl bg-red-50 border border-red-300 flex flex-col md:flex-row md:items-center justify-between gap-4"
          role="alert"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-6 w-6 text-red-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-red-900">
                Facility Unverified: Offer submission and formal lot handovers are locked until
                CPCB/SPCB license verification is approved by an Admin
              </h2>
              <p className="text-xs text-red-800 mt-1">
                Active facility: <strong>{activeRecycler.name}</strong> · Status:{' '}
                <span className="font-mono font-semibold">{activeRecycler.verification_status}</span>{' '}
                · License: <span className="font-mono">{activeRecycler.license_number}</span>
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('directory')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-red-900 bg-white border border-red-300 rounded-lg hover:bg-red-100 transition-colors whitespace-nowrap shrink-0"
          >
            View Compliance Directory
          </button>
        </div>
      )}

      {/* Lot Selector Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-600 mr-1">Active Lot:</span>
          {state.lots.map((lot) => (
            <button
              key={lot.id}
              onClick={() => setSelectedLotId(lot.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors whitespace-nowrap ${
                selectedLot?.id === lot.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {lot.lot_code} · {lot.status.replaceAll('_', ' ')}
            </button>
          ))}
        </div>
        {selectedLot && (
          <div className="text-xs font-mono text-slate-600 tabular-nums">
            {lotDevices.length} devices · Est. {selectedLot.total_estimated_weight_kg.toFixed(1)} kg
          </div>
        )}
      </div>

      {/* Main Two-Column Custody Terminal */}
      {selectedLot && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: Collector Handover & OTP Generator */}
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-xs font-semibold text-slate-500">
                  Collector Custody Dispatch
                </span>
                <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                  {selectedLot.lot_code} — {selectedLot.collector_name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{selectedLot.collector_location}</p>
              </div>
              <span className="px-2.5 py-1 text-xs font-mono font-semibold bg-slate-100 border border-slate-200 rounded text-slate-800">
                {selectedLot.status.replaceAll('_', ' ')}
              </span>
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Assigned Authorised Recycler</span>
                <span className="font-semibold text-slate-900">
                  {acceptedOffer ? acceptedOffer.recycler_name : 'Awaiting Accepted Binding Offer'}
                </span>
              </div>
              {acceptedOffer && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Agreed Binding Quote</span>
                  <span className="font-mono font-bold text-emerald-700 tabular-nums">
                    {formatINR(acceptedOffer.total_offer_inr)} (₹{acceptedOffer.rate_per_kg_inr}/kg)
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Devices in Manifest</span>
                <span className="font-mono text-slate-800">
                  {lotDevices.map((d) => d.tracking_code).join(', ')}
                </span>
              </div>
            </div>

            {selectedLot.status === 'OPEN' && (
              <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <p className="font-semibold">Offer Acceptance Required First</p>
                <p>
                  This lot is currently OPEN. Accept a binding offer from an authorised recycler in
                  Price Discovery before generating a handover OTP.
                </p>
                <button
                  onClick={() => onNavigate('lots')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-amber-950 bg-white border border-amber-300 rounded-md hover:bg-amber-100"
                >
                  Open Price Discovery
                </button>
              </div>
            )}

            {(selectedLot.status === 'OFFER_ACCEPTED' ||
              selectedLot.status === 'HANDOVER_PENDING') && (
              <div className="space-y-4">
                {selectedLot.handover_otp ? (
                  <div className="p-5 rounded-xl bg-[#0F172A] text-white space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                        <KeyRound className="h-4 w-4" />
                        Active 4-Digit Custody OTP
                      </span>
                      <span className="font-mono tabular-nums text-amber-300">
                        Expires in {formatTimer(selectedLot.otp_expires_at, nowMs)}
                      </span>
                    </div>
                    <div className="text-center py-2">
                      <span className="font-mono text-4xl font-bold tracking-[0.55em] text-white tabular-nums pl-4">
                        {selectedLot.handover_otp.split('').join(' ')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 text-center">
                      Share this OTP with {acceptedOffer?.recycler_name} at gate weighbridge.
                    </p>
                  </div>
                ) : null}

                <button
                  onClick={() => onInitiateHandover(selectedLot.id)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>
                    {selectedLot.handover_otp ? 'Regenerate Handover OTP' : 'Initiate Handover'}
                  </span>
                </button>
              </div>
            )}

            {(selectedLot.status === 'HANDED_OVER' || selectedLot.status === 'RECYCLED') && (
              <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Custody Handover Completed
                  </span>
                  <span className="font-mono tabular-nums">
                    Actual: {selectedLot.total_actual_weight_kg?.toFixed(1)} kg
                  </span>
                </div>
                {(() => {
                  const cert = state.certificates.find((c) => c.lot_code === selectedLot.lot_code);
                  return cert ? (
                    <button
                      onClick={() => onOpenCertificate(cert)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-100 transition-colors"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Open Handover Certificate ({cert.certificate_id})
                    </button>
                  ) : null;
                })()}
              </div>
            )}
          </section>

          {/* RIGHT: Recycler Weighbridge Confirmation & Binding Quote Submission */}
          <section className="lg:col-span-6 space-y-6">
            {/* Panel A: Weighbridge OTP Verification */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-slate-500">
                    Authorised Recycler Weighbridge
                  </span>
                  <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                    Confirm Custody Handover
                  </h2>
                </div>
                {isUnverifiedRecycler ? (
                  <Lock className="h-5 w-5 text-red-500" />
                ) : (
                  <ShieldCheck className="h-5 w-5 text-emerald-600" />
                )}
              </div>

              <form onSubmit={handleConfirmSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      4-Digit Handover OTP
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      required
                      disabled={Boolean(isUnverifiedRecycler) || selectedLot.status !== 'HANDOVER_PENDING'}
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="e.g. 4829"
                      className="w-full px-3 py-2 text-base font-mono tracking-widest border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Actual Weighed Mass (kg)
                    </label>
                    <div className="relative">
                      <Scale className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        required
                        disabled={Boolean(isUnverifiedRecycler) || selectedLot.status !== 'HANDOVER_PENDING'}
                        value={actualWeightInput}
                        onChange={(e) => setActualWeightInput(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 text-base font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100 disabled:text-slate-400"
                      />
                    </div>
                  </div>
                </div>

                {persona.role !== 'recycler' && (
                  <p className="text-xs text-slate-500">
                    Tip: You are currently viewing as <strong>{persona.shortLabel}</strong>. Switch
                    to <strong>Recycler · Authorised</strong> in the top bar (or submit directly
                    using GreenCycle CPCB) to simulate the weighbridge scan.
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={
                      busyAction ||
                      Boolean(isUnverifiedRecycler) ||
                      !activeRecycler ||
                      selectedLot.status !== 'HANDOVER_PENDING'
                    }
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <span>Verify OTP &amp; Issue Handover Certificate</span>
                  </button>

                  {selectedLot.status === 'HANDED_OVER' && activeRecycler && !isUnverifiedRecycler && (
                    <button
                      type="button"
                      onClick={() => onMarkRecycled(selectedLot.id, activeRecycler)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors"
                    >
                      <Award className="h-4 w-4" />
                      Certify Recovery
                    </button>
                  )}
                </div>
              </form>
            </div>

            {/* Panel B: Submit Confirmed Binding Offer on Open Lots */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <span className="text-xs font-semibold text-slate-500">
                  Authorised Recycler Bidding Desk
                </span>
                <h2 className="text-base font-bold text-slate-900 mt-0.5">
                  Submit Binding Confirmed Offer on Open Lot
                </h2>
              </div>

              {openLots.length === 0 ? (
                <p className="text-xs text-slate-500">
                  All active lots currently have accepted offers. Create a new lot in Collection Lots
                  &amp; Price Discovery to submit a new quote.
                </p>
              ) : (
                openLots.map((lot) => {
                  const previewTotal = Math.round(
                    (Number(offerRate) || 0) * lot.total_estimated_weight_kg
                  );
                  return (
                    <form
                      key={lot.id}
                      onSubmit={(e) => handleOfferSubmit(e, lot.id)}
                      className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-slate-900">{lot.lot_code}</span>
                        <span className="text-slate-600">
                          {CATEGORY_LABELS[lot.primary_category]} ·{' '}
                          <strong className="font-mono">
                            {lot.total_estimated_weight_kg.toFixed(1)} kg
                          </strong>
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Binding Rate (INR/kg)
                          </label>
                          <input
                            type="number"
                            min="1"
                            required
                            disabled={Boolean(isUnverifiedRecycler) || !activeRecycler}
                            value={offerRate}
                            onChange={(e) => setOfferRate(e.target.value)}
                            className="w-full px-3 py-1.5 text-sm font-mono bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Calculated Lot Payout
                          </label>
                          <div className="px-3 py-1.5 text-sm font-mono font-bold text-emerald-700 bg-white border border-slate-200 rounded-lg tabular-nums">
                            {formatINR(previewTotal)}
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Logistics &amp; Manifest Terms
                        </label>
                        <input
                          type="text"
                          disabled={Boolean(isUnverifiedRecycler) || !activeRecycler}
                          value={offerNotes}
                          onChange={(e) => setOfferNotes(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={busyAction || Boolean(isUnverifiedRecycler) || !activeRecycler}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>
                          {isUnverifiedRecycler
                            ? 'Locked — Unverified Facility'
                            : 'Submit Binding Confirmed Offer'}
                        </span>
                      </button>
                    </form>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}

      {/* Certificate Ledger */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h2 className="text-base font-bold text-slate-900">
          Issued Digital E-Waste Handover Certificates ({state.certificates.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {state.certificates.map((cert) => (
            <div
              key={cert.certificate_id}
              className="p-4 rounded-lg border border-slate-200 bg-slate-50 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="font-bold text-slate-900">{cert.certificate_id}</span>
                  <span className="text-emerald-700 font-semibold">{cert.lot_code}</span>
                </div>
                <p className="text-sm font-semibold text-slate-900 mt-1">{cert.recycler_name}</p>
                <p className="text-xs font-mono text-slate-600 tabular-nums mt-1">
                  Est {cert.estimated_weight_kg.toFixed(1)} kg → Actual{' '}
                  {cert.actual_weight_kg.toFixed(1)} kg ({cert.variance_pct >= 0 ? '+' : ''}
                  {cert.variance_pct.toFixed(1)}%)
                </p>
              </div>
              <button
                onClick={() => onOpenCertificate(cert)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <FileText className="h-3.5 w-3.5" />
                View / Print Certificate
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

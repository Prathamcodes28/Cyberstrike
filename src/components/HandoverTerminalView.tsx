import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Download,
  FileText,
  KeyRound,
  Lock,
  Scale,
  Send,
  ShieldCheck,
} from 'lucide-react';
import type {
  ConditionGrade,
  DeductionReason,
  DemoPersona,
  EwastePlatformState,
  HandoverCertificate,
  NavSectionId,
  RecyclerFacility,
} from '../types/ewaste';
import { CATEGORY_SHORT_LABELS, LOT_STATUS_LABELS, formatINR } from '../utils/deviceGraphics';
import { downloadHandoverCertificatePdf } from '../utils/pdfCertificate';
import { VerificationBadge } from './StatusIndicators';
import { BenchmarkRateStrip } from './pricing/BenchmarkRateStrip';
import { DualOfferHandoverPanel } from './pricing/DualOfferHandoverPanel';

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
  onSubmitDualConfirmedOffer,
  onAcceptDualConfirmedOffer,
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
  onSubmitDualConfirmedOffer: (
    lotId: string,
    payload: {
      verified_quantity: number;
      verified_grade: ConditionGrade;
      deduction_reason: DeductionReason | null;
      deduction_proof_url: string | null;
    },
    recycler: RecyclerFacility | null
  ) => Promise<void>;
  onAcceptDualConfirmedOffer: (lotId: string) => Promise<void>;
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
  const [offerNotes, setOfferNotes] = useState('Bulk lot pickup + priced Form-6 invoice');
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

  const isSeller = persona.role === 'seller';
  const isBuyer = persona.role === 'buyer';
  const openLots = state.lots.filter((l) => l.status === 'OPEN');
  const isUnverifiedBuyer =
    isBuyer &&
    activeRecycler &&
    activeRecycler.verification_status !== 'AUTHORISED';

  const custodyStep =
    selectedLot?.status === 'HANDED_OVER' || selectedLot?.status === 'RECYCLED'
      ? 3
      : selectedLot?.status === 'HANDOVER_PENDING'
      ? 2
      : selectedLot?.status === 'OFFER_ACCEPTED'
      ? 1
      : 0;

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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {isSeller
              ? 'My Offers, Pickup Codes & Certificates'
              : isBuyer
              ? 'Weighbridge Handover & Bidding'
              : 'Handover Verification & Invoices'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isSeller
              ? 'Review final offers, share your 4-digit pickup code at collection, and download CPCB certificates'
              : isBuyer
              ? 'Submit quotes on open bulk lots, verify 4-digit pickup codes, and record weighbridge weights'
              : '4-digit pickup verification · Certified weighbridge check · Downloadable Form-6 PDF invoices'}
          </p>
        </div>
        {isBuyer && activeRecycler && (
          <div className="flex items-center gap-2.5 bg-white border border-slate-200 rounded-lg px-3.5 py-2">
            <span className="text-xs font-semibold text-slate-800">{activeRecycler.name}</span>
            <VerificationBadge status={activeRecycler.verification_status} />
          </div>
        )}
      </div>

      {/* UNVERIFIED COMPLIANCE BANNER */}
      {isUnverifiedBuyer && activeRecycler && (
        <div
          className="p-4 rounded-xl bg-red-50 border border-red-300 flex flex-col md:flex-row md:items-center justify-between gap-4"
          role="alert"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-red-900">
                Verification Required: Bidding and custody handovers unlock once your CPCB/SPCB license is approved
              </h2>
              <p className="text-xs font-mono text-red-700 mt-1">
                {activeRecycler.name} · {activeRecycler.verification_status} ·{' '}
                {activeRecycler.license_number}
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('directory')}
            className="px-4 py-2 text-xs font-semibold text-red-900 bg-white border border-red-300 rounded-lg hover:bg-red-100 whitespace-nowrap shrink-0"
          >
            Open Compliance Directory
          </button>
        </div>
      )}

      <BenchmarkRateStrip
        benchmarks={state.priceBenchmarks}
        activeCategory={selectedLot?.primary_category}
      />

      {/* Visual 3-Step Custody Pipeline Bar + Lot Picker */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="grid grid-cols-3 gap-3 text-xs">
          {[
            { num: 1, title: 'Quote Accepted' },
            { num: 2, title: 'Pickup Code Ready' },
            { num: 3, title: 'Weighed & Invoiced' },
          ].map((step) => {
            const done = custodyStep >= step.num;
            return (
              <div
                key={step.num}
                className={`flex items-center gap-2.5 p-2.5 rounded-lg border ${
                  done
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                <span
                  className={`h-6 w-6 rounded-full flex items-center justify-center font-mono font-bold text-xs ${
                    done ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {done ? '✓' : step.num}
                </span>
                <span className="font-semibold">{step.title}</span>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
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
                {lot.lot_code} · {lot.total_units} units · {LOT_STATUS_LABELS[lot.status] ?? lot.status.replaceAll('_', ' ')}
              </button>
            ))}
          </div>
          {selectedLot && (
            <span className="text-xs font-mono text-slate-600 tabular-nums">
              {lotDevices.length} batches ({selectedLot.total_units} units) · Est{' '}
              {selectedLot.total_estimated_weight_kg.toFixed(1)} kg
            </span>
          )}
        </div>
      </div>

      {selectedLot && (
        <DualOfferHandoverPanel
          lot={selectedLot}
          benchmarks={state.priceBenchmarks}
          persona={persona}
          activeRecycler={activeRecycler}
          onSubmitConfirmedOffer={onSubmitDualConfirmedOffer}
          onAcceptConfirmedOffer={onAcceptDualConfirmedOffer}
        />
      )}

      {selectedLot && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: Dispatch & Invoice Summary */}
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {selectedLot.lot_code} · Hub Dispatch &amp; Invoice
                </h2>
                <p className="text-xs text-slate-500">{selectedLot.title}</p>
              </div>
              <span className="px-2.5 py-1 text-xs font-medium bg-slate-100 border border-slate-200 rounded text-slate-800">
                {LOT_STATUS_LABELS[selectedLot.status] ?? selectedLot.status.replaceAll('_', ' ')}
              </span>
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Assigned Authorised Buyer</span>
                <span className="font-semibold text-slate-900">
                  {acceptedOffer ? acceptedOffer.recycler_name : 'Pending Offer'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">
                  {isSeller ? 'Final Settlement Value' : 'Buyer Invoice Total'}
                </span>
                <span className="font-mono font-bold text-emerald-700 tabular-nums">
                  {formatINR(
                    isSeller
                      ? selectedLot.confirmed_price ?? selectedLot.indicative_price ?? 0
                      : acceptedOffer?.total_offer_inr ?? selectedLot.buyer_lot_price
                  )}
                </span>
              </div>
              {!isSeller && (
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Pickup, Sorting &amp; Quality Handling</span>
                  <span className="font-mono tabular-nums">
                    +{formatINR(selectedLot.company_cost_inr)}
                  </span>
                </div>
              )}
            </div>

            {selectedLot.status === 'OPEN' && (
              isSeller ? (
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                  This lot is currently open for verified recycler quotes. Once an authorised buyer is assigned, your 4-digit pickup code will appear here.
                </div>
              ) : (
                <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-3">
                  <span>Accept a binding Buyer offer in Bulk Marketplace first.</span>
                  <button
                    onClick={() => onNavigate('lots')}
                    className="px-3 py-1.5 font-semibold text-amber-950 bg-white border border-amber-300 rounded-md hover:bg-amber-100 shrink-0"
                  >
                    Bulk Marketplace
                  </button>
                </div>
              )
            )}

            {(selectedLot.status === 'OFFER_ACCEPTED' ||
              selectedLot.status === 'HANDOVER_PENDING') && (
              isBuyer ? (
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                  <div className="font-semibold text-slate-900">
                    {selectedLot.status === 'HANDOVER_PENDING'
                      ? 'Pickup Code Issued — Ready for Weighbridge Verification'
                      : 'Awaiting Pickup Code from Operations / Seller'}
                  </div>
                  <p className="text-slate-500">
                    {selectedLot.status === 'HANDOVER_PENDING'
                      ? 'Ask the Seller or Operations Hub for the 4-digit verification code and enter it on the right with the weighed mass.'
                      : 'Once the dispatch team generates the 4-digit verification code, enter it on the right.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {selectedLot.handover_otp && (
                    <div className="p-4 rounded-xl bg-[#0F172A] text-white space-y-2 text-center">
                      <div className="flex items-center justify-between text-xs text-slate-300">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                          <KeyRound className="h-3.5 w-3.5" />
                          Pickup Verification Code (4-Digit OTP)
                        </span>
                        <span className="font-mono tabular-nums text-amber-300">
                          {formatTimer(selectedLot.otp_expires_at, nowMs)}
                        </span>
                      </div>
                      <div className="font-mono text-4xl font-bold tracking-[0.55em] py-1 pl-4">
                        {selectedLot.handover_otp.split('').join(' ')}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Share this code with the authorised recycler driver at pickup.
                      </p>
                    </div>
                  )}

                  <button
                    onClick={() => onInitiateHandover(selectedLot.id)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors"
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>
                      {selectedLot.handover_otp ? 'Generate New Pickup Code' : 'Generate Pickup Code'}
                    </span>
                  </button>
                </div>
              )
            )}

            {(selectedLot.status === 'HANDED_OVER' || selectedLot.status === 'RECYCLED') && (
              <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3 flex-wrap">
                <div className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>
                    Verified · {selectedLot.total_actual_weight_kg?.toFixed(1)} kg ·{' '}
                    {formatINR(selectedLot.buyer_lot_price)}
                  </span>
                </div>
                {(() => {
                  const cert = state.certificates.find((c) => c.lot_code === selectedLot.lot_code);
                  return cert ? (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onOpenCertificate(cert)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-100"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        View Invoice
                      </button>
                      <button
                        onClick={() => downloadHandoverCertificatePdf(cert)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download PDF
                      </button>
                    </div>
                  ) : null;
                })()}
              </div>
            )}
          </section>

          {/* RIGHT: Seller Batch Contents OR Buyer/Admin Weighbridge + Bidding */}
          <section className="lg:col-span-6 space-y-5">
            {isSeller ? (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900">
                    Devices in This Collection Batch ({lotDevices.length})
                  </h2>
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                </div>
                {lotDevices.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No individual devices linked to this batch yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {lotDevices.map((dev) => (
                      <div key={dev.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <div className="font-mono font-semibold text-slate-500">
                            {dev.tracking_code} · {dev.unit_count} unit(s)
                          </div>
                          <div className="font-medium text-slate-900 truncate">{dev.name}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono font-bold text-slate-800 tabular-nums">
                            {(dev.actual_weight_kg ?? dev.estimated_weight_kg).toFixed(1)} kg
                          </div>
                          <div className="text-[11px] text-emerald-700 font-mono">
                            {formatINR(dev.confirmed_price ?? dev.indicative_price ?? 0)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
            <>
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Weighbridge Pickup Verification
                </h2>
                {isUnverifiedBuyer ? (
                  <Lock className="h-4 w-4 text-red-500" />
                ) : (
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                )}
              </div>

              <form onSubmit={handleConfirmSubmit} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="handover-otp-input" className="block text-xs font-medium text-slate-700 mb-1">
                      Pickup Verification Code (4 digits)
                    </label>
                    <input
                      id="handover-otp-input"
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      required
                      disabled={
                        Boolean(isUnverifiedBuyer) || selectedLot.status !== 'HANDOVER_PENDING'
                      }
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="4829"
                      className="w-full px-3 py-2 text-base font-mono tracking-widest border border-slate-200 rounded-lg disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="handover-weight-input" className="block text-xs font-medium text-slate-700 mb-1">
                      Verified Scale Weight (kg)
                    </label>
                    <div className="relative">
                      <Scale className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="handover-weight-input"
                        type="number"
                        step="0.1"
                        min="0.1"
                        required
                        disabled={
                          Boolean(isUnverifiedBuyer) || selectedLot.status !== 'HANDOVER_PENDING'
                        }
                        value={actualWeightInput}
                        onChange={(e) => setActualWeightInput(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 text-base font-mono tabular-nums border border-slate-200 rounded-lg disabled:bg-slate-100"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="submit"
                    disabled={
                      busyAction ||
                      Boolean(isUnverifiedBuyer) ||
                      !activeRecycler ||
                      selectedLot.status !== 'HANDOVER_PENDING'
                    }
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <span>Confirm Handover &amp; Generate PDF Invoice</span>
                  </button>

                  {selectedLot.status === 'HANDED_OVER' && activeRecycler && !isUnverifiedBuyer && (
                    <button
                      type="button"
                      onClick={() => onMarkRecycled(selectedLot.id, activeRecycler)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
                    >
                      <Award className="h-4 w-4" />
                      Certify Recycled
                    </button>
                  )}
                </div>
              </form>
            </div>

            {isBuyer && openLots.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-bold text-slate-900">
                  Submit a Quote for Open Bulk Lots
                </h2>
                {openLots.map((lot) => {
                  const previewTotal = Math.max(
                    Math.round((Number(offerRate) || 0) * lot.total_estimated_weight_kg),
                    Math.round(lot.buyer_lot_price)
                  );
                  return (
                    <form
                      key={lot.id}
                      onSubmit={(e) => handleOfferSubmit(e, lot.id)}
                      className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-slate-900">
                          {lot.lot_code} ({lot.total_units} units)
                        </span>
                        <span className="font-mono text-slate-600">
                          {CATEGORY_SHORT_LABELS[lot.primary_category]} ·{' '}
                          {lot.total_estimated_weight_kg.toFixed(1)} kg
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label htmlFor={`quote-rate-${lot.id}`} className="sr-only">
                            Quote rate per kg in INR
                          </label>
                          <input
                            id={`quote-rate-${lot.id}`}
                            type="number"
                            min="1"
                            required
                            disabled={Boolean(isUnverifiedBuyer) || !activeRecycler}
                            value={offerRate}
                            onChange={(e) => setOfferRate(e.target.value)}
                            placeholder="₹ per kg"
                            className="w-full px-3 py-1.5 text-sm font-mono bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
                          />
                        </div>
                        <div className="px-3 py-1.5 text-sm font-mono font-bold text-emerald-700 bg-white border border-slate-200 rounded-lg tabular-nums">
                          {formatINR(previewTotal)}
                        </div>
                      </div>

                      <label htmlFor={`quote-notes-${lot.id}`} className="sr-only">
                        Quote terms and pickup notes
                      </label>
                      <input
                        id={`quote-notes-${lot.id}`}
                        type="text"
                        disabled={Boolean(isUnverifiedBuyer) || !activeRecycler}
                        value={offerNotes}
                        onChange={(e) => setOfferNotes(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
                      />

                      <button
                        type="submit"
                        disabled={busyAction || Boolean(isUnverifiedBuyer) || !activeRecycler}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>
                          {isUnverifiedBuyer ? 'Verification Required to Bid' : 'Submit Binding Offer'}
                        </span>
                      </button>
                    </form>
                  );
                })}
              </div>
            )}
            </>
            )}
          </section>
        </div>
      )}

      {/* Certificate & Priced Invoice Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900">
          Digital Handover Certificates &amp; Priced Invoices ({state.certificates.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {state.certificates.map((cert) => (
            <div
              key={cert.certificate_id}
              className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="font-mono text-xs font-bold text-slate-900 truncate">
                  {cert.certificate_id}
                </div>
                <div className="text-xs text-slate-600 truncate">{cert.recycler_name}</div>
                <div className="text-[11px] font-mono text-emerald-700 tabular-nums">
                  {cert.actual_weight_kg.toFixed(1)} kg ·{' '}
                  {cert.buyer_invoice_inr ? formatINR(cert.buyer_invoice_inr) : 'Invoiced'}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => onOpenCertificate(cert)}
                  className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
                >
                  View
                </button>
                <button
                  onClick={() => downloadHandoverCertificatePdf(cert)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  PDF
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

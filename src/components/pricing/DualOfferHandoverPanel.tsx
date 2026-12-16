import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  Scale,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type {
  CollectionLot,
  ConditionGrade,
  DeductionReason,
  DemoPersona,
  PriceBenchmark,
  RecyclerFacility,
} from '../../types/ewaste';
import {
  calculateIndicativePrice,
  DEDUCTION_REASON_LABELS,
  GRADE_LABELS,
} from '../../services/pricingModule';
import { DUAL_OFFER_STATUS_LABELS, formatINR } from '../../utils/deviceGraphics';

function isSafeImageSrc(url: string | null | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/')
  );
}

export function DualOfferHandoverPanel({
  lot,
  benchmarks,
  persona,
  activeRecycler,
  onSubmitConfirmedOffer,
  onAcceptConfirmedOffer,
}: {
  lot: CollectionLot;
  benchmarks: PriceBenchmark[];
  persona: DemoPersona;
  activeRecycler: RecyclerFacility | null;
  onSubmitConfirmedOffer: (
    lotId: string,
    payload: {
      verified_quantity: number;
      verified_grade: ConditionGrade;
      deduction_reason: DeductionReason | null;
      deduction_proof_url: string | null;
    },
    recycler: RecyclerFacility | null
  ) => Promise<void>;
  onAcceptConfirmedOffer: (lotId: string) => Promise<void>;
}) {
  const [verifiedQty, setVerifiedQty] = useState<string>(
    (lot.verified_quantity ?? lot.total_estimated_weight_kg).toFixed(1)
  );
  const [verifiedGrade, setVerifiedGrade] = useState<ConditionGrade>(
    lot.verified_grade ?? lot.condition_grade ?? 'GRADE_A'
  );
  const [deductionReason, setDeductionReason] = useState<DeductionReason>(
    lot.deduction_reason && lot.deduction_reason !== 'NONE'
      ? lot.deduction_reason
      : 'WEIGHT_DISCREPANCY'
  );
  const [deductionProofUrl, setDeductionProofUrl] = useState<string>(
    lot.deduction_proof_url ?? ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    setVerifiedQty((lot.verified_quantity ?? lot.total_estimated_weight_kg).toFixed(1));
    setVerifiedGrade(lot.verified_grade ?? lot.condition_grade ?? 'GRADE_A');
    setDeductionReason(
      lot.deduction_reason && lot.deduction_reason !== 'NONE'
        ? lot.deduction_reason
        : 'WEIGHT_DISCREPANCY'
    );
    setDeductionProofUrl(lot.deduction_proof_url ?? '');
  }, [
    lot.id,
    lot.total_estimated_weight_kg,
    lot.verified_quantity,
    lot.verified_grade,
    lot.condition_grade,
    lot.deduction_reason,
    lot.deduction_proof_url,
  ]);

  const indicativePrice = useMemo(() => {
    if (lot.indicative_price !== undefined) return lot.indicative_price;
    return calculateIndicativePrice(benchmarks, {
      category: lot.primary_category,
      quantity: lot.total_estimated_weight_kg,
      condition_grade: lot.condition_grade ?? 'GRADE_A',
    }).indicative_price;
  }, [lot, benchmarks]);

  const previewCalc = useMemo(() => {
    const qty = parseFloat(verifiedQty);
    return calculateIndicativePrice(benchmarks, {
      category: lot.primary_category,
      quantity: Number.isFinite(qty) && qty > 0 ? qty : 0,
      condition_grade: verifiedGrade,
    });
  }, [benchmarks, lot.primary_category, verifiedQty, verifiedGrade]);

  const previewConfirmedPrice = previewCalc.indicative_price;
  const requiresDeductionProof = previewConfirmedPrice < indicativePrice;
  const isBuyer = persona.role === 'buyer';
  const isRecyclerAuthorised = Boolean(activeRecycler && activeRecycler.is_authorised === true);
  const canSubmitOffer = isBuyer && isRecyclerAuthorised;
  const canAcceptOffer = persona.role === 'seller' || persona.role === 'admin';

  const handleProofUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDeductionProofUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRecyclerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const qty = parseFloat(verifiedQty);
      await onSubmitConfirmedOffer(
        lot.id,
        {
          verified_quantity: qty,
          verified_grade: verifiedGrade,
          deduction_reason: requiresDeductionProof ? deductionReason : 'NONE',
          deduction_proof_url: requiresDeductionProof ? deductionProofUrl : null,
        },
        activeRecycler
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCollectorAccept = async () => {
    setAccepting(true);
    try {
      await onAcceptConfirmedOffer(lot.id);
    } finally {
      setAccepting(false);
    }
  };

  const confirmedDelta =
    lot.confirmed_price !== null && lot.confirmed_price !== undefined
      ? lot.confirmed_price - indicativePrice
      : null;

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Inspection &amp; Final Price Settlement · {lot.lot_code} ({lot.total_units} units)
          </h2>
          <p className="text-xs text-slate-500">
            Final offer reflects verified weighbridge weight &amp; physical condition while preserving your original estimate
          </p>
        </div>
        <span
          className={`px-2.5 py-1 text-xs font-medium rounded border w-fit ${
            lot.offer_status === 'CONFIRMED_ACCEPTED'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : lot.offer_status === 'CONFIRMED_PENDING_APPROVAL'
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : 'bg-slate-100 text-slate-700 border-slate-200'
          }`}
        >
          {DUAL_OFFER_STATUS_LABELS[lot.offer_status ?? 'INDICATIVE_ONLY']}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* BUYER / INSPECTION VIEW (Only visible to Buyer or Operations) */}
        {persona.role !== 'seller' && (
        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Recycler Inspection · Post-Inspection Confirmed Offer
            </h3>
            {isRecyclerAuthorised ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                Authorised
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700">
                <Lock className="h-3.5 w-3.5" />
                Unverified Blocked
              </span>
            )}
          </div>

          {!isRecyclerAuthorised && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
              <span>
                Only CPCB/SPCB-authorised recyclers may submit a confirmed offer.
              </span>
            </div>
          )}

          <form onSubmit={handleRecyclerSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Verified Scale Weight ({previewCalc.benchmark.unit === 'per_unit' ? 'units' : 'kg'})
                </label>
                <div className="relative">
                  <Scale className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    required
                    disabled={!isRecyclerAuthorised}
                    value={verifiedQty}
                    onChange={(e) => setVerifiedQty(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Verified Condition Grade
                </label>
                <select
                  disabled={!isRecyclerAuthorised}
                  value={verifiedGrade}
                  onChange={(e) => setVerifiedGrade(e.target.value as ConditionGrade)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg disabled:bg-slate-100"
                >
                  {(Object.keys(GRADE_LABELS) as ConditionGrade[]).map((g) => (
                    <option key={g} value={g}>
                      {GRADE_LABELS[g]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-lg bg-white border border-slate-200 p-3 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                <div>Confirmed Payout Preview (+ {formatINR(lot.company_cost_inr)} Buyer Ops)</div>
                <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                  {formatINR(previewCalc.benchmark.rate_per_unit)} × {verifiedQty || '0'} ×{' '}
                  {previewCalc.multiplier}x
                </div>
              </div>
              <div
                className={`text-lg font-mono font-bold tabular-nums ${
                  requiresDeductionProof ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {formatINR(previewConfirmedPrice)}
              </div>
            </div>

            {requiresDeductionProof && (
              <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>
                    Offer is below Indicative Estimate ({formatINR(indicativePrice)}). Deduction
                    reason &amp; photo proof required.
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-amber-900 mb-1">
                    Deduction Reason *
                  </label>
                  <select
                    required
                    disabled={!isRecyclerAuthorised}
                    value={deductionReason}
                    onChange={(e) => setDeductionReason(e.target.value as DeductionReason)}
                    className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg disabled:bg-slate-100"
                  >
                    <option value="WEIGHT_DISCREPANCY">
                      {DEDUCTION_REASON_LABELS.WEIGHT_DISCREPANCY}
                    </option>
                    <option value="MISSING_COMPONENTS">
                      {DEDUCTION_REASON_LABELS.MISSING_COMPONENTS}
                    </option>
                    <option value="HAZARDOUS_DAMAGE">
                      {DEDUCTION_REASON_LABELS.HAZARDOUS_DAMAGE}
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-amber-900 mb-1">
                    Deduction Proof Photo URL or Upload *
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      disabled={!isRecyclerAuthorised}
                      value={deductionProofUrl}
                      onChange={(e) => setDeductionProofUrl(e.target.value)}
                      placeholder="https://... or upload photo"
                      className="flex-1 px-3 py-1.5 text-xs bg-white border border-amber-300 rounded-lg disabled:bg-slate-100"
                    />
                    <label
                      className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-amber-300 bg-white text-amber-900 ${
                        isRecyclerAuthorised
                          ? 'cursor-pointer hover:bg-amber-100'
                          : 'opacity-50 pointer-events-none'
                      }`}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={!isRecyclerAuthorised}
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleProofUpload(file);
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !isRecyclerAuthorised}
              className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              {!isRecyclerAuthorised
                ? 'Verification Required to Submit Offer'
                : submitting
                ? 'Submitting Confirmed Offer...'
                : canSubmitOffer
                ? 'Submit Confirmed Post-Inspection Offer'
                : 'Submit Confirmed Offer'}
            </button>
          </form>
        </div>
        )}

        {/* ADMIN / SELLER COMPARISON VIEW */}
        <div
          className={`${
            persona.role === 'seller' ? 'lg:col-span-12' : 'lg:col-span-6'
          } rounded-xl border border-slate-200 bg-white p-4 space-y-4`}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              {persona.role === 'seller'
                ? 'Your Estimate vs. Recycler Final Offer'
                : 'Price Comparison · Original Estimate vs. Confirmed Offer'}
            </h3>
            <span className="text-xs font-medium text-slate-500">
              {GRADE_LABELS[lot.condition_grade ?? 'GRADE_A']}
            </span>
          </div>

          <div
            className={`grid grid-cols-1 ${
              persona.role === 'seller' ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
            } gap-3`}
          >
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500">
                {persona.role === 'seller' ? 'Your Initial Estimate' : 'Seller Indicative'}
              </span>
              <div className="text-lg font-mono font-bold text-slate-900 tabular-nums">
                {formatINR(indicativePrice)}
              </div>
              <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                Est {lot.total_estimated_weight_kg.toFixed(1)} kg
              </div>
            </div>

            <div
              className={`rounded-lg border p-3 space-y-1 ${
                lot.confirmed_price !== null && lot.confirmed_price !== undefined
                  ? lot.offer_status === 'CONFIRMED_ACCEPTED'
                    ? 'border-emerald-300 bg-emerald-50/50'
                    : 'border-amber-300 bg-amber-50/40'
                  : 'border-dashed border-slate-300 bg-slate-50/40'
              }`}
            >
              <span className="text-[11px] font-semibold text-slate-500">
                {persona.role === 'seller' ? 'Final Verified Offer' : 'Confirmed Price'}
              </span>
              <div className="text-lg font-mono font-bold text-emerald-700 tabular-nums">
                {lot.confirmed_price !== null && lot.confirmed_price !== undefined
                  ? formatINR(lot.confirmed_price)
                  : 'Pending Inspection'}
              </div>
              <div className="text-[10px] font-mono text-slate-600 tabular-nums">
                {lot.verified_quantity !== null && lot.verified_quantity !== undefined
                  ? `Verified ${lot.verified_quantity.toFixed(1)} kg`
                  : 'Awaiting weighbridge check'}
              </div>
            </div>

            {persona.role !== 'seller' && (
              <div className="rounded-lg border border-slate-200 bg-slate-900 text-white p-3 space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">
                  Buyer Invoice Total
                </span>
                <div className="text-lg font-mono font-bold text-emerald-400 tabular-nums">
                  {formatINR(lot.buyer_lot_price)}
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  +{formatINR(lot.company_cost_inr)} Handling &amp; QC
                </div>
              </div>
            )}
          </div>

          {lot.confirmed_price !== null &&
            lot.confirmed_price !== undefined &&
            confirmedDelta !== null &&
            confirmedDelta < 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-amber-900">
                    Price Adjustment Reason:{' '}
                    {DEDUCTION_REASON_LABELS[lot.deduction_reason ?? 'WEIGHT_DISCREPANCY']}
                  </span>
                  <span className="font-mono font-bold text-amber-800 tabular-nums">
                    {formatINR(confirmedDelta)}
                  </span>
                </div>
                {isSafeImageSrc(lot.deduction_proof_url) && (
                  <div className="flex items-center gap-3 pt-1">
                    <img
                      src={lot.deduction_proof_url}
                      alt="Inspection deduction proof"
                      className="h-14 w-20 object-cover rounded border border-amber-200 bg-white"
                    />
                    <span className="text-[11px] text-amber-900">
                      Photo proof provided by the verifying recycler.
                    </span>
                  </div>
                )}
              </div>
            )}

          {lot.offer_status === 'CONFIRMED_ACCEPTED' ? (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs font-semibold text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Final Offer Approved · Original estimate preserved for reference</span>
            </div>
          ) : canAcceptOffer ? (
            lot.confirmed_price !== null &&
            lot.confirmed_price !== undefined &&
            lot.offer_status === 'CONFIRMED_PENDING_APPROVAL' ? (
              <button
                type="button"
                disabled={accepting}
                onClick={handleCollectorAccept}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {accepting ? 'Approving...' : 'Approve Final Offer'}
                </span>
              </button>
            ) : (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                Waiting for an authorised recycler to complete inspection and submit a final offer.
              </div>
            )
          ) : (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
              {lot.offer_status === 'CONFIRMED_PENDING_APPROVAL'
                ? 'Confirmed offer submitted — awaiting seller/operations approval.'
                : 'Submit your verified scale weight and grade on the left to post a final offer.'}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

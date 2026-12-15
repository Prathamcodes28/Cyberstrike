import { useEffect } from 'react';
import {
  CheckCircle2,
  Download,
  MapPin,
  Printer,
  Scale,
  ShieldCheck,
  UserCheck,
  X,
  AlertCircle,
} from 'lucide-react';
import type {
  DeviceRecord,
  HandoverCertificate,
  LifecycleEvent,
} from '../types/ewaste';
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  formatINR,
  formatTimestamp,
} from '../utils/deviceGraphics';
import { downloadHandoverCertificatePdf } from '../utils/pdfCertificate';
import { DeviceLifecycleStepper, DeviceStatusBadge } from './StatusIndicators';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'warning' | 'error' | 'info';
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none no-print"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const tone =
          toast.variant === 'success'
            ? 'border-emerald-200 bg-white text-slate-900'
            : toast.variant === 'error'
            ? 'border-red-200 bg-white text-slate-900'
            : toast.variant === 'warning'
            ? 'border-amber-200 bg-white text-slate-900'
            : 'border-slate-200 bg-white text-slate-900';

        const icon =
          toast.variant === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : toast.variant === 'error' ? (
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
          ) : toast.variant === 'warning' ? (
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          ) : (
            <ShieldCheck className="h-4 w-4 text-slate-600 shrink-0 mt-0.5" />
          );

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-lg border shadow-lg ${tone}`}
          >
            {icon}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-900">{toast.title}</p>
              {toast.description && (
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{toast.description}</p>
              )}
            </div>
            <button
              onClick={() => onDismiss(toast.id)}
              className="text-slate-400 hover:text-slate-700 p-1 rounded transition-colors"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function AuditTrailDrawer({
  device,
  events,
  onClose,
}: {
  device: DeviceRecord | null;
  events: LifecycleEvent[];
  onClose: () => void;
}) {
  useEffect(() => {
    if (!device) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [device, onClose]);

  if (!device) return null;

  const deviceEvents = [...events]
    .filter((e) => e.device_id === device.id)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  const roleLabels: Record<string, string> = {
    seller: 'Seller',
    admin: 'Operations',
    buyer: 'Recycler',
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs no-print">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="custody-history-title"
        className="relative w-full max-w-xl bg-white h-full border-l border-slate-200 shadow-2xl flex flex-col"
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-800">{device.tracking_code}</span>
              <span aria-hidden="true">·</span>
              <span>{CATEGORY_LABELS[device.category]}</span>
            </div>
            <h2 id="custody-history-title" className="text-lg font-bold text-slate-900 mt-1">
              {device.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            aria-label="Close custody history"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <DeviceStatusBadge status={device.status} />
              <div className="text-xs text-slate-600 font-mono tabular-nums">
                {device.unit_count} unit(s) · Est {device.estimated_weight_kg.toFixed(1)} kg
                {device.actual_weight_kg !== undefined &&
                  ` · Actual ${device.actual_weight_kg.toFixed(1)} kg`}
              </div>
            </div>
            <DeviceLifecycleStepper status={device.status} />
            {device.specifications && (
              <div className="text-xs text-slate-700 bg-white border border-slate-200 rounded p-2.5">
                <span className="font-semibold text-slate-900">Specifications: </span>
                {device.specifications}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-4">
              Custody &amp; Recycling Timeline ({deviceEvents.length})
            </h3>
            {deviceEvents.length === 0 ? (
              <p className="text-sm text-slate-500">No tracking updates recorded yet.</p>
            ) : (
              <ol className="relative border-l border-slate-200 ml-3 space-y-5">
                {deviceEvents.map((evt, index) => (
                  <li key={evt.id} className="pl-6 relative">
                    <span
                      className={`absolute -left-[9px] top-1 h-4 w-4 rounded-full border-2 border-white flex items-center justify-center ${
                        index === deviceEvents.length - 1 ? 'bg-emerald-600' : 'bg-slate-400'
                      }`}
                    />
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-slate-900">
                        {STATUS_LABELS[evt.status] ?? evt.status.replaceAll('_', ' ')}
                      </span>
                      <span className="text-xs font-mono text-slate-500 tabular-nums">
                        {formatTimestamp(evt.timestamp)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 mt-1">{evt.notes}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="h-3.5 w-3.5" />
                        {evt.actor_name} ({roleLabels[evt.actor_role] ?? evt.actor_role})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {evt.location}
                      </span>
                      {evt.weight_kg !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Scale className="h-3.5 w-3.5" />
                            {evt.weight_kg.toFixed(1)} kg
                          </span>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

export function HandoverCertificateModal({
  certificate,
  onClose,
}: {
  certificate: HandoverCertificate | null;
  onClose: () => void;
}) {
  if (!certificate) return null;

  const handleDownload = () => {
    downloadHandoverCertificatePdf(certificate);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="certificate-modal-title"
        className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-2xl w-full overflow-hidden max-h-[92vh] flex flex-col"
      >
        <div className="bg-[#0F172A] text-white px-6 py-5 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-xs font-medium text-emerald-300">
                CPCB Form-6 Handover Certificate &amp; Invoice
              </p>
              <h2 id="certificate-modal-title" className="text-lg font-bold tracking-tight">
                Official Recycling &amp; Payout Invoice
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-lg transition-colors no-print"
            aria-label="Close invoice"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-b border-slate-200 pb-4">
            <div>
              <span className="text-xs text-slate-500">Certificate / Invoice ID</span>
              <p className="font-mono font-semibold text-slate-900 mt-0.5">
                {certificate.certificate_id}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Lot &amp; Issue Date</span>
              <p className="font-mono font-semibold text-slate-900 mt-0.5">
                {certificate.lot_code} · {formatTimestamp(certificate.issued_at)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Collection Hub</span>
              <p className="font-semibold text-slate-900 mt-0.5">{certificate.collector_name}</p>
              <p className="text-xs text-slate-500">{certificate.collector_location}</p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Verified Recycling Partner</span>
              <p className="font-semibold text-slate-900 mt-0.5">{certificate.recycler_name}</p>
              <p className="text-xs font-mono text-emerald-700">
                {certificate.recycler_license} ({certificate.issuing_authority})
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 bg-slate-50 border border-slate-200 rounded-lg p-4">
            <div>
              <span className="text-xs text-slate-500">Estimated Weight</span>
              <p className="text-lg font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                {certificate.estimated_weight_kg.toFixed(1)} kg
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Verified Scale Weight</span>
              <p className="text-lg font-mono font-bold text-emerald-700 tabular-nums mt-0.5">
                {certificate.actual_weight_kg.toFixed(1)} kg
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Weight Difference</span>
              <p
                className={`text-lg font-mono font-bold tabular-nums mt-0.5 ${
                  Math.abs(certificate.variance_pct) > 10 ? 'text-amber-600' : 'text-slate-900'
                }`}
              >
                {certificate.variance_kg >= 0 ? '+' : ''}
                {certificate.variance_kg.toFixed(1)} kg ({certificate.variance_pct >= 0 ? '+' : ''}
                {certificate.variance_pct.toFixed(1)}%)
              </p>
            </div>
          </div>

          {/* Dispatch Invoice Price Breakdown */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
            <div className="font-bold text-slate-900 text-sm mb-2">
              Invoice Price Summary
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Initial Estimated Value</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {certificate.indicative_price_inr !== undefined
                  ? formatINR(certificate.indicative_price_inr)
                  : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Final Inspected Value</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {certificate.confirmed_price_inr !== null &&
                certificate.confirmed_price_inr !== undefined
                  ? formatINR(certificate.confirmed_price_inr)
                  : 'Pending'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Pickup, Sorting &amp; Quality Handling</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {certificate.company_cost_inr !== undefined
                  ? formatINR(certificate.company_cost_inr)
                  : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200 font-bold text-emerald-800">
              <span>Total Recycler Invoice</span>
              <span className="font-mono text-base tabular-nums">
                {certificate.buyer_invoice_inr !== null &&
                certificate.buyer_invoice_inr !== undefined
                  ? formatINR(certificate.buyer_invoice_inr)
                  : certificate.confirmed_price_inr !== null &&
                    certificate.confirmed_price_inr !== undefined
                  ? formatINR(certificate.confirmed_price_inr)
                  : '—'}
              </span>
            </div>
          </div>

          <div>
            <span className="text-xs text-slate-500">
              Included Device IDs ({certificate.devices_count}
              {certificate.total_units ? ` · ${certificate.total_units} units` : ''})
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              {certificate.tracking_codes.map((code) => (
                <span
                  key={code}
                  className="font-mono text-xs font-medium px-2.5 py-1 bg-slate-100 border border-slate-200 rounded text-slate-800"
                >
                  {code}
                </span>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200 no-print">
            <span className="text-xs text-emerald-700 font-medium inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" />
              Pickup code verified &amp; official invoice issued
            </span>
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <Printer className="h-4 w-4" />
                Print Certificate
              </button>
              <button
                onClick={handleDownload}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                Download PDF
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

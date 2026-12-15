import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Lock,
  MapPin,
  Printer,
  Scale,
  ShieldCheck,
  UserCheck,
  X,
  AlertCircle,
} from 'lucide-react';
import type {
  AppRole,
  DeviceRecord,
  HandoverCertificate,
  LifecycleEvent,
} from '../types/ewaste';
import { CATEGORY_LABELS, formatTimestamp } from '../utils/deviceGraphics';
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

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs no-print">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <aside
        className="relative w-full max-w-xl bg-white h-full border-l border-slate-200 shadow-2xl flex flex-col"
        aria-label="Device Audit Trail"
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-800">{device.tracking_code}</span>
              <span aria-hidden="true">·</span>
              <span>{CATEGORY_LABELS[device.category]}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-1">{device.name}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            aria-label="Close audit trail"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <DeviceStatusBadge status={device.status} />
              <div className="text-xs text-slate-600 font-mono tabular-nums">
                Est: {device.estimated_weight_kg.toFixed(1)} kg
                {device.actual_weight_kg !== undefined &&
                  ` · Actual: ${device.actual_weight_kg.toFixed(1)} kg`}
              </div>
            </div>
            <DeviceLifecycleStepper status={device.status} />
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-4">
              Immutable Custody &amp; Lifecycle Events ({deviceEvents.length})
            </h3>
            {deviceEvents.length === 0 ? (
              <p className="text-sm text-slate-500">No lifecycle events recorded yet.</p>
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
                        {evt.status.replaceAll('_', ' ')}
                      </span>
                      <span className="text-xs font-mono text-slate-500 tabular-nums">
                        {formatTimestamp(evt.timestamp)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 mt-1">{evt.notes}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="h-3.5 w-3.5" />
                        {evt.actor_name} ({evt.actor_role})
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
    const content = [
      'ECOTRACE DIGITAL E-WASTE HANDOVER CERTIFICATE (CPCB FORM-6 MANIFEST)',
      '======================================================================',
      `Certificate ID     : ${certificate.certificate_id}`,
      `Collection Lot     : ${certificate.lot_code}`,
      `Issued Timestamp   : ${formatTimestamp(certificate.issued_at)}`,
      `OTP Custody Check  : ${certificate.otp_verified ? 'VERIFIED (4-Digit OTP)' : 'PENDING'}`,
      '',
      `Collector Facility : ${certificate.collector_name} (${certificate.collector_location})`,
      `Authorised Recycler: ${certificate.recycler_name}`,
      `Authorization No.  : ${certificate.recycler_license} (${certificate.issuing_authority})`,
      '',
      `Estimated Mass     : ${certificate.estimated_weight_kg.toFixed(1)} kg`,
      `Actual Weighed Mass: ${certificate.actual_weight_kg.toFixed(1)} kg`,
      `Weight Variance    : ${certificate.variance_kg >= 0 ? '+' : ''}${certificate.variance_kg.toFixed(1)} kg (${certificate.variance_pct >= 0 ? '+' : ''}${certificate.variance_pct.toFixed(1)}%)`,
      '',
      `Devices Included (${certificate.devices_count}): ${certificate.tracking_codes.join(', ')}`,
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${certificate.certificate_id}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-2xl w-full overflow-hidden">
        <div className="bg-[#0F172A] text-white px-6 py-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-xs font-mono text-emerald-300">
                CPCB FORM-6 CUSTODY MANIFEST · VERIFIED
              </p>
              <h2 className="text-lg font-bold tracking-tight">
                Digital E-Waste Handover Certificate
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-lg transition-colors no-print"
            aria-label="Close certificate"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-b border-slate-200 pb-4">
            <div>
              <span className="text-xs text-slate-500">Certificate ID</span>
              <p className="font-mono font-semibold text-slate-900 mt-0.5">
                {certificate.certificate_id}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Collection Lot &amp; Issued At</span>
              <p className="font-mono font-semibold text-slate-900 mt-0.5">
                {certificate.lot_code} · {formatTimestamp(certificate.issued_at)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Transferring Collector</span>
              <p className="font-semibold text-slate-900 mt-0.5">{certificate.collector_name}</p>
              <p className="text-xs text-slate-500">{certificate.collector_location}</p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Receiving Authorised Recycler</span>
              <p className="font-semibold text-slate-900 mt-0.5">{certificate.recycler_name}</p>
              <p className="text-xs font-mono text-emerald-700">
                {certificate.recycler_license} ({certificate.issuing_authority})
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 bg-slate-50 border border-slate-200 rounded-lg p-4">
            <div>
              <span className="text-xs text-slate-500">Estimated Mass</span>
              <p className="text-lg font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                {certificate.estimated_weight_kg.toFixed(1)} kg
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Actual Weighed Mass</span>
              <p className="text-lg font-mono font-bold text-emerald-700 tabular-nums mt-0.5">
                {certificate.actual_weight_kg.toFixed(1)} kg
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Weight Variance</span>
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

          <div>
            <span className="text-xs text-slate-500">
              Verified Device Passports ({certificate.devices_count})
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
              OTP custody transfer verified &amp; logged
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
                Download Record
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AuthModal({
  isOpen,
  onClose,
  onSignIn,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSignIn: (payload: { name: string; email: string; role: AppRole; organization: string }) => void;
}) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('Pratham Tayade');
  const [email, setEmail] = useState('ops@ecotrace.in');
  const [organization, setOrganization] = useState('Mumbai Tech Circular Hub');
  const [role, setRole] = useState<AppRole>('collector');
  const [password, setPassword] = useState('••••••••••');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSignIn({
      name: name.trim() || 'EcoTrace User',
      email: email.trim() || 'user@ecotrace.in',
      role,
      organization: organization.trim() || 'EcoTrace Partner',
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs no-print">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-md w-full overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-emerald-600" />
            <h2 className="text-base font-bold text-slate-900">
              {mode === 'login' ? 'Sign In to EcoTrace' : 'Create EcoTrace Account'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
            aria-label="Close authentication modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="flex p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode('signup')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                mode === 'signup' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Register Role
            </button>
          </div>

          {mode === 'signup' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Organization / Facility
                </label>
                <input
                  type="text"
                  required
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Work Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Supabase Auth Role
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as AppRole)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="generator">Generator (Household / IT Enterprise)</option>
              <option value="collector">Collector (Aggregator Hub)</option>
              <option value="recycler">Recycler (CPCB/SPCB Facility)</option>
              <option value="admin">Admin (CPCB/SPCB Verifier)</option>
            </select>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            Connected to EcoTrace Auth layer (`USE_MOCK_DATA` active for live demo; switchable to
            Supabase Auth via `VITE_SUPABASE_URL`).
          </p>

          <button
            type="submit"
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors"
          >
            {mode === 'login' ? 'Sign In & Activate Role' : 'Create Account & Continue'}
          </button>
        </form>
      </div>
    </div>
  );
}

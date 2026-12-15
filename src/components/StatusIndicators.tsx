import React from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  FileCheck2,
  Package,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import type { DeviceStatus, VerificationStatus } from '../types/ewaste';
import { STATUS_LABELS, STATUS_STEPS } from '../utils/deviceGraphics';

export function DeviceStatusBadge({ status }: { status: DeviceStatus }) {
  const styles: Record<DeviceStatus, { classes: string; icon: React.ReactNode }> = {
    REGISTERED: {
      classes: 'bg-slate-100 text-slate-700 border-slate-200',
      icon: <FileCheck2 className="h-3.5 w-3.5 text-slate-500" />,
    },
    PICKUP_REQUESTED: {
      classes: 'bg-amber-50 text-amber-800 border-amber-200',
      icon: <Clock className="h-3.5 w-3.5 text-amber-600" />,
    },
    IN_COLLECTION_LOT: {
      classes: 'bg-sky-50 text-sky-800 border-sky-200',
      icon: <Package className="h-3.5 w-3.5 text-sky-600" />,
    },
    PICKED_UP: {
      classes: 'bg-indigo-50 text-indigo-800 border-indigo-200',
      icon: <Truck className="h-3.5 w-3.5 text-indigo-600" />,
    },
    HANDED_OVER_TO_RECYCLER: {
      classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />,
    },
    RECYCLED_CERTIFIED: {
      classes: 'bg-emerald-600 text-white border-emerald-700',
      icon: <Award className="h-3.5 w-3.5 text-emerald-100" />,
    },
  };

  const current = styles[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${current.classes}`}
    >
      {current.icon}
      <span>{STATUS_LABELS[status]}</span>
    </span>
  );
}

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  if (status === 'AUTHORISED') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap shrink-0">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
        <span>Verified Recycler</span>
      </span>
    );
  }
  if (status === 'PENDING_REVIEW') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap shrink-0">
        <Clock className="h-3.5 w-3.5 text-amber-600" />
        <span>Verification Pending</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md bg-red-50 text-red-700 border border-red-200 whitespace-nowrap shrink-0">
      <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
      <span>Unverified</span>
    </span>
  );
}

export function DeviceLifecycleStepper({ status }: { status: DeviceStatus }) {
  const activeIdx = STATUS_STEPS.indexOf(status);

  return (
    <div className="w-full" aria-label={`Device lifecycle stage ${activeIdx + 1} of ${STATUS_STEPS.length}`}>
      <div className="flex items-center justify-between gap-1">
        {STATUS_STEPS.map((step, idx) => {
          const isCompleted = idx < activeIdx;
          const isCurrent = idx === activeIdx;
          return (
            <React.Fragment key={step}>
              <div className="flex flex-col items-center min-w-0">
                <div
                  className={`h-6 w-6 rounded-full flex items-center justify-center text-[11px] font-mono font-semibold border transition-colors ${
                    isCompleted
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : isCurrent
                      ? 'bg-emerald-50 border-emerald-600 text-emerald-700 ring-2 ring-emerald-500/20'
                      : 'bg-slate-50 border-slate-200 text-slate-400'
                  }`}
                  title={STATUS_LABELS[step]}
                >
                  {isCompleted ? '✓' : idx + 1}
                </div>
              </div>
              {idx < STATUS_STEPS.length - 1 && (
                <div
                  className={`h-0.5 flex-1 rounded-full transition-colors ${
                    idx < activeIdx ? 'bg-emerald-500' : 'bg-slate-200'
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
        <span className="font-medium text-slate-700">{STATUS_LABELS[status]}</span>
        <span className="font-mono tabular-nums">
          Step {activeIdx + 1}/{STATUS_STEPS.length}
        </span>
      </div>
    </div>
  );
}

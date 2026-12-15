import { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  MapPin,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';
import type {
  DemoPersona,
  RecyclerFacility,
  VerificationStatus,
} from '../types/ewaste';
import { CATEGORY_SHORT_LABELS } from '../utils/deviceGraphics';
import { VerificationBadge } from './StatusIndicators';

export function DirectoryAdminView({
  recyclers,
  persona,
  onUpdateVerification,
}: {
  recyclers: RecyclerFacility[];
  persona: DemoPersona;
  onUpdateVerification: (recyclerId: string, status: VerificationStatus) => Promise<void>;
}) {
  const [authorisedOnly, setAuthorisedOnly] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const isAdmin = persona.role === 'admin';
  const maxCapacity = Math.max(...recyclers.map((r) => r.capacity_tpa), 5000);

  const filteredRecyclers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recyclers.filter((rec) => {
      const matchesAuth = !authorisedOnly || rec.verification_status === 'AUTHORISED';
      const matchesQuery =
        !q ||
        rec.name.toLowerCase().includes(q) ||
        rec.city.toLowerCase().includes(q) ||
        rec.license_number.toLowerCase().includes(q);
      return matchesAuth && matchesQuery;
    });
  }, [recyclers, authorisedOnly, searchQuery]);

  const handleAction = async (recyclerId: string, status: VerificationStatus) => {
    setBusyId(recyclerId);
    try {
      await onUpdateVerification(recyclerId, status);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Verified Recyclers &amp; Compliance Directory
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            CPCB &amp; SPCB licensed recycling facilities eligible to bid on bulk lots and receive custody
          </p>
        </div>

        {isAdmin ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Compliance Approval Active
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50/60 border border-emerald-200 rounded-lg">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Verified CPCB Registry
          </span>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            role="switch"
            aria-checked={authorisedOnly}
            onClick={() => setAuthorisedOnly((prev) => !prev)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
              authorisedOnly
                ? 'bg-emerald-600 text-white border-emerald-700'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Verified Only: {authorisedOnly ? 'On' : 'Off'}</span>
          </button>

          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {filteredRecyclers.length} / {recyclers.length} facilities
          </span>
        </div>

        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search facility, city, or license..."
            aria-label="Search recycling facilities"
            className="pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 w-full md:w-64"
          />
        </div>
      </div>

      {/* Facility Grid */}
      {filteredRecyclers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-800">No matching facilities</p>
          <button
            onClick={() => {
              setAuthorisedOnly(false);
              setSearchQuery('');
            }}
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            Show all facilities
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredRecyclers.map((rec) => {
            const isAuthorised = rec.verification_status === 'AUTHORISED';
            const isUnverified = rec.verification_status === 'UNVERIFIED';
            const capPct = Math.round((rec.capacity_tpa / maxCapacity) * 100);

            return (
              <article
                key={rec.id}
                className={`bg-white rounded-xl border p-5 flex flex-col justify-between gap-4 ${
                  isUnverified ? 'border-red-200' : 'border-slate-200'
                }`}
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex items-start gap-3">
                      <div
                        className={`h-10 w-10 rounded-lg flex items-center justify-center shrink-0 ${
                          isAuthorised
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : isUnverified
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        <Building2 className="h-5 w-5" />
                      </div>
                      <div>
                        <h2 className="text-base font-bold text-slate-900">{rec.name}</h2>
                        <div className="flex items-center gap-1 text-xs text-slate-500">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {rec.city}, {rec.state}
                          </span>
                        </div>
                      </div>
                    </div>

                    <VerificationBadge status={rec.verification_status} />
                  </div>

                  {isUnverified && (
                    <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
                      <ShieldAlert className="h-4 w-4 text-red-600 shrink-0" />
                      <span>Pending license verification — bidding &amp; handovers paused.</span>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                    <div>
                      <span className="text-[11px] text-slate-500">License</span>
                      <p className="font-mono font-semibold text-slate-900 truncate mt-0.5">
                        {rec.license_number}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500">Authority</span>
                      <p className="font-mono font-semibold text-slate-900 mt-0.5">
                        {rec.issuing_authority}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500">Valid Until</span>
                      <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                        {rec.license_valid_until}
                      </p>
                    </div>
                  </div>

                  {/* Capacity Visual Meter */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">Annual Processing Capacity</span>
                      <span className="font-mono font-semibold text-slate-800 tabular-nums">
                        {rec.capacity_tpa.toLocaleString('en-IN')} TPA
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isAuthorised ? 'bg-emerald-600' : isUnverified ? 'bg-red-400' : 'bg-amber-500'
                        }`}
                        style={{ width: `${capPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {rec.supported_categories.map((cat) => (
                      <span
                        key={cat}
                        className="px-2 py-0.5 text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200 rounded"
                      >
                        {CATEGORY_SHORT_LABELS[cat]}
                      </span>
                    ))}
                  </div>
                </div>

                {isAdmin && (
                  <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2">
                    {rec.verification_status !== 'AUTHORISED' && (
                      <button
                        onClick={() => handleAction(rec.id, 'AUTHORISED')}
                        disabled={busyId === rec.id}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve Authorization
                      </button>
                    )}
                    {rec.verification_status !== 'PENDING_REVIEW' && (
                      <button
                        onClick={() => handleAction(rec.id, 'PENDING_REVIEW')}
                        disabled={busyId === rec.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 disabled:opacity-50"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        Pending
                      </button>
                    )}
                    {rec.verification_status !== 'UNVERIFIED' && (
                      <button
                        onClick={() => handleAction(rec.id, 'UNVERIFIED')}
                        disabled={busyId === rec.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 disabled:opacity-50"
                      >
                        <ShieldOff className="h-3.5 w-3.5" />
                        Revoke
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

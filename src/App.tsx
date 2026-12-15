import React, { useCallback, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Building2,
  Camera,
  LayoutDashboard,
  LogIn,
  Menu,
  Package,
  Recycle,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  acceptConfirmedOffer,
  acceptDualOfferForLot,
  analyzeDevicePhoto,
  confirmHandover,
  createCollectionLot,
  createInitialPlatformState,
  DEMO_PERSONAS,
  initiateHandover,
  markLotRecycled,
  registerDevice,
  requestPickup,
  submitConfirmedOffer,
  submitDualOfferForLot,
  updateRecyclerVerification,
} from './services/ewasteApi';
import type { UnifiedAuthUser } from './services/supabaseClient';
import type {
  AppRole,
  ConditionGrade,
  DeductionReason,
  DemoPersona,
  DeviceCategory,
  DeviceRecord,
  EwastePlatformState,
  HandoverCertificate,
  NavSectionId,
  RecyclerFacility,
  VerificationStatus,
} from './types/ewaste';
import { AuthPortal } from './components/AuthPortal';
import { DashboardView } from './components/DashboardView';
import { IntakeView } from './components/IntakeView';
import { LotsPriceDiscoveryView } from './components/LotsPriceDiscoveryView';
import { HandoverTerminalView } from './components/HandoverTerminalView';
import { DirectoryAdminView } from './components/DirectoryAdminView';
import {
  AuditTrailDrawer,
  HandoverCertificateModal,
  ToastContainer,
  type ToastMessage,
} from './components/ModalsAndDrawers';

interface NavItem {
  id: NavSectionId;
  label: string;
  stage: string;
  icon: React.ComponentType<{ className?: string }>;
  relevantRoles: AppRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Impact Dashboard',
    stage: 'Overview & 3D',
    icon: LayoutDashboard,
    relevantRoles: ['seller', 'admin', 'buyer'],
  },
  {
    id: 'intake',
    label: 'Seller Intake & AI',
    stage: '1. Seller · Specs',
    icon: Camera,
    relevantRoles: ['seller'],
  },
  {
    id: 'lots',
    label: 'Lots & Buyer Market',
    stage: '2. Admin · 3. Buyer',
    icon: Package,
    relevantRoles: ['admin', 'buyer'],
  },
  {
    id: 'handover',
    label: 'Handover & Invoices',
    stage: 'OTP · Priced PDF',
    icon: ArrowRightLeft,
    relevantRoles: ['admin', 'buyer', 'seller'],
  },
  {
    id: 'directory',
    label: 'Buyer Compliance',
    stage: 'Admin Audit',
    icon: Building2,
    relevantRoles: ['admin', 'buyer', 'seller'],
  },
];

export default function App() {
  const [platformState, setPlatformState] = useState<EwastePlatformState>(() =>
    createInitialPlatformState()
  );
  const [activePersona, setActivePersona] = useState<DemoPersona>(DEMO_PERSONAS[0]);
  const [activeSection, setActiveSection] = useState<NavSectionId>('dashboard');
  const [authPortalOpen, setAuthPortalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [auditDeviceId, setAuditDeviceId] = useState<string | null>(null);
  const [activeCertificate, setActiveCertificate] = useState<HandoverCertificate | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (title: string, description?: string, variant: ToastMessage['variant'] = 'success') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const activeRecycler: RecyclerFacility | null = useMemo(() => {
    if (activePersona.recyclerId) {
      return (
        platformState.recyclers.find((r) => r.id === activePersona.recyclerId) ?? null
      );
    }
    if (activePersona.role === 'buyer') {
      return platformState.recyclers[0] ?? null;
    }
    return platformState.recyclers.find((r) => r.verification_status === 'AUTHORISED') ?? null;
  }, [activePersona, platformState.recyclers]);

  const auditDevice = useMemo(
    () => platformState.devices.find((d) => d.id === auditDeviceId) ?? null,
    [platformState.devices, auditDeviceId]
  );

  const handleSelectPersona = (persona: DemoPersona) => {
    setActivePersona(persona);
    setActiveSection(persona.recommendedSection);
    pushToast(
      `Switched to ${persona.shortLabel}`,
      `${persona.actorName} · ${persona.organization}`,
      persona.id === 'buyer_unverified' ? 'warning' : 'info'
    );
  };

  const handleUnifiedAuthenticated = (user: UnifiedAuthUser, message: string) => {
    const matchedBuyer =
      user.role === 'buyer' ? platformState.recyclers[0] : undefined;
    const nextPersona: DemoPersona = {
      id:
        user.role === 'seller'
          ? 'seller'
          : user.role === 'admin'
          ? 'admin'
          : 'buyer_authorised',
      role: user.role,
      label: `${user.name} (${user.role})`,
      shortLabel: user.role.charAt(0).toUpperCase() + user.role.slice(1),
      actorName: user.name,
      organization: user.organization,
      city: user.city,
      recyclerId: matchedBuyer?.id,
      recommendedSection:
        user.role === 'seller' ? 'intake' : user.role === 'admin' ? 'lots' : 'lots',
    };
    setActivePersona(nextPersona);
    setActiveSection(nextPersona.recommendedSection);
    setAuthPortalOpen(false);
    pushToast('Authenticated', message, 'success');
  };

  const handleRegisterDevice = async (input: {
    name: string;
    brand_model: string;
    category: DeviceCategory;
    unit_count: number;
    estimated_weight_kg: number;
    specifications: string;
    hazard_flags: string[];
    photo_url: string;
    location: string;
    ai_confidence?: number;
    recyclability_score?: number;
    gemini_summary?: string;
    condition_grade?: ConditionGrade;
    indicative_price?: number;
    company_cost_inr?: number;
  }) => {
    try {
      const { nextState, device } = await registerDevice(platformState, input, {
        name: activePersona.actorName,
        role: activePersona.role,
      });
      setPlatformState(nextState);
      pushToast(
        `Registered ${device.tracking_code}`,
        `${device.unit_count} unit(s) · Est ₹${(device.indicative_price ?? 0).toFixed(0)} locked.`
      );
    } catch (err) {
      pushToast('Registration failed', (err as Error).message, 'error');
    }
  };

  const handleRequestPickup = async (deviceId: string) => {
    try {
      const nextState = await requestPickup(platformState, deviceId, {
        name: activePersona.actorName,
        role: activePersona.role,
      });
      setPlatformState(nextState);
      pushToast(
        'Pickup Scheduled (2–3 Day SLA)',
        'Item queued for Admin hub drop (2–3 days) & 20+ unit lot aggregation.'
      );
    } catch (err) {
      pushToast('Pickup request failed', (err as Error).message, 'error');
    }
  };

  const handleCreateLot = async (deviceIds: string[], customTitle?: string) => {
    try {
      const { nextState, lot } = await createCollectionLot(
        platformState,
        deviceIds,
        {
          name: activePersona.actorName,
          organization: activePersona.organization,
          city: activePersona.city,
        },
        customTitle
      );
      setPlatformState(nextState);
      pushToast(
        `Published ${lot.lot_code} (${lot.total_units} Units)`,
        `Buyer Lot Price ₹${lot.buyer_lot_price.toFixed(0)} live in Buyer Marketplace.`
      );
    } catch (err) {
      pushToast('Lot Minimum Enforcement', (err as Error).message, 'error');
    }
  };

  const handleSubmitOffer = async (
    lotId: string,
    offerData: { rate_per_kg_inr: number; valid_hours: number; notes: string },
    recycler: RecyclerFacility
  ) => {
    try {
      const { nextState, offer } = await submitConfirmedOffer(
        platformState,
        lotId,
        offerData,
        recycler
      );
      setPlatformState(nextState);
      pushToast(
        `Binding Buyer Offer Submitted`,
        `Quote ₹${offer.total_offer_inr.toLocaleString('en-IN')} posted for ${offer.lot_code}.`
      );
    } catch (err) {
      pushToast('Offer Blocked', (err as Error).message, 'error');
    }
  };

  const handleAcceptOffer = async (offerId: string) => {
    try {
      const nextState = await acceptConfirmedOffer(platformState, offerId, {
        name: activePersona.actorName,
        city: activePersona.city,
      });
      setPlatformState(nextState);
      pushToast(
        'Binding Offer Accepted',
        'Lot locked for OTP Handover & Priced PDF Invoice issuance.'
      );
    } catch (err) {
      pushToast('Offer acceptance failed', (err as Error).message, 'error');
    }
  };

  const handleInitiateHandover = async (lotId: string) => {
    try {
      const { nextState, otp } = await initiateHandover(platformState, lotId);
      setPlatformState(nextState);
      pushToast(
        `Handover OTP Generated: ${otp}`,
        'Valid for 10 minutes at buyer weighbridge.',
        'info'
      );
    } catch (err) {
      pushToast('Cannot initiate handover', (err as Error).message, 'error');
    }
  };

  const handleConfirmHandover = async (
    lotId: string,
    otp: string,
    actualWeightKg: number,
    recycler: RecyclerFacility
  ) => {
    try {
      const { nextState, certificate } = await confirmHandover(
        platformState,
        lotId,
        otp,
        actualWeightKg,
        recycler,
        activePersona.actorName
      );
      setPlatformState(nextState);
      setActiveCertificate(certificate);
      pushToast(
        'Custody Handover Verified',
        `Issued priced invoice ${certificate.certificate_id} for ${certificate.lot_code}.`
      );
    } catch (err) {
      pushToast('Handover verification failed', (err as Error).message, 'error');
    }
  };

  const handleMarkRecycled = async (lotId: string, recycler: RecyclerFacility) => {
    try {
      const nextState = await markLotRecycled(
        platformState,
        lotId,
        recycler,
        activePersona.actorName
      );
      setPlatformState(nextState);
      pushToast(
        'Material Recovery Certified',
        'All devices in lot updated to RECYCLED_CERTIFIED.'
      );
    } catch (err) {
      pushToast('Certification failed', (err as Error).message, 'error');
    }
  };

  const handleSubmitDualOffer = async (
    lotId: string,
    payload: {
      verified_quantity: number;
      verified_grade: ConditionGrade;
      deduction_reason: DeductionReason | null;
      deduction_proof_url: string | null;
    },
    recycler: RecyclerFacility | null
  ) => {
    try {
      const { nextState, lot } = await submitDualOfferForLot(
        platformState,
        lotId,
        payload,
        recycler
      );
      setPlatformState(nextState);
      pushToast(
        'Confirmed Post-Inspection Offer Posted',
        `${lot.lot_code}: ₹${(lot.confirmed_price ?? 0).toFixed(0)} awaiting approval.`
      );
    } catch (err) {
      pushToast('Confirmed Offer Blocked', (err as Error).message, 'error');
    }
  };

  const handleAcceptDualOffer = async (lotId: string) => {
    try {
      const { nextState, lot } = await acceptDualOfferForLot(platformState, lotId);
      setPlatformState(nextState);
      pushToast(
        'Confirmed Offer Accepted',
        `${lot.lot_code} settled at ₹${(lot.confirmed_price ?? 0).toFixed(0)} (locked indicative ₹${(lot.indicative_price ?? 0).toFixed(0)} preserved).`
      );
    } catch (err) {
      pushToast('Accept offer failed', (err as Error).message, 'error');
    }
  };

  const handleUpdateVerification = async (
    recyclerId: string,
    status: VerificationStatus
  ) => {
    try {
      const nextState = await updateRecyclerVerification(
        platformState,
        recyclerId,
        status,
        activePersona.actorName
      );
      setPlatformState(nextState);
      pushToast(
        'Compliance Status Updated',
        `Buyer set to ${status} across marketplace and handover terminals.`,
        status === 'AUTHORISED' ? 'success' : 'warning'
      );
    } catch (err) {
      pushToast('Update failed', (err as Error).message, 'error');
    }
  };

  const handleResetDemo = () => {
    setPlatformState(createInitialPlatformState());
    pushToast('Demo State Reset', 'All Seller items, 20+ unit lots, and invoices restored.', 'info');
  };

  if (authPortalOpen) {
    return (
      <>
        <AuthPortal
          onAuthenticated={handleUnifiedAuthenticated}
          onClose={() => setAuthPortalOpen(false)}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden no-print"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Deep Slate Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 shrink-0 bg-[#0F172A] text-slate-100 flex flex-col justify-between transition-transform duration-200 no-print ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-lg bg-emerald-600 flex items-center justify-center shrink-0">
                <Recycle className="h-5 w-5 text-white" />
              </div>
              <div>
                <span className="text-lg font-bold tracking-tight text-white block leading-none">
                  EcoTrace
                </span>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Seller · Admin · Buyer RBAC
                </span>
              </div>
            </div>
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 text-slate-400 hover:text-white"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="space-y-1.5" aria-label="Primary Workspace Sections">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              const isRecommended = item.id === activePersona.recommendedSection;

              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-left transition-colors ${
                    isActive
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-white' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{item.label}</div>
                      <div
                        className={`text-[11px] truncate ${
                          isActive ? 'text-emerald-100' : 'text-slate-400'
                        }`}
                      >
                        {item.stage}
                      </div>
                    </div>
                  </div>
                  {isRecommended && !isActive && (
                    <span className="text-[10px] font-medium text-emerald-400 shrink-0">
                      Focus
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-5 border-t border-slate-800 space-y-3">
          <div className="rounded-lg bg-slate-800/70 p-3 text-xs space-y-1">
            <div className="text-slate-400">Active Role · {activePersona.role.toUpperCase()}</div>
            <div className="font-semibold text-white truncate">{activePersona.actorName}</div>
            <div className="text-slate-300 truncate">{activePersona.organization}</div>
          </div>

          <button
            onClick={handleResetDemo}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 bg-slate-800/60 hover:bg-slate-800 rounded-lg border border-slate-700 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Demo Seed Data</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Persistent Top Utility Bar */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 lg:px-8 py-3 no-print">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() => setMobileMenuOpen(true)}
                  className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
                  aria-label="Open navigation menu"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>RBAC Role Switcher</span>
                </div>
              </div>

              <button
                onClick={() => setAuthPortalOpen(true)}
                className="xl:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" />
                Login / Register
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 xl:pb-0">
              {DEMO_PERSONAS.map((persona) => {
                const active = activePersona.id === persona.id;
                const isUnverified = persona.id === 'buyer_unverified';
                return (
                  <button
                    key={persona.id}
                    onClick={() => handleSelectPersona(persona)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? isUnverified
                          ? 'bg-red-600 text-white border-red-700'
                          : 'bg-slate-900 text-white border-slate-900'
                        : isUnverified
                        ? 'bg-red-50/70 text-red-700 border-red-200 hover:bg-red-100'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {persona.label}
                  </button>
                );
              })}

              <button
                onClick={() => setAuthPortalOpen(true)}
                className="hidden xl:inline-flex items-center gap-1.5 px-3.5 py-1.5 ml-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Login / Register</span>
              </button>
            </div>
          </div>
        </header>

        {/* Active Section Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {activeSection === 'dashboard' && (
            <DashboardView
              state={platformState}
              onOpenAudit={(device: DeviceRecord) => setAuditDeviceId(device.id)}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'intake' && (
            <IntakeView
              devices={platformState.devices}
              priceBenchmarks={platformState.priceBenchmarks}
              persona={activePersona}
              onAnalyzePhoto={analyzeDevicePhoto}
              onRegisterDevice={handleRegisterDevice}
              onRequestPickup={handleRequestPickup}
              onOpenAudit={(device: DeviceRecord) => setAuditDeviceId(device.id)}
            />
          )}

          {activeSection === 'lots' && (
            <LotsPriceDiscoveryView
              state={platformState}
              persona={activePersona}
              onCreateLot={handleCreateLot}
              onAcceptOffer={handleAcceptOffer}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'handover' && (
            <HandoverTerminalView
              state={platformState}
              persona={activePersona}
              activeRecycler={activeRecycler}
              onSubmitOffer={handleSubmitOffer}
              onSubmitDualConfirmedOffer={handleSubmitDualOffer}
              onAcceptDualConfirmedOffer={handleAcceptDualOffer}
              onInitiateHandover={handleInitiateHandover}
              onConfirmHandover={handleConfirmHandover}
              onMarkRecycled={handleMarkRecycled}
              onOpenCertificate={setActiveCertificate}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'directory' && (
            <DirectoryAdminView
              recyclers={platformState.recyclers}
              persona={activePersona}
              onUpdateVerification={handleUpdateVerification}
            />
          )}
        </main>
      </div>

      {/* Overlays */}
      <AuditTrailDrawer
        device={auditDevice}
        events={platformState.lifecycleEvents}
        onClose={() => setAuditDeviceId(null)}
      />

      <HandoverCertificateModal
        certificate={activeCertificate}
        onClose={() => setActiveCertificate(null)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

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
  updateRecyclerVerification,
} from './services/ewasteApi';
import type {
  AppRole,
  DemoPersona,
  DeviceCategory,
  DeviceRecord,
  EwastePlatformState,
  HandoverCertificate,
  NavSectionId,
  RecyclerFacility,
  VerificationStatus,
} from './types/ewaste';
import { DashboardView } from './components/DashboardView';
import { IntakeView } from './components/IntakeView';
import { LotsPriceDiscoveryView } from './components/LotsPriceDiscoveryView';
import { HandoverTerminalView } from './components/HandoverTerminalView';
import { DirectoryAdminView } from './components/DirectoryAdminView';
import {
  AuditTrailDrawer,
  AuthModal,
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
    stage: 'Overview',
    icon: LayoutDashboard,
    relevantRoles: ['generator', 'collector', 'recycler', 'admin'],
  },
  {
    id: 'intake',
    label: 'AI Device Intake',
    stage: 'Model 1 · Intake',
    icon: Camera,
    relevantRoles: ['generator'],
  },
  {
    id: 'lots',
    label: 'Lots & Price Discovery',
    stage: 'Model 2 · Market',
    icon: Package,
    relevantRoles: ['collector'],
  },
  {
    id: 'handover',
    label: 'Handover Terminal',
    stage: 'Model 3 · Custody',
    icon: ArrowRightLeft,
    relevantRoles: ['collector', 'recycler'],
  },
  {
    id: 'directory',
    label: 'Recycler Directory',
    stage: 'CPCB Audit',
    icon: Building2,
    relevantRoles: ['admin', 'collector', 'generator', 'recycler'],
  },
];

export default function App() {
  const [platformState, setPlatformState] = useState<EwastePlatformState>(() =>
    createInitialPlatformState()
  );
  const [activePersona, setActivePersona] = useState<DemoPersona>(DEMO_PERSONAS[0]);
  const [activeSection, setActiveSection] = useState<NavSectionId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [auditDeviceId, setAuditDeviceId] = useState<string | null>(null);
  const [activeCertificate, setActiveCertificate] = useState<HandoverCertificate | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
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
    if (activePersona.role === 'recycler') {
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
      persona.id === 'recycler_unverified' ? 'warning' : 'info'
    );
  };

  const handleAuthSignIn = (payload: {
    name: string;
    email: string;
    role: AppRole;
    organization: string;
  }) => {
    const matchedRecycler =
      payload.role === 'recycler' ? platformState.recyclers[0] : undefined;
    const customPersona: DemoPersona = {
      id:
        payload.role === 'generator'
          ? 'generator'
          : payload.role === 'collector'
          ? 'collector'
          : payload.role === 'admin'
          ? 'admin'
          : 'recycler_authorised',
      role: payload.role,
      label: `${payload.name} (${payload.role})`,
      shortLabel: payload.role.charAt(0).toUpperCase() + payload.role.slice(1),
      actorName: payload.name,
      organization: payload.organization,
      city: 'Mumbai, MH',
      recyclerId: matchedRecycler?.id,
      recommendedSection:
        payload.role === 'generator'
          ? 'intake'
          : payload.role === 'collector'
          ? 'lots'
          : payload.role === 'recycler'
          ? 'handover'
          : 'directory',
    };
    setActivePersona(customPersona);
    setActiveSection(customPersona.recommendedSection);
    pushToast('Signed in via EcoTrace Auth', `${payload.email} (${payload.role})`, 'success');
  };

  const handleRegisterDevice = async (input: {
    name: string;
    brand_model: string;
    category: DeviceCategory;
    estimated_weight_kg: number;
    hazard_flags: string[];
    photo_url: string;
    location: string;
    ai_confidence?: number;
  }) => {
    try {
      const { nextState, device } = await registerDevice(platformState, input, {
        name: activePersona.actorName,
        role: activePersona.role,
      });
      setPlatformState(nextState);
      pushToast(
        `Registered ${device.tracking_code}`,
        `${device.name} (${device.estimated_weight_kg.toFixed(1)} kg) added to passport ledger.`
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
      pushToast('Pickup Requested', 'Device is now queued in Collector Lot Builder.');
    } catch (err) {
      pushToast('Pickup request failed', (err as Error).message, 'error');
    }
  };

  const handleCreateLot = async (deviceIds: string[]) => {
    try {
      const { nextState, lot } = await createCollectionLot(platformState, deviceIds, {
        name: activePersona.actorName,
        organization: activePersona.organization,
        city: activePersona.city,
      });
      setPlatformState(nextState);
      pushToast(
        `Created ${lot.lot_code}`,
        `${lot.device_ids.length} devices consolidated (${lot.total_estimated_weight_kg.toFixed(1)} kg).`
      );
    } catch (err) {
      pushToast('Could not create lot', (err as Error).message, 'error');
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
        `Confirmed Offer Submitted`,
        `Binding ₹${offer.rate_per_kg_inr}/kg quote posted for ${offer.lot_code}.`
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
        'Devices marked Picked Up. Ready for OTP Handover Terminal.'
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
        'Valid for 10 minutes at recycler weighbridge.',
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
        `Issued ${certificate.certificate_id} for ${certificate.lot_code}.`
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
        `Compliance Status Updated`,
        `Facility set to ${status} across directory and bidding terminals.`,
        status === 'AUTHORISED' ? 'success' : 'warning'
      );
    } catch (err) {
      pushToast('Update failed', (err as Error).message, 'error');
    }
  };

  const handleResetDemo = () => {
    setPlatformState(createInitialPlatformState());
    pushToast('Demo State Reset', 'All devices, lots, offers, and licenses restored.', 'info');
  };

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
                  E-Waste Command Center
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
                      Role Focus
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-5 border-t border-slate-800 space-y-3">
          <div className="rounded-lg bg-slate-800/70 p-3 text-xs space-y-1">
            <div className="text-slate-400">Active Identity</div>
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
        {/* Persistent Top "Hackathon Pitch Mode" Bar */}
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
                  <span>Demo Role Switcher</span>
                </div>
              </div>

              <button
                onClick={() => setAuthModalOpen(true)}
                className="xl:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign In
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 xl:pb-0">
              {DEMO_PERSONAS.map((persona) => {
                const active = activePersona.id === persona.id;
                const isUnverified = persona.id === 'recycler_unverified';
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
                onClick={() => setAuthModalOpen(true)}
                className="hidden xl:inline-flex items-center gap-1.5 px-3.5 py-1.5 ml-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Auth / Sign In</span>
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

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSignIn={handleAuthSignIn}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

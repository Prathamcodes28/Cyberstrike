import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Building2,
  Camera,
  LayoutDashboard,
  LogIn,
  LogOut,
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
import {
  getCurrentAuthenticatedUser,
  hydratePlatformStateFromSupabase,
  isSupabaseConfigured,
  signOutUnified,
  subscribeSupabaseAuthChanges,
  type UnifiedAuthUser,
} from './services/supabaseClient';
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
    label: 'Impact Overview',
    stage: 'Sustainability & Tracking',
    icon: LayoutDashboard,
    relevantRoles: ['seller', 'admin', 'buyer'],
  },
  {
    id: 'intake',
    label: 'Sell E-Waste',
    stage: 'Valuation & Pickup',
    icon: Camera,
    relevantRoles: ['seller'],
  },
  {
    id: 'lots',
    label: 'Bulk Marketplace',
    stage: 'Verified 20+ Unit Lots',
    icon: Package,
    relevantRoles: ['admin', 'buyer'],
  },
  {
    id: 'handover',
    label: 'Pickups & Invoices',
    stage: 'Offers, Codes & Certificates',
    icon: ArrowRightLeft,
    relevantRoles: ['admin', 'buyer', 'seller'],
  },
  {
    id: 'directory',
    label: 'Verified Recyclers',
    stage: 'CPCB License Directory',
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
  const [signedInUser, setSignedInUser] = useState<UnifiedAuthUser | null>(null);
  const isSignedIn = Boolean(signedInUser);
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
    if (signedInUser?.role === 'buyer') {
      const licenseMatch = signedInUser.license_number
        ? platformState.recyclers.find(
            (r) =>
              r.license_number.toLowerCase() ===
              signedInUser.license_number!.toLowerCase()
          )
        : undefined;
      if (licenseMatch) {
        return {
          ...licenseMatch,
          is_authorised: signedInUser.is_authorised,
          verification_status: signedInUser.is_authorised ? 'AUTHORISED' : 'PENDING_REVIEW',
        };
      }
      return {
        id: signedInUser.id,
        name: signedInUser.organization || signedInUser.name,
        city: signedInUser.city || 'Mumbai',
        state: 'Maharashtra',
        address: signedInUser.city || 'Mumbai, MH',
        verification_status: signedInUser.is_authorised ? 'AUTHORISED' : 'PENDING_REVIEW',
        is_authorised: signedInUser.is_authorised,
        license_number: signedInUser.license_number || 'PENDING-VERIFICATION',
        issuing_authority: 'CPCB',
        license_valid_until: signedInUser.is_authorised ? '2028-12-31' : 'Pending',
        supported_categories: ['IT_TELECOM', 'SMALL_EQUIPMENT', 'CONSUMER_APPLIANCES'],
        capacity_tpa: 1500,
        contact_email: signedInUser.email,
      };
    }
    if (activePersona.role === 'seller') {
      return null;
    }
    if (activePersona.recyclerId) {
      return (
        platformState.recyclers.find((r) => r.id === activePersona.recyclerId) ?? null
      );
    }
    if (activePersona.role === 'buyer') {
      return platformState.recyclers[0] ?? null;
    }
    return platformState.recyclers.find((r) => r.verification_status === 'AUTHORISED') ?? null;
  }, [signedInUser, activePersona, platformState.recyclers]);

  const buildPersonaForUser = useCallback((user: UnifiedAuthUser): DemoPersona => {
    const roleLabel =
      user.role === 'buyer'
        ? user.is_authorised
          ? 'Verified Buyer'
          : 'Pending Buyer'
        : user.role === 'admin'
        ? 'Operations'
        : 'Seller';
    return {
      id:
        user.role === 'seller'
          ? 'seller'
          : user.role === 'admin'
          ? 'admin'
          : user.is_authorised
          ? 'buyer_authorised'
          : 'buyer_unverified',
      role: user.role,
      label: `${user.name} (${roleLabel})`,
      shortLabel: roleLabel,
      actorName: user.name,
      organization: user.organization,
      city: user.city,
      recyclerId: user.role === 'buyer' ? user.id : undefined,
      recommendedSection: user.role === 'seller' ? 'intake' : 'lots',
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const authError =
        searchParams.get('error_description') || hashParams.get('error_description');
      if (authError) {
        pushToast('Authentication Notice', authError.replace(/\+/g, ' '), 'error');
        window.history.replaceState({}, '', window.location.pathname);
      }
    }

    (async () => {
      const user = await getCurrentAuthenticatedUser();
      if (cancelled) return;
      if (user) {
        const nextPersona = buildPersonaForUser(user);
        setSignedInUser(user);
        setActivePersona(nextPersona);
        setActiveSection((prev) => {
          const allowed = NAV_ITEMS.some(
            (item) => item.id === prev && item.relevantRoles.includes(nextPersona.role)
          );
          return allowed ? prev : 'dashboard';
        });
      }
      const hydrated = await hydratePlatformStateFromSupabase(createInitialPlatformState());
      if (!cancelled) {
        setPlatformState(hydrated);
      }
    })();

    const unsubscribe = subscribeSupabaseAuthChanges(
      () => {
        setSignedInUser(null);
      },
      (user) => {
        const nextPersona = buildPersonaForUser(user);
        setSignedInUser(user);
        setActivePersona(nextPersona);
        setActiveSection((prev) => {
          const allowed = NAV_ITEMS.some(
            (item) => item.id === prev && item.relevantRoles.includes(nextPersona.role)
          );
          return allowed ? prev : 'dashboard';
        });
        void hydratePlatformStateFromSupabase(createInitialPlatformState()).then((hydrated) => {
          setPlatformState(hydrated);
        });
        if (typeof window !== 'undefined' && window.location.search.includes('code=')) {
          window.history.replaceState({}, '', window.location.pathname);
        }
      }
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [buildPersonaForUser, pushToast]);

  const auditDevice = useMemo(
    () => platformState.devices.find((d) => d.id === auditDeviceId) ?? null,
    [platformState.devices, auditDeviceId]
  );

  const handleSelectPersona = (persona: DemoPersona) => {
    setActivePersona(persona);
    setActiveSection(persona.recommendedSection);
    pushToast(
      `Viewing as ${persona.shortLabel}`,
      `${persona.actorName} · ${persona.organization}`,
      persona.id === 'buyer_unverified' ? 'warning' : 'info'
    );
  };

  const handleUnifiedAuthenticated = async (user: UnifiedAuthUser, message: string) => {
    const nextPersona = buildPersonaForUser(user);
    setSignedInUser(user);
    setActivePersona(nextPersona);
    setActiveSection((prev) => {
      const allowed = NAV_ITEMS.some(
        (item) => item.id === prev && item.relevantRoles.includes(nextPersona.role)
      );
      return allowed ? prev : 'dashboard';
    });
    setAuthPortalOpen(false);
    pushToast('Signed In', message, 'success');
    const hydrated = await hydratePlatformStateFromSupabase(platformState);
    setPlatformState(hydrated);
  };

  const handleSignOut = async () => {
    await signOutUnified();
    setSignedInUser(null);
    setActivePersona(DEMO_PERSONAS[0]);
    setActiveSection('dashboard');
    setPlatformState(createInitialPlatformState());
    pushToast('Signed Out', 'Switched back to preview mode.', 'info');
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
        'Pickup Scheduled (2–3 Business Days)',
        'Your item is scheduled for doorstep pickup and inspection within 2–3 business days.'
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
        'Quote Accepted',
        'Lot is now ready for pickup code verification and official PDF invoice issuance.'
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
        `Pickup Verification Code: ${otp}`,
        'Valid for 10 minutes at the recycler weighbridge.',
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
    pushToast('Sample Data Restored', 'All listings, collection lots, and invoices have been reset.', 'info');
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

  const activeNavItem = NAV_ITEMS.find((n) => n.id === activeSection) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-slate-900 focus:text-white focus:rounded-lg focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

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
                  Certified E-Waste Exchange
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
            {(isSignedIn
              ? NAV_ITEMS.filter((item) => item.relevantRoles.includes(activePersona.role))
              : NAV_ITEMS
            ).map((item) => {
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
                      Start Here
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-5 border-t border-slate-800 space-y-3">
          <div className="rounded-lg bg-slate-800/70 p-3 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2 text-slate-400">
              <span>
                {isSignedIn ? 'Account' : 'Preview Profile'} · {activePersona.shortLabel}
              </span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded ${
                  isSignedIn && isSupabaseConfigured
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-slate-700 text-slate-300'
                }`}
              >
                {isSignedIn && isSupabaseConfigured ? 'Live DB' : 'Preview'}
              </span>
            </div>
            <div className="font-semibold text-white truncate">{activePersona.actorName}</div>
            <div className="text-slate-300 truncate">{activePersona.organization}</div>
          </div>

          <button
            type="button"
            onClick={() => setAuthPortalOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>{isSignedIn ? 'Switch Account' : 'Sign In / Create Account'}</span>
          </button>

          {isSignedIn && (
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Client Top Bar */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 lg:px-8 py-3 no-print">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-sm font-semibold text-slate-900 truncate">
                  {activeNavItem.label}
                </span>
                <span
                  className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                    activePersona.id === 'buyer_unverified'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  {activePersona.shortLabel}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {!isSignedIn ? (
                <>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="client-view-select" className="sr-only">
                      Switch preview account
                    </label>
                    <select
                      id="client-view-select"
                      value={activePersona.id}
                      onChange={(e) => {
                        const selected = DEMO_PERSONAS.find((p) => p.id === e.target.value);
                        if (selected) {
                          handleSelectPersona(selected);
                        }
                      }}
                      aria-label="Switch preview account"
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 max-w-[180px] sm:max-w-none"
                    >
                      {DEMO_PERSONAS.map((persona) => (
                        <option key={persona.id} value={persona.id}>
                          Demo: {persona.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={handleResetDemo}
                      title="Restore sample listings and lots"
                      aria-label="Restore sample listings and lots"
                      className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setAuthPortalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Sign In / Register</span>
                  </button>
                </>
              ) : (
                <>
                  <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg">
                    {signedInUser?.name}
                  </span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Active Section Viewport */}
        <main id="main-content" className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {activeSection === 'dashboard' && (
            <DashboardView
              state={platformState}
              persona={activePersona}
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

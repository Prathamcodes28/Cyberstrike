import React, { useCallback, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Clock,
  Eye,
  Image as ImageIcon,
  Plus,
  ScanLine,
  Sparkles,
  Truck,
  Upload,
} from 'lucide-react';
import type {
  ConditionGrade,
  DemoPersona,
  DeviceCategory,
  DeviceRecord,
  PhotoAnalysisResult,
  PriceBenchmark,
} from '../types/ewaste';
import { CATEGORY_LABELS, formatINR, SAMPLE_PRESETS } from '../utils/deviceGraphics';
import { DeviceLifecycleStepper, DeviceStatusBadge } from './StatusIndicators';
import { ThreeDeviceInspector, type ThreeModelKind } from './ThreeDeviceInspector';
import { BenchmarkRateStrip } from './pricing/BenchmarkRateStrip';
import { IndicativePriceBox } from './pricing/IndicativePriceBox';

export function IntakeView({
  devices,
  priceBenchmarks,
  persona,
  onAnalyzePhoto,
  onRegisterDevice,
  onRequestPickup,
  onOpenAudit,
}: {
  devices: DeviceRecord[];
  priceBenchmarks: PriceBenchmark[];
  persona: DemoPersona;
  onAnalyzePhoto: (
    photoUrl: string,
    options?: {
      hint?: string;
      category?: DeviceCategory;
      weight_kg?: number;
      unit_count?: number;
      specifications?: string;
      condition_grade?: ConditionGrade;
    }
  ) => Promise<PhotoAnalysisResult>;
  onRegisterDevice: (input: {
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
  }) => Promise<void>;
  onRequestPickup: (deviceId: string) => Promise<void>;
  onOpenAudit: (device: DeviceRecord) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [viewerMode, setViewerMode] = useState<'3d' | 'photo'>('photo');
  const [selectedPresetHint, setSelectedPresetHint] = useState<string>(SAMPLE_PRESETS[0].id);
  const [activeModelKind, setActiveModelKind] = useState<ThreeModelKind>('enterprise_laptop');
  const [photoUrl, setPhotoUrl] = useState<string>(SAMPLE_PRESETS[0].photoUrl);
  const [deviceName, setDeviceName] = useState<string>('Dell Latitude 5430 Laptop Batch');
  const [brandModel, setBrandModel] = useState<string>(SAMPLE_PRESETS[0].brandModel);
  const [category, setCategory] = useState<DeviceCategory>('IT_TELECOM');
  const [unitCount, setUnitCount] = useState<string>('10');
  const [weightKg, setWeightKg] = useState<string>('18.5');
  const [specifications, setSpecifications] = useState<string>(
    'Intel Core i5 12th Gen, 16GB DDR4 RAM, 512GB NVMe SSD, 14-inch FHD display intact, battery 82% health, charger included'
  );
  const [location, setLocation] = useState<string>(persona.city || 'BKC FinTech Campus, Mumbai');
  const [hazardFlags, setHazardFlags] = useState<string[]>(['Li-ion Battery', 'Lead-Free Solder PCB']);
  const [newHazard, setNewHazard] = useState('');
  const [aiConfidence, setAiConfidence] = useState<number | undefined>(undefined);
  const [geminiInsight, setGeminiInsight] = useState<PhotoAnalysisResult | null>(null);
  const [geminiError, setGeminiError] = useState<string | null>(null);
  const [valuation, setValuation] = useState<{
    condition_grade: ConditionGrade;
    indicative_price: number;
  }>({
    condition_grade: 'GRADE_A',
    indicative_price: 3792.5,
  });
  const [isScanning, setIsScanning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [justListedNotice, setJustListedNotice] = useState(false);

  const handleValuationChange = useCallback(
    (next: { condition_grade: ConditionGrade; indicative_price: number }) => {
      setValuation(next);
    },
    []
  );

  const handleSelectPreset = (preset: (typeof SAMPLE_PRESETS)[number]) => {
    setSelectedPresetHint(preset.id);
    setActiveModelKind(preset.id);
    setPhotoUrl(preset.photoUrl);
    setDeviceName(preset.title);
    setBrandModel(preset.brandModel);
    setAiConfidence(undefined);
    setGeminiInsight(null);
    setGeminiError(null);
    if (preset.id === 'lithium_ups') {
      setCategory('SMALL_EQUIPMENT');
      setWeightKg('18.4');
      setUnitCount('6');
      setSpecifications('APC Smart-UPS 1500VA Li-ion battery pack, LCD display working, copper transformer intact');
    } else if (preset.id === 'crt_monitor') {
      setCategory('CONSUMER_APPLIANCES');
      setWeightKg('15.8');
      setUnitCount('5');
      setSpecifications('ViewSonic 17-inch CRT Display, VGA cable intact, glass tube uncracked');
    } else {
      setCategory('IT_TELECOM');
      setWeightKg('18.5');
      setUnitCount('10');
      setSpecifications('Intel Core i5 12th Gen, 16GB DDR4 RAM, 512GB NVMe SSD, 14-inch FHD display intact');
    }
  };

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const rawDataUrl = reader.result;
      const applyPhoto = (finalUrl: string) => {
        setPhotoUrl(finalUrl);
        setViewerMode('photo');
        setSelectedPresetHint(file.name);
        setAiConfidence(undefined);
        setGeminiInsight(null);
        setGeminiError(null);
      };

      // Resize large camera photos so serverless requests stay well under Vercel's 4.5MB limit.
      if (rawDataUrl.length <= 1_400_000) {
        applyPhoto(rawDataUrl);
        return;
      }

      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          applyPhoto(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        applyPhoto(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => applyPhoto(rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleRunVision = async () => {
    setIsScanning(true);
    setGeminiError(null);
    try {
      const result = await onAnalyzePhoto(photoUrl, {
        hint: selectedPresetHint || deviceName,
        category,
        weight_kg: parseFloat(weightKg) || 2.1,
        unit_count: parseInt(unitCount, 10) || 1,
        specifications,
        condition_grade: valuation.condition_grade,
      });
      setCategory(result.suggested_category);
      setWeightKg(result.estimated_weight_kg.toFixed(1));
      setHazardFlags(result.hazard_flags);
      setAiConfidence(result.confidence);
      if (result.suggested_brand_model) setBrandModel(result.suggested_brand_model);
      setGeminiInsight(result);
    } catch (err) {
      setGeminiError(
        err instanceof Error
          ? err.message
          : 'Could not auto-analyze this photo. You can still enter your device details manually.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleAddHazard = () => {
    const trimmed = newHazard.trim();
    if (!trimmed || hazardFlags.includes(trimmed)) return;
    setHazardFlags([...hazardFlags, trimmed]);
    setNewHazard('');
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedWeight = parseFloat(weightKg);
    const parsedUnits = Math.max(1, parseInt(unitCount, 10) || 1);
    if (!Number.isFinite(parsedWeight) || parsedWeight <= 0) return;

    setIsSubmitting(true);
    try {
      await onRegisterDevice({
        name: deviceName.trim() || 'Electronic Asset',
        brand_model: brandModel.trim() || 'Standard Hardware',
        category,
        unit_count: parsedUnits,
        estimated_weight_kg: parsedWeight,
        specifications,
        hazard_flags: hazardFlags,
        photo_url: photoUrl,
        location: location.trim() || persona.city,
        ai_confidence: aiConfidence,
        recyclability_score: geminiInsight?.recyclability_score,
        gemini_summary: geminiInsight?.analysis_summary,
        condition_grade: valuation.condition_grade,
        indicative_price: valuation.indicative_price,
        company_cost_inr: geminiInsight?.estimated_company_cost_inr,
      });
      setJustListedNotice(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  const effectiveQty =
    category === 'MEDICAL_LAB'
      ? Math.max(1, parseInt(unitCount, 10) || 1)
      : parseFloat(weightKg) || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sell Your E-Waste
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Upload a device or specification photo for an instant payout estimate and doorstep pickup
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setViewerMode('photo')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                viewerMode === 'photo' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              Device Photo
            </button>
            <button
              type="button"
              onClick={() => setViewerMode('3d')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                viewerMode === '3d' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              3D Preview
            </button>
          </div>
        </div>
      </div>

      <BenchmarkRateStrip benchmarks={priceBenchmarks} activeCategory={category} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 flex items-center gap-2.5">
          <span className="h-5 w-5 rounded-full bg-emerald-600 text-white font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
            1
          </span>
          <span className="text-slate-700 font-medium">
            Upload a photo &amp; click <strong>Auto-Estimate Value</strong>
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 flex items-center gap-2.5">
          <span className="h-5 w-5 rounded-full bg-emerald-600 text-white font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
            2
          </span>
          <span className="text-slate-700 font-medium">
            Check your specs &amp; click <strong>List E-Waste</strong>
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 flex items-center gap-2.5">
          <span className="h-5 w-5 rounded-full bg-emerald-600 text-white font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
            3
          </span>
          <span className="text-slate-700 font-medium">
            Click <strong>Request Pickup (2–3d)</strong> on your item below
          </span>
        </div>
      </div>

      {justListedNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>
              <strong>Item listed!</strong> Scroll down to <strong>Your Registered E-Waste</strong> and click{' '}
              <strong>Request Pickup (2–3d)</strong> to schedule collection.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setJustListedNotice(false)}
            className="text-emerald-700 hover:underline font-semibold shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Seller Intake & Gemini Analysis Workspace */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: 1 System Specifications Photo + Gemini Breakdown */}
          <div className="lg:col-span-6 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                Device or Specification Photo
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                Pickup within 2–3 business days
              </span>
            </div>

            {viewerMode === '3d' ? (
              <div className="relative">
                <ThreeDeviceInspector modelKind={activeModelKind} heightClass="h-[340px]" />
                {isScanning && (
                  <div className="absolute inset-0 z-20 rounded-xl bg-slate-900/50 flex items-center justify-center">
                    <div className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-mono flex items-center gap-2 border border-emerald-500/50">
                      <ScanLine className="h-4 w-4 text-emerald-400" />
                      <span>Analyzing specifications &amp; value...</span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) handleFile(dropped);
                }}
                className="relative h-[340px] rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center p-4 overflow-hidden"
              >
                <img
                  src={photoUrl}
                  alt={deviceName}
                  className="max-h-full max-w-full object-contain rounded-lg"
                />
                {isScanning && (
                  <div className="absolute inset-0 bg-slate-900/40 flex flex-col items-center justify-center">
                    <div className="absolute inset-x-4 top-0 h-1 bg-emerald-400 animate-scan-beam rounded-full" />
                    <span className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-mono">
                      Analyzing Specifications &amp; Photo...
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                {SAMPLE_PRESETS.map((preset) => {
                  const active = selectedPresetHint === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      {preset.title}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Photo
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFile(file);
                  }}
                />
                <button
                  type="button"
                  onClick={handleRunVision}
                  disabled={isScanning}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{isScanning ? 'Analyzing...' : 'Auto-Estimate Value'}</span>
                </button>
              </div>
            </div>

            {geminiError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                <span>{geminiError}</span>
              </div>
            )}

            {geminiInsight && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-emerald-950 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                    Smart Valuation &amp; Recyclability Report
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-emerald-800">
                    Recyclability: {geminiInsight.recyclability_score ?? 85}/100
                  </span>
                </div>
                <p className="text-slate-700 leading-relaxed">{geminiInsight.analysis_summary}</p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="bg-white border border-emerald-200 rounded p-2.5">
                    <div className="text-[10px] text-slate-500">Your Estimated Payout</div>
                    <div className="font-mono font-bold text-emerald-700 text-sm tabular-nums">
                      {formatINR(geminiInsight.indicative_price ?? valuation.indicative_price)}
                    </div>
                  </div>
                  <div className="bg-white border border-emerald-200 rounded p-2.5">
                    <div className="text-[10px] text-slate-500">Handling &amp; Logistics</div>
                    <div className="font-semibold text-slate-800 text-xs mt-0.5">
                      Included (2–3 day pickup)
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right: Seller Form */}
          <form onSubmit={handleRegister} className="lg:col-span-6 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Device Specifications &amp; Valuation</h2>
              {aiConfidence !== undefined && (
                <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded tabular-nums">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {Math.round(aiConfidence * 100)}% Spec Confidence
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Asset / Product Title
                </label>
                <input
                  type="text"
                  required
                  value={deviceName}
                  onChange={(e) => setDeviceName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Brand &amp; Model
                </label>
                <input
                  type="text"
                  required
                  value={brandModel}
                  onChange={(e) => setBrandModel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  E-Waste Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as DeviceCategory)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {(Object.keys(CATEGORY_LABELS) as DeviceCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Total Weight (kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    required
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Number of Devices
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={unitCount}
                    onChange={(e) => setUnitCount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                System Specifications (CPU, RAM, Storage, Panel, Battery Health)
              </label>
              <textarea
                rows={3}
                required
                value={specifications}
                onChange={(e) => setSpecifications(e.target.value)}
                placeholder="Enter processor, RAM, storage, screen condition, missing parts..."
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Pickup Address / City
              </label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Safety &amp; Battery Notes
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {hazardFlags.map((flag) => (
                  <span
                    key={flag}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-amber-50 text-amber-900 border border-amber-200 rounded"
                  >
                    <AlertTriangle className="h-3 w-3 text-amber-600" />
                    {flag}
                    <button
                      type="button"
                      onClick={() => setHazardFlags(hazardFlags.filter((f) => f !== flag))}
                      className="ml-0.5 text-amber-700 hover:text-amber-950"
                      aria-label={`Remove ${flag}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newHazard}
                  onChange={(e) => setNewHazard(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddHazard();
                    }
                  }}
                  placeholder="e.g., Swollen battery, broken glass..."
                  aria-label="Add safety or battery note"
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleAddHazard}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  + Add Note
                </button>
              </div>
            </div>

            <IndicativePriceBox
              benchmarks={priceBenchmarks}
              category={category}
              quantity={effectiveQty}
              onChange={handleValuationChange}
            />

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>{isSubmitting ? 'Listing Item...' : 'List E-Waste & Lock Estimate'}</span>
            </button>
          </form>
        </div>
      </section>

      {/* Seller Registered Devices & Multi-Day SLA Tracking */}
      <section className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-base font-bold text-slate-900">
            Your Registered E-Waste ({devices.length})
          </h2>
          <span className="text-xs text-slate-500 inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            Standard Pickup: 2–3 business days · Hub inspection: 2–3 business days
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {devices.map((device) => (
            <article
              key={device.id}
              className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3.5"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-mono font-semibold text-slate-500">
                      {device.tracking_code} · {device.unit_count} unit(s)
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 truncate mt-0.5">
                      {device.name}
                    </h3>
                  </div>
                  <DeviceStatusBadge status={device.status} />
                </div>

                <div className="flex items-center gap-3 bg-slate-50 border border-slate-100 rounded-lg p-2.5">
                  <img
                    src={device.photo_url}
                    alt={device.name}
                    className="h-14 w-20 object-contain shrink-0"
                  />
                  <div className="min-w-0 text-xs space-y-0.5">
                    <div className="font-mono font-bold text-slate-900 tabular-nums">
                      {(device.actual_weight_kg ?? device.estimated_weight_kg).toFixed(1)} kg
                      {device.indicative_price !== undefined && (
                        <span className="ml-2 text-emerald-700">
                          · Est {formatINR(device.indicative_price)}
                        </span>
                      )}
                    </div>
                    <div className="text-slate-600 truncate">
                      {CATEGORY_LABELS[device.category]}
                      {device.condition_grade ? ` · ${device.condition_grade}` : ''}
                    </div>
                    <div className="text-slate-500 truncate">{device.specifications}</div>
                  </div>
                </div>

                <DeviceLifecycleStepper status={device.status} />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => onOpenAudit(device)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  <Eye className="h-3.5 w-3.5" />
                  View History
                </button>

                {device.status === 'REGISTERED' ? (
                  <button
                    onClick={() => onRequestPickup(device.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 whitespace-nowrap"
                  >
                    <Truck className="h-3.5 w-3.5" />
                    Request Pickup (2–3d)
                  </button>
                ) : (
                  <span className="text-xs font-mono text-slate-500">
                    {device.lot_code ?? 'Pickup Scheduled (2–3d)'}
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

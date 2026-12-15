import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Plus,
  ScanLine,
  Sparkles,
  Truck,
  Upload,
} from 'lucide-react';
import type {
  DemoPersona,
  DeviceCategory,
  DeviceRecord,
  PhotoAnalysisResult,
} from '../types/ewaste';
import { CATEGORY_LABELS, SAMPLE_PRESETS } from '../utils/deviceGraphics';
import { DeviceLifecycleStepper, DeviceStatusBadge } from './StatusIndicators';

export function IntakeView({
  devices,
  persona,
  onAnalyzePhoto,
  onRegisterDevice,
  onRequestPickup,
  onOpenAudit,
}: {
  devices: DeviceRecord[];
  persona: DemoPersona;
  onAnalyzePhoto: (photoUrl: string, hint?: string) => Promise<PhotoAnalysisResult>;
  onRegisterDevice: (input: {
    name: string;
    brand_model: string;
    category: DeviceCategory;
    estimated_weight_kg: number;
    hazard_flags: string[];
    photo_url: string;
    location: string;
    ai_confidence?: number;
  }) => Promise<void>;
  onRequestPickup: (deviceId: string) => Promise<void>;
  onOpenAudit: (device: DeviceRecord) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedPresetHint, setSelectedPresetHint] = useState<string>(SAMPLE_PRESETS[0].id);
  const [photoUrl, setPhotoUrl] = useState<string>(SAMPLE_PRESETS[0].photoUrl);
  const [deviceName, setDeviceName] = useState<string>(SAMPLE_PRESETS[0].title);
  const [brandModel, setBrandModel] = useState<string>(SAMPLE_PRESETS[0].brandModel);
  const [category, setCategory] = useState<DeviceCategory>('IT_TELECOM');
  const [weightKg, setWeightKg] = useState<string>('2.1');
  const [location, setLocation] = useState<string>(persona.city || 'BKC FinTech Campus, Mumbai');
  const [hazardFlags, setHazardFlags] = useState<string[]>(['Li-ion Battery', 'Lead-Free Solder PCB']);
  const [newHazard, setNewHazard] = useState('');
  const [aiConfidence, setAiConfidence] = useState<number | undefined>(0.97);
  const [detectedLabel, setDetectedLabel] = useState<string>('');
  const [isScanning, setIsScanning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const handleSelectPreset = (preset: (typeof SAMPLE_PRESETS)[number]) => {
    setSelectedPresetHint(preset.id);
    setPhotoUrl(preset.photoUrl);
    setDeviceName(preset.title);
    setBrandModel(preset.brandModel);
    setDetectedLabel('');
    setAiConfidence(undefined);
  };

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoUrl(reader.result);
        setSelectedPresetHint(file.name);
        setDeviceName(file.name.replace(/\.[^.]+$/, ''));
        setDetectedLabel('');
        setAiConfidence(undefined);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRunVision = async () => {
    setIsScanning(true);
    try {
      const result = await onAnalyzePhoto(photoUrl, selectedPresetHint || deviceName);
      setCategory(result.suggested_category);
      setWeightKg(result.estimated_weight_kg.toFixed(1));
      setHazardFlags(result.hazard_flags);
      setAiConfidence(result.confidence);
      setDetectedLabel(result.detected_label);
      if (result.suggested_brand_model) {
        setBrandModel(result.suggested_brand_model);
      }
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
    if (!Number.isFinite(parsedWeight) || parsedWeight <= 0) return;

    setIsSubmitting(true);
    try {
      await onRegisterDevice({
        name: deviceName.trim() || 'Electronic Asset',
        brand_model: brandModel.trim() || 'Standard Hardware',
        category,
        estimated_weight_kg: parsedWeight,
        hazard_flags: hazardFlags,
        photo_url: photoUrl,
        location: location.trim() || persona.city,
        ai_confidence: aiConfidence,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            AI Device Intake &amp; Catalogue
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Scan retired hardware with Gemini Vision to auto-classify hazards, weight, and issue a
            traceable Device Passport.
          </p>
        </div>
        <div className="text-xs text-slate-500">
          Active Generator: <span className="font-semibold text-slate-800">{persona.actorName}</span> ·{' '}
          {persona.organization}
        </div>
      </div>

      {/* Smart Photo Scanner Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Dropzone + Sample Presets */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">1. Hardware Photo Input</h2>
              <span className="text-xs text-slate-500">PNG, JPG, or Demo Preset</span>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) handleFile(dropped);
              }}
              className={`relative rounded-xl border-2 border-dashed overflow-hidden transition-colors ${
                isDragging
                  ? 'border-emerald-500 bg-emerald-50/40'
                  : 'border-slate-300 bg-slate-50'
              }`}
            >
              <div className="relative h-56 w-full flex items-center justify-center p-3">
                <img
                  src={photoUrl}
                  alt={deviceName || 'Selected e-waste hardware preview'}
                  className="max-h-full max-w-full object-contain rounded-lg"
                />
                {isScanning && (
                  <div className="absolute inset-0 bg-slate-900/35 backdrop-blur-[1px] flex flex-col items-center justify-center">
                    <div className="absolute inset-x-4 top-0 h-1 bg-emerald-400 shadow-[0_0_16px_#10B981] animate-scan-beam rounded-full" />
                    <div className="px-3.5 py-2 rounded-lg bg-slate-900/90 text-white text-xs font-mono flex items-center gap-2 border border-emerald-500/40">
                      <ScanLine className="h-4 w-4 text-emerald-400" />
                      <span>Extracting PCB, mass &amp; hazard profile...</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="px-4 py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload Photo</span>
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{isScanning ? 'Scanning...' : 'Analyze with Gemini Vision'}</span>
                </button>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-600 mb-2">
                One-Click Live Demo Presets:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {SAMPLE_PRESETS.map((preset) => {
                  const active = selectedPresetHint === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset)}
                      className={`text-left p-2.5 rounded-lg border transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-50/70 text-slate-900'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{preset.title}</div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {preset.brandModel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: AI Auto-Filled Passport Form */}
          <form onSubmit={handleRegister} className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                2. Device Classification &amp; Hazard Declaration
              </h2>
              {aiConfidence !== undefined && (
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md tabular-nums">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  AI Confidence: {Math.round(aiConfidence * 100)}%
                </span>
              )}
            </div>

            {detectedLabel && (
              <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                <span className="font-semibold text-slate-900">Vision Match:</span>{' '}
                {detectedLabel}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Asset Name / Batch Title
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
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Brand / Model Identifier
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
                <label className="block text-xs font-medium text-slate-700 mb-1">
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

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Estimated Mass (kg)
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
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Pickup Facility Location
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
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Hazardous Material Warning Flags
              </label>
              <div className="flex flex-wrap gap-2 mb-2.5">
                {hazardFlags.map((flag) => (
                  <span
                    key={flag}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-amber-50 text-amber-900 border border-amber-200 rounded-md"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                    <span>{flag}</span>
                    <button
                      type="button"
                      onClick={() => setHazardFlags(hazardFlags.filter((f) => f !== flag))}
                      className="text-amber-700 hover:text-amber-950 ml-1"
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
                  placeholder="Add hazard tag (e.g., Mercury Switch, Capacitor)"
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleAddHazard}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Flag
                </button>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors"
              >
                <Plus className="h-4 w-4" />
                <span>{isSubmitting ? 'Registering...' : 'Register Device Passport'}</span>
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* My Devices Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            Registered Device Passports ({devices.length})
          </h2>
          <span className="text-xs text-slate-500">
            6-step custody tracking from registration to certified material recovery
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {devices.map((device) => (
            <article
              key={device.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono font-semibold text-slate-500">
                      {device.tracking_code}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-0.5 leading-snug">
                      {device.name}
                    </h3>
                  </div>
                  <DeviceStatusBadge status={device.status} />
                </div>

                <div className="h-32 w-full rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center p-2 overflow-hidden">
                  <img
                    src={device.photo_url}
                    alt={device.name}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                  <span>{CATEGORY_LABELS[device.category]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {(device.actual_weight_kg ?? device.estimated_weight_kg).toFixed(1)} kg
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{device.location}</span>
                </div>

                {device.hazard_flags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {device.hazard_flags.map((flag) => (
                      <span
                        key={flag}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200 rounded"
                      >
                        <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />
                        {flag}
                      </span>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100">
                  <DeviceLifecycleStepper status={device.status} />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <button
                  onClick={() => onOpenAudit(device)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Audit Trail
                </button>

                {device.status === 'REGISTERED' ? (
                  <button
                    onClick={() => onRequestPickup(device.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap"
                  >
                    <Truck className="h-3.5 w-3.5" />
                    Request Pickup
                  </button>
                ) : (
                  <span className="text-xs font-medium text-slate-500">
                    {device.lot_code ? `Assigned ${device.lot_code}` : 'Pickup Queued'}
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

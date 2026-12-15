import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '12mb' }));

const geminiApiKey = process.env.GEMINI_API_KEY;
const geminiModel = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const ai = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const GRADE_MULTIPLIERS: Record<string, number> = {
  GRADE_A: 1.0,
  GRADE_B: 0.75,
  GRADE_C: 0.55,
};
const VALID_DEDUCTION_REASONS = new Set([
  'WEIGHT_DISCREPANCY',
  'MISSING_COMPONENTS',
  'HAZARDOUS_DAMAGE',
]);

const nowMs = Date.now();
const priceBenchmarks = [
  {
    id: 'pb-it-telecom',
    category: 'IT_TELECOM',
    unit: 'per_kg',
    rate_per_unit: 205,
    source_name: 'CPCB Benchmark Index Q4',
    last_updated_at: new Date(nowMs - 2 * 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'pb-small-equip',
    category: 'SMALL_EQUIPMENT',
    unit: 'per_kg',
    rate_per_unit: 112,
    source_name: 'CPCB Benchmark Index Q4',
    last_updated_at: new Date(nowMs - 3 * 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'pb-consumer-app',
    category: 'CONSUMER_APPLIANCES',
    unit: 'per_kg',
    rate_per_unit: 78,
    source_name: 'MPCB Regional Circular Desk',
    last_updated_at: new Date(nowMs - 12 * 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'pb-medical-lab',
    category: 'MEDICAL_LAB',
    unit: 'per_unit',
    rate_per_unit: 3850,
    source_name: 'MH MedTech Recovery Index',
    last_updated_at: new Date(nowMs - 1 * 24 * 3600 * 1000).toISOString(),
  },
];

const buyers = new Map([
  ['rec-greencycle', { id: 'rec-greencycle', name: 'GreenCycle Recovery Pvt. Ltd.', is_authorised: true }],
  ['rec-sahyog-pune', { id: 'rec-sahyog-pune', name: 'Sahyog Circular Metals LLP', is_authorised: true }],
  ['rec-deccan-lamps', { id: 'rec-deccan-lamps', name: 'Deccan Hazardous & Lamp Recovery', is_authorised: false }],
  ['rec-metro-scrap', { id: 'rec-metro-scrap', name: 'Metro Scrap Co.', is_authorised: false }],
]);

interface ServerLot {
  id: string;
  lot_code: string;
  primary_category: string;
  total_units: number;
  condition_grade: string;
  indicative_price: number;
  confirmed_price: number | null;
  company_cost_inr: number;
  buyer_lot_price: number;
  verified_quantity: number | null;
  verified_grade: string | null;
  deduction_reason: string | null;
  deduction_proof_url: string | null;
  offer_status: string;
  recycler_id: string | null;
}

const lots = new Map<string, ServerLot>([
  [
    'lot-101',
    {
      id: 'lot-101',
      lot_code: 'LOT-2026-101',
      primary_category: 'IT_TELECOM',
      total_units: 22,
      condition_grade: 'GRADE_A',
      indicative_price: 8200,
      confirmed_price: 7995,
      company_cost_inr: 1650,
      buyer_lot_price: 9645,
      verified_quantity: 39.0,
      verified_grade: 'GRADE_A',
      deduction_reason: 'WEIGHT_DISCREPANCY',
      deduction_proof_url: null,
      offer_status: 'CONFIRMED_ACCEPTED',
      recycler_id: 'rec-greencycle',
    },
  ],
  [
    'lot-102',
    {
      id: 'lot-102',
      lot_code: 'LOT-2026-102',
      primary_category: 'IT_TELECOM',
      total_units: 20,
      condition_grade: 'GRADE_A',
      indicative_price: 7175,
      confirmed_price: 7380,
      company_cost_inr: 1500,
      buyer_lot_price: 8880,
      verified_quantity: 36.0,
      verified_grade: 'GRADE_A',
      deduction_reason: 'NONE',
      deduction_proof_url: null,
      offer_status: 'CONFIRMED_ACCEPTED',
      recycler_id: 'rec-sahyog-pune',
    },
  ],
  [
    'lot-104',
    {
      id: 'lot-104',
      lot_code: 'LOT-2026-104',
      primary_category: 'IT_TELECOM',
      total_units: 24,
      condition_grade: 'GRADE_B',
      indicative_price: 7472.25,
      confirmed_price: null,
      company_cost_inr: 1850,
      buyer_lot_price: 9322.25,
      verified_quantity: null,
      verified_grade: null,
      deduction_reason: null,
      deduction_proof_url: null,
      offer_status: 'INDICATIVE_ONLY',
      recycler_id: null,
    },
  ],
]);

function enrichBenchmark(row: (typeof priceBenchmarks)[number]) {
  return {
    ...row,
    is_stale: Date.now() - new Date(row.last_updated_at).getTime() > SEVEN_DAYS_MS,
  };
}

function getBenchmarkForCategory(category: string) {
  const match = priceBenchmarks.find((b) => b.category === category);
  if (match) return enrichBenchmark(match);
  return {
    id: `pb-fallback-${String(category)}`,
    category: String(category),
    unit: 'per_kg' as const,
    rate_per_unit: category === 'LARGE_EQUIPMENT' ? 61 : category === 'LIGHTING' ? 42 : 110,
    source_name: 'CPCB Benchmark Index Q4',
    last_updated_at: new Date().toISOString(),
    is_stale: false,
  };
}

function isSafeProofUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/')
  );
}

function parseDataUrlImage(dataUrl: string | undefined): { mimeType: string; data: string } | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) return null;
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  return { mimeType, data: match[2] };
}

app.post('/api/gemini/analyze', async (req, res) => {
  if (!ai) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable AI specification valuation.',
    });
  }

  const {
    category,
    weight_kg,
    unit_count,
    specifications,
    photo_url,
    condition_grade,
  } = req.body ?? {};

  const declaredWeight = Number(weight_kg) > 0 ? Number(weight_kg) : 2.5;
  const declaredUnits = Math.max(1, Math.round(Number(unit_count) || 1));
  const specText = typeof specifications === 'string' ? specifications.trim() : '';
  const selectedCategory = typeof category === 'string' && category.trim() ? category : 'IT_TELECOM';
  const benchmark = getBenchmarkForCategory(selectedCategory);

  const promptText = `You are an e-waste recyclability and circular valuation specialist for India (CPCB/MPCB guidelines).
Analyze this seller submission:
- Selected Category: ${selectedCategory}
- Declared Weight (kg): ${declaredWeight}
- Declared Unit Count: ${declaredUnits}
- Specifications Text: ${specText || 'Not provided (inspect photo if attached)'}
- Benchmark Rate: INR ${benchmark.rate_per_unit} ${benchmark.unit} (${benchmark.source_name})

Evaluate recyclability (precious metals, PCB, aluminum/copper recovery), hazardous materials (Li-ion, lead glass, mercury, capacitors), condition grade (GRADE_A = 1.0x intact, GRADE_B = 0.75x minor wear, GRADE_C = 0.55x damaged/missing parts), and company operational cost in INR (2-3 day pickup logistics + 2-3 day hub drop & QC testing + CPCB hazardous containment).
Return concise structured JSON matching the schema.`;

  const inlineImage = parseDataUrlImage(typeof photo_url === 'string' ? photo_url : undefined);
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (inlineImage) {
    parts.push({ inlineData: inlineImage });
  }
  parts.push({ text: promptText });

  try {
    const response = await ai.models.generateContent({
      model: geminiModel,
      contents: { parts },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            suggested_category: {
              type: Type.STRING,
              description: 'One of IT_TELECOM, CONSUMER_APPLIANCES, SMALL_EQUIPMENT, LARGE_EQUIPMENT, LIGHTING, MEDICAL_LAB',
            },
            estimated_weight_kg: { type: Type.NUMBER },
            condition_grade: {
              type: Type.STRING,
              description: 'One of GRADE_A, GRADE_B, GRADE_C',
            },
            recyclability_score: {
              type: Type.INTEGER,
              description: '0 to 100 recyclability score',
            },
            hazard_flags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            confidence: { type: Type.NUMBER },
            detected_label: { type: Type.STRING },
            suggested_brand_model: { type: Type.STRING },
            estimated_company_cost_inr: {
              type: Type.NUMBER,
              description: 'Estimated pickup/drop logistics, QC testing, and compliance overhead in INR',
            },
            analysis_summary: { type: Type.STRING },
          },
          required: [
            'suggested_category',
            'estimated_weight_kg',
            'condition_grade',
            'recyclability_score',
            'hazard_flags',
            'confidence',
            'detected_label',
            'suggested_brand_model',
            'estimated_company_cost_inr',
            'analysis_summary',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const validCategories = new Set([
      'IT_TELECOM',
      'CONSUMER_APPLIANCES',
      'SMALL_EQUIPMENT',
      'LARGE_EQUIPMENT',
      'LIGHTING',
      'MEDICAL_LAB',
    ]);
    const outCategory = validCategories.has(parsed.suggested_category)
      ? parsed.suggested_category
      : selectedCategory;
    const outBenchmark = getBenchmarkForCategory(outCategory);
    const outGrade =
      GRADE_MULTIPLIERS[condition_grade] ? condition_grade : GRADE_MULTIPLIERS[parsed.condition_grade] ? parsed.condition_grade : 'GRADE_B';
    const multiplier = GRADE_MULTIPLIERS[outGrade];
    const effectiveWeight = Number(parsed.estimated_weight_kg) > 0 ? Number(parsed.estimated_weight_kg) : declaredWeight;
    const declaredQty = outBenchmark.unit === 'per_unit' ? declaredUnits : effectiveWeight;
    const grossIndicative = Number((outBenchmark.rate_per_unit * declaredQty * multiplier).toFixed(2));
    const companyCost = Math.max(
      120,
      Math.round(Number(parsed.estimated_company_cost_inr) || grossIndicative * 0.22 + 180)
    );
    const buyerEstimatedPrice = Number((grossIndicative + companyCost).toFixed(2));

    return res.json({
      suggested_category: outCategory,
      estimated_weight_kg: Number(effectiveWeight.toFixed(1)),
      condition_grade: outGrade,
      recyclability_score: Math.min(100, Math.max(10, Number(parsed.recyclability_score) || 78)),
      hazard_flags: Array.isArray(parsed.hazard_flags) ? parsed.hazard_flags.slice(0, 5) : ['Li-ion Battery'],
      confidence: Math.min(0.99, Math.max(0.5, Number(parsed.confidence) || 0.92)),
      detected_label: String(parsed.detected_label || 'Scanned Electronic Asset'),
      suggested_brand_model: String(parsed.suggested_brand_model || 'Standard Hardware'),
      estimated_company_cost_inr: companyCost,
      indicative_price: grossIndicative,
      buyer_estimated_price_inr: buyerEstimatedPrice,
      benchmark_rate: outBenchmark.rate_per_unit,
      multiplier,
      analysis_summary: String(
        parsed.analysis_summary ||
          'Evaluated component recyclability, hazardous containment, and 2-3 day pickup/drop logistics cost.'
      ),
      model_used: geminiModel,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gemini analysis request failed.';
    return res.status(502).json({ error: message });
  }
});

app.get('/api/pricing/benchmarks', (_req, res) => {
  res.json({
    benchmarks: priceBenchmarks.map(enrichBenchmark),
  });
});

app.post('/api/pricing/indicative', (req, res) => {
  const { category, quantity, condition_grade } = req.body ?? {};
  if (typeof category !== 'string' || !category.trim()) {
    return res.status(400).json({ error: 'Valid category is required.' });
  }
  const numericQty = Number(quantity);
  if (!Number.isFinite(numericQty) || numericQty <= 0) {
    return res.status(400).json({ error: 'Quantity must be a positive number.' });
  }
  const multiplier = GRADE_MULTIPLIERS[condition_grade];
  if (!multiplier) {
    return res.status(400).json({ error: 'condition_grade must be GRADE_A, GRADE_B, or GRADE_C.' });
  }

  const benchmark = getBenchmarkForCategory(category);
  const indicative_price = Number((benchmark.rate_per_unit * numericQty * multiplier).toFixed(2));
  return res.json({
    benchmark,
    multiplier,
    indicative_price,
  });
});

app.post('/api/lots', (req, res) => {
  const { id, lot_code, primary_category, total_units, condition_grade, indicative_price, company_cost_inr } =
    req.body ?? {};
  const units = Math.round(Number(total_units) || 0);
  if (units < 20) {
    return res.status(400).json({
      error: `Minimum 20 units required per collection lot for Buyer marketplace listing (received ${units}).`,
    });
  }
  const lotId = String(id || `lot-${Date.now()}`);
  const sellerBase = Number(indicative_price) || 0;
  const overhead = Math.max(0, Number(company_cost_inr) || Math.round(sellerBase * 0.24));
  const newLot: ServerLot = {
    id: lotId,
    lot_code: String(lot_code || `LOT-2026-${lots.size + 105}`),
    primary_category: String(primary_category || 'IT_TELECOM'),
    total_units: units,
    condition_grade: GRADE_MULTIPLIERS[condition_grade] ? condition_grade : 'GRADE_A',
    indicative_price: sellerBase,
    confirmed_price: null,
    company_cost_inr: overhead,
    buyer_lot_price: Number((sellerBase + overhead).toFixed(2)),
    verified_quantity: null,
    verified_grade: null,
    deduction_reason: null,
    deduction_proof_url: null,
    offer_status: 'INDICATIVE_ONLY',
    recycler_id: null,
  };
  lots.set(lotId, newLot);
  return res.status(201).json({ lot: newLot });
});

app.post('/api/lots/:id/confirmed-offer', (req, res) => {
  let lot = lots.get(req.params.id);
  if (!lot) {
    return res.status(404).json({ error: 'Collection lot not found.' });
  }

  const {
    recycler_id,
    verified_quantity,
    verified_grade,
    deduction_reason,
    deduction_proof_url,
  } = req.body ?? {};

  const recycler = recycler_id
    ? buyers.get(String(recycler_id))
    : lot.recycler_id
    ? buyers.get(lot.recycler_id)
    : null;

  if (!recycler || recycler.is_authorised !== true) {
    return res.status(403).json({
      error: 'Unauthorised buyer/recycler: is_authorised === true is required to submit a confirmed offer.',
    });
  }

  const verifiedQty = Number(verified_quantity);
  if (!Number.isFinite(verifiedQty) || verifiedQty <= 0) {
    return res.status(400).json({ error: 'verified_quantity must be a positive number.' });
  }
  const verifiedMultiplier = GRADE_MULTIPLIERS[verified_grade];
  if (!verifiedMultiplier) {
    return res.status(400).json({ error: 'verified_grade must be GRADE_A, GRADE_B, or GRADE_C.' });
  }

  const benchmark = getBenchmarkForCategory(lot.primary_category);
  const confirmedPrice = Number(
    (benchmark.rate_per_unit * verifiedQty * verifiedMultiplier).toFixed(2)
  );

  if (confirmedPrice < lot.indicative_price) {
    if (!VALID_DEDUCTION_REASONS.has(deduction_reason)) {
      return res.status(400).json({
        error: 'deduction_reason (non-NONE) is required when confirmed_price is below indicative_price.',
      });
    }
    if (!isSafeProofUrl(deduction_proof_url)) {
      return res.status(400).json({
        error: 'A valid http(s) or image data URL deduction_proof_url is required when confirmed_price is below indicative_price.',
      });
    }
  }

  const buyerLotPrice = Number((confirmedPrice + lot.company_cost_inr).toFixed(2));
  const updatedLot: ServerLot = {
    ...lot,
    indicative_price: lot.indicative_price,
    confirmed_price: confirmedPrice,
    buyer_lot_price: buyerLotPrice,
    verified_quantity: verifiedQty,
    verified_grade,
    deduction_reason: confirmedPrice < lot.indicative_price ? deduction_reason : 'NONE',
    deduction_proof_url:
      confirmedPrice < lot.indicative_price && typeof deduction_proof_url === 'string'
        ? deduction_proof_url.trim()
        : null,
    offer_status: 'CONFIRMED_PENDING_APPROVAL',
    recycler_id: recycler.id,
  };
  lots.set(lot.id, updatedLot);

  return res.json({ lot: updatedLot });
});

app.post('/api/lots/:id/accept-offer', (req, res) => {
  const lot = lots.get(req.params.id);
  if (!lot) {
    return res.status(404).json({ error: 'Collection lot not found.' });
  }
  if (lot.confirmed_price === null || lot.confirmed_price === undefined) {
    return res.status(400).json({ error: 'No confirmed offer available to accept.' });
  }

  const updatedLot: ServerLot = {
    ...lot,
    indicative_price: lot.indicative_price,
    offer_status: 'CONFIRMED_ACCEPTED',
  };
  lots.set(lot.id, updatedLot);

  return res.json({ lot: updatedLot });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.use((_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

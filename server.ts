import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  analyzeDeviceWithGemini,
  enrichBenchmark,
  getBenchmarkForCategory,
  GRADE_MULTIPLIERS,
  priceBenchmarks,
} from './server/geminiAnalyze.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '12mb' }));

const VALID_DEDUCTION_REASONS = new Set([
  'WEIGHT_DISCREPANCY',
  'MISSING_COMPONENTS',
  'HAZARDOUS_DAMAGE',
]);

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

function isSafeProofUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/')
  );
}

app.post('/api/gemini/analyze', async (req, res) => {
  const result = await analyzeDeviceWithGemini((req.body ?? {}) as Record<string, unknown>);
  return res.status(result.status).json(result.body);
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

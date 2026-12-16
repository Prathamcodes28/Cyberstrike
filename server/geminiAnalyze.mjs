import { GoogleGenAI, Type } from '@google/genai';

export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export const GRADE_MULTIPLIERS = {
  GRADE_A: 1.0,
  GRADE_B: 0.75,
  GRADE_C: 0.55,
};

const nowMs = Date.now();

export const priceBenchmarks = [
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

export function enrichBenchmark(row) {
  return {
    ...row,
    is_stale: Date.now() - new Date(row.last_updated_at).getTime() > SEVEN_DAYS_MS,
  };
}

export function getBenchmarkForCategory(category) {
  const match = priceBenchmarks.find((b) => b.category === category);
  if (match) return enrichBenchmark(match);
  return {
    id: `pb-fallback-${String(category)}`,
    category: String(category),
    unit: 'per_kg',
    rate_per_unit: category === 'LARGE_EQUIPMENT' ? 61 : category === 'LIGHTING' ? 42 : 110,
    source_name: 'CPCB Benchmark Index Q4',
    last_updated_at: new Date().toISOString(),
    is_stale: false,
  };
}

export function parseDataUrlImage(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) return null;
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  return { mimeType, data: match[2] };
}

/**
 * Runs Gemini specification and image analysis for an e-waste device submission.
 * Shared by both the Express dev/prod server and the Vercel Serverless Function.
 */
export async function analyzeDeviceWithGemini(rawBody) {
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
  const geminiModel = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';

  if (!geminiApiKey) {
    return {
      status: 503,
      body: {
        error:
          'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in Vercel Project Settings > Environment Variables (or local .env) to enable AI valuation.',
      },
    };
  }

  const ai = new GoogleGenAI({
    apiKey: geminiApiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'ecotrace-ewaste',
      },
    },
  });

  const {
    category,
    weight_kg,
    unit_count,
    specifications,
    photo_url,
    condition_grade,
  } = rawBody ?? {};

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
  const parts = [];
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
              description:
                'One of IT_TELECOM, CONSUMER_APPLIANCES, SMALL_EQUIPMENT, LARGE_EQUIPMENT, LIGHTING, MEDICAL_LAB',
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
    const outGrade = GRADE_MULTIPLIERS[condition_grade]
      ? condition_grade
      : GRADE_MULTIPLIERS[parsed.condition_grade]
      ? parsed.condition_grade
      : 'GRADE_B';
    const multiplier = GRADE_MULTIPLIERS[outGrade];
    const effectiveWeight =
      Number(parsed.estimated_weight_kg) > 0 ? Number(parsed.estimated_weight_kg) : declaredWeight;
    const declaredQty = outBenchmark.unit === 'per_unit' ? declaredUnits : effectiveWeight;
    const grossIndicative = Number((outBenchmark.rate_per_unit * declaredQty * multiplier).toFixed(2));
    const companyCost = Math.max(
      120,
      Math.round(Number(parsed.estimated_company_cost_inr) || grossIndicative * 0.22 + 180)
    );
    const buyerEstimatedPrice = Number((grossIndicative + companyCost).toFixed(2));

    return {
      status: 200,
      body: {
        suggested_category: outCategory,
        estimated_weight_kg: Number(effectiveWeight.toFixed(1)),
        condition_grade: outGrade,
        recyclability_score: Math.min(100, Math.max(10, Number(parsed.recyclability_score) || 78)),
        hazard_flags: Array.isArray(parsed.hazard_flags)
          ? parsed.hazard_flags.slice(0, 5)
          : ['Li-ion Battery'],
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
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gemini analysis request failed.';
    return {
      status: 502,
      body: { error: message },
    };
  }
}

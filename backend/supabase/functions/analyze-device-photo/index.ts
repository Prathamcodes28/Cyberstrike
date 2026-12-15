// PS 03 — Intelligent E-Waste Lifecycle & Recycling Management Platform
// Edge Function: analyze-device-photo
// Analyzes an e-waste device photo via Gemini API and returns structured classification,
// estimated weight, hazard flags, and confidence score.

const DEVICE_CATEGORIES = [
  "IT_TELECOM",
  "CONSUMER_APPLIANCES",
  "SMALL_EQUIPMENT",
  "LARGE_EQUIPMENT",
  "LIGHTING",
  "MEDICAL_LAB",
] as const;

type DeviceCategory = (typeof DEVICE_CATEGORIES)[number];

interface AnalyzeRequest {
  photo_url?: string;
  image_base64?: string;
  photo_base64?: string;
  mime_type?: string;
}

interface AnalyzeResponse {
  suggested_category: DeviceCategory;
  estimated_weight_kg: number;
  hazard_flags: string[];
  confidence: number;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
    },
  });
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function parseDataUrl(
  dataUrl: string,
): { base64: string; mimeType: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/s);
  if (!match) return null;
  return {
    mimeType: match[1].trim() || "image/jpeg",
    base64: match[2].replace(/\s+/g, ""),
  };
}

async function resolveImagePayload(
  body: AnalyzeRequest,
): Promise<{ base64: string; mimeType: string }> {
  const rawBase64 = body.image_base64 ?? body.photo_base64;
  if (rawBase64 && typeof rawBase64 === "string") {
    const parsed = parseDataUrl(rawBase64);
    if (parsed) return parsed;
    return {
      base64: rawBase64.replace(/\s+/g, ""),
      mimeType: body.mime_type || "image/jpeg",
    };
  }

  if (!body.photo_url || typeof body.photo_url !== "string") {
    throw new HttpError(
      400,
      "Provide either 'photo_url' or 'image_base64' in the JSON request body.",
    );
  }

  const parsedDataUrl = parseDataUrl(body.photo_url);
  if (parsedDataUrl) {
    return parsedDataUrl;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(body.photo_url);
  } catch {
    throw new HttpError(400, "Invalid 'photo_url' format.");
  }

  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    throw new HttpError(400, "'photo_url' must use http or https protocol.");
  }

  const imageRes = await fetch(parsedUrl.toString(), {
    signal: AbortSignal.timeout(15_000),
  });
  if (!imageRes.ok) {
    throw new HttpError(
      422,
      `Failed to fetch image from photo_url (HTTP ${imageRes.status}).`,
    );
  }

  const contentTypeHeader = imageRes.headers.get("content-type") ?? "";
  const mimeType = contentTypeHeader.split(";")[0].trim().startsWith("image/")
    ? contentTypeHeader.split(";")[0].trim()
    : body.mime_type || "image/jpeg";

  const arrayBuffer = await imageRes.arrayBuffer();
  if (arrayBuffer.byteLength === 0) {
    throw new HttpError(422, "Fetched image is empty.");
  }
  if (arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
    throw new HttpError(413, "Image exceeds 10 MB maximum size.");
  }

  return {
    base64: bytesToBase64(new Uint8Array(arrayBuffer)),
    mimeType,
  };
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function normalizeResponse(raw: unknown): AnalyzeResponse {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;

  const rawCategory = String(data.suggested_category ?? "").toUpperCase();
  const suggestedCategory: DeviceCategory = DEVICE_CATEGORIES.includes(
    rawCategory as DeviceCategory,
  )
    ? (rawCategory as DeviceCategory)
    : "SMALL_EQUIPMENT";

  const rawWeight = Number(data.estimated_weight_kg);
  const estimatedWeightKg =
    Number.isFinite(rawWeight) && rawWeight > 0
      ? Math.round(rawWeight * 100) / 100
      : 1.0;

  const hazardFlags = Array.isArray(data.hazard_flags)
    ? data.hazard_flags
        .map((flag) => String(flag).trim().toLowerCase())
        .filter((flag) => flag.length > 0)
    : [];

  const rawConfidence = Number(data.confidence);
  const confidence = Number.isFinite(rawConfidence)
    ? Math.round(Math.min(1, Math.max(0, rawConfidence)) * 100) / 100
    : 0.5;

  return {
    suggested_category: suggestedCategory,
    estimated_weight_kg: estimatedWeightKg,
    hazard_flags: [...new Set(hazardFlags)],
    confidence,
  };
}

const SYSTEM_PROMPT = `You are an expert e-waste auditor aligned with CPCB / WEEE formal recycling categories.
Inspect the image of the electronic device or electrical equipment and output a strict JSON object with:
- suggested_category: one of [IT_TELECOM, CONSUMER_APPLIANCES, SMALL_EQUIPMENT, LARGE_EQUIPMENT, LIGHTING, MEDICAL_LAB]
  - IT_TELECOM: laptops, desktops, smartphones, tablets, routers, servers, monitors, printers
  - CONSUMER_APPLIANCES: TVs, audio systems, microwaves, washing machines, refrigerators, air conditioners
  - SMALL_EQUIPMENT: irons, toasters, fans, power tools, cameras, kettles, hair dryers
  - LARGE_EQUIPMENT: industrial machinery, vending machines, large photocopiers, solar panels
  - LIGHTING: CFLs, LED bulbs/tubes, fluorescent lamps, HID fixtures
  - MEDICAL_LAB: diagnostic devices, lab analyzers, patient monitors, thermometers
- estimated_weight_kg: realistic estimated mass of the pictured item in kilograms (positive number)
- hazard_flags: array of concise snake_case hazard identifiers present in this type of e-waste (for example: "li_ion_battery", "lead_solder", "mercury_vapor", "crt_leaded_glass", "refrigerant_gas", "pcb_capacitors", "cadmium_ni_cd", "biohazard_check"). Return [] if minimal hazard.
- confidence: model confidence between 0.0 and 1.0.`;

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed. Use POST." }, 405);
  }

  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) {
    return jsonResponse(
      { error: "Server misconfiguration: GEMINI_API_KEY secret is not set." },
      500,
    );
  }

  try {
    const body = (await req.json()) as AnalyzeRequest;
    const { base64, mimeType } = await resolveImagePayload(body);

    const model = Deno.env.get("GEMINI_MODEL") ?? "gemini-2.5-flash";
    const endpoint =
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    const geminiRes = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      signal: AbortSignal.timeout(25_000),
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_PROMPT }],
        },
        contents: [
          {
            role: "user",
            parts: [
              {
                text:
                  "Classify this e-waste item, estimate its weight in kg, and identify potential hazard flags.",
              },
              {
                inlineData: {
                  mimeType,
                  data: base64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              suggested_category: {
                type: "STRING",
                enum: [...DEVICE_CATEGORIES],
              },
              estimated_weight_kg: {
                type: "NUMBER",
              },
              hazard_flags: {
                type: "ARRAY",
                items: { type: "STRING" },
              },
              confidence: {
                type: "NUMBER",
              },
            },
            required: [
              "suggested_category",
              "estimated_weight_kg",
              "hazard_flags",
              "confidence",
            ],
          },
        },
      }),
    });

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return jsonResponse(
        {
          error: `Gemini API request failed (HTTP ${geminiRes.status}).`,
          details: errText.slice(0, 500),
        },
        502,
      );
    }

    const geminiJson = await geminiRes.json();
    const candidateText =
      geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!candidateText || typeof candidateText !== "string") {
      return jsonResponse(
        { error: "Gemini returned an empty or invalid response." },
        502,
      );
    }

    const parsed = JSON.parse(candidateText);
    return jsonResponse(normalizeResponse(parsed), 200);
  } catch (err) {
    if (err instanceof HttpError) {
      return jsonResponse({ error: err.message }, err.status);
    }
    if (err instanceof SyntaxError) {
      return jsonResponse(
        { error: "Invalid JSON in request body or model output." },
        400,
      );
    }
    const message = err instanceof Error ? err.message : "Unexpected error";
    return jsonResponse({ error: message }, 500);
  }
});

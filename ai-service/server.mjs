import express from "express";
import multer from "multer";
import cors from "cors";
import dotenv from "dotenv";
import { Client } from "@gradio/client";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const app = express();
const PORT = Number(process.env.AI_SERVICE_PORT || process.env.PORT || 3456);
const HF_TOKEN = process.env.HF_TOKEN?.trim() || undefined;
const ALLOWED_ORIGINS = (process.env.CORS_ALLOWED_ORIGINS || "http://localhost:5173,http://localhost:4173")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

const DEFAULT_GEMINI_MODELS = [
  "gemini-nano-banana-2.1",
  "gemini-3.1-flash-image",
  "gemini-2.5-flash-image",
];
const GEMINI_TIMEOUT_MS = 75_000;
const KEY_COOLDOWN_RATE_MS = 60_000;
const KEY_COOLDOWN_AUTH_MS = 10 * 60_000;

let geminiKeyCursor = 0;
const keyCooldownUntil = new Map();

function getGeminiKeys() {
  const raw = process.env.GEMINI_API_KEYS || "";
  const seen = new Set();
  const keys = [];
  for (const part of raw.split(/[\r\n,;]+/)) {
    const trimmed = part.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      keys.push(trimmed);
    }
  }
  return keys;
}

function getGeminiModels() {
  const raw = process.env.GEMINI_TRYON_MODELS?.trim();
  if (!raw) {
    return DEFAULT_GEMINI_MODELS;
  }
  const list = raw
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  return list.length > 0 ? list : DEFAULT_GEMINI_MODELS;
}

function maskKey(key) {
  if (key.length <= 8) return "***";
  return `${key.slice(0, 4)}...${key.slice(-4)}`;
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || ALLOWED_ORIGINS.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin not allowed by CORS: ${origin}`));
    },
  })
);
app.use(express.json());

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function getClientOptions() {
  return HF_TOKEN ? { hf_token: HF_TOKEN } : undefined;
}

function isSafeHttpUrl(raw) {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function normalizeImageMime(mime) {
  const lower = (mime || "").toLowerCase().split(";")[0].trim();
  if (lower === "image/png" || lower === "image/jpeg" || lower === "image/webp" || lower === "image/gif") {
    return lower;
  }
  if (lower === "image/jpg") {
    return "image/jpeg";
  }
  return "image/jpeg";
}

async function fetchRemoteImageBuffer(url) {
  if (!isSafeHttpUrl(url)) {
    throw new Error("Đường dẫn ảnh trang phục không hợp lệ (chỉ hỗ trợ http/https).");
  }
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Không tải được ảnh trang phục từ URL (${response.status}).`);
  }
  const contentType = response.headers.get("content-type") || "image/jpeg";
  if (!contentType.startsWith("image/")) {
    throw new Error("URL trang phục không trả về dữ liệu hình ảnh hợp lệ.");
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  return { buffer, mimeType: normalizeImageMime(contentType) };
}

async function runIdmVton(spaceId, personBlob, garmentBlob, garmentDes, steps) {
  const client = await Client.connect(spaceId, getClientOptions());
  const res = await client.predict("/tryon", {
    dict: { background: personBlob, layers: [], composite: null },
    garm_img: garmentBlob,
    garment_des: garmentDes || "fashion garment",
    is_checked: true,
    is_checked_crop: false,
    denoise_steps: steps,
    seed: 42,
  });
  const out = res.data?.[0];
  return typeof out === "string" ? out : out?.url;
}

async function runOotdHd(personBlob, garmentBlob, steps) {
  const client = await Client.connect("levihsu/OOTDiffusion", getClientOptions());
  const res = await client.predict("/process_hd", {
    vton_img: personBlob,
    garm_img: garmentBlob,
    n_samples: 1,
    n_steps: steps,
    image_scale: 2,
    seed: 42,
  });
  const first = Array.isArray(res.data?.[0]) ? res.data[0][0]?.image : res.data?.[0];
  return typeof first === "string" ? first : first?.url;
}

async function runOotdDc(personBlob, garmentBlob, category, steps) {
  const client = await Client.connect("levihsu/OOTDiffusion", getClientOptions());
  const catMap = {
    upper: "Upper-body",
    lower: "Lower-body",
    dress: "Dress",
  };
  const res = await client.predict("/process_dc", {
    vton_img: personBlob,
    garm_img: garmentBlob,
    category: catMap[category] || "Upper-body",
    n_samples: 1,
    n_steps: steps,
    image_scale: 2,
    seed: 42,
  });
  const first = Array.isArray(res.data?.[0]) ? res.data[0][0]?.image : res.data?.[0];
  return typeof first === "string" ? first : first?.url;
}

async function fetchImageAsDataUrl(url) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Không tải được ảnh kết quả từ AI (${res.status}).`);
  }
  const contentType = res.headers.get("content-type") || "image/png";
  const buffer = Buffer.from(await res.arrayBuffer());
  return `data:${contentType};base64,${buffer.toString("base64")}`;
}

function buildTryOnPrompt(category, garmentDescription) {
  const categoryDesc =
    category === "dress"
      ? "full-body dress or outfit"
      : category === "lower"
        ? "lower-body garment (pants, jeans, or skirt)"
        : "upper-body top, shirt, or jacket";
  const itemHint = garmentDescription ? ` (${garmentDescription})` : "";

  return (
    `Create a realistic, professional e-commerce virtual try-on photograph. ` +
    `Take the ${categoryDesc}${itemHint} from the second image and let the person from the first image wear it naturally. ` +
    `Preserve the person's exact face, skin tone, hairstyle, body pose, hands, and background from the first image. ` +
    `Ensure natural fabric drape, accurate garment colors/logos/patterns, realistic lighting, and clean shadows. ` +
    `Output only the final edited photograph.`
  );
}

function withTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} quá thời gian chờ (${Math.round(ms / 1000)}s).`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

function classifyGeminiError(err) {
  const msg = String(err?.message || err || "");
  const status = Number(err?.status || err?.code || 0);
  const upper = msg.toUpperCase();

  const isSafety =
    upper.includes("SAFETY") ||
    upper.includes("PROHIBITED") ||
    upper.includes("BLOCKED") ||
    upper.includes("RECITATION");

  const isModelNotFound =
    status === 404 ||
    upper.includes("NOT_FOUND") ||
    upper.includes("IS NOT FOUND") ||
    upper.includes("MODEL_NOT_FOUND") ||
    upper.includes("NOT SUPPORTED FOR");

  const isAuthError =
    status === 401 ||
    status === 403 ||
    upper.includes("API_KEY_INVALID") ||
    upper.includes("API KEY NOT VALID") ||
    upper.includes("PERMISSION_DENIED") ||
    upper.includes("UNAUTHENTICATED");

  const isRateOrQuota =
    status === 429 ||
    upper.includes("RESOURCE_EXHAUSTED") ||
    upper.includes("QUOTA") ||
    upper.includes("RATE_LIMIT") ||
    upper.includes("TOO MANY REQUESTS");

  return { msg, isSafety, isModelNotFound, isAuthError, isRateOrQuota };
}

function extractImageFromInteraction(interaction) {
  if (interaction?.output_image?.data) {
    return {
      data: interaction.output_image.data,
      mimeType: interaction.output_image.mime_type || "image/png",
    };
  }
  for (const step of interaction?.steps || []) {
    if (step?.type === "model_output") {
      for (const block of step.content || []) {
        if (block?.type === "image" && block.data) {
          return {
            data: block.data,
            mimeType: block.mime_type || "image/png",
          };
        }
      }
    }
  }
  return null;
}

function extractImageFromGenerateContent(response) {
  const candidate = response?.candidates?.[0];
  if (candidate?.finishReason && /SAFETY|PROHIBITED|BLOCKLIST/i.test(candidate.finishReason)) {
    throw new Error(`Gemini từ chối xử lý ảnh vì lý do an toàn (${candidate.finishReason}).`);
  }
  for (const part of candidate?.content?.parts || []) {
    if (part?.inlineData?.data) {
      return {
        data: part.inlineData.data,
        mimeType: part.inlineData.mimeType || "image/png",
      };
    }
  }
  return null;
}

async function callGeminiTryOnModel(apiKey, model, personData, garmentData, prompt) {
  const ai = new GoogleGenAI({ apiKey });
  const personB64 = personData.buffer.toString("base64");
  const garmentB64 = garmentData.buffer.toString("base64");

  if (model.includes("nano-banana") || model.includes("3.1-flash-image")) {
    const interaction = await withTimeout(
      ai.interactions.create({
        model,
        input: [
          { type: "image", mime_type: personData.mimeType, data: personB64 },
          { type: "image", mime_type: garmentData.mimeType, data: garmentB64 },
          { type: "text", text: prompt },
        ],
      }),
      GEMINI_TIMEOUT_MS,
      `Gemini (${model})`
    );
    const extracted = extractImageFromInteraction(interaction);
    if (!extracted) {
      throw new Error(`Gemini (${model}) không trả về dữ liệu ảnh.`);
    }
    return extracted;
  }

  const response = await withTimeout(
    ai.models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType: personData.mimeType, data: personB64 } },
            { inlineData: { mimeType: garmentData.mimeType, data: garmentB64 } },
            { text: prompt },
          ],
        },
      ],
      config: {
        responseModalities: ["IMAGE", "TEXT"],
      },
    }),
    GEMINI_TIMEOUT_MS,
    `Gemini (${model})`
  );

  const extracted = extractImageFromGenerateContent(response);
  if (!extracted) {
    throw new Error(`Gemini (${model}) không trả về dữ liệu ảnh.`);
  }
  return extracted;
}

async function runGeminiTryOnWithRotation(personData, garmentData, category, garmentDes) {
  const keys = getGeminiKeys();
  if (keys.length === 0) {
    const err = new Error(
      "Chưa cấu hình GEMINI_API_KEYS trong ai-service/.env. Vui lòng thêm key hoặc chọn chất lượng Tiêu chuẩn / Sắc nét cao."
    );
    err.statusCode = 400;
    throw err;
  }

  const now = Date.now();
  const startIdx = geminiKeyCursor % keys.length;
  geminiKeyCursor = (geminiKeyCursor + 1) % keys.length;

  const rotatedKeys = [];
  for (let i = 0; i < keys.length; i++) {
    rotatedKeys.push(keys[(startIdx + i) % keys.length]);
  }

  // Prefer keys that are not currently in cooldown; if all are in cooldown, try oldest-cooled-down last
  const availableKeys = rotatedKeys.filter((k) => (keyCooldownUntil.get(k) || 0) <= now);
  const cooledKeys = rotatedKeys
    .filter((k) => (keyCooldownUntil.get(k) || 0) > now)
    .sort((a, b) => (keyCooldownUntil.get(a) || 0) - (keyCooldownUntil.get(b) || 0));
  const orderedKeys = [...availableKeys, ...cooledKeys];

  const models = getGeminiModels();
  const prompt = buildTryOnPrompt(category, garmentDes);
  const errors = [];

  for (const key of orderedKeys) {
    const label = maskKey(key);
    for (const model of models) {
      try {
        console.log(`[AI Try-On] Trying Gemini ${model} with key ${label}...`);
        const out = await callGeminiTryOnModel(key, model, personData, garmentData, prompt);
        keyCooldownUntil.delete(key);
        return {
          modelUsed: `Gemini (${model})`,
          imageDataUrl: `data:${out.mimeType};base64,${out.data}`,
        };
      } catch (err) {
        const info = classifyGeminiError(err);
        console.warn(`[AI Try-On] Gemini ${model} failed on key ${label}: ${info.msg}`);
        errors.push(`[${label} · ${model}] ${info.msg}`);

        if (info.isSafety) {
          const safetyErr = new Error(
            "Ảnh hoặc yêu cầu bị bộ lọc an toàn của Gemini từ chối. Vui lòng thử ảnh người mẫu khác rõ nét và phù hợp hơn."
          );
          safetyErr.statusCode = 422;
          throw safetyErr;
        }
        if (info.isAuthError) {
          keyCooldownUntil.set(key, Date.now() + KEY_COOLDOWN_AUTH_MS);
          break; // Move to next key immediately
        }
        if (info.isRateOrQuota) {
          keyCooldownUntil.set(key, Date.now() + KEY_COOLDOWN_RATE_MS);
          break; // Move to next key immediately
        }
        if (info.isModelNotFound) {
          continue; // Try next fallback model on same key
        }
        // Other transient error: try next model or next key
      }
    }
  }

  const exhaustedErr = new Error(
    `Tất cả ${keys.length} Gemini API key đều đang hết hạn mức hoặc gặp lỗi. Vui lòng thử lại sau hoặc chuyển sang chế độ Tiêu chuẩn / Sắc nét cao.`
  );
  exhaustedErr.details = errors;
  exhaustedErr.statusCode = 502;
  throw exhaustedErr;
}

app.get("/api/health", (_req, res) => {
  const keys = getGeminiKeys();
  res.json({
    status: "ok",
    service: "DatSellerShop AI Virtual Try-On",
    hfTokenConfigured: Boolean(HF_TOKEN),
    geminiKeysCount: keys.length,
    geminiModels: getGeminiModels(),
    engines: ["auto", "gemini", "idm-vton", "ootd-hd", "ootd-dc", "nymbo"],
  });
});

app.post(
  "/api/tryon",
  upload.fields([
    { name: "personImage", maxCount: 1 },
    { name: "garmentImage", maxCount: 1 },
  ]),
  async (req, res) => {
    const startTime = Date.now();
    try {
      const personFile = req.files?.personImage?.[0];
      const garmentFile = req.files?.garmentImage?.[0];
      const garmentImageUrl = typeof req.body.garmentImageUrl === "string" ? req.body.garmentImageUrl.trim() : "";

      if (!personFile) {
        return res.status(400).json({
          success: false,
          error: "Vui lòng tải lên ảnh người mẫu (personImage).",
        });
      }

      if (!garmentFile && !garmentImageUrl) {
        return res.status(400).json({
          success: false,
          error: "Vui lòng cung cấp ảnh trang phục (file hoặc garmentImageUrl).",
        });
      }

      const personData = {
        buffer: personFile.buffer,
        mimeType: normalizeImageMime(personFile.mimetype),
      };

      const garmentData = garmentFile
        ? { buffer: garmentFile.buffer, mimeType: normalizeImageMime(garmentFile.mimetype) }
        : await fetchRemoteImageBuffer(garmentImageUrl);

      const engine = req.body.engine || "auto";
      const category = req.body.category || "upper";
      const rawQuality = req.body.quality;
      const quality = rawQuality === "gemini" ? "gemini" : rawQuality === "high" ? "high" : "standard";
      const steps = quality === "high" ? 30 : 20;
      const garmentDes = req.body.garmentDescription || "fashion garment";

      // Direct Gemini mode (selected via quality="gemini" or engine="gemini")
      if (quality === "gemini" || engine === "gemini") {
        try {
          const result = await runGeminiTryOnWithRotation(personData, garmentData, category, garmentDes);
          const elapsedSec = Number(((Date.now() - startTime) / 1000).toFixed(1));
          console.log(`[AI Try-On] SUCCESS via ${result.modelUsed} in ${elapsedSec}s`);
          return res.json({
            success: true,
            engineUsed: result.modelUsed,
            elapsedSec,
            imageDataUrl: result.imageDataUrl,
          });
        } catch (err) {
          return res.status(err.statusCode || 502).json({
            success: false,
            error: err.message || "Không thể xử lý thử đồ bằng Gemini.",
            details: err.details,
          });
        }
      }

      const personBlob = new Blob([personData.buffer], { type: personData.mimeType });
      const garmentBlob = new Blob([garmentData.buffer], { type: garmentData.mimeType });

      const pipelines = [];
      if (engine === "idm-vton") {
        pipelines.push({
          name: "yisol/IDM-VTON",
          fn: () => runIdmVton("yisol/IDM-VTON", personBlob, garmentBlob, garmentDes, steps),
        });
      } else if (engine === "nymbo") {
        pipelines.push({
          name: "Nymbo/Virtual-Try-On",
          fn: () => runIdmVton("Nymbo/Virtual-Try-On", personBlob, garmentBlob, garmentDes, steps),
        });
      } else if (engine === "ootd-hd") {
        pipelines.push({
          name: "levihsu/OOTDiffusion (HD)",
          fn: () => runOotdHd(personBlob, garmentBlob, steps),
        });
      } else if (engine === "ootd-dc") {
        pipelines.push({
          name: "levihsu/OOTDiffusion (Full-body)",
          fn: () => runOotdDc(personBlob, garmentBlob, category, steps),
        });
      } else {
        if (category === "lower" || category === "dress") {
          pipelines.push({
            name: "levihsu/OOTDiffusion (Full-body)",
            fn: () => runOotdDc(personBlob, garmentBlob, category, steps),
          });
          pipelines.push({
            name: "yisol/IDM-VTON",
            fn: () => runIdmVton("yisol/IDM-VTON", personBlob, garmentBlob, garmentDes, steps),
          });
        } else {
          pipelines.push({
            name: "yisol/IDM-VTON",
            fn: () => runIdmVton("yisol/IDM-VTON", personBlob, garmentBlob, garmentDes, steps),
          });
          pipelines.push({
            name: "levihsu/OOTDiffusion (HD)",
            fn: () => runOotdHd(personBlob, garmentBlob, steps),
          });
          pipelines.push({
            name: "Nymbo/Virtual-Try-On",
            fn: () => runIdmVton("Nymbo/Virtual-Try-On", personBlob, garmentBlob, garmentDes, steps),
          });
        }
      }

      const errors = [];
      for (const p of pipelines) {
        try {
          console.log(`[AI Try-On] Running ${p.name} (category=${category})...`);
          const imageUrl = await p.fn();
          if (!imageUrl) {
            throw new Error("Engine trả về URL ảnh rỗng.");
          }
          const imageDataUrl = await fetchImageAsDataUrl(imageUrl);
          const elapsedSec = Number(((Date.now() - startTime) / 1000).toFixed(1));
          console.log(`[AI Try-On] SUCCESS via ${p.name} in ${elapsedSec}s`);
          return res.json({
            success: true,
            engineUsed: p.name,
            elapsedSec,
            imageDataUrl,
          });
        } catch (err) {
          console.warn(`[AI Try-On] ${p.name} failed:`, err.message);
          errors.push(`${p.name}: ${err.message}`);
        }
      }

      // Automatic fallback to Gemini if all HuggingFace engines fail and Gemini keys are configured
      if (engine === "auto" && getGeminiKeys().length > 0) {
        try {
          console.log("[AI Try-On] All HuggingFace engines busy, falling back to Gemini Nano Banana...");
          const result = await runGeminiTryOnWithRotation(personData, garmentData, category, garmentDes);
          const elapsedSec = Number(((Date.now() - startTime) / 1000).toFixed(1));
          console.log(`[AI Try-On] SUCCESS via fallback ${result.modelUsed} in ${elapsedSec}s`);
          return res.json({
            success: true,
            engineUsed: result.modelUsed,
            elapsedSec,
            imageDataUrl: result.imageDataUrl,
          });
        } catch (geminiErr) {
          errors.push(`Gemini fallback: ${geminiErr.message}`);
        }
      }

      return res.status(502).json({
        success: false,
        error: "Tất cả AI engine đều đang bận hoặc tạm hết quota miễn phí. Vui lòng thử lại sau ít phút hoặc thêm HF_TOKEN / GEMINI_API_KEYS.",
        details: errors,
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: err.message || "Lỗi hệ thống khi xử lý thử đồ AI.",
      });
    }
  }
);

app.listen(PORT, () => {
  const keys = getGeminiKeys();
  console.log(`[DatSellerShop AI Service] Listening on http://localhost:${PORT} (Gemini keys: ${keys.length})`);
});

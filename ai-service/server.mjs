import { createHash } from "node:crypto";
import express from "express";
import multer from "multer";
import cors from "cors";
import dotenv from "dotenv";
import { Client } from "@gradio/client";

dotenv.config();

const app = express();
const PORT = Number(process.env.AI_SERVICE_PORT || process.env.PORT || 3456);
const HF_TOKEN_POOL = Array.from(
  new Set(
    [
      ...(process.env.HF_TOKENS || "").split(/[\s,;]+/),
      process.env.HF_TOKEN || "",
    ]
      .map((item) => item.trim())
      .filter(Boolean)
  )
);
const TOKEN_COOLDOWN_MS = 10 * 60 * 1000;
const tokenCooldownUntil = new Map();
let tokenCursor = 0;
const MAX_CACHE_ENTRIES = 40;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const tryOnCache = new Map();
const ALLOWED_ORIGINS = (process.env.CORS_ALLOWED_ORIGINS || "http://localhost:5173,http://localhost:4173")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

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

function getClientOptions(hfToken) {
  return hfToken ? { token: hfToken } : undefined;
}

function getCandidateTokens() {
  if (HF_TOKEN_POOL.length === 0) {
    return [undefined];
  }
  const now = Date.now();
  const rotated = [];
  for (let i = 0; i < HF_TOKEN_POOL.length; i += 1) {
    rotated.push(HF_TOKEN_POOL[(tokenCursor + i) % HF_TOKEN_POOL.length]);
  }
  tokenCursor = (tokenCursor + 1) % HF_TOKEN_POOL.length;

  const ready = rotated.filter((token) => (tokenCooldownUntil.get(token) ?? 0) <= now);
  if (ready.length > 0) {
    return ready;
  }
  return [...rotated].sort(
    (a, b) => (tokenCooldownUntil.get(a) ?? 0) - (tokenCooldownUntil.get(b) ?? 0)
  );
}

function isQuotaError(message) {
  return /ZeroGPU quota|exceeded|429|rate limit/i.test(message || "");
}

function markTokenCooldown(token) {
  if (token) {
    tokenCooldownUntil.set(token, Date.now() + TOKEN_COOLDOWN_MS);
  }
}

function isSafeHttpUrl(raw) {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

async function fetchRemoteImageAsBlob(url) {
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
  return new Blob([buffer], { type: contentType });
}

async function runIdmVton(spaceId, personBlob, garmentBlob, garmentDes, steps, hfToken) {
  const client = await Client.connect(spaceId, getClientOptions(hfToken));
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

async function runOotdHd(personBlob, garmentBlob, steps, hfToken) {
  const client = await Client.connect("levihsu/OOTDiffusion", getClientOptions(hfToken));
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

async function runOotdDc(personBlob, garmentBlob, category, steps, hfToken) {
  const client = await Client.connect("levihsu/OOTDiffusion", getClientOptions(hfToken));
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

function normalizeGarmentDescription(rawDesc, category) {
  const trimmed = (rawDesc || "").trim();
  if (trimmed.length >= 3 && /^[\x20-\x7E]+$/.test(trimmed)) {
    return trimmed;
  }

  const text = trimmed.toLowerCase();
  const adjectives = [];
  if (/(đen|black)/.test(text)) adjectives.push("black");
  else if (/(trắng|white)/.test(text)) adjectives.push("white");
  else if (/(navy|xanh đậm|xanh than)/.test(text)) adjectives.push("navy blue");
  else if (/(xanh lá|green|rêu)/.test(text)) adjectives.push("green");
  else if (/(xanh|blue)/.test(text)) adjectives.push("blue");
  else if (/(đỏ|red|đô)/.test(text)) adjectives.push("red");
  else if (/(hồng|pink)/.test(text)) adjectives.push("pink");
  else if (/(tím|purple)/.test(text)) adjectives.push("purple");
  else if (/(vàng|yellow)/.test(text)) adjectives.push("yellow");
  else if (/(nâu|brown)/.test(text)) adjectives.push("brown");
  else if (/(xám|ghi|grey|gray)/.test(text)) adjectives.push("gray");
  else if (/(be|beige|kem)/.test(text)) adjectives.push("beige");

  if (/(rộng|oversize|oversized|form rộng)/.test(text)) adjectives.push("oversized");
  if (/(ôm|body|slim)/.test(text)) adjectives.push("fitted");
  if (/(dài tay|tay dài|long sleeve)/.test(text)) adjectives.push("long sleeve");
  if (/(ngắn tay|tay ngắn|cộc tay|short sleeve)/.test(text)) adjectives.push("short sleeve");
  if (/(sát nách|không tay|sleeveless)/.test(text)) adjectives.push("sleeveless");

  if (/(ren|lace)/.test(text)) adjectives.push("lace");
  if (/(móc|crochet)/.test(text)) adjectives.push("crochet");
  if (/(len|dệt kim|knit)/.test(text)) adjectives.push("knit");
  if (/(lụa|silk|satin)/.test(text)) adjectives.push("silk");
  if (/(linen|đũi)/.test(text)) adjectives.push("linen");
  if (/(da|leather)/.test(text)) adjectives.push("leather");
  if (/(xếp ly|pleated)/.test(text)) adjectives.push("pleated");
  if (/(hoa|floral)/.test(text)) adjectives.push("floral");
  if (/(sọc|kẻ|striped|caro|plaid|zebra|họa tiết)/.test(text)) adjectives.push("patterned");

  let noun = "";
  if (/(jumpsuit|yếm liền)/.test(text)) {
    noun = "jumpsuit";
  } else if (/(maxi)/.test(text)) {
    noun = "maxi dress";
  } else if (/(đầm|váy liền|dress)/.test(text) || category === "dress") {
    noun = "mini dress";
  } else if (/(chân váy|skirt)/.test(text)) {
    noun = "skirt";
  } else if (/(jean|denim)/.test(text)) {
    noun = "denim jeans";
  } else if (/(short|đùi)/.test(text)) {
    noun = "shorts";
  } else if (/(quần|trouser|kaki|culottes|baggy|jogger)/.test(text) || category === "lower") {
    noun = "trousers";
  } else if (/(blazer)/.test(text)) {
    noun = "blazer jacket";
  } else if (/(hoodie)/.test(text)) {
    noun = "hoodie";
  } else if (/(cardigan)/.test(text)) {
    noun = "cardigan";
  } else if (/(khoác|jacket|bomber|vest)/.test(text)) {
    noun = "jacket";
  } else if (/(polo)/.test(text)) {
    noun = "polo shirt";
  } else if (/(sơ mi|shirt)/.test(text)) {
    noun = "button-up shirt";
  } else if (/(kiểu|blouse)/.test(text)) {
    noun = "blouse";
  } else if (/(croptop|crop top)/.test(text)) {
    noun = "crop top";
  } else if (/(hai dây|camisole)/.test(text)) {
    noun = "camisole top";
  } else if (/(len|sweater)/.test(text)) {
    noun = "sweater";
  } else if (/(thun|phông|tee|t-shirt)/.test(text)) {
    noun = "t-shirt";
  } else {
    noun = "fashion top";
  }

  return [...adjectives, noun].join(" ").trim();
}

function hashBuffer(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function parseRetryAfterSeconds(errors) {
  const joined = (errors || []).join(" ");
  const match = joined.match(/Try again in (\d+):(\d+):(\d+)/i);
  if (match) {
    const total = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
    if (Number.isFinite(total) && total > 0) {
      return Math.min(Math.max(total, 15), 120);
    }
  }
  return 60;
}

function buildCacheKey({ personHash, garmentKey, engine, category, quality, garmentDes }) {
  return createHash("sha256")
    .update(JSON.stringify({ personHash, garmentKey, engine, category, quality, garmentDes }))
    .digest("hex");
}

function getCachedResult(key) {
  const entry = tryOnCache.get(key);
  if (!entry) {
    return null;
  }
  if (Date.now() - entry.createdAt > CACHE_TTL_MS) {
    tryOnCache.delete(key);
    return null;
  }
  tryOnCache.delete(key);
  tryOnCache.set(key, entry);
  return entry;
}

function setCachedResult(key, value) {
  if (tryOnCache.has(key)) {
    tryOnCache.delete(key);
  } else if (tryOnCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = tryOnCache.keys().next().value;
    if (oldestKey !== undefined) {
      tryOnCache.delete(oldestKey);
    }
  }
  tryOnCache.set(key, { ...value, createdAt: Date.now() });
}

app.get("/api/health", (_req, res) => {
  const now = Date.now();
  const activeTokens = HF_TOKEN_POOL.filter((t) => (tokenCooldownUntil.get(t) ?? 0) <= now).length;
  res.json({
    status: "ok",
    service: "DatSellerShop AI Virtual Try-On",
    hfTokenConfigured: HF_TOKEN_POOL.length > 0,
    hfTokenCount: HF_TOKEN_POOL.length,
    hfActiveTokenCount: activeTokens,
    cacheSize: tryOnCache.size,
    engines: ["auto", "idm-vton", "ootd-hd", "ootd-dc", "nymbo"],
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

      const engine = req.body.engine || "auto";
      const category = req.body.category || "upper";
      const quality = req.body.quality === "high" ? "high" : "standard";
      const steps = quality === "high" ? 30 : 20;
      const garmentDes = normalizeGarmentDescription(req.body.garmentDescription, category);

      const personHash = hashBuffer(personFile.buffer);
      const garmentKey = garmentFile ? `file:${hashBuffer(garmentFile.buffer)}` : `url:${garmentImageUrl}`;
      const cacheKey = buildCacheKey({ personHash, garmentKey, engine, category, quality, garmentDes });
      const cached = getCachedResult(cacheKey);
      if (cached) {
        const elapsedSec = Number(((Date.now() - startTime) / 1000).toFixed(2));
        console.log(`[AI Try-On] CACHE HIT (${cached.engineUsed}) in ${elapsedSec}s`);
        return res.json({
          success: true,
          cached: true,
          engineUsed: cached.engineUsed,
          elapsedSec,
          imageDataUrl: cached.imageDataUrl,
        });
      }

      const personBlob = new Blob([personFile.buffer], {
        type: personFile.mimetype || "image/jpeg",
      });

      const garmentBlob = garmentFile
        ? new Blob([garmentFile.buffer], { type: garmentFile.mimetype || "image/jpeg" })
        : await fetchRemoteImageAsBlob(garmentImageUrl);

      const pipelines = [];
      if (engine === "idm-vton") {
        pipelines.push({
          name: "yisol/IDM-VTON",
          fn: (hfToken) => runIdmVton("yisol/IDM-VTON", personBlob, garmentBlob, garmentDes, steps, hfToken),
        });
      } else if (engine === "nymbo") {
        pipelines.push({
          name: "Nymbo/Virtual-Try-On",
          fn: (hfToken) => runIdmVton("Nymbo/Virtual-Try-On", personBlob, garmentBlob, garmentDes, steps, hfToken),
        });
      } else if (engine === "ootd-hd") {
        pipelines.push({
          name: "levihsu/OOTDiffusion (HD)",
          fn: (hfToken) => runOotdHd(personBlob, garmentBlob, steps, hfToken),
        });
      } else if (engine === "ootd-dc") {
        pipelines.push({
          name: "levihsu/OOTDiffusion (Full-body)",
          fn: (hfToken) => runOotdDc(personBlob, garmentBlob, category, steps, hfToken),
        });
      } else {
        if (category === "lower") {
          pipelines.push({
            name: "levihsu/OOTDiffusion (Full-body)",
            fn: (hfToken) => runOotdDc(personBlob, garmentBlob, category, steps, hfToken),
          });
        } else if (category === "dress") {
          pipelines.push({
            name: "yisol/IDM-VTON",
            fn: (hfToken) => runIdmVton("yisol/IDM-VTON", personBlob, garmentBlob, garmentDes, steps, hfToken),
          });
          pipelines.push({
            name: "levihsu/OOTDiffusion (Full-body)",
            fn: (hfToken) => runOotdDc(personBlob, garmentBlob, category, steps, hfToken),
          });
          pipelines.push({
            name: "Nymbo/Virtual-Try-On",
            fn: (hfToken) => runIdmVton("Nymbo/Virtual-Try-On", personBlob, garmentBlob, garmentDes, steps, hfToken),
          });
        } else {
          pipelines.push({
            name: "yisol/IDM-VTON",
            fn: (hfToken) => runIdmVton("yisol/IDM-VTON", personBlob, garmentBlob, garmentDes, steps, hfToken),
          });
          pipelines.push({
            name: "levihsu/OOTDiffusion (HD)",
            fn: (hfToken) => runOotdHd(personBlob, garmentBlob, steps, hfToken),
          });
          pipelines.push({
            name: "Nymbo/Virtual-Try-On",
            fn: (hfToken) => runIdmVton("Nymbo/Virtual-Try-On", personBlob, garmentBlob, garmentDes, steps, hfToken),
          });
        }
      }

      const errors = [];
      const candidateTokens = getCandidateTokens();
      for (const p of pipelines) {
        for (let idx = 0; idx < candidateTokens.length; idx += 1) {
          const hfToken = candidateTokens[idx];
          const tokenTag = hfToken ? `token#${HF_TOKEN_POOL.indexOf(hfToken) + 1}` : "anon";
          try {
            console.log(`[AI Try-On] Running ${p.name} (category=${category}, ${tokenTag})...`);
            const imageUrl = await p.fn(hfToken);
            if (!imageUrl) {
              throw new Error("Engine trả về URL ảnh rỗng.");
            }
            const imageDataUrl = await fetchImageAsDataUrl(imageUrl);
            setCachedResult(cacheKey, { engineUsed: p.name, imageDataUrl });
            const elapsedSec = Number(((Date.now() - startTime) / 1000).toFixed(1));
            console.log(`[AI Try-On] SUCCESS via ${p.name} (${tokenTag}) in ${elapsedSec}s`);
            return res.json({
              success: true,
              cached: false,
              engineUsed: p.name,
              elapsedSec,
              imageDataUrl,
            });
          } catch (err) {
            const message = err?.message || String(err);
            console.warn(`[AI Try-On] ${p.name} (${tokenTag}) failed:`, message);
            errors.push(`${p.name} (${tokenTag}): ${message}`);
            if (isQuotaError(message)) {
              markTokenCooldown(hfToken);
              continue;
            }
            break;
          }
        }
      }

      const retryAfterSeconds = parseRetryAfterSeconds(errors);
      return res.status(503).json({
        success: false,
        code: "OVERLOADED",
        retryAfterSeconds,
        error: `Hệ thống thử đồ AI đang quá tải, vui lòng đợi ${retryAfterSeconds} giây rồi thử lại.`,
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
  console.log(`[DatSellerShop AI Service] Listening on http://localhost:${PORT}`);
});

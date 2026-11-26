import express from "express";
import multer from "multer";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { Client } from "@gradio/client";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.AI_SERVICE_PORT || process.env.PORT || 3456);
const HF_TOKEN = process.env.HF_TOKEN?.trim() || undefined;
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
app.use("/samples", express.static(path.join(__dirname, "samples")));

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

async function runIdmVton(spaceId, personBlob, garmentBlob, garmentDes) {
  const client = await Client.connect(spaceId, getClientOptions());
  const res = await client.predict("/tryon", {
    dict: { background: personBlob, layers: [], composite: null },
    garm_img: garmentBlob,
    garment_des: garmentDes || "fashion garment",
    is_checked: true,
    is_checked_crop: false,
    denoise_steps: 25,
    seed: 42,
  });
  const out = res.data?.[0];
  return typeof out === "string" ? out : out?.url;
}

async function runOotdHd(personBlob, garmentBlob) {
  const client = await Client.connect("levihsu/OOTDiffusion", getClientOptions());
  const res = await client.predict("/process_hd", {
    vton_img: personBlob,
    garm_img: garmentBlob,
    n_samples: 1,
    n_steps: 20,
    image_scale: 2,
    seed: 42,
  });
  const first = Array.isArray(res.data?.[0]) ? res.data[0][0]?.image : res.data?.[0];
  return typeof first === "string" ? first : first?.url;
}

async function runOotdDc(personBlob, garmentBlob, category) {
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
    n_steps: 20,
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

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "DatSellerShop AI Virtual Try-On",
    hfTokenConfigured: Boolean(HF_TOKEN),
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

      const personBlob = new Blob([personFile.buffer], {
        type: personFile.mimetype || "image/jpeg",
      });

      const garmentBlob = garmentFile
        ? new Blob([garmentFile.buffer], { type: garmentFile.mimetype || "image/jpeg" })
        : await fetchRemoteImageAsBlob(garmentImageUrl);

      const engine = req.body.engine || "auto";
      const category = req.body.category || "upper";
      const garmentDes = req.body.garmentDescription || "fashion garment";

      const pipelines = [];
      if (engine === "idm-vton") {
        pipelines.push({
          name: "yisol/IDM-VTON",
          fn: () => runIdmVton("yisol/IDM-VTON", personBlob, garmentBlob, garmentDes),
        });
      } else if (engine === "nymbo") {
        pipelines.push({
          name: "Nymbo/Virtual-Try-On",
          fn: () => runIdmVton("Nymbo/Virtual-Try-On", personBlob, garmentBlob, garmentDes),
        });
      } else if (engine === "ootd-hd") {
        pipelines.push({
          name: "levihsu/OOTDiffusion (HD)",
          fn: () => runOotdHd(personBlob, garmentBlob),
        });
      } else if (engine === "ootd-dc") {
        pipelines.push({
          name: "levihsu/OOTDiffusion (Full-body)",
          fn: () => runOotdDc(personBlob, garmentBlob, category),
        });
      } else {
        if (category === "lower" || category === "dress") {
          pipelines.push({
            name: "levihsu/OOTDiffusion (Full-body)",
            fn: () => runOotdDc(personBlob, garmentBlob, category),
          });
          pipelines.push({
            name: "yisol/IDM-VTON",
            fn: () => runIdmVton("yisol/IDM-VTON", personBlob, garmentBlob, garmentDes),
          });
        } else {
          pipelines.push({
            name: "yisol/IDM-VTON",
            fn: () => runIdmVton("yisol/IDM-VTON", personBlob, garmentBlob, garmentDes),
          });
          pipelines.push({
            name: "levihsu/OOTDiffusion (HD)",
            fn: () => runOotdHd(personBlob, garmentBlob),
          });
          pipelines.push({
            name: "Nymbo/Virtual-Try-On",
            fn: () => runIdmVton("Nymbo/Virtual-Try-On", personBlob, garmentBlob, garmentDes),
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

      return res.status(502).json({
        success: false,
        error: "Tất cả AI engine đều đang bận hoặc tạm hết quota miễn phí. Vui lòng thử lại sau ít phút hoặc thêm HF_TOKEN.",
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

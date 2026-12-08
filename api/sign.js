import { v2 as cloudinary } from "cloudinary";
import { randomUUID } from "node:crypto";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",").map(x => x.trim()).filter(Boolean);

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ success: false, error: "Method not allowed" });
  }

  const origin = req.headers.origin;
  if (allowedOrigins.length && origin && !allowedOrigins.includes(origin)) {
    return res.status(403).json({ success: false, error: "Origin not allowed" });
  }

  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    return res.status(500).json({ success: false, error: "Cloudinary environment variables belum lengkap" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const kind = body.kind;
    if (!["image", "audio"].includes(kind)) {
      return res.status(400).json({ success: false, error: "Jenis file tidak valid" });
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "vortex-uploader";
    const public_id = `${kind}_${randomUUID()}`;
    const resource_type = kind === "image" ? "image" : "video";

    const params = { folder, public_id, timestamp };
    const signature = cloudinary.utils.api_sign_request(params, CLOUDINARY_API_SECRET);

    return res.status(200).json({
      success: true,
      cloudName: CLOUDINARY_CLOUD_NAME,
      apiKey: CLOUDINARY_API_KEY,
      timestamp,
      folder,
      public_id,
      resourceType: resource_type,
      signature
    });
  } catch {
    return res.status(400).json({ success: false, error: "Permintaan tidak valid" });
  }
}

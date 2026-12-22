// Stores photos on Cloudinary. Without keys the small data URL is kept in the database instead.
const { createHash } = require("crypto");

async function upload(image, folder) {
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  if (!image || !cloud || !key || !secret) return image || "";

  const params = { folder: `ecocollect/${folder}`, timestamp: String(Math.floor(Date.now() / 1000)) };
  const signature = createHash("sha1").update(`folder=${params.folder}&timestamp=${params.timestamp}${secret}`).digest("hex");
  const base = process.env.CLOUDINARY_API_URL || "https://api.cloudinary.com";
  const fail = () => Object.assign(new Error("The image could not be uploaded. Please try again."), { status: 502, expose: true });

  const res = await fetch(`${base}/v1_1/${cloud}/image/upload`, {
    method: "POST",
    body: new URLSearchParams({ ...params, file: image, api_key: key, signature }),
    signal: AbortSignal.timeout(30_000),
  }).catch(() => { throw fail(); });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.secure_url) {
    console.error("Cloudinary:", data.error?.message || res.status);
    throw fail();
  }
  return data.secure_url;
}

module.exports = { upload };

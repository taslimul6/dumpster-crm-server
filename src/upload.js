// Stores photos on Vercel Blob. Without the token the small data URL is kept in the database instead.
const { put } = require("@vercel/blob");

async function upload(image, folder) {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!image || !token) return image || "";

  const [, type, data] = image.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  try {
    const blob = await put(`ecocollect/${folder}/photo.${type.split("/")[1]}`, Buffer.from(data, "base64"), {
      access: "public",
      addRandomSuffix: true,
      contentType: type,
      token,
      abortSignal: AbortSignal.timeout(30_000),
    });
    return blob.url;
  } catch (err) {
    console.error("Blob:", err.message);
    throw Object.assign(new Error("The image could not be uploaded. Please try again."), { status: 502, expose: true });
  }
}

module.exports = { upload };

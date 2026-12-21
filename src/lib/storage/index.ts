import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";

/**
 * Where uploaded images go, behind one function.
 *
 *   Cloudinary  - when CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and
 *                 CLOUDINARY_API_SECRET are all set. The returned URL is
 *                 res.cloudinary.com, already allowed in next.config.
 *   Postgres    - otherwise: the StoredFile table, served from
 *                 /uploads/f/<name>. Works from any copy of the app.
 *
 * Callers only ever see a URL, so switching backends is setting three
 * environment variables; files already stored stay where they are.
 */

export type ImageKind = "jpg" | "png" | "webp";

const MIME: Record<ImageKind, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export function storageBackend(): "cloudinary" | "database" {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  return CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET
    ? "cloudinary"
    : "database";
}

function uniqueName(prefix: string, kind: ImageKind) {
  const safe = prefix.toLowerCase().replace(/[^a-z0-9-]+/g, "-").slice(0, 60) || "file";
  return `${safe}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${kind}`;
}

async function toDatabase(bytes: Uint8Array, kind: ImageKind, prefix: string) {
  const name = uniqueName(prefix, kind);
  await db.storedFile.create({
    data: { name, type: MIME[kind], size: bytes.length, data: Buffer.from(bytes) },
  });
  return `/uploads/f/${name}`;
}

async function toCloudinary(bytes: Uint8Array, kind: ImageKind, prefix: string) {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME!;
  const key = process.env.CLOUDINARY_API_KEY!;
  const secret = process.env.CLOUDINARY_API_SECRET!;
  const folder = process.env.CLOUDINARY_FOLDER || "epro";
  const publicId = uniqueName(prefix, kind).replace(/\.[a-z]+$/, "");
  const timestamp = Math.floor(Date.now() / 1000);

  // Signed upload: parameters sorted, joined, secret appended, SHA-1.
  const toSign = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${secret}`;
  const signature = createHash("sha1").update(toSign).digest("hex");

  const form = new FormData();
  form.set("file", new Blob([Buffer.from(bytes)], { type: MIME[kind] }), `${publicId}.${kind}`);
  form.set("api_key", key);
  form.set("timestamp", String(timestamp));
  form.set("folder", folder);
  form.set("public_id", publicId);
  form.set("signature", signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, {
    method: "POST",
    body: form,
  });
  const body = (await res.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } };
  if (!res.ok || !body.secure_url)
    throw new Error(`Cloudinary refused the upload: ${body.error?.message ?? res.status}`);
  return body.secure_url;
}

/** Stores an image and returns the URL to save on the row. */
export async function storeImage(bytes: Uint8Array, kind: ImageKind, prefix: string): Promise<string> {
  return storageBackend() === "cloudinary"
    ? toCloudinary(bytes, kind, prefix)
    : toDatabase(bytes, kind, prefix);
}

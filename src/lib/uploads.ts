import { db } from "@/lib/db";

/**
 * Where uploaded files live.
 *
 * Photos go into the database (StoredFile) and are served from
 * /uploads/f/<name>. Written to disk instead, a photo uploaded from a
 * laptop running against the live database landed on the laptop, and
 * one uploaded in production was never served - Next only serves what
 * was in public/ at build time. In the database it is wherever the
 * shop is, whichever copy of the app uploaded it.
 *
 * Videos are too big for that and still go to disk (public/uploads),
 * which is why they keep the laptop check below.
 */
export const UPLOAD_ROOT = "public/uploads";

const IMAGE_TYPES = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
} as const;

export type ImageKind = keyof typeof IMAGE_TYPES;

/** Saves an image in the database and returns the URL to use for it. */
export async function saveImage(
  bytes: Uint8Array,
  kind: ImageKind,
  prefix: string,
): Promise<string> {
  const safe = prefix.toLowerCase().replace(/[^a-z0-9-]+/g, "-").slice(0, 60);
  const name = `${safe}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${kind}`;
  await db.storedFile.create({
    data: {
      name,
      type: IMAGE_TYPES[kind],
      size: bytes.length,
      data: Buffer.from(bytes),
    },
  });
  return `/uploads/f/${name}`;
}

/** For files that still go to disk: refuse on a laptop pointed at the live database. */
export function diskUploadBlockedReason(): string | null {
  if (process.env.NODE_ENV === "production") return null;

  let host = "";
  try {
    host = new URL(process.env.DATABASE_URL ?? "").hostname;
  } catch {
    return null;
  }
  const local = ["localhost", "127.0.0.1", "::1", ""].includes(host);
  return local
    ? null
    : "Videos uploaded from this computer would be missing on the live site. Upload videos from the live admin panel.";
}

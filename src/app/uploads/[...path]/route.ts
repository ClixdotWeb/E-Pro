import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { UPLOAD_ROOT } from "@/lib/uploads";

/**
 * Serves files uploaded from the dashboard: photos from the database
 * (/uploads/f/...), videos from public/uploads on disk.
 *
 * Next.js only serves what was in public/ when the app was built, so
 * a photo uploaded afterwards - every one, in production - was saved
 * to the volume and then answered with a 404. Files that did exist
 * at build time are still served by Next directly; this only sees the
 * rest.
 */

const TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

export async function GET(
  req: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const parts = (await params).path;

  // Photos kept in the database: /uploads/f/<name>
  if (parts.length === 2 && parts[0] === "f") {
    const stored = await db.storedFile.findUnique({
      where: { name: parts[1] },
      select: { type: true, data: true },
    });
    if (!stored) return new Response("Not found", { status: 404 });
    return new Response(new Uint8Array(stored.data), {
      headers: {
        "Content-Type": stored.type,
        "Content-Length": String(stored.data.length),
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  }
  const root = path.resolve(UPLOAD_ROOT);
  const file = path.resolve(root, ...parts);
  const type = TYPES[path.extname(file).toLowerCase()];

  // Nothing outside the uploads folder, and only the kinds we write.
  if (!file.startsWith(root + path.sep) || !type)
    return new Response("Not found", { status: 404 });

  let size: number;
  try {
    const s = await stat(file);
    if (!s.isFile()) return new Response("Not found", { status: 404 });
    size = s.size;
  } catch {
    return new Response("Not found", { status: 404 });
  }

  const headers: Record<string, string> = {
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    // Every upload gets a new, timestamped name, so it never changes.
    "Cache-Control": "public, max-age=31536000, immutable",
  };

  // Videos are fetched in ranges; Safari will not play them otherwise.
  let start = 0;
  let end = size - 1;
  let status = 200;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (range) {
    start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}` },
      });
    status = 206;
    headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  }
  headers["Content-Length"] = String(end - start + 1);

  const stream = createReadStream(file, { start, end });

  return new Response(
    new ReadableStream({
      start(controller) {
        stream.on("data", (chunk) => controller.enqueue(new Uint8Array(chunk as Buffer)));
        stream.on("end", () => controller.close());
        stream.on("error", (e) => controller.error(e));
      },
      cancel() {
        stream.destroy();
      },
    }),
    { status, headers },
  );
}

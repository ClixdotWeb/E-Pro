import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { currentStaff, isStaffRole } from "@/auth";
import { UPLOAD_ROOT, diskUploadBlockedReason, saveImage } from "@/lib/uploads";

// A route rather than a Server Action: hero videos run to 45MB and
// an action's body limit applies to every action on the site.
const DIR = `${UPLOAD_ROOT}/site`;
const MAX_IMAGE = 8 * 1024 * 1024;
const MAX_VIDEO = 80 * 1024 * 1024;

function sniff(b: Uint8Array): "jpg" | "png" | "webp" | "mp4" | "webm" | null {
  const ascii = (i: number, s: string) =>
    String.fromCharCode(...b.slice(i, i + s.length)) === s;
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b[0] === 0x89 && ascii(1, "PNG")) return "png";
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) return "webp";
  if (ascii(4, "ftyp")) return "mp4";
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "webm";
  return null;
}

export async function POST(req: Request) {
  const me = await currentStaff();
  if (!me || !isStaffRole(me.role))
    return Response.json({ error: "Sign in as staff first." }, { status: 401 });


  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_VIDEO + 1024 * 1024)
    return Response.json({ error: "That file is over 80 MB." }, { status: 413 });

  const file = (await req.formData()).get("file");
  if (!(file instanceof File) || file.size === 0)
    return Response.json({ error: "No file came through." }, { status: 400 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniff(bytes);
  if (!kind)
    return Response.json(
      { error: "Only JPG, PNG, WebP, MP4 or WebM files can be used." },
      { status: 400 },
    );

  const isVideo = kind === "mp4" || kind === "webm";
  if (bytes.length > (isVideo ? MAX_VIDEO : MAX_IMAGE))
    return Response.json(
      { error: isVideo ? "That video is over 80 MB." : "That image is over 8 MB." },
      { status: 413 },
    );

  // Photos go to the database, so they work from any copy of the app.
  if (kind !== "mp4" && kind !== "webm")
    return Response.json({ url: await saveImage(bytes, kind, "site") });

  const blocked = diskUploadBlockedReason();
  if (blocked) return Response.json({ error: blocked }, { status: 409 });

  await mkdir(DIR, { recursive: true });
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${kind}`;
  await writeFile(path.join(DIR, name), bytes);

  return Response.json({ url: `/uploads/site/${name}` });
}

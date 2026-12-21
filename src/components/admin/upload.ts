/** Browser side of /api/admin/upload: send one file, get its URL back. */
export async function uploadFile(file: File): Promise<{ url: string } | { error: string }> {
  const form = new FormData();
  form.set("file", file);
  try {
    const res = await fetch("/api/admin/upload", { method: "POST", body: form });
    const body = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
    if (!res.ok || !body.url) return { error: body.error ?? `Upload failed (${res.status}).` };
    return { url: body.url };
  } catch {
    return { error: "Upload failed - check the connection and try again." };
  }
}

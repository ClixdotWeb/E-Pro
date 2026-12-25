"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  finishBulkImport,
  importBulkDesign,
  validateBulkDesigns,
} from "@/app/admin/actions";
import { uploadFile } from "./upload";
import { collectionFinder, groupFolder } from "@/lib/bulk-folder";

/**
 * Bulk design upload.
 *
 * Pick many photos (or a whole folder), say which collection and which
 * categories they are for, press Check, then Import. Nothing is saved
 * by Check - it is the dry run, and every row shows what is wrong with
 * it before a single file is uploaded.
 *
 * How files become designs:
 *  - one design per file name: "Forged Carbon.jpg" -> "Forged Carbon"
 *  - "Forged Carbon - mockup.jpg", "... - layout.jpg", "... - listing.jpg"
 *    join the design of that name as a typed photo
 *  - a folder named after a collection ("Texture/") puts its files there
 *  - an optional CSV (file,name,collection,categories) overrides any of
 *    it per file; categories are separated by | or ;
 */

type Option = { slug: string; name: string };
type ShopCategory = Option & { models: number };
type Collection = Option & { deviceSlugs?: string[] };

type Group = {
  key: string;
  name: string;
  collection: string;
  categories: string[];
  main: File | null;
  extras: { file: File; role: string; device?: string | null }[];
  problems: string[];
  checked: boolean;
  /** from a skin type / design folder: an existing design gets its photos replaced */
  fromFolder?: boolean;
  /** the dry run found this design on the site already */
  update?: boolean;
  status: "waiting" | "done" | "failed";
  message?: string;
};

const MAX_BYTES = 40 * 1024 * 1024;
/** Bigger photos are shrunk in the browser before upload. */
const SHRINK_OVER = 600 * 1024;
const SHRINK_TO_PX = 1800;

async function shrink(file: File): Promise<File> {
  if (file.size <= SHRINK_OVER) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, SHRINK_TO_PX / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.88));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" });
  } catch {
    return file;
  }
}
const OK_TYPES = ["image/jpeg", "image/png", "image/webp"];
const ROLE_SUFFIX = /[\s_-]+(mockup|layout|cut[\s_-]?layout|cut|listing)$/i;

function roleOf(word: string): string {
  const w = word.toLowerCase().replace(/[\s_-]/g, "");
  if (w === "mockup") return "MOCKUP";
  if (w === "listing") return "LISTING";
  return "CUT_LAYOUT";
}

function prettify(base: string) {
  return base
    .replace(/[_]+/g, " ")
    .replace(/\s*-\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function parseCsv(text: string): Map<string, Record<string, string>> {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const out = new Map<string, Record<string, string>>();
  if (!lines.length) return out;
  const head = lines[0].split(",").map((h) => h.trim().toLowerCase());
  for (const line of lines.slice(1)) {
    const cells = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const row = Object.fromEntries(head.map((h, i) => [h, cells[i] ?? ""]));
    if (row.file) out.set(row.file.toLowerCase().replace(/\.[a-z]+$/, ""), row);
  }
  return out;
}

export function BulkDesignUpload({
  collections,
  categories,
}: {
  collections: Collection[];
  categories: ShopCategory[];
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [csv, setCsv] = useState<Map<string, Record<string, string>>>(new Map());
  const [defaultCollection, setDefaultCollection] = useState("");
  const [defaultCats, setDefaultCats] = useState<string[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [busy, start] = useTransition();
  const [progress, setProgress] = useState<string | null>(null);

  const findCollection = useMemo(() => collectionFinder(collections), [collections]);

  const findCategory = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of categories) {
      m.set(c.slug, c.slug);
      m.set(c.name.toLowerCase(), c.slug);
    }
    return (v: string) => m.get(v.trim().toLowerCase()) ?? v.trim().toLowerCase();
  }, [categories]);

  /** Files -> one row per design, with the client-side checks. */
  function build(list: File[], mapping = csv, coll = defaultCollection, cats = defaultCats) {
    const map = new Map<string, Group>();

    // Folder layout: <skin type>/<design>/<photos named by device>.
    // The same rules as scripts/check-design-folder.ts (src/lib/bulk-folder.ts).
    const folder = groupFolder(
      list.map((file) => ({ file, name: file.name, path: file.webkitRelativePath || file.name })),
      findCollection,
    );
    for (const d of folder.designs) {
      // The collection's device list (the client's sheet) decides where
      // a design is sold; its photos only decide what each device shows.
      const listed = collections.find((c) => c.slug === d.collection)?.deviceSlugs ?? [];
      map.set(d.key, {
        key: d.key,
        name: d.name,
        collection: d.collection,
        categories: listed.length ? listed : d.categories,
        main: d.main,
        extras: d.extras.map((e) => ({ file: e.file, role: e.role, device: e.device })),
        problems: [],
        checked: false,
        fromFolder: true,
        status: "waiting",
      });
    }

    for (const { file } of folder.rest) {
      const base = file.name.replace(/\.[^.]+$/, "");
      const suffix = base.match(ROLE_SUFFIX);
      const designBase = suffix ? base.slice(0, suffix.index).trim() : base;
      const key = designBase.toLowerCase();
      const row = mapping.get(base.toLowerCase()) ?? mapping.get(key);
      const folder = (file.webkitRelativePath || "").split("/").slice(-2, -1)[0] ?? "";

      let g = map.get(key);
      if (!g) {
        g = {
          key,
          name: row?.name || prettify(designBase),
          collection: row?.collection ? findCollection(row.collection) || row.collection : findCollection(folder) || coll,
          categories: row?.categories
            ? row.categories.split(/[|;]/).map(findCategory).filter(Boolean)
            : cats,
          main: null,
          extras: [],
          problems: [],
          checked: false,
          status: "waiting",
        };
        map.set(key, g);
      }
      const role = suffix ? roleOf(suffix[1]) : row?.role ? row.role.toUpperCase() : "";
      if (!role && !g.main) g.main = file;
      else g.extras.push({ file, role: role || "LISTING" });
    }

    const out = [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
    for (const g of out) {
      if (!g.main) g.problems.push("no main photo (only mockup/layout files)");
      for (const f of [g.main, ...g.extras.map((e) => e.file)].filter(Boolean) as File[]) {
        if (!OK_TYPES.includes(f.type)) g.problems.push(`${f.name}: only JPG, PNG or WebP`);
        if (f.size > MAX_BYTES) g.problems.push(`${f.name}: over 40 MB`);
      }
    }
    setGroups(out);
  }

  function pickFiles(list: FileList | null) {
    const arr = [...(list ?? [])].filter((f) => !f.name.startsWith("."));
    setFiles(arr);
    build(arr);
  }

  async function pickCsv(file: File | null) {
    const mapping = file ? parseCsv(await file.text()) : new Map();
    setCsv(mapping);
    build(files, mapping);
  }

  function setDefaults(coll: string, cats: string[]) {
    setDefaultCollection(coll);
    setDefaultCats(cats);
    // Defaults fill rows that had nothing of their own.
    setGroups((gs) =>
      gs.map((g) => ({
        ...g,
        collection: g.collection || coll,
        categories: g.categories.length ? g.categories : cats,
        checked: false,
      })),
    );
  }

  function edit(key: string, patch: Partial<Group>) {
    setGroups((gs) => gs.map((g) => (g.key === key ? { ...g, ...patch, checked: false } : g)));
  }

  function check() {
    start(async () => {
      const server = await validateBulkDesigns(
        groups.map((g) => ({
          key: g.key,
          name: g.name,
          collection: g.collection,
          categories: g.categories,
          extras: g.extras.map((e) => ({ role: e.role })),
          replace: g.fromFolder,
        })),
      );
      const byKey = new Map(server.map((s) => [s.key, s]));
      setGroups((gs) =>
        gs.map((g) => {
          const local = g.problems.filter((p) => p.includes(":") || p.startsWith("no main"));
          const res = byKey.get(g.key);
          return {
            ...g,
            problems: [...local, ...(res?.problems ?? [])],
            update: res?.update ?? false,
            checked: true,
          };
        }),
      );
    });
  }

  const ready = groups.filter((g) => g.checked && g.problems.length === 0 && g.status === "waiting");
  const allChecked = groups.length > 0 && groups.every((g) => g.checked);

  function run() {
    start(async () => {
      let done = 0;
      for (const g of ready) {
        setProgress(`Uploading ${done + 1} of ${ready.length}: ${g.name}`);
        const main = await uploadFile(await shrink(g.main!));
        if ("error" in main) {
          edit(g.key, { status: "failed", message: main.error });
          continue;
        }
        const media: {
          url: string;
          role: "MOCKUP" | "CUT_LAYOUT" | "LISTING";
          deviceSlug?: string | null;
        }[] = [];
        let failed = "";
        // A few at a time: a folder of 900 photos one by one is slow.
        for (let i = 0; i < g.extras.length && !failed; i += 4) {
          const batch = g.extras.slice(i, i + 4);
          const ups = await Promise.all(batch.map(async (e) => uploadFile(await shrink(e.file))));
          ups.forEach((up, j) => {
            if ("error" in up) failed ||= up.error;
            else media.push({ url: up.url, role: batch[j].role as "MOCKUP", deviceSlug: batch[j].device ?? null });
          });
        }
        if (failed) {
          edit(g.key, { status: "failed", message: failed });
          continue;
        }
        const r = await importBulkDesign({
          key: g.key,
          name: g.name,
          collection: g.collection,
          categories: g.categories,
          imageUrl: main.url,
          media,
          replace: g.fromFolder,
        });
        setGroups((gs) =>
          gs.map((x) =>
            x.key === g.key
              ? { ...x, status: r.ok ? "done" : "failed", message: r.message }
              : x,
          ),
        );
        done++;
      }
      await finishBulkImport();
      setProgress(`Finished: ${done} of ${ready.length} imported.`);
    });
  }

  const input =
    "h-10 rounded-[8px] border border-hairline bg-surface-2 px-3 text-[13px] text-text-hi focus:border-accent focus:outline-none";

  return (
    <div className="space-y-6 pb-16">
      {/* 1. files - the folder is the way; the rest is tucked away */}
      <section className="rounded-[14px] border border-hairline bg-surface-1 p-5">
        <h2 className="flex items-center gap-2 text-[14px] font-bold text-text-hi">
          <Step n={1} /> Pick the folder of photos
        </h2>
        <p className="mt-1 text-[13px] text-text-mid">
          The same folder the photos came in: <b>skin type → design name → photos</b>.
        </p>
        <p className="mt-1 text-[12.5px] text-text-low">
          e.g. <i>Printed designs / Aqua Veil / Aqua Veil Laptop Top.jpg</i> — a photo with a
          device in its name (Laptop, Camera, iPad…) is shown to buyers of that device.
        </p>
        <label className="mt-4 inline-flex h-12 cursor-pointer items-center gap-2 rounded-full bg-accent px-6 text-[14px] font-bold text-black hover:opacity-90">
          Choose folder
          <input
            type="file"
            multiple
            // @ts-expect-error - non-standard, supported by every desktop browser
            webkitdirectory=""
            onChange={(e) => pickFiles(e.target.files)}
            className="sr-only"
          />
        </label>

        <details className="mt-5 text-[12.5px] text-text-mid">
          <summary className="cursor-pointer font-bold text-text-hi">Other ways (single photos, CSV)</summary>
          <p className="mt-2">
            Single photos: one photo per design. Then pick the skin type and devices in step 2.
          </p>
          <div className="mt-3 flex flex-wrap gap-4">
            <label className="text-[12.5px] font-bold text-text-hi">
              Photos
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => pickFiles(e.target.files)}
                className="mt-2 block text-[12.5px] font-normal text-text-mid file:mr-2 file:rounded-[6px] file:border-0 file:bg-surface-2 file:px-3 file:py-2 file:font-bold file:text-text-hi"
              />
            </label>
            <label className="text-[12.5px] font-bold text-text-hi">
              CSV list (optional)
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => pickCsv(e.target.files?.[0] ?? null)}
                className="mt-2 block text-[12.5px] font-normal text-text-mid file:mr-2 file:rounded-[6px] file:border-0 file:bg-surface-2 file:px-3 file:py-2 file:font-bold file:text-text-hi"
              />
            </label>
          </div>
          <p className="mt-3 text-[12px] text-text-low">
            CSV columns: <code>file,name,collection,categories</code> — e.g.{" "}
            <code>forged-carbon,Forged Carbon,Texture,camera|lens</code>
          </p>
        </details>
      </section>

      {/* 2. defaults */}
      <section className="rounded-[14px] border border-hairline bg-surface-1 p-5">
        <h2 className="flex items-center gap-2 text-[14px] font-bold text-text-hi">
          <Step n={2} /> Skin type and devices <span className="font-normal text-text-low">(only for photos not in a folder)</span>
        </h2>
        <div className="mt-4 flex flex-wrap items-start gap-6">
          <label className="text-[12.5px] font-bold text-text-hi">
            Skin type
            <select
              value={defaultCollection}
              onChange={(e) => setDefaults(e.target.value, defaultCats)}
              className={`mt-2 block w-56 ${input}`}
            >
              <option value="">Pick…</option>
              {collections.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <div className="text-[12.5px] font-bold text-text-hi">
            Devices
            <div className="mt-2 flex flex-wrap gap-2">
              {categories.map((c) => {
                const on = defaultCats.includes(c.slug);
                return (
                  <button
                    key={c.slug}
                    type="button"
                    aria-pressed={on}
                    disabled={c.models === 0 && !on}
                    onClick={() =>
                      setDefaults(
                        defaultCollection,
                        on ? defaultCats.filter((x) => x !== c.slug) : [...defaultCats, c.slug],
                      )
                    }
                    className={`h-9 rounded-[8px] border px-3 text-[12.5px] font-bold disabled:opacity-35 ${
                      on ? "border-accent bg-accent text-black" : "border-hairline text-text-mid"
                    }`}
                  >
                    {on && "✓ "}
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 3. rows */}
      <section className="rounded-[14px] border border-hairline bg-surface-1 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="flex items-center gap-2 text-[14px] font-bold text-text-hi">
            <Step n={3} /> Check, then add to the shop
          </h2>
          <span className="text-[12.5px] text-text-mid">
            {groups.length} design{groups.length === 1 ? "" : "s"} from {files.length} file
            {files.length === 1 ? "" : "s"}
          </span>
          <span className="ml-auto flex gap-2">
            <button
              type="button"
              onClick={check}
              disabled={busy || groups.length === 0}
              className="h-10 rounded-full border border-hairline px-5 text-[13px] font-bold text-text-hi hover:border-accent disabled:opacity-40"
            >
              Check first
            </button>
            <button
              type="button"
              onClick={run}
              disabled={busy || !allChecked || ready.length === 0}
              className="h-10 rounded-full bg-accent px-5 text-[13px] font-bold text-black disabled:opacity-40"
            >
              Add {ready.length || ""} design{ready.length === 1 ? "" : "s"}
            </button>
          </span>
        </div>

        {progress && (
          <p role="status" className="mt-3 text-[13px] font-bold text-accent">
            {progress}
          </p>
        )}

        {groups.length === 0 ? (
          <p className="mt-4 text-[13px] text-text-mid">Choose the folder above. Then press Check first, then Add.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[12.5px]">
              <thead className="text-[11px] uppercase tracking-[0.08em] text-text-low">
                <tr>
                  <th className="py-2 pr-3">Photo</th>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Skin type</th>
                  <th className="py-2 pr-3">Devices</th>
                  <th className="py-2 pr-3">Extra photos</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.key} className="border-t border-hairline align-top">
                    <td className="py-2 pr-3">
                      {g.main && <Thumb file={g.main} />}
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        aria-label="Design name"
                        value={g.name}
                        disabled={g.status !== "waiting"}
                        onChange={(e) => edit(g.key, { name: e.target.value })}
                        className={`w-48 ${input}`}
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <select
                        aria-label="Skin type"
                        value={g.collection}
                        disabled={g.status !== "waiting"}
                        onChange={(e) => edit(g.key, { collection: e.target.value })}
                        className={`w-40 ${input}`}
                      >
                        <option value="">Pick…</option>
                        {collections.map((c) => (
                          <option key={c.slug} value={c.slug}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 pr-3 text-text-hi">
                      {g.categories
                        .map((s) => categories.find((c) => c.slug === s)?.name ?? s)
                        .join(", ") || <span className="text-danger">none</span>}
                    </td>
                    <td className="py-2 pr-3 text-text-mid">
                      {g.extras.length
                        ? g.extras
                            .map((e) =>
                              e.device
                                ? categories.find((c) => c.slug === e.device)?.name ?? e.device
                                : e.role.replace("_", " ").toLowerCase(),
                            )
                            .join(", ")
                        : "—"}
                    </td>
                    <td className="py-2">
                      {g.status === "done" ? (
                        <span className="font-bold text-success">Imported</span>
                      ) : g.status === "failed" ? (
                        <span className="font-bold text-danger">{g.message}</span>
                      ) : !g.checked ? (
                        <span className="text-text-low">Not checked</span>
                      ) : g.problems.length ? (
                        <ul className="list-disc pl-4 text-danger">
                          {g.problems.map((p) => (
                            <li key={p}>{p}</li>
                          ))}
                        </ul>
                      ) : (
                        <span className="font-bold text-accent">
                          {g.update ? "Ready (updates photos)" : "Ready"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Link href="/admin/designs" className="text-[13px] font-bold text-accent hover:underline">
        ← Back to designs
      </Link>
    </div>
  );
}

function Step({ n }: { n: number }) {
  return (
    <span className="grid h-6 w-6 place-items-center rounded-full bg-accent text-[12px] font-bold text-black">
      {n}
    </span>
  );
}

function Thumb({ file }: { file: File }) {
  const [url] = useState(() => URL.createObjectURL(file));
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" className="h-14 w-12 rounded-[6px] object-cover" />;
}

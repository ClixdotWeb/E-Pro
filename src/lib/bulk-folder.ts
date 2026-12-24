/**
 * Folder layout for the bulk design upload, shared by the browser and
 * the check script so both group files exactly the same way:
 *
 *   <skin type>/<design>/<photos named by device>
 *   e.g. Printed designs/Aqua Veil/Aqua Veil Laptop Bottom.jpg
 *
 * No Node or browser imports.
 */
import { deviceFromFilename } from "./device-words";

export type FolderItem<F> = { file: F; name: string; path: string };

export type FolderDesign<F> = {
  key: string;
  name: string;
  collection: string;
  /** device categories found in the photo names */
  categories: string[];
  main: F | null;
  mainName: string;
  extras: { file: F; name: string; role: "MOCKUP" | "LISTING"; device: string | null }[];
  /** files left out as copies, e.g. "Laptop Bottom (1).jpg" */
  skipped: string[];
};

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** "Solid Patterns", "Texture Skin", "printed designs" -> the collection slug. */
export function collectionFinder(collections: { slug: string; name: string }[]) {
  const map = new Map<string, string>();
  for (const c of collections) {
    map.set(norm(c.slug), c.slug);
    map.set(norm(c.slug.replace(/-/g, " ")), c.slug);
    map.set(norm(c.name), c.slug);
  }
  const one = (k: string) => map.get(k) ?? map.get(k.replace(/s$/, "")) ?? map.get(`${k}s`);
  return (folder: string): string => {
    const k = norm(folder);
    return one(k) ?? one(k.replace(/\s*skins?$/, "")) ?? "";
  };
}

const base = (name: string) => name.replace(/\.[^.]+$/, "");

const SMALL = new Set(["and", "of", "the", "&"]);
/** "Vector red" -> "Vector Red"; words already capitalised stay as typed. */
export function titleCase(s: string): string {
  return s
    .replace(/[_]+/g, " ")
    .replace(/\s*&\s*/g, " & ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((w, i) =>
      w === w.toLowerCase() && !(i > 0 && SMALL.has(w)) ? w.charAt(0).toUpperCase() + w.slice(1) : w,
    )
    .join(" ");
}

/** A photo name without "(1)", "[1]", trailing "_" or "copy". */
function cleanPhotoName(n: string): string {
  return base(n)
    .replace(/[_]+/g, " ")
    .replace(/\s*[([]\d+[)\]]\s*/g, " ")
    .replace(/\bcopy\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/**
 * The design's name: the folder's, title-cased - unless the main photo
 * spells nearly the same name better ("Clour Splash" folder,
 * "Colour Splash.jpg" photo), in which case the photo's spelling wins.
 */
function designName(folder: string, mainName: string): string {
  const f = titleCase(folder);
  if (!mainName) return f;
  const p = titleCase(cleanPhotoName(mainName));
  const squash = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (squash(p) === squash(f)) return f.length >= p.length && /[A-Z]/.test(f) ? f : p;
  // "Black Sparkle 2" is the folder's name plus a number, not a spelling.
  if (squash(p).startsWith(squash(f)) || squash(f).startsWith(squash(p))) return f;
  return distance(squash(p), squash(f)) <= 2 ? p : f;
}

/** Top / front photos before inside, before bottom / back. */
function rank(name: string) {
  if (/\b(top|front)\b/i.test(name)) return 0;
  if (/\binside\b/i.test(name)) return 2;
  if (/\b(bottom|back)\b/i.test(name)) return 3;
  return 1;
}

/**
 * Groups the files that sit in <skin type>/<design>/ under a known
 * collection. Everything else comes back in `rest`.
 */
export function groupFolder<F>(
  items: FolderItem<F>[],
  findCollection: (folder: string) => string,
): { designs: FolderDesign<F>[]; rest: FolderItem<F>[] } {
  const groups = new Map<string, FolderDesign<F>>();
  const rest: FolderItem<F>[] = [];

  // Sorted so "X.jpg" always comes before "X (1).jpg" and wins.
  const copyMark = /\s*\(\d+\)(?=\.[^.]+$)/;
  const sorted = [...items].sort(
    (a, b) =>
      a.path
        .replace(copyMark, "")
        .localeCompare(b.path.replace(copyMark, ""), undefined, { sensitivity: "base" }) ||
      Number(copyMark.test(a.path)) - Number(copyMark.test(b.path)),
  );
  const seen = new Set<string>();

  for (const it of sorted) {
    const parts = it.path.split("/");
    const typeDir = parts.length >= 3 ? parts[parts.length - 3] : "";
    const designDir = parts.length >= 3 ? parts[parts.length - 2] : "";
    const collection = typeDir ? findCollection(typeDir) : "";
    if (!collection || !designDir.trim()) {
      rest.push(it);
      continue;
    }

    const name = designDir.replace(/\s+/g, " ").trim();
    const key = `${collection}/${name.toLowerCase()}`;
    let g = groups.get(key);
    if (!g) {
      g = { key, name, collection, categories: [], main: null, mainName: "", extras: [], skipped: [] };
      groups.set(key, g);
    }

    const plain = norm(base(it.name).replace(/\s*\(\d+\)$/, ""));
    if (seen.has(`${key}/${plain}`)) {
      g.skipped.push(it.name);
      continue;
    }
    seen.add(`${key}/${plain}`);

    const device = deviceFromFilename(it.name);
    if (device) {
      g.extras.push({ file: it.file, name: it.name, role: "MOCKUP", device });
      if (!g.categories.includes(device)) g.categories.push(device);
      continue;
    }

    // No device in the name: the swatch. The one named exactly after
    // the design is the main photo; other loose photos are extras.
    const isNamed = (n: string) => norm(base(n)) === name.toLowerCase();
    const startsNamed = (n: string) => norm(base(n)).startsWith(name.toLowerCase());
    const better =
      !g.main ||
      (isNamed(it.name) && !isNamed(g.mainName)) ||
      (startsNamed(it.name) && !startsNamed(g.mainName));
    if (better) {
      if (g.main) g.extras.push({ file: g.main, name: g.mainName, role: "LISTING", device: null });
      g.main = it.file;
      g.mainName = it.name;
    } else {
      g.extras.push({ file: it.file, name: it.name, role: "LISTING", device: null });
    }
  }

  const designs = [...groups.values()];
  for (const g of designs) {
    g.extras.sort((a, b) => rank(a.name) - rank(b.name));
    g.name = designName(g.name, g.mainName);
  }
  designs.sort((a, b) => a.name.localeCompare(b.name));
  return { designs, rest };
}

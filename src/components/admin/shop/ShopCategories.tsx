"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createCategory, updateCategoryTile } from "@/app/admin/actions";
import type { ShopCategory } from "@/lib/admin/shop";
import { AddTile, Dialog, Message, PhotoPicker, PhotoTile, bigBtn, inputCls } from "./ShopUi";

/** Level one of My Shop: the categories, as the homepage shows them. */
export function ShopCategories({ categories }: { categories: ShopCategory[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();

  function save() {
    start(async () => {
      const r = await createCategory(name);
      if (!r.ok || !r.slug) return setResult(r);
      if (file) {
        const form = new FormData();
        form.set("image", file);
        await updateCategoryTile(r.slug, { name: name.trim(), tagline: "", active: true }, form);
      }
      setOpen(false);
      setResult({ ok: true, message: `${name.trim()} added. Open it to add collections and models.` });
      router.refresh();
    });
  }

  return (
    <>
      <Message result={result} />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {categories.map((c) => (
          <PhotoTile
            key={c.slug}
            href={`/admin/shop/${c.slug}`}
            title={c.name}
            imageUrl={c.imageUrl}
            sub={`${c.designs} design${c.designs === 1 ? "" : "s"} · ${c.models} model${c.models === 1 ? "" : "s"}`}
            badge={c.active ? undefined : "Hidden on shop"}
          />
        ))}
        <AddTile
          label="Add category"
          onClick={() => {
            setName("");
            setFile(null);
            setPreview(null);
            setResult(null);
            setOpen(true);
          }}
        />
      </div>

      {open && (
        <Dialog title="Add a category" onClose={() => setOpen(false)}>
          <label className="mb-2 block text-[14px] font-bold text-text-mid">Name</label>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Smartwatch"
            className={inputCls}
          />
          <p className="mb-2 mt-5 text-[14px] font-bold text-text-mid">Photo for the homepage</p>
          <PhotoPicker
            preview={preview}
            onPick={(f) => {
              setFile(f);
              setPreview(URL.createObjectURL(f));
            }}
          />
          {result && !result.ok && <p className="mt-4 text-[14px] text-danger">{result.message}</p>}
          <button type="button" disabled={pending || !name.trim()} onClick={save} className={`${bigBtn} mt-6`}>
            {pending ? "Adding…" : "Add category"}
          </button>
        </Dialog>
      )}
    </>
  );
}

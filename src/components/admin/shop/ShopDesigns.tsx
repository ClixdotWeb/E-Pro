"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  setDesignActive,
  shopAddDesign,
  shopRemoveDesign,
  shopRenameDesign,
  shopSetDesignPhoto,
} from "@/app/admin/actions";
import type { ShopCollectionPage, ShopDesign } from "@/lib/admin/shop";
import { uploadFile } from "../upload";
import { AddTile, Dialog, Message, PhotoPicker, bigBtn, inputCls, smallBtn } from "./ShopUi";

type Result = { ok: boolean; message: string } | null;

/** "black-carbon_fiber.jpg" -> "Black Carbon Fiber" */
function nameFromFile(file: File) {
  return file.name
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Level three: the designs in one collection, on one category. */
export function ShopDesigns({ page }: { page: ShopCollectionPage }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<ShopDesign | null>(null);
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<Result>(null);
  const [pending, start] = useTransition();
  const device = page.device.slug;

  function openAdd() {
    setName("");
    setFile(null);
    setPreview(null);
    setResult(null);
    setAdding(true);
  }

  function openEdit(d: ShopDesign) {
    setName(d.name);
    setFile(null);
    setPreview(null);
    setResult(null);
    setEditing(d);
  }

  function pick(f: File) {
    setFile(f);
    setPreview(URL.createObjectURL(f));
    if (!name.trim()) setName(nameFromFile(f));
  }

  function add() {
    if (!file) return setResult({ ok: false, message: "Add a photo of the design." });
    start(async () => {
      const up = await uploadFile(file);
      if ("error" in up) return setResult({ ok: false, message: up.error });
      const r = await shopAddDesign({ device, collection: page.collection.slug, name, photoUrl: up.url });
      setResult(r);
      if (r.ok) {
        setAdding(false);
        router.refresh();
      }
    });
  }

  function saveEdit() {
    if (!editing) return;
    start(async () => {
      if (name.trim() !== editing.name) {
        const r = await shopRenameDesign(editing.id, name);
        if (!r.ok) return setResult(r);
      }
      if (file) {
        const up = await uploadFile(file);
        if ("error" in up) return setResult({ ok: false, message: up.error });
        const r = await shopSetDesignPhoto(editing.id, device, up.url);
        if (!r.ok) return setResult(r);
      }
      setEditing(null);
      setResult({ ok: true, message: "Saved." });
      router.refresh();
    });
  }

  function toggle(d: ShopDesign) {
    start(async () => {
      setResult(await setDesignActive(d.id, !d.active));
      router.refresh();
    });
  }

  function remove(d: ShopDesign) {
    if (!confirm(`Delete ${d.name} from ${page.device.name}?`)) return;
    start(async () => {
      setResult(await shopRemoveDesign(d.id, device));
      setEditing(null);
      router.refresh();
    });
  }

  return (
    <>
      <Message result={adding || editing ? null : result} />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
        <AddTile label="Add design" onClick={openAdd} />
        {page.designs.map((d) => (
          <div
            key={d.id}
            className={`overflow-hidden rounded-[16px] border bg-surface-1 ${d.active ? "border-hairline" : "border-dashed border-hairline-strong"}`}
          >
            <button type="button" onClick={() => openEdit(d)} className="relative block aspect-square w-full bg-white">
              {d.photoUrl ? (
                <Image
                  src={d.photoUrl}
                  alt={d.name}
                  fill
                  sizes="(min-width: 1024px) 260px, 45vw"
                  className={`object-contain ${d.active ? "" : "opacity-40"}`}
                />
              ) : (
                <span className="grid h-full place-items-center text-[13px] text-text-low">No photo</span>
              )}
              {!d.active && (
                <span className="absolute left-3 top-3 rounded-full bg-black/80 px-3 py-1 text-[12px] font-bold text-white">
                  Hidden
                </span>
              )}
            </button>
            <div className="p-3">
              <p className="truncate text-[15px] font-bold text-text-hi">{d.name}</p>
              {d.alsoOn.length > 0 && (
                <p className="mt-0.5 truncate text-[12px] text-text-low">Also on {d.alsoOn.join(", ")}</p>
              )}
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => openEdit(d)} className={`${smallBtn} flex-1`}>
                  Edit
                </button>
                <button type="button" disabled={pending} onClick={() => toggle(d)} className={`${smallBtn} flex-1`}>
                  {d.active ? "Hide" : "Show"}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <p className="mt-8 text-[14px] text-text-mid">
        Many designs at once?{" "}
        <Link href="/admin/designs/bulk" className="font-bold text-accent hover:underline">
          Upload a whole folder
        </Link>
      </p>

      {adding && (
        <Dialog title={`Add a design to ${page.collection.name}`} onClose={() => setAdding(false)}>
          <p className="mb-2 text-[14px] font-bold text-text-mid">1. Photo of the design on a {page.device.name.toLowerCase()}</p>
          <PhotoPicker preview={preview} onPick={pick} />
          <label className="mb-2 mt-5 block text-[14px] font-bold text-text-mid">2. Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Black Carbon Fiber" className={inputCls} />
          {result && !result.ok && <p className="mt-4 text-[14px] text-danger">{result.message}</p>}
          <button type="button" disabled={pending || !name.trim() || !file} onClick={add} className={`${bigBtn} mt-6`}>
            {pending ? "Adding…" : "Add to the shop"}
          </button>
        </Dialog>
      )}

      {editing && (
        <Dialog title={editing.name} onClose={() => setEditing(null)}>
          <PhotoPicker preview={preview ?? editing.photoUrl} label="Change photo" onPick={(f) => { setFile(f); setPreview(URL.createObjectURL(f)); }} />
          <p className="mt-2 text-[12px] text-text-low">Tap the photo to change it.</p>
          <label className="mb-2 mt-5 block text-[14px] font-bold text-text-mid">Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          {result && !result.ok && <p className="mt-4 text-[14px] text-danger">{result.message}</p>}
          <button type="button" disabled={pending || !name.trim()} onClick={saveEdit} className={`${bigBtn} mt-6`}>
            {pending ? "Saving…" : "Save"}
          </button>
          <button type="button" disabled={pending} onClick={() => remove(editing)} className="mt-4 w-full text-[13px] font-bold text-danger hover:underline">
            Delete this design from {page.device.name}
          </button>
        </Dialog>
      )}
    </>
  );
}

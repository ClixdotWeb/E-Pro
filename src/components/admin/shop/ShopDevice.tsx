"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  deleteCategory,
  shopAddCollection,
  shopRemoveCollection,
  updateCategoryTile,
} from "@/app/admin/actions";
import type { ShopDevice } from "@/lib/admin/shop";
import { AddTile, Dialog, Message, PhotoPicker, PhotoTile, bigBtn, inputCls, smallBtn } from "./ShopUi";

type Result = { ok: boolean; message: string } | null;

/** The category's own card: photo, name, on/off the shop. */
export function DeviceHeader({ device }: { device: ShopDevice }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(device.name);
  const [active, setActive] = useState(device.active);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<Result>(null);
  const [pending, start] = useTransition();

  function save() {
    start(async () => {
      const form = new FormData();
      if (file) form.set("image", file);
      const r = await updateCategoryTile(device.slug, { name, tagline: device.tagline ?? "", active }, form);
      setResult(r);
      if (r.ok) {
        setOpen(false);
        router.refresh();
      }
    });
  }

  function remove() {
    if (!confirm(`Delete ${device.name} from the shop?`)) return;
    start(async () => {
      const r = await deleteCategory(device.slug);
      if (r.ok) router.push("/admin/shop");
      else setResult(r);
    });
  }

  return (
    <div className="mb-8 flex flex-wrap items-center gap-5">
      <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-[16px] border border-hairline bg-surface-2">
        {device.imageUrl && <Image src={device.imageUrl} alt="" fill sizes="96px" className="object-cover" />}
      </div>
      <div className="min-w-0 flex-1">
        <h1 className="text-[30px] font-bold tracking-tight text-text-hi">{device.name}</h1>
        <p className="mt-1 text-[14px] text-text-mid">
          {device.active ? "On the shop" : "Hidden - customers cannot see it"}
        </p>
      </div>
      <button type="button" onClick={() => setOpen(true)} className={smallBtn}>
        Change name or photo
      </button>

      {open && (
        <Dialog title={`Edit ${device.name}`} onClose={() => setOpen(false)}>
          <label className="mb-2 block text-[14px] font-bold text-text-mid">Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          <p className="mb-2 mt-5 text-[14px] font-bold text-text-mid">Photo</p>
          <PhotoPicker
            preview={preview ?? device.imageUrl}
            label="Change photo"
            onPick={(f) => {
              setFile(f);
              setPreview(URL.createObjectURL(f));
            }}
          />
          <label className="mt-5 flex items-center gap-3 text-[15px] font-bold text-text-hi">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-5 w-5 accent-[var(--color-accent)]" />
            Show on the shop
          </label>
          {result && !result.ok && <p className="mt-4 text-[14px] text-danger">{result.message}</p>}
          <button type="button" disabled={pending} onClick={save} className={`${bigBtn} mt-6`}>
            {pending ? "Saving…" : "Save"}
          </button>
          <button type="button" disabled={pending} onClick={remove} className="mt-4 w-full text-[13px] font-bold text-danger hover:underline">
            Delete this category
          </button>
        </Dialog>
      )}
    </div>
  );
}

/** Level two: the collections this category sells. */
export function ShopCollections({ device }: { device: ShopDevice }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [result, setResult] = useState<Result>(null);
  const [pending, start] = useTransition();

  function add(n: string) {
    start(async () => {
      const r = await shopAddCollection(device.slug, n);
      setResult(r);
      if (r.ok) {
        setOpen(false);
        router.push(`/admin/shop/${device.slug}/${r.slug}`);
      }
    });
  }

  function remove(slug: string, label: string) {
    if (!confirm(`Remove ${label} from ${device.name}?`)) return;
    start(async () => {
      setResult(await shopRemoveCollection(device.slug, slug));
      router.refresh();
    });
  }

  return (
    <>
      <Message result={result} />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
        {device.collections.map((c) => (
          <PhotoTile
            key={c.slug}
            href={`/admin/shop/${device.slug}/${c.slug}`}
            title={c.name}
            imageUrl={c.coverUrl}
            sub={
              c.designs === 0
                ? "Empty - not on the shop yet"
                : `${c.designs} design${c.designs === 1 ? "" : "s"}${c.hidden ? ` · ${c.hidden} hidden` : ""}`
            }
          >
            {c.designs === 0 && (
              <button
                type="button"
                disabled={pending}
                onClick={() => remove(c.slug, c.name)}
                className="w-full border-t border-hairline py-2.5 text-[13px] font-bold text-text-mid hover:text-danger"
              >
                Remove
              </button>
            )}
          </PhotoTile>
        ))}
        <AddTile
          label="Add collection"
          onClick={() => {
            setName("");
            setResult(null);
            setOpen(true);
          }}
        />
      </div>

      {open && (
        <Dialog title={`Add a collection to ${device.name}`} onClose={() => setOpen(false)}>
          {device.otherCollections.length > 0 && (
            <>
              <p className="mb-3 text-[14px] font-bold text-text-mid">Pick one you already have</p>
              <div className="mb-6 flex flex-wrap gap-2">
                {device.otherCollections.map((c) => (
                  <button
                    key={c.slug}
                    type="button"
                    disabled={pending}
                    onClick={() => add(c.name)}
                    className="h-11 rounded-full border border-hairline px-5 text-[14px] font-bold text-text-hi hover:border-accent hover:text-accent"
                  >
                    {c.name}
                  </button>
                ))}
              </div>
              <p className="mb-2 text-[14px] font-bold text-text-mid">…or type a new name</p>
            </>
          )}
          {device.otherCollections.length === 0 && (
            <label className="mb-2 block text-[14px] font-bold text-text-mid">Name</label>
          )}
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Marble"
            className={inputCls}
          />
          {result && !result.ok && <p className="mt-4 text-[14px] text-danger">{result.message}</p>}
          <button type="button" disabled={pending || !name.trim()} onClick={() => add(name)} className={`${bigBtn} mt-6`}>
            {pending ? "Adding…" : "Add collection"}
          </button>
        </Dialog>
      )}
    </>
  );
}

"use client";

import Image from "next/image";
import Link from "next/link";

/**
 * The pieces "My Shop" is built from: a photo tile that opens a
 * folder, the big "+ Add" tile, a breadcrumb and a message line.
 * Large, photo-first and in plain words, so it reads like the shop.
 */

export function Crumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Where you are" className="mb-5 flex flex-wrap items-center gap-2 text-[14px]">
      {items.map((it, i) => (
        <span key={i} className="flex items-center gap-2">
          {i > 0 && <span className="text-text-low">›</span>}
          {it.href ? (
            <Link href={it.href} className="font-bold text-accent hover:underline">
              {it.label}
            </Link>
          ) : (
            <span className="font-bold text-text-hi">{it.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function PhotoTile({
  href,
  title,
  sub,
  imageUrl,
  badge,
  children,
}: {
  href: string;
  title: string;
  sub?: string;
  imageUrl: string | null;
  badge?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="group relative overflow-hidden rounded-[16px] border border-hairline bg-surface-1 transition-colors hover:border-accent">
      <Link href={href} className="block">
        <div className="relative aspect-square bg-white/95">
          {imageUrl ? (
            <Image src={imageUrl} alt="" fill sizes="(min-width: 1024px) 260px, 45vw" className="object-cover" />
          ) : (
            <div className="grid h-full place-items-center bg-surface-2 text-[13px] text-text-low">No photo yet</div>
          )}
          <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-4">
            <p className="text-[18px] font-bold leading-tight text-white">{title}</p>
            {sub && <p className="mt-1 text-[13px] text-white/75">{sub}</p>}
          </div>
          {badge && (
            <span className="absolute left-3 top-3 rounded-full bg-black/75 px-3 py-1 text-[12px] font-bold text-white">
              {badge}
            </span>
          )}
        </div>
      </Link>
      {children}
    </div>
  );
}

export function AddTile({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="grid aspect-square place-items-center rounded-[16px] border-2 border-dashed border-hairline-strong text-text-mid transition-colors hover:border-accent hover:text-accent"
    >
      <span className="text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-accent text-[32px] font-bold leading-none text-black">
          +
        </span>
        <span className="mt-3 block text-[16px] font-bold">{label}</span>
      </span>
    </button>
  );
}

export function Message({ result }: { result: { ok: boolean; message: string } | null }) {
  if (!result) return null;
  return (
    <p
      role="status"
      className={`mb-5 rounded-[12px] border px-4 py-3 text-[14px] font-bold ${
        result.ok ? "border-accent/40 bg-accent/10 text-accent" : "border-danger/40 bg-danger/10 text-danger"
      }`}
    >
      {result.message}
    </p>
  );
}

/** A plain dialog: dark backdrop, one white-on-dark box, one job. */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      className="fixed inset-0 z-[70] grid place-items-center bg-black/70 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-[460px] overflow-y-auto rounded-[18px] border border-hairline bg-surface-1 p-6"
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="text-[20px] font-bold text-text-hi">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 place-items-center rounded-full border border-hairline text-text-mid hover:text-text-hi"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const inputCls =
  "h-12 w-full rounded-[12px] border border-hairline bg-surface-2 px-4 text-[15px] text-text-hi placeholder:text-text-low focus:border-accent focus:outline-none";

export const bigBtn =
  "inline-flex h-12 w-full items-center justify-center rounded-full bg-accent px-6 text-[15px] font-bold text-black transition-colors hover:bg-accent-hover disabled:opacity-50";

export const smallBtn =
  "inline-flex h-9 items-center justify-center rounded-full border border-hairline px-3 text-[13px] font-bold text-text-mid transition-colors hover:border-hairline-strong hover:text-text-hi disabled:opacity-50";

/** Pick a photo and see it straight away. */
export function PhotoPicker({
  preview,
  onPick,
  label = "Choose photo",
}: {
  preview: string | null;
  onPick: (file: File) => void;
  label?: string;
}) {
  return (
    <label className="block cursor-pointer">
      <span className="relative block aspect-square overflow-hidden rounded-[14px] border-2 border-dashed border-hairline-strong bg-surface-2 hover:border-accent">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full place-items-center text-center text-[15px] font-bold text-text-mid">
            <span>
              <span className="mx-auto mb-2 block text-[34px]">📷</span>
              {label}
            </span>
          </span>
        )}
      </span>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onPick(f);
        }}
      />
    </label>
  );
}

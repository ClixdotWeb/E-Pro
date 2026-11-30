"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Card } from "./ui";
import { saveSettings } from "@/app/admin/actions";
import type { Settings } from "@/lib/settings";

/**
 * The shop's own rules, in a form.
 *
 * These were constants in half a dozen files, which made "put free
 * shipping up to ₹699" a code change and a deploy. Money is typed in
 * rupees here and stored in paise, because nobody thinks in paise
 * and a form that asks for 49900 invites someone to type 499.
 *
 * One Save for the lot, written in a transaction, so a half-saved
 * form cannot leave shipping free and GST at zero.
 */

type Draft = Record<string, string>;

export function SettingsForm({ settings }: { settings: Settings }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(() => ({
    "shipping.flatPaise": rupees(settings["shipping.flatPaise"]),
    "shipping.freeOverPaise": rupees(settings["shipping.freeOverPaise"]),
    "tax.gstBps": percent(settings["tax.gstBps"]),
    "contact.whatsapp": settings["contact.whatsapp"],
    "contact.whatsappDisplay": settings["contact.whatsappDisplay"],
    "contact.email": settings["contact.email"],
    "contact.phone": settings["contact.phone"],
    "contact.instagram": settings["contact.instagram"],
    "contact.youtube": settings["contact.youtube"],
    "cut.logoCutoutBrands": settings["cut.logoCutoutBrands"],
    "home.videoDesktop": settings["home.videoDesktop"],
    "home.videoMobile": settings["home.videoMobile"],
    "home.customersHeading": settings["home.customersHeading"],
    "home.customersBlurb": settings["home.customersBlurb"],
    "home.beforeImage": settings["home.beforeImage"],
    "home.afterImage": settings["home.afterImage"],
    "home.story1": settings["home.story1"],
    "home.story2": settings["home.story2"],
    "home.story3": settings["home.story3"],
    "home.story4": settings["home.story4"],
    "crafted.heading": settings["crafted.heading"],
    "crafted.body": settings["crafted.body"],
    "crafted.image": settings["crafted.image"],
    "footer.blurb": settings["footer.blurb"],
    "spec.adhesive": settings["spec.adhesive"],
    "spec.durability": settings["spec.durability"],
    "spec.application": settings["spec.application"],
  }));
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(
    null,
  );

  const set = (key: string) => (value: string) =>
    setDraft((d) => ({ ...d, [key]: value }));

  function save() {
    setResult(null);
    start(async () => {
      const r = await saveSettings({
        ...draft,
        // back to the units the rest of the shop works in
        "shipping.flatPaise": String(toPaise(draft["shipping.flatPaise"])),
        "shipping.freeOverPaise": String(
          toPaise(draft["shipping.freeOverPaise"]),
        ),
        "tax.gstBps": String(toBps(draft["tax.gstBps"])),
      });
      setResult(r);
      if (r.ok) router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <Card
        title="Shipping and tax"
        hint="What every order is charged. Typed in rupees."
      >
        <div className="grid gap-5 sm:grid-cols-3">
          <Field
            label="Shipping"
            prefix="Rs."
            value={draft["shipping.flatPaise"]}
            onChange={set("shipping.flatPaise")}
            note="Flat rate per order"
          />
          <Field
            label="Free over"
            prefix="Rs."
            value={draft["shipping.freeOverPaise"]}
            onChange={set("shipping.freeOverPaise")}
            note="Shipping drops to zero above this"
          />
          <Field
            label="GST"
            suffix="%"
            value={draft["tax.gstBps"]}
            onChange={set("tax.gstBps")}
            note="Already inside the prices shown"
          />
        </div>
      </Card>

      <Card
        title="Where enquiries go"
        hint="Every Ask button, the request form and the floating button open a chat with this number."
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label="WhatsApp number"
            value={draft["contact.whatsapp"]}
            onChange={set("contact.whatsapp")}
            note="Digits only, with the country code — 91…"
          />
          <Field
            label="How it is printed"
            value={draft["contact.whatsappDisplay"]}
            onChange={set("contact.whatsappDisplay")}
            note="What a customer reads, e.g. +91 95624 70470"
          />
          <Field
            label="Email"
            value={draft["contact.email"]}
            onChange={set("contact.email")}
          />
          <Field
            label="Phone"
            value={draft["contact.phone"]}
            onChange={set("contact.phone")}
          />
          <Field
            label="Instagram"
            value={draft["contact.instagram"]}
            onChange={set("contact.instagram")}
          />
          <Field
            label="YouTube"
            value={draft["contact.youtube"]}
            onChange={set("contact.youtube")}
          />
        </div>
      </Card>

      <Card
        title="What we ask about"
        hint="Brands whose logo a customer may choose to keep showing."
      >
        <Field
          label="Logo cutout brands"
          value={draft["cut.logoCutoutBrands"]}
          onChange={set("cut.logoCutoutBrands")}
          note="Comma separated, as they appear in the price lists. Apple is the only one today."
        />
      </Card>

      <Card
        title="Homepage banners"
        hint="Upload a new file, then Save settings at the bottom. Category and collection tiles are changed on their own pages."
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <MediaField
            label="Hero video, desktop"
            video
            value={draft["home.videoDesktop"]}
            onChange={set("home.videoDesktop")}
          />
          <MediaField
            label="Hero video, phone"
            video
            value={draft["home.videoMobile"]}
            onChange={set("home.videoMobile")}
          />
          <MediaField
            label="Before image"
            value={draft["home.beforeImage"]}
            onChange={set("home.beforeImage")}
          />
          <MediaField
            label="After image"
            value={draft["home.afterImage"]}
            onChange={set("home.afterImage")}
          />
          {(["home.story1", "home.story2", "home.story3", "home.story4"] as const).map(
            (k, i) => (
              <MediaField
                key={k}
                label={`Instagram band photo ${i + 1}`}
                value={draft[k]}
                onChange={set(k)}
              />
            ),
          )}
          <Field
            label="Instagram band heading"
            value={draft["home.customersHeading"]}
            onChange={set("home.customersHeading")}
          />
          <Field
            label="Instagram band line"
            value={draft["home.customersBlurb"]}
            onChange={set("home.customersBlurb")}
          />
        </div>
      </Card>

      <Card
        title="Product page"
        hint="The band under every design: how the skin is made."
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-5">
            <Field
              label="Heading"
              value={draft["crafted.heading"]}
              onChange={set("crafted.heading")}
            />
            <div>
              <label
                htmlFor="crafted-body"
                className="mb-2 block text-[12px] font-bold uppercase tracking-[0.08em] text-text-low"
              >
                Text
              </label>
              <textarea
                id="crafted-body"
                value={draft["crafted.body"]}
                onChange={(e) => set("crafted.body")(e.target.value)}
                rows={6}
                className="w-full min-w-0 resize-y rounded-[8px] border border-hairline bg-surface-2 px-4 py-2.5 text-[14px] leading-relaxed text-text-hi focus:border-accent focus:outline-none"
              />
              <p className="mt-2 text-[12px] text-text-mid">
                A blank line starts a new paragraph.
              </p>
            </div>
          </div>
          <MediaField
            label="Photo"
            value={draft["crafted.image"]}
            onChange={set("crafted.image")}
          />
        </div>
      </Card>

      <Card
        title="What the skin is"
        hint="The specification rows on a product page. What it is cut from and what it is cut for are read off the product itself - these three are the shop's word."
      >
        <div className="grid gap-5 sm:grid-cols-3">
          <Field
            label="Adhesive"
            value={draft["spec.adhesive"]}
            onChange={set("spec.adhesive")}
          />
          <Field
            label="Finish durability"
            value={draft["spec.durability"]}
            onChange={set("spec.durability")}
          />
          <Field
            label="How it goes on"
            value={draft["spec.application"]}
            onChange={set("spec.application")}
          />
        </div>
      </Card>

      <Card title="Footer" hint="The paragraph under the logo.">
        <textarea
          value={draft["footer.blurb"]}
          onChange={(e) => set("footer.blurb")(e.target.value)}
          rows={3}
          aria-label="Footer paragraph"
          className="w-full min-w-0 resize-y rounded-[8px] border border-hairline bg-surface-2 px-4 py-2.5 text-[14px] leading-relaxed text-text-hi focus:border-accent focus:outline-none"
        />
      </Card>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={save}
          disabled={pending}
          className="h-11 rounded-full bg-accent px-7 text-[14px] font-bold text-black disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save settings"}
        </button>

        {result && (
          <p
            role="status"
            className={`text-[13px] font-bold ${
              result.ok ? "text-success" : "text-danger"
            }`}
          >
            {result.message}
          </p>
        )}
      </div>
    </div>
  );
}

/* ---- units: the form speaks rupees and percent, the shop paise ---- */

function rupees(paise: string): string {
  const n = Number(paise);
  return Number.isFinite(n) ? String(n / 100) : "0";
}

function toPaise(value: string): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : 0;
}

function percent(bps: string): string {
  const n = Number(bps);
  return Number.isFinite(n) ? String(n / 100) : "0";
}

function toBps(value: string): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : 0;
}

function MediaField({
  label,
  value,
  onChange,
  video = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  video?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body });
      const data = (await res.json()) as { url?: string; error?: string };
      if (data.url) onChange(data.url);
      else setError(data.error ?? "Upload failed.");
    } catch {
      setError("Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-w-0">
      <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.08em] text-text-low">
        {label}
      </p>
      <div className="flex items-center gap-4">
        <span className="relative grid h-20 w-28 shrink-0 place-items-center overflow-hidden rounded-[8px] border border-hairline bg-surface-2 text-[11px] text-text-low">
          {!value ? (
            "None"
          ) : video ? (
            <video src={value} muted className="h-full w-full object-cover" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="" className="h-full w-full object-cover" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <input
            type="file"
            aria-label={label}
            accept={video ? "video/mp4,video/webm" : "image/jpeg,image/png,image/webp"}
            disabled={busy}
            onChange={(e) => upload(e.target.files?.[0])}
            className="w-full text-[13px] text-text-mid file:mr-3 file:rounded-[6px] file:border-0 file:bg-surface-3 file:px-3 file:py-2 file:text-[13px] file:font-bold file:text-text-hi"
          />
          <p className={`mt-2 text-[12px] ${error ? "font-bold text-danger" : "text-text-low"}`}>
            {busy ? "Uploading…" : error ?? (video ? "MP4 or WebM, up to 80 MB." : "JPG, PNG or WebP, up to 8 MB.")}
          </p>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  note,
  prefix,
  suffix,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  note?: string;
  prefix?: string;
  suffix?: string;
}) {
  const id = label.toLowerCase().replace(/[^a-z0-9]+/g, "-");

  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="mb-2 block text-[12px] font-bold uppercase tracking-[0.08em] text-text-low"
      >
        {label}
      </label>
      <div className="flex items-center gap-2">
        {prefix && (
          <span className="shrink-0 text-[13px] text-text-low">{prefix}</span>
        )}
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 w-full min-w-0 rounded-[8px] border border-hairline bg-surface-2 px-3.5 text-[14px] text-text-hi focus:border-accent focus:outline-none"
        />
        {suffix && (
          <span className="shrink-0 text-[13px] text-text-low">{suffix}</span>
        )}
      </div>
      {note && <p className="mt-2 text-[12px] text-text-mid">{note}</p>}
    </div>
  );
}

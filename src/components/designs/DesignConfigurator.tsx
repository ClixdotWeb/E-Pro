"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { formatPaise } from "@/lib/money";
import { addToCart } from "@/app/cart-actions";
import { getCoveragesFor, type DeviceCoverages } from "@/app/design-actions";
import { whatsappAboutDevice } from "@/lib/whatsapp";
import { CATEGORY_LABEL } from "@/lib/catalog-shared";
import type { DesignPage } from "@/lib/designs";

/**
 * One design, configured onto a device.
 *
 * Four questions in the order the answers narrow: brand, model,
 * coverage, and - on an iPhone - whether the logo stays visible. Each
 * unlocks the next rather than all four sitting greyed, because a
 * coverage cannot be priced until we know what it is going onto.
 *
 * Three things the first version of this got wrong, all of them
 * about getting out of the customer's way:
 *
 * The artwork had the whole left half of a 1600px page, so on a
 * laptop the questions were below the fold. It is capped now - a
 * phone skin is a tall rectangle and no amount of screen makes it
 * worth more than about 420px.
 *
 * The brands were a sideways-scrolling strip, which hides half of
 * them behind a drag. They wrap now, and they are ordered by how
 * often somebody walks in holding one rather than by how many models
 * we cut - Samsung ships forty phones a year and Apple ships four,
 * so counting models buries Apple at eighth.
 *
 * The coverages arrive from the server when the device is chosen: a
 * design cut for phones has 1,033 devices and 2,400 options behind
 * it, all of it to show three lines. Ones we cannot sell are shown
 * with the reason rather than hidden - "Back Only, N/A for this one"
 * is an answer, a quietly shorter list is not.
 */

export function DesignConfigurator({
  design,
  device,
  whatsapp,
  categoryLabels = CATEGORY_LABEL,
}: {
  design: DesignPage;
  /** category names from the database; the static map is the fallback */
  categoryLabels?: Record<string, string>;
  /** the category the customer came in through, if any */
  device?: string;
  /** the shop's WhatsApp number, read from settings on the server */
  whatsapp?: string;
}) {
  const router = useRouter();

  // Someone who clicked Camera should not have to look past twelve
  // phone brands, so the chips open on the device they arrived on.
  const inDevice = useMemo(
    () => (device ? design.brands.filter((b) => b.category === device) : design.brands),
    [device, design.brands],
  );
  // Arrived from a device we have no models for yet (Laptop before its
  // models are added): offering phone brands instead sells the wrong
  // thing, so the page says so and offers WhatsApp.
  const noModels = !!device && inDevice.length === 0;
  const brandChoices = useMemo(
    () => (noModels ? [] : inDevice.length > 0 ? inDevice : design.brands),
    [noModels, inDevice, design.brands],
  );

  const [brandSlug, setBrandSlug] = useState<string | null>(
    brandChoices.length === 1 ? brandChoices[0].slug : null,
  );
  const [modelId, setModelId] = useState("");
  const [chosenDevice, setChosenDevice] = useState<DeviceCoverages | null>(null);
  const [variantId, setVariantId] = useState<string | null>(null);
  // Laptop parts are not either/or: a customer can want the lid alone
  // or all three, so they are ticked rather than chosen.
  const [parts, setParts] = useState<string[]>([]);
  const [logoCutout, setLogoCutout] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [photoState, setPhoto] = useState(0);

  const [loadingDevice, startLoad] = useTransition();
  const [adding, startAdd] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(
    null,
  );

  const brand = brandChoices.find((b) => b.slug === brandSlug) ?? null;

  // The photos of this design on the device being bought come first:
  // someone on the Camera page sees it on a camera. With no device
  // known yet, one photo of each device follows the swatch.
  const photoDevice = brand?.category ?? device;
  const onDevice = (photoDevice && design.devicePhotos[photoDevice]) || [];
  const photos = [
    ...new Set(
      [
        ...onDevice,
        design.imageUrl,
        ...design.gallery,
        ...(onDevice.length
          ? []
          : Object.values(design.devicePhotos).map((list) => list[0])),
      ].filter((u): u is string => Boolean(u)),
    ),
  ];
  const photo = Math.min(photoState, Math.max(photos.length - 1, 0));
  const selectedModel = brand?.models.find((m) => m.id === modelId) ?? null;
  const [added, setAdded] = useState<{ line: string; price: string } | null>(null);

  // Only phones ask a question here; everything else is sold in one
  // skin and its single option is taken for the customer.
  // Phones always choose a coverage; anything else chooses only when
  // there is more than one material (or laptop part) to choose from.
  const asksCoverage =
    chosenDevice?.optionLabel === "Coverage" || (chosenDevice?.options.length ?? 0) > 1;

  const chosen =
    chosenDevice?.options.find((o) => o.variantId === variantId) ?? null;

  const multi = !!chosenDevice?.options.some((o) => o.portion);
  const picked: NonNullable<typeof chosen>[] = multi
    ? (chosenDevice?.options ?? []).filter((o) => o.available && parts.includes(o.variantId))
    : chosen
      ? [chosen]
      : [];

  const unitInPaise = picked.length
    ? picked.reduce((sum, o) => sum + o.priceInPaise + design.priceInPaise, 0)
    : null;
  const totalInPaise = unitInPaise === null ? null : unitInPaise * quantity;

  const brandGroups = useMemo(() => {
    const map = new Map<string, typeof brandChoices>();
    for (const b of brandChoices) {
      const list = map.get(b.category) ?? [];
      list.push(b);
      map.set(b.category, list);
    }
    return [...map.entries()];
  }, [brandChoices]);

  function pickBrand(slug: string) {
    setBrandSlug(slug);
    setPhoto(0);
    setModelId("");
    setChosenDevice(null);
    setVariantId(null);
    setParts([]);
    setResult(null);
  }

  function pickModel(id: string) {
    setModelId(id);
    setChosenDevice(null);
    setVariantId(null);
    setParts([]);
    setResult(null);
    if (!id) return;

    startLoad(async () => {
      const d = await getCoveragesFor(id);
      setChosenDevice(d);
      // One real choice is not a choice; take it.
      const live = d?.options.filter((o) => o.available) ?? [];
      if (live.length === 1) {
        setVariantId(live[0].variantId);
        setParts([live[0].variantId]);
      }
    });
  }

  function add() {
    if (!picked.length) return;
    setResult(null);
    startAdd(async () => {
      // One cart line per part, so each can be changed or removed alone.
      let r: { ok: boolean; message: string } = { ok: false, message: "" };
      for (const o of picked) {
        r = await addToCart({
          variantId: o.variantId,
          quantity,
          designId: design.id,
          logoCutout: chosenDevice?.logoCutout ? logoCutout : undefined,
        });
        if (!r.ok) break;
      }
      setResult(r);
      if (r.ok) {
        setAdded({
          line: [
            design.name,
            chosenDevice?.deviceName,
            asksCoverage ? picked.map((o) => o.label).join(" + ") : null,
            quantity > 1 ? `× ${quantity}` : null,
          ]
            .filter(Boolean)
            .join(" · "),
          price: formatPaise(unitInPaise! * quantity),
        });
        router.refresh();
      }
    });
  }

  const buyLabel = adding
    ? "Adding…"
    : picked.length > 1
      ? `Add ${picked.length} parts to cart`
      : picked.length === 1 && picked[0].available
      ? "Add to cart"
      : !brand
        ? "Pick a brand"
        : !chosenDevice
          ? "Pick your model"
          : multi
            ? "Pick one or more parts"
            : asksCoverage
            ? `Pick a ${chosenDevice.optionLabel.toLowerCase()}`
            : "Not available for this model";

  return (
    // Spans the full page container (1600px). It used to sit in an
    // 1180px box inside it, which left a dead margin down both sides
    // on a laptop or a desktop while the header ran the full width.
    //
    // Both tracks are capped and pushed apart with space-between, so
    // the artwork lines up with the left edge of the header and the
    // buy column with the right, and the slack lands in the middle as
    // breathing room rather than as a gutter outside the content. The
    // caps also stop the select and the buy button from stretching to
    // 900px on a wide screen. Below lg the two stack.
    <div className="grid w-full gap-10 lg:grid-cols-[minmax(0,440px)_minmax(0,620px)] lg:justify-between lg:gap-12 xl:grid-cols-[minmax(0,520px)_minmax(0,680px)] xl:gap-16 2xl:grid-cols-[minmax(0,580px)_minmax(0,720px)]">
      {/* ---------------- the artwork ---------------- */}
      <div className="mx-auto w-full max-w-[460px] lg:sticky lg:top-24 lg:max-w-none lg:self-start">
        <div className="flex flex-col-reverse gap-3 sm:flex-row">
        {photos.length > 1 && (
          <div className="flex gap-2.5 overflow-x-auto sm:w-[72px] sm:shrink-0 sm:flex-col sm:overflow-visible">
            {photos.map((src, i) => (
              <button
                key={src}
                type="button"
                aria-label={`Photo ${i + 1}`}
                aria-pressed={i === photo}
                onClick={() => setPhoto(i)}
                className={`relative aspect-square w-16 shrink-0 overflow-hidden rounded-[10px] border-2 bg-white sm:w-full ${
                  i === photo ? "border-accent" : "border-transparent hover:border-hairline-strong"
                }`}
              >
                <Image src={src} alt="" fill sizes="72px" className="object-cover" />
              </button>
            ))}
          </div>
        )}
        <div className="relative aspect-[4/5] min-w-0 flex-1 overflow-hidden rounded-[var(--r-md)] border border-hairline bg-white">
          {photos[photo] && (
            <Image
              src={photos[photo]}
              alt={design.name}
              fill
              sizes="(min-width: 1536px) 580px, (min-width: 1280px) 520px, (min-width: 1024px) 440px, (min-width: 460px) 460px, 100vw"
              className="object-contain p-5"
              priority
            />
          )}
        </div>
        </div>
      </div>

      {/* ---------------- the choices ---------------- */}
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-accent">
          {design.categoryName}
        </p>
        <h1 className="mt-2 text-[28px] font-bold leading-tight tracking-tight text-text-hi md:text-[34px]">
          {design.name}
        </h1>

        <p className="mt-2 flex items-baseline gap-2">
          <span className="text-[22px] font-bold tabular-nums text-text-hi">
            {unitInPaise === null
              ? design.priceInPaise > 0
                ? formatPaise(design.priceInPaise)
                : "—"
              : formatPaise(unitInPaise)}
          </span>
          {unitInPaise === null && (
            <span className="text-[13px] text-text-mid">
              Pick your device for the price
            </span>
          )}
        </p>

        {noModels ? (
          <div className="mt-6 rounded-[var(--r-md)] border border-hairline bg-surface-1 p-5">
            <p className="text-[15px] font-bold text-text-hi">
              {categoryLabels[device!] ?? device} models are coming soon
            </p>
            <p className="mt-2 text-[13.5px] leading-relaxed text-text-mid">
              We cut this design for your {(categoryLabels[device!] ?? device!).toLowerCase()}, but
              the models are not on the site yet. Tell us yours and we will quote it.
            </p>
            <Link
              href="/request-model"
              className="mt-4 inline-flex h-11 items-center rounded-full bg-accent px-6 text-[14px] font-bold text-accent-ink hover:bg-accent-hover"
            >
              Request your model
            </Link>
          </div>
        ) : (
        <>
        {/* 1. brand */}
        <Step n={1} title="Select brand" value={brand?.name}>
          {brandGroups.map(([category, brands]) => (
            <div key={category} className="mt-3">
              {brandGroups.length > 1 && (
                <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-text-low">
                  {categoryLabels[category] ?? category}
                </p>
              )}
              {/* Wrapped, not a scrolling strip: a brand hidden behind
                  a sideways drag is a brand nobody finds. */}
              <div className="flex flex-wrap gap-2">
                {brands.map((b) => (
                  <button
                    key={`${b.category}-${b.slug}`}
                    type="button"
                    aria-pressed={b.slug === brandSlug}
                    onClick={() => pickBrand(b.slug)}
                    className={`h-10 rounded-[var(--r-sm)] border px-4 text-[13.5px] font-bold transition-colors ${
                      b.slug === brandSlug
                        ? "border-accent bg-accent-soft/40 text-accent"
                        : "border-hairline text-text-mid hover:border-hairline-strong hover:text-text-hi"
                    }`}
                  >
                    {b.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </Step>

        {/* 2. model */}
        <Step
          n={2}
          title={brand ? `Select ${brand.name} model` : "Select model"}
          required
        >
          {selectedModel && (
            <p className="mt-3 flex items-center gap-2 text-[18px] font-bold leading-tight text-accent">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M20 6 9 17l-5-5" />
              </svg>
              {selectedModel.name}
            </p>
          )}
          {brand?.category === "phone" ? (
            <ModelSearch
              key={brand.slug}
              brandName={brand.name}
              models={brand.models}
              selectedName={selectedModel?.name}
              onPick={pickModel}
            />
          ) : (
          <select
            value={modelId}
            disabled={!brand}
            onChange={(e) => pickModel(e.target.value)}
            aria-label="Device model"
            className="mt-3 h-12 w-full rounded-[var(--r-sm)] border border-hairline bg-surface-1 px-4 text-[14px] text-text-hi focus:border-accent focus:outline-none disabled:opacity-50"
          >
            <option value="">
              {!brand
                ? "Pick a brand first"
                : `Select your ${brand.name} model…`}
            </option>
            {(brand?.models ?? []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          )}

          {loadingDevice && (
            <p className="mt-2 text-[12px] text-text-low">
              Checking what we cut for it…
            </p>
          )}

          {/* The cutting layout, so the customer can match it to their
              own device before paying for the wrong model. */}
          {chosenDevice?.layoutDiagramUrl && (
            <a
              href={chosenDevice.layoutDiagramUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-3 flex items-center gap-3 rounded-[var(--r-sm)] border border-hairline bg-surface-1 p-3 text-[13px] text-text-hi hover:border-accent"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={chosenDevice.layoutDiagramUrl}
                alt={`Cutting layout for ${chosenDevice.deviceName}`}
                className="h-16 w-16 shrink-0 rounded-[6px] bg-white object-contain"
              />
              <span>
                <b className="block">Check your model</b>
                <span className="text-[12px] text-text-mid">
                  Compare this layout with your device before ordering.
                </span>
              </span>
            </a>
          )}
        </Step>

        {/* 3. coverage - phones only, once there is a device to price */}
        {chosenDevice && asksCoverage && (
        <Step
          n={3}
          title={
            chosenDevice.optionLabel === "Coverage"
              ? "Coverage option"
              : multi
                ? "Parts - pick one or more"
                : "Material"
          }
          required
          value={
            multi
              ? picked.length
                ? `${picked.length} of ${chosenDevice.options.filter((o) => o.available).length} parts`
                : undefined
              : chosen?.label
          }
        >
          <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
            {chosenDevice.options.map((o) => {
              const selected = multi ? parts.includes(o.variantId) : o.variantId === variantId;

              return (
                <button
                  key={o.variantId}
                  type="button"
                  disabled={!o.available}
                  onClick={() =>
                    multi
                      ? setParts((p) =>
                          p.includes(o.variantId)
                            ? p.filter((x) => x !== o.variantId)
                            : [...p, o.variantId],
                        )
                      : setVariantId(o.variantId)
                  }
                  aria-pressed={selected}
                  className={`rounded-[var(--r-sm)] border px-4 py-3.5 text-left transition-colors ${
                    selected
                      ? "border-accent bg-accent-soft/40"
                      : "border-hairline bg-surface-1"
                  } ${
                    !o.available
                      ? "cursor-not-allowed opacity-45"
                      : "hover:border-hairline-strong"
                  }`}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="flex items-start gap-2 text-[13.5px] font-bold leading-tight text-text-hi">
                      {multi && (
                        <span
                          aria-hidden
                          className={`mt-px grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border ${
                            selected ? "border-accent bg-accent text-accent-ink" : "border-hairline-strong"
                          }`}
                        >
                          {selected && (
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M20 6 9 17l-5-5" />
                            </svg>
                          )}
                        </span>
                      )}
                      {o.label}
                    </span>
                    {o.reason && (
                      <span className="shrink-0 text-[10px] font-bold uppercase text-danger">
                        {o.reason}
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block text-[12px] text-text-mid">
                    {o.available
                      ? formatPaise(o.priceInPaise + design.priceInPaise)
                      : (COVERAGE_BLURB[o.label] ?? "")}
                  </span>
                </button>
              );
            })}
          </div>
          {multi && chosenDevice.options.filter((o) => o.available).length > 1 && (
            <button
              type="button"
              onClick={() => {
                const all = chosenDevice.options.filter((o) => o.available).map((o) => o.variantId);
                setParts(parts.length === all.length ? [] : all);
              }}
              className="mt-3 text-[13px] font-bold text-accent hover:underline"
            >
              {parts.length === chosenDevice.options.filter((o) => o.available).length
                ? "Clear all"
                : "Select all parts (full set)"}
            </button>
          )}
        </Step>
        )}

        {/* 4. logo */}
        {chosenDevice?.logoCutout && (
          <Step
            n={4}
            title="Apple logo cutout"
            value={logoCutout ? "With cutout" : "Solid back"}
          >
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <Choice
                selected={logoCutout}
                onClick={() => setLogoCutout(true)}
                title="With Logo Cutout"
                body="Cut around the logo"
              />
              <Choice
                selected={!logoCutout}
                onClick={() => setLogoCutout(false)}
                title="Solid Back"
                body="One unbroken piece"
              />
            </div>
          </Step>
        )}

        </>
        )}

        {/* buy */}
        <div className="mt-8 border-t border-hairline pt-6">
          {totalInPaise !== null && quantity > 1 && (
            <p className="mb-3 flex items-baseline justify-between text-[13px]">
              <span className="text-text-mid">
                {quantity} × {formatPaise(unitInPaise!)}
              </span>
              <span className="text-[17px] font-bold tabular-nums text-text-hi">
                {formatPaise(totalInPaise)}
              </span>
            </p>
          )}

          {!noModels && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-12 items-center rounded-[var(--r-sm)] border border-hairline">
              <button
                type="button"
                aria-label="Fewer"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="h-full w-11 text-[17px] text-text-mid hover:text-text-hi"
              >
                −
              </button>
              <span className="w-8 text-center text-[14px] tabular-nums text-text-hi">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="More"
                onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                className="h-full w-11 text-[17px] text-text-mid hover:text-text-hi"
              >
                +
              </button>
            </div>

            <button
              type="button"
              disabled={!picked.length || adding}
              onClick={add}
              className="inline-flex h-12 min-w-[200px] flex-1 items-center justify-center rounded-full bg-accent px-8 text-[15px] font-bold text-accent-ink transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-45"
            >
              {buyLabel}
            </button>
          </div>
          )}

          {result && !result.ok && (
            <p role="status" className="mt-3 text-[13px] text-danger">
              {result.message}
            </p>
          )}

          {added && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Added to cart"
              onClick={() => setAdded(null)}
              className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[400px] rounded-[16px] border border-hairline bg-surface-1 p-6 text-center"
              >
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-accent text-accent-ink">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                </span>
                <p role="status" className="mt-4 text-[20px] font-bold text-text-hi">
                  Added to cart
                </p>
                <p className="mt-2 text-[14px] leading-relaxed text-text-mid">{added.line}</p>
                <p className="mt-1 text-[15px] font-bold tabular-nums text-text-hi">{added.price}</p>
                <div className="mt-6 grid gap-2.5">
                  <Link
                    href="/cart"
                    className="inline-flex h-12 items-center justify-center rounded-full bg-accent text-[15px] font-bold text-accent-ink hover:bg-accent-hover"
                  >
                    View cart
                  </Link>
                  <button
                    type="button"
                    onClick={() => setAdded(null)}
                    className="h-12 rounded-full border border-hairline text-[14px] font-bold text-text-mid hover:border-hairline-strong hover:text-text-hi"
                  >
                    Continue shopping
                  </button>
                </div>
              </div>
            </div>
          )}

          <a
            href={whatsappAboutDevice({
              device: chosenDevice?.deviceName ?? (noModels ? categoryLabels[device!] ?? device! : "device"),
              design: design.name,
              coverage: picked.length ? picked.map((o) => o.label).join(" + ") : null,
              logoCutout: chosenDevice?.logoCutout ? logoCutout : null,
              number: whatsapp,
            })}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-hairline text-[13.5px] font-bold text-text-mid transition-colors hover:border-hairline-strong hover:text-text-hi"
          >
            Not sure? Ask on WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}

const COVERAGE_BLURB: Record<string, string> = {
  "Full Wrap": "360° body + sides",
  "Back With Sides": "Rear panel + frame",
  "Back Only": "Back panel only",
};

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Phones only: a brand can have 235 models, so it filters as you type. */
function ModelSearch({
  brandName,
  models,
  selectedName,
  onPick,
}: {
  brandName: string;
  models: { id: string; name: string }[];
  selectedName?: string;
  onPick: (id: string) => void;
}) {
  const [query, setQuery] = useState(selectedName ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const words = query.toLowerCase().split(/\s+/).map(squash).filter(Boolean);
  const matches = words.length
    ? models.filter((m) => words.every((w) => squash(m.name).includes(w)))
    : models;

  function choose(m: { id: string; name: string }) {
    setQuery(m.name);
    setOpen(false);
    onPick(m.id);
  }

  return (
    <div className="relative mt-3">
      <input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
          // Editing the name un-picks the model, so the box never shows
          // one phone while the page is pricing another.
          if (selectedName) onPick("");
        }}
        onFocus={(e) => {
          setOpen(true);
          e.target.select();
        }}
        onBlur={() => {
          setOpen(false);
          setQuery(selectedName ?? "");
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((i) => Math.min(i + 1, matches.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter" && open && matches[active]) {
            e.preventDefault();
            choose(matches[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        placeholder={`Type your ${brandName} model, e.g. ${models[0]?.name ?? ""}`}
        aria-label="Device model"
        role="combobox"
        aria-expanded={open}
        aria-controls="model-results"
        autoComplete="off"
        className="h-12 w-full rounded-[var(--r-sm)] border border-hairline bg-surface-1 px-4 text-[14px] text-text-hi placeholder:text-text-low focus:border-accent focus:outline-none"
      />
      {open && (
        <ul
          id="model-results"
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-[300px] overflow-y-auto rounded-[var(--r-sm)] border border-hairline-strong bg-surface-1 py-1 shadow-xl"
        >
          {matches.length === 0 ? (
            <li className="px-4 py-3 text-[13.5px] text-text-low">
              No {brandName} model matches that
            </li>
          ) : (
            matches.map((m, i) => (
              <li
                key={m.id}
                role="option"
                aria-selected={i === active}
                // mousedown, not click: the input's blur would close the
                // list before a click could land
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(m);
                }}
                onMouseEnter={() => setActive(i)}
                className={`cursor-pointer px-4 py-2.5 text-[14px] ${
                  i === active ? "bg-accent-soft/40 text-accent" : "text-text-hi"
                }`}
              >
                {m.name}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

function Step({
  n,
  title,
  required = false,
  value,
  children,
}: {
  n: number;
  title: string;
  required?: boolean;
  value?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-6 border-t border-hairline pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-text-mid">
          {n}. {title}
          {required && <sup className="ml-1 text-danger">*</sup>}
        </h2>
        {value && (
          <p className="text-[12.5px] font-bold text-accent">{value}</p>
        )}
      </div>
      {children}
    </section>
  );
}

function Choice({
  selected,
  onClick,
  title,
  body,
}: {
  selected: boolean;
  onClick: () => void;
  title: string;
  body: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`flex items-start gap-2.5 rounded-[var(--r-sm)] border px-4 py-3.5 text-left transition-colors ${
        selected
          ? "border-accent bg-accent-soft/40"
          : "border-hairline bg-surface-1 hover:border-hairline-strong"
      }`}
    >
      <span
        aria-hidden
        className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
          selected ? "bg-accent" : "bg-hairline-strong"
        }`}
      />
      <span>
        <span className="block text-[13.5px] font-bold text-text-hi">
          {title}
        </span>
        <span className="mt-0.5 block text-[12px] text-text-mid">{body}</span>
      </span>
    </button>
  );
}

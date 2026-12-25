"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Empty, Pill } from "./ui";
import { CATEGORY_LABEL } from "@/lib/catalog-shared";
import {
  addDesignMedia,
  deleteDesignMedia,
  setDesignMediaRole,
  createDesignCategory,
  deleteDesign,
  deleteDesignCategory,
  setDesignMediaDevice,
  saveDesign,
  setDesignActive,
  updateDesignCategory,
} from "@/app/admin/actions";
import type { DesignCategoryRow, DesignRow } from "@/lib/designs";
import { uploadFile } from "./upload";

const ROLE_LABEL: Record<string, string> = {
  MOCKUP: "Mockup (on a device)",
  CUT_LAYOUT: "Cut layout (workshop only)",
  LISTING: "Listing photo",
};

/**
 * Designs: add the artwork, say what it is called and what it goes on.
 *
 * The photograph is the design - a row of text here would be useless
 * - so the form leads with the picture and the list is a grid of
 * them, not a table. Everything else is three answers: a name, which
 * kind it is, and which devices it is cut for.
 *
 * Devices default to all. A design added in a hurry should appear
 * everywhere rather than nowhere: nobody notices a design that is
 * missing, and they do notice one in the wrong place.
 *
 * Editing opens the same form with the fields filled, and leaving the
 * file empty keeps the photograph that is already there - so a typo
 * in a name does not cost an upload.
 */

type ShopCategory = { slug: string; name: string; models: number };

const BLANK = {
  id: "",
  name: "",
  categorySlug: "",
  deviceSlugs: [] as string[],
  active: true,
  price: "",
  gallery: [] as string[],
};

type Draft = typeof BLANK;

export function DesignManager({
  categories,
  designs,
  shopCategories,
}: {
  categories: DesignCategoryRow[];
  designs: DesignRow[];
  shopCategories: ShopCategory[];
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const extrasRef = useRef<HTMLInputElement>(null);
  const [extraPreviews, setExtraPreviews] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [newCategory, setNewCategory] = useState("");
  const coverRef = useRef<HTMLInputElement>(null);
  const [editingKind, setEditingKind] = useState<DesignCategoryRow | null>(null);
  const [kindName, setKindName] = useState("");
  const [kindDevices, setKindDevices] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const mediaRef = useRef<HTMLInputElement>(null);
  const [mediaRole, setMediaRole] = useState("MOCKUP");
  const [mediaDevice, setMediaDevice] = useState("");

  function addMedia() {
    const file = mediaRef.current?.files?.[0];
    if (!draft?.id || !file) return;
    startTransition(async () => {
      const up = await uploadFile(file);
      if ("error" in up) {
        setResult({ ok: false, message: up.error });
        return;
      }
      const r = await addDesignMedia(
        draft.id,
        up.url,
        mediaRole as "MOCKUP",
        mediaDevice || null,
      );
      setResult(r);
      if (mediaRef.current) mediaRef.current.value = "";
      router.refresh();
    });
  }

  function changeMedia(id: string, role: string) {
    startTransition(async () => {
      setResult(await setDesignMediaRole(id, role as "MOCKUP"));
      router.refresh();
    });
  }

  function changeMediaDevice(id: string, device: string) {
    startTransition(async () => {
      setResult(await setDesignMediaDevice(id, device || null));
      router.refresh();
    });
  }

  function removeMedia(id: string) {
    if (!window.confirm("Remove this photo?")) return;
    startTransition(async () => {
      setResult(await deleteDesignMedia(id));
      router.refresh();
    });
  }
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(
    null,
  );

  const catNames = Object.fromEntries(shopCategories.map((c) => [c.slug, c.name]));

  const editing = draft?.id
    ? designs.find((d) => d.id === draft.id) ?? null
    : null;

  /** collection: preselect it when "Add" is pressed on its tile. */
  function open(d?: DesignRow, collection?: string) {
    setResult(null);
    setPreview(null);
    setExtraPreviews([]);
    if (fileRef.current) fileRef.current.value = "";
    if (extrasRef.current) extrasRef.current.value = "";
    setDraft(
      d
        ? {
            id: d.id,
            name: d.name,
            categorySlug: d.categorySlug,
            deviceSlugs: d.deviceSlugs,
            active: d.active,
            price: d.priceInPaise ? String(d.priceInPaise / 100) : "",
            gallery: d.gallery,
          }
        : // No collection picked for them: a silent default is how a
          // texture ended up filed under Embossed.
          { ...BLANK, categorySlug: collection ?? "" },
    );
  }

  function pickFile(file: File | null) {
    setPreview(file ? URL.createObjectURL(file) : null);
  }

  function submit() {
    if (!draft) return;

    const form = new FormData();
    const file = fileRef.current?.files?.[0];
    if (file) form.set("image", file);
    for (const extra of extrasRef.current?.files ?? []) form.append("gallery", extra);

    // Ask for what is missing in the form's own order.
    const missing = !draft.deviceSlugs.length
      ? "Step 1: pick at least one device."
      : !draft.categorySlug
        ? "Step 2: pick a skin type."
        : !file && !draft.id
          ? "Step 3: add a photo of the design."
          : !draft.name.trim()
            ? "Step 4: give it a name."
            : null;
    if (missing) {
      setResult({ ok: false, message: missing });
      return;
    }

    startTransition(async () => {
      const r = await saveDesign(draft, form);
      setResult(r);
      if (r.ok) {
        setDraft(null);
        setPreview(null);
        router.refresh();
      }
    });
  }

  function remove(d: DesignRow) {
    if (!window.confirm(`Delete ${d.name}? This cannot be undone.`)) return;
    startTransition(async () => {
      const r = await deleteDesign(d.id);
      setResult(r);
      if (r.ok) router.refresh();
    });
  }

  function toggle(d: DesignRow) {
    startTransition(async () => {
      const r = await setDesignActive(d.id, !d.active);
      setResult(r);
      if (r.ok) router.refresh();
    });
  }

  function openKind(c: DesignCategoryRow) {
    setResult(null);
    setEditingKind(c);
    setKindName(c.name);
    setKindDevices(c.deviceSlugs);
    if (coverRef.current) coverRef.current.value = "";
  }

  function saveKind() {
    if (!editingKind) return;
    const form = new FormData();
    const file = coverRef.current?.files?.[0];
    if (file) form.set("image", file);

    startTransition(async () => {
      const r = await updateDesignCategory(
        editingKind.slug,
        { name: kindName, deviceSlugs: kindDevices },
        form,
      );
      setResult(r);
      if (r.ok) {
        setEditingKind(null);
        router.refresh();
      }
    });
  }

  function removeKind(c: DesignCategoryRow) {
    if (!window.confirm(`Delete the ${c.name} skin type?`)) return;
    startTransition(async () => {
      const r = await deleteDesignCategory(c.slug);
      setResult(r);
      if (r.ok) {
        setEditingKind(null);
        router.refresh();
      }
    });
  }

  function addCategory() {
    const name = newCategory.trim();
    if (!name) return;
    startTransition(async () => {
      const r = await createDesignCategory(name);
      setResult(r);
      if (r.ok) {
        setNewCategory("");
        router.refresh();
      }
    });
  }

  const byCategory = categories
    .map((c) => ({ ...c, items: designs.filter((d) => d.categorySlug === c.slug) }))
    .filter((c) => c.items.length > 0 || designs.length === 0);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => open()}
          className="h-11 rounded-[8px] bg-accent px-5 text-[14px] font-bold text-black"
        >
          Add a design
        </button>

        <a
          href="/admin/designs/bulk"
          className="inline-flex h-11 items-center rounded-[8px] border border-hairline px-5 text-[14px] font-bold text-text-hi hover:border-accent"
        >
          Bulk upload
        </a>

        <span className="text-[13px] text-text-low">
          {designs.length} design{designs.length === 1 ? "" : "s"} in{" "}
          {categories.length} skin type{categories.length === 1 ? "" : "s"}
        </span>

        <span className="ml-auto flex items-center gap-2">
          <label htmlFor="new-kind" className="sr-only">
            New skin type
          </label>
          <input
            id="new-kind"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") addCategory();
            }}
            placeholder="New skin type — e.g. Marble"
            className="h-11 w-[220px] rounded-[8px] border border-hairline bg-surface-1 px-4 text-[14px] text-text-hi placeholder:text-text-low focus:border-accent focus:outline-none"
          />
          <button
            type="button"
            onClick={addCategory}
            disabled={pending || !newCategory.trim()}
            className="h-11 rounded-[8px] border border-hairline px-4 text-[13px] font-bold text-text-mid hover:border-hairline-strong hover:text-text-hi disabled:opacity-40"
          >
            Add skin type
          </button>
        </span>
      </div>

      {/* How a design reaches a customer, in the shop's own order. */}
      <ol className="mb-8 flex flex-wrap items-center gap-x-2 gap-y-2 rounded-[12px] border border-hairline bg-surface-1 px-4 py-3 text-[12.5px]">
        <li className="mr-2 font-bold text-text-hi">On the shop:</li>
        {[
          ["Device", "Lens"],
          ["Skin type", "Texture"],
          ["Design", "Black Honeycomb"],
          ["Brand & model", "Canon RF 24-105"],
        ].map(([step, example], i) => (
          <li key={step} className="flex items-center gap-2">
            {i > 0 && <span className="text-text-low" aria-hidden>→</span>}
            <span className="rounded-full border border-hairline px-3 py-1 text-text-hi">
              <b>{step}</b>{" "}
              <span className="text-text-low">({example})</span>
            </span>
          </li>
        ))}
        <li className="basis-full text-text-low sm:ml-auto sm:basis-auto">
          The price comes from Prices, not from here.
        </li>
      </ol>

      {/* The collections themselves. Every one shows on the shop,
          empty or not, so every one needs a name and a tile - and an
          empty collection cannot borrow a picture from a design it
          does not have. */}
      <section className="mb-10">
        <h2 className="mb-3 text-[15px] font-bold tracking-tight text-text-hi">
          Skin types
        </h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {categories.map((c) => (
            <li
              key={c.slug}
              className="overflow-hidden rounded-[12px] border border-hairline bg-surface-1"
            >
              <span className="relative block aspect-square bg-surface-2">
                {(() => {
                  // Same picture the shop shows: a real design that is on
                  // sale. The old stock tile photos only come last, so the
                  // client never sees a picture that is not theirs.
                  const mine = designs.filter((d) => d.categorySlug === c.slug && d.imageUrl);
                  const cover =
                    mine.find((d) => d.active)?.imageUrl ?? mine[0]?.imageUrl ?? null;
                  return cover ? (
                  <Image
                    src={cover}
                    alt=""
                    fill
                    sizes="20vw"
                    className="object-cover"
                  />
                  ) : (
                    <span className="absolute inset-0 grid place-items-center px-4 text-center text-[12px] text-text-low">
                      No designs yet. Press + Add.
                    </span>
                  );
                })()}
              </span>
              <span className="block px-3 py-2.5">
                <span className="block truncate text-[13px] font-bold text-text-hi">
                  {c.name}
                </span>
                <span className="mt-0.5 flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-[11.5px] text-text-low">
                    {(() => {
                      const live = designs.filter((d) => d.categorySlug === c.slug && d.active);
                      const hidden = designs.filter((d) => d.categorySlug === c.slug && !d.active).length;
                      if (live.length === 0)
                        return hidden
                          ? `${hidden} hidden — not on the shop`
                          : "Empty — not on the shop yet";
                      return `${live.length} on the shop · ${showsIn(
                        live.map((d) => d.deviceSlugs),
                        catNames,
                      )}`;
                    })()}
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => open(undefined, c.slug)}
                      className="text-[11.5px] font-bold text-accent hover:underline"
                    >
                      + Add
                    </button>
                    <button
                      type="button"
                      onClick={() => openKind(c)}
                      className="text-[11.5px] font-bold text-text-low hover:text-text-hi"
                    >
                      Edit
                    </button>
                  </span>
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {designs.length === 0 ? (
        <Empty
          title="No designs yet"
          body="Add the artwork customers choose from. Until one is here, the shop asks them for a coverage and nothing else."
        />
      ) : (
        <div className="space-y-10">
          {byCategory.map((c) => (
            <section key={c.slug}>
              <h2 className="mb-4 flex items-center gap-3 text-[15px] font-bold tracking-tight text-text-hi">
                {c.name}
                <span className="text-[12px] font-normal text-text-low">
                  {c.items.length}
                </span>
              </h2>

              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {c.items.map((d) => (
                  <li
                    key={d.id}
                    className={`overflow-hidden rounded-[14px] border border-hairline bg-surface-1 ${
                      d.active ? "" : "opacity-55"
                    }`}
                  >
                    <div className="relative aspect-[4/5] bg-surface-2">
                      {d.imageUrl ? (
                        <Image
                          src={d.imageUrl}
                          alt={d.name}
                          fill
                          sizes="(max-width: 640px) 100vw, 25vw"
                          className="object-cover"
                        />
                      ) : (
                        <span className="grid h-full place-items-center text-[12px] text-text-low">
                          No photo
                        </span>
                      )}
                    </div>

                    <div className="p-4">
                      <p className="flex items-center gap-2 text-[14px] font-bold text-text-hi">
                        {d.name}
                        {!d.active && <Pill tone="warning">Hidden</Pill>}
                      </p>

                      <dl className="mt-2 space-y-1 text-[12px]">
                        <div className="flex gap-2">
                          <dt className="w-[72px] shrink-0 text-text-low">Skin type</dt>
                          <dd className="font-bold text-text-hi">{c.name}</dd>
                        </div>
                        <div className="flex gap-2">
                          <dt className="w-[72px] shrink-0 text-text-low">Shows in</dt>
                          <dd className="font-bold text-text-hi">
                            {showsIn([d.deviceSlugs], catNames)}
                          </dd>
                        </div>
                        {d.priceInPaise > 0 && (
                          <div className="flex gap-2">
                            <dt className="w-[72px] shrink-0 text-text-low">Extra</dt>
                            <dd className="font-bold text-text-hi">
                              +Rs. {(d.priceInPaise / 100).toLocaleString("en-IN")}
                            </dd>
                          </div>
                        )}
                      </dl>

                      <div className="mt-3 flex items-center gap-4 text-[12px] font-bold">
                        <button
                          type="button"
                          onClick={() => open(d)}
                          className="text-accent hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => toggle(d)}
                          disabled={pending}
                          className="text-text-low hover:text-text-hi disabled:opacity-40"
                        >
                          {d.active ? "Hide" : "Show"}
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(d)}
                          disabled={pending}
                          className="ml-auto text-text-low hover:text-danger disabled:opacity-40"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {result && !draft && (
        <p
          role="status"
          className={`mt-6 text-[13px] font-bold ${
            result.ok ? "text-success" : "text-danger"
          }`}
        >
          {result.message}
        </p>
      )}

      {editingKind && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Edit the ${editingKind.name} skin type`}
          className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4"
        >
          <div className="w-full max-w-[460px] rounded-[16px] border border-hairline bg-surface-1 p-6">
            <h2 className="text-[17px] font-bold tracking-tight text-text-hi">
              {editingKind.name}
            </h2>
            <p className="mt-1 text-[12.5px] text-text-mid">
              Pick the categories where customers see this collection.
            </p>

            <div className="mt-5 space-y-5">
              <div>
                <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.08em] text-text-low">
                  Tile
                </p>
                <div className="flex items-center gap-4">
                  <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-[8px] border border-hairline bg-surface-2">
                    {editingKind.imageUrl && (
                      <Image
                        src={editingKind.imageUrl}
                        alt=""
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <input
                      ref={coverRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="w-full text-[13px] text-text-mid file:mr-3 file:rounded-[6px] file:border-0 file:bg-surface-2 file:px-3 file:py-2 file:text-[13px] file:font-bold file:text-text-hi"
                    />
                    <p className="mt-2 text-[12px] text-text-low">
                      Leave empty to keep the one there now.
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.08em] text-text-low">
                  Shows in
                </p>
                <div className="flex flex-wrap gap-2">
                  {shopCategories.map((c) => {
                    const on = kindDevices.includes(c.slug);
                    return (
                      <button
                        key={c.slug}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setKindDevices(
                            on
                              ? kindDevices.filter((x) => x !== c.slug)
                              : [...kindDevices, c.slug],
                          )
                        }
                        className={`h-9 rounded-[8px] border px-3 text-[12.5px] font-bold transition-colors ${
                          on
                            ? "border-accent bg-accent text-black"
                            : "border-hairline text-text-mid hover:border-hairline-strong hover:text-text-hi"
                        }`}
                      >
                        {on && "✓ "}
                        {c.name}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[12px] text-text-low">
                  {kindDevices.length
                    ? "Shows on the ticked devices once it has a design for them."
                    : "Nothing ticked: shows wherever it has designs."}
                </p>
              </div>

              <div>
                <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.08em] text-text-low">
                  Name
                </p>
                <input
                  value={kindName}
                  onChange={(e) => setKindName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") saveKind();
                    if (e.key === "Escape") setEditingKind(null);
                  }}
                  className="h-11 w-full rounded-[8px] border border-hairline bg-surface-2 px-4 text-[14px] text-text-hi focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            {result && !result.ok && (
              <p role="status" className="mt-4 text-[13px] font-bold text-danger">
                {result.message}
              </p>
            )}

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={saveKind}
                disabled={pending || !kindName.trim()}
                className="h-11 rounded-[8px] bg-accent px-6 text-[14px] font-bold text-black disabled:opacity-50"
              >
                {pending ? "Saving…" : "Save"}
              </button>
              <button
                type="button"
                onClick={() => setEditingKind(null)}
                className="h-11 rounded-[8px] border border-hairline px-5 text-[14px] text-text-mid hover:border-hairline-strong hover:text-text-hi"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => removeKind(editingKind)}
                disabled={pending}
                className="ml-auto text-[12.5px] font-bold text-text-low hover:text-danger disabled:opacity-40"
              >
                Delete skin type
              </button>
            </div>
          </div>
        </div>
      )}

      {draft && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={draft.id ? "Edit design" : "Add a design"}
          className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4"
        >
          <div className="w-full max-w-[560px] rounded-[16px] border border-hairline bg-surface-1 p-6">
            <h2 className="text-[17px] font-bold tracking-tight text-text-hi">
              {draft.id ? `Edit ${editing?.name ?? "design"}` : "Add a design"}
            </h2>

            <div className="mt-5 space-y-6">
              <Field step={1} label="Which devices is this skin made for?">
                <div className="flex flex-wrap gap-2">
                  {shopCategories.map((c) => {
                    const on = draft.deviceSlugs.includes(c.slug);
                    const empty = c.models === 0;
                    return (
                      <button
                        key={c.slug}
                        type="button"
                        disabled={empty && !on}
                        title={empty ? "No models added for this device yet" : undefined}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            deviceSlugs: on
                              ? draft.deviceSlugs.filter((x) => x !== c.slug)
                              : [...draft.deviceSlugs, c.slug],
                          })
                        }
                        aria-pressed={on}
                        className={`h-10 rounded-[8px] border px-4 text-[13px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                          on
                            ? "border-accent bg-accent text-black"
                            : "border-hairline text-text-mid hover:border-hairline-strong hover:text-text-hi"
                        }`}
                      >
                        {on && "✓ "}
                        {c.name}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[12px] text-text-low">
                  Tap every one that applies. Faded ones have no models yet.
                </p>
              </Field>

              <Field step={2} label="Which skin type is it?">
                <div className="flex flex-wrap gap-2">
                  {categories.map((c) => {
                    const on = draft.categorySlug === c.slug;
                    return (
                      <button
                        key={c.slug}
                        type="button"
                        onClick={() => setDraft({ ...draft, categorySlug: c.slug })}
                        aria-pressed={on}
                        className={`h-10 rounded-[8px] border px-4 text-[13px] font-bold transition-colors ${
                          on
                            ? "border-accent bg-accent text-black"
                            : "border-hairline text-text-mid hover:border-hairline-strong hover:text-text-hi"
                        }`}
                      >
                        {on && "✓ "}
                        {c.name}
                      </button>
                    );
                  })}
                </div>
                {(() => {
                  const kind = categories.find((c) => c.slug === draft.categorySlug);
                  const off = kind?.deviceSlugs.length
                    ? draft.deviceSlugs.filter((s) => !kind.deviceSlugs.includes(s))
                    : [];
                  return off.length > 0 ? (
                    <p className="mt-2 text-[12.5px] font-bold text-danger">
                      {kind!.name} is not shown for{" "}
                      {off.map((s) => catNames[s] ?? s).join(", ")}, so it will not
                      appear there. Pick another collection or change the categories.
                    </p>
                  ) : null;
                })()}
              </Field>

              <Field step={3} label="Photo of the skin">
                <div className="flex items-center gap-4">
                  <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-[8px] border border-hairline bg-surface-2">
                    {(preview ?? editing?.imageUrl) && (
                      <Image
                        src={preview ?? editing?.imageUrl ?? ""}
                        alt=""
                        fill
                        sizes="80px"
                        className="object-cover"
                        unoptimized={!!preview}
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
                      className="w-full text-[13px] text-text-mid file:mr-3 file:rounded-[6px] file:border-0 file:bg-surface-2 file:px-3 file:py-2 file:text-[13px] file:font-bold file:text-text-hi"
                    />
                    <p className="mt-2 text-[12px] text-text-low">
                      JPG, PNG or WebP, up to 8 MB.
                      {draft.id && " Leave empty to keep the one already here."}
                    </p>
                  </div>
                </div>
              </Field>

              <Field step={4} label="Name">
                <input
                  value={draft.name}
                  onChange={(e) =>
                    setDraft({ ...draft, name: e.target.value })
                  }
                  placeholder="e.g. Forged Carbon"
                  className="h-11 w-full rounded-[8px] border border-hairline bg-surface-2 px-4 text-[14px] text-text-hi placeholder:text-text-low focus:border-accent focus:outline-none"
                />
              </Field>

              {/* Where it will turn up, in the shop's own words. */}
              {draft.deviceSlugs.length > 0 && draft.categorySlug && (
                <p className="rounded-[10px] border border-accent/40 bg-accent/10 px-4 py-3 text-[13px] text-text-hi">
                  Customers will find it at{" "}
                  <b>
                    {showsIn([draft.deviceSlugs], catNames)} →{" "}
                    {categories.find((c) => c.slug === draft.categorySlug)?.name} →{" "}
                    {draft.name.trim() || "this design"}
                  </b>
                </p>
              )}

              <details className="rounded-[10px] border border-hairline px-4 py-3">
                <summary className="cursor-pointer text-[13px] font-bold text-text-mid">
                  More options (not needed)
                </summary>

                <div className="mt-4 space-y-5">
                  <Field label="More photos">
                    <div className="flex flex-wrap gap-2">
                      {draft.gallery.map((url) => (
                        <span
                          key={url}
                          className="relative h-20 w-16 overflow-hidden rounded-[8px] border border-hairline bg-surface-2"
                        >
                          <Image src={url} alt="" fill sizes="64px" className="object-cover" />
                          <button
                            type="button"
                            aria-label="Remove this photo"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                gallery: draft.gallery.filter((u) => u !== url),
                              })
                            }
                            className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/75 text-[12px] font-bold text-white hover:bg-danger"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                      {extraPreviews.map((url) => (
                        <span
                          key={url}
                          className="relative h-20 w-16 overflow-hidden rounded-[8px] border border-accent bg-surface-2"
                        >
                          <Image src={url} alt="" fill sizes="64px" className="object-cover" unoptimized />
                        </span>
                      ))}
                    </div>
                    <input
                      ref={extrasRef}
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) =>
                        setExtraPreviews(
                          [...(e.target.files ?? [])].map((f) => URL.createObjectURL(f)),
                        )
                      }
                      className="mt-3 w-full text-[13px] text-text-mid file:mr-3 file:rounded-[6px] file:border-0 file:bg-surface-2 file:px-3 file:py-2 file:text-[13px] file:font-bold file:text-text-hi"
                    />
                    <p className="mt-2 text-[12px] text-text-low">
                      Other sides, close-ups. Shown beside the main photo.
                    </p>
                  </Field>

                  {editing && (
                    <Field label="Photos by type">
                      <ul className="space-y-2">
                        {editing.media.map((m) => (
                          <li key={m.id} className="flex items-center gap-3">
                            <span className="relative h-14 w-12 shrink-0 overflow-hidden rounded-[6px] border border-hairline bg-surface-2">
                              <Image src={m.url} alt="" fill sizes="48px" className="object-cover" />
                            </span>
                            <select
                              aria-label="Photo type"
                              value={m.role}
                              onChange={(e) => changeMedia(m.id, e.target.value)}
                              className="h-9 flex-1 rounded-[6px] border border-hairline bg-surface-2 px-2 text-[12.5px] text-text-hi"
                            >
                              {Object.entries(ROLE_LABEL).map(([v, l]) => (
                                <option key={v} value={v}>
                                  {l}
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label="Shown for"
                              value={m.deviceSlug ?? ""}
                              onChange={(e) => changeMediaDevice(m.id, e.target.value)}
                              className="h-9 flex-1 rounded-[6px] border border-hairline bg-surface-2 px-2 text-[12.5px] text-text-hi"
                            >
                              <option value="">All devices</option>
                              {shopCategories.map((c) => (
                                <option key={c.slug} value={c.slug}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => removeMedia(m.id)}
                              className="text-[12px] font-bold text-text-low hover:text-danger"
                            >
                              Remove
                            </button>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <input
                          ref={mediaRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          aria-label="Photo to add"
                          className="min-w-0 flex-1 text-[12.5px] text-text-mid file:mr-2 file:rounded-[6px] file:border-0 file:bg-surface-2 file:px-2 file:py-1.5 file:font-bold file:text-text-hi"
                        />
                        <select
                          aria-label="Type of the new photo"
                          value={mediaRole}
                          onChange={(e) => setMediaRole(e.target.value)}
                          className="h-9 rounded-[6px] border border-hairline bg-surface-2 px-2 text-[12.5px] text-text-hi"
                        >
                          {Object.entries(ROLE_LABEL).map(([v, l]) => (
                            <option key={v} value={v}>
                              {l}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Category the new photo shows"
                          value={mediaDevice}
                          onChange={(e) => setMediaDevice(e.target.value)}
                          className="h-9 rounded-[6px] border border-hairline bg-surface-2 px-2 text-[12.5px] text-text-hi"
                        >
                          <option value="">All devices</option>
                          {shopCategories.map((c) => (
                            <option key={c.slug} value={c.slug}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={addMedia}
                          disabled={pending}
                          className="h-9 rounded-[6px] border border-hairline px-3 text-[12.5px] font-bold text-text-hi hover:border-accent"
                        >
                          Add photo
                        </button>
                      </div>
                      <p className="mt-2 text-[12px] text-text-low">
                        Mockups and listing photos show on the shop; a photo set to one category (e.g. Camera) shows first to customers who came from that category. Cut layouts stay in the dashboard.
                      </p>
                    </Field>
                  )}

                  <Field label="Extra charge for this design">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] text-text-low">Rs.</span>
                      <input
                        value={draft.price}
                        onChange={(e) =>
                          setDraft({ ...draft, price: e.target.value })
                        }
                        inputMode="decimal"
                        placeholder="0"
                        className="h-11 w-28 rounded-[8px] border border-hairline bg-surface-2 px-3 text-right text-[14px] font-bold tabular-nums text-text-hi focus:border-accent focus:outline-none"
                      />
                      <span className="text-[12px] text-text-low">
                        on top of the model&apos;s price. Leave 0 normally.
                      </span>
                    </div>
                  </Field>

                  <label className="flex items-center gap-3 text-[14px] text-text-hi">
                    <input
                      type="checkbox"
                      checked={draft.active}
                      onChange={(e) =>
                        setDraft({ ...draft, active: e.target.checked })
                      }
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                    Show it on the shop
                  </label>
                </div>
              </details>
            </div>

            {result && !result.ok && (
              <p role="status" className="mt-4 text-[13px] font-bold text-danger">
                {result.message}
              </p>
            )}

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={submit}
                disabled={pending}
                className="h-11 rounded-[8px] bg-accent px-6 text-[14px] font-bold text-black disabled:opacity-50"
              >
                {pending ? "Saving…" : draft.id ? "Save" : "Add design"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft(null);
                  setPreview(null);
                }}
                className="h-11 rounded-[8px] border border-hairline px-5 text-[14px] text-text-mid hover:border-hairline-strong hover:text-text-hi"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Field({
  label,
  step,
  children,
}: {
  label: string;
  step?: number;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="mb-2.5 flex items-center gap-2 text-[13.5px] font-bold text-text-hi">
        {step && (
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent text-[12px] font-bold text-black">
            {step}
          </span>
        )}
        {label}
      </p>
      {children}
    </div>
  );
}

/**
 * "Lens, Camera" for the category pages a set of designs appears on.
 * An empty list on any design means every category.
 */
function showsIn(lists: string[][], labels: Record<string, string> = {}): string {
  if (lists.length === 0) return "—";
  if (lists.some((l) => l.length === 0)) return "Every device";
  const all = [...new Set(lists.flat())];
  return all.map((s) => labels[s] ?? CATEGORY_LABEL[s] ?? s).join(", ");
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Empty, Pill } from "./ui";
import {
  createDeviceModel,
  deleteDeviceModel,
  getCategoryProducts,
  setModelExtras,
  updateDeviceModel,
} from "@/app/admin/actions";
import { PORTIONS, PORTION_LABEL } from "@/lib/admin/util";
import { uploadFile } from "./upload";
import { urlSlug } from "@/lib/catalog-shared";
import type { AdminModelRow } from "@/lib/catalog";

/**
 * Devices: the thing a skin is cut for.
 *
 * One category at a time, chosen above, because a flat list of 1,290
 * is not something anyone reads - and grouped by brand under that,
 * because "which Samsungs do we cut" is the question people
 * actually arrive with.
 *
 * Brands are not a table. A brand is a field on the device, so
 * adding a device under a name nobody has used yet is how a brand
 * comes into being; the box offers the ones already in use and
 * accepts anything else.
 *
 * Adding asks where the new model's prices come from: copied from
 * the closest model, typed once per material, or left for later. A
 * lens is not priced like its neighbours just because most of them
 * cost the same. Laptops also say which parts they have, and any
 * model can carry a cutting layout for customers to check against.
 */

type PriceMode = "copy" | "base" | "none";
type CategoryProduct = { id: string; title: string };

export function ModelManager({
  category,
  categoryName,
  rows,
}: {
  category: string;
  categoryName: string;
  rows: AdminModelRow[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [brand, setBrand] = useState("");
  const [name, setName] = useState("");
  const [priceMode, setPriceMode] = useState<PriceMode>(rows.length ? "copy" : "none");
  const [copyFrom, setCopyFrom] = useState("");
  const [products, setProducts] = useState<CategoryProduct[]>([]);
  const [basePrices, setBasePrices] = useState<Record<string, string>>({});
  const [stock, setStock] = useState("10");
  const isLaptop = category === "laptop";
  const [portions, setPortions] = useState<string[]>(isLaptop ? ["TOP", "INSIDE", "BOTTOM"] : []);
  const [diagram, setDiagram] = useState<File | null>(null);
  const [editPortions, setEditPortions] = useState<string[]>([]);
  const [editDiagram, setEditDiagram] = useState<File | null>(null);
  const [editing, setEditing] = useState<AdminModelRow | null>(null);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(
    null,
  );

  const brands = useMemo(
    () => [...new Set(rows.map((r) => r.brand))].sort((a, b) => a.localeCompare(b)),
    [rows],
  );

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!q) return rows;
    return rows.filter((r) =>
      `${r.brand}${r.name}`.toLowerCase().replace(/[^a-z0-9]/g, "").includes(q),
    );
  }, [rows, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, AdminModelRow[]>();
    for (const r of shown) {
      const list = map.get(r.brand) ?? [];
      list.push(r);
      map.set(r.brand, list);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [shown]);

  // The products this category sells, for "one price per material".
  useEffect(() => {
    if (!adding || priceMode !== "base") return;
    let live = true;
    getCategoryProducts(category)
      .then((p) => live && setProducts(p))
      .catch(() => live && setProducts([]));
    return () => {
      live = false;
    };
  }, [adding, priceMode, category]);

  function add() {
    setResult(null);
    if (priceMode === "copy" && !copyFrom) {
      setResult({ ok: false, message: "Pick the model to copy prices from." });
      return;
    }
    start(async () => {
      let layoutDiagramUrl: string | null = null;
      if (diagram) {
        const up = await uploadFile(diagram);
        if ("error" in up) {
          setResult({ ok: false, message: up.error });
          return;
        }
        layoutDiagramUrl = up.url;
      }
      const r = await createDeviceModel({
        category,
        brand,
        name,
        portions,
        layoutDiagramUrl,
        stock: Number(stock) || 0,
        pricing:
          priceMode === "copy"
            ? { mode: "copy", fromModelId: copyFrom }
            : priceMode === "base"
              ? { mode: "base", prices: basePrices }
              : { mode: "none" },
      });
      setResult(r);
      if (r.ok) {
        setName("");
        setDiagram(null);
        router.refresh();
      }
    });
  }

  function startEdit(row: AdminModelRow) {
    setEditing(row);
    setEditPortions(row.portions);
    setEditDiagram(null);
  }

  function save() {
    if (!editing) return;
    setResult(null);
    start(async () => {
      const r = await updateDeviceModel(editing.id, {
        brand: editing.brand,
        name: editing.name,
        active: editing.active,
      });
      let layoutDiagramUrl = editing.layoutDiagramUrl;
      if (r.ok && editDiagram) {
        const up = await uploadFile(editDiagram);
        if ("error" in up) {
          setResult({ ok: false, message: up.error });
          return;
        }
        layoutDiagramUrl = up.url;
      }
      if (r.ok) {
        const x = await setModelExtras(editing.id, {
          portions: editPortions,
          layoutDiagramUrl,
        });
        if (!x.ok) {
          setResult(x);
          return;
        }
      }
      setResult(r);
      if (r.ok) {
        setEditing(null);
        router.refresh();
      }
    });
  }

  function toggle(row: AdminModelRow) {
    setResult(null);
    start(async () => {
      const r = await updateDeviceModel(row.id, {
        brand: row.brand,
        name: row.name,
        active: !row.active,
      });
      setResult(r);
      if (r.ok) router.refresh();
    });
  }

  function remove(row: AdminModelRow) {
    const warning =
      row.skins > 0
        ? `\n\nIts ${row.skins} skin${row.skins === 1 ? "" : "s"} go with it.`
        : "";
    if (
      !window.confirm(
        `Delete ${row.brand} ${row.name}?${warning}\n\nThis cannot be undone.`,
      )
    )
      return;

    setResult(null);
    start(async () => {
      const r = await deleteDeviceModel(row.id);
      setResult(r);
      if (r.ok) router.refresh();
    });
  }

  const unpriced = rows.filter((r) => r.onSale === 0).length;

  return (
    <>
      {/* add */}
      <div className="mb-6 overflow-hidden rounded-[14px] border border-hairline bg-surface-1">
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          aria-expanded={adding}
          className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
        >
          <span>
            <span className="block text-[14px] font-bold text-text-hi">
              Add a model
            </span>
            <span className="mt-0.5 block text-[12.5px] text-text-mid">
              A new model, under a brand you already sell or a new one.
            </span>
          </span>
          <span className="shrink-0 text-[13px] font-bold text-accent">
            {adding ? "Close" : "Add"}
          </span>
        </button>

        {adding && (
          <div className="border-t border-hairline px-5 py-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="model-brand"
                  className="mb-2 block text-[12px] font-bold uppercase tracking-[0.08em] text-text-low"
                >
                  Brand
                </label>
                <input
                  id="model-brand"
                  list="model-brands"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder={isLaptop ? "Apple" : "Samsung"}
                  autoComplete="off"
                  className="h-11 w-full rounded-[8px] border border-hairline bg-surface-2 px-3.5 text-[14px] text-text-hi placeholder:text-text-low focus:border-accent focus:outline-none"
                />
                <datalist id="model-brands">
                  {brands.map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
              </div>

              <div>
                <label
                  htmlFor="model-name"
                  className="mb-2 block text-[12px] font-bold uppercase tracking-[0.08em] text-text-low"
                >
                  Model
                </label>
                <input
                  id="model-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && brand.trim() && name.trim()) add();
                  }}
                  placeholder={isLaptop ? "MacBook Air 13 (M3)" : "Galaxy S26 Ultra"}
                  autoComplete="off"
                  className="h-11 w-full rounded-[8px] border border-hairline bg-surface-2 px-3.5 text-[14px] text-text-hi placeholder:text-text-low focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            {isLaptop && (
              <fieldset className="mt-5">
                <legend className="mb-2 text-[12px] font-bold uppercase tracking-[0.08em] text-text-low">
                  Parts this laptop has
                </legend>
                <div className="flex flex-wrap gap-2">
                  {PORTIONS.map((p) => {
                    const on = portions.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setPortions((x) => (on ? x.filter((y) => y !== p) : [...x, p]))
                        }
                        className={`h-9 rounded-[8px] border px-3 text-[12.5px] font-bold ${
                          on ? "border-accent bg-accent text-black" : "border-hairline text-text-mid"
                        }`}
                      >
                        {on && "✓ "}
                        {PORTION_LABEL[p]}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[12px] text-text-mid">Not every laptop has a bottom skin.</p>
              </fieldset>
            )}

            <fieldset className="mt-5">
              <legend className="mb-2 text-[12px] font-bold uppercase tracking-[0.08em] text-text-low">
                Prices
              </legend>
              <div className="space-y-2 text-[13.5px] text-text-hi">
                <label className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="price-mode"
                    checked={priceMode === "copy"}
                    onChange={() => setPriceMode("copy")}
                    disabled={rows.length === 0}
                    className="mt-1 accent-[var(--accent)]"
                  />
                  <span className="flex-1">
                    Copy from the closest model
                    {priceMode === "copy" && (
                      <select
                        aria-label="Model to copy prices from"
                        value={copyFrom}
                        onChange={(e) => setCopyFrom(e.target.value)}
                        className="mt-2 block h-10 w-full max-w-md rounded-[8px] border border-hairline bg-surface-2 px-3 text-[13px]"
                      >
                        <option value="">Pick a model…</option>
                        {rows
                          .filter((r) => r.skins > 0)
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.brand} {r.name}
                            </option>
                          ))}
                      </select>
                    )}
                  </span>
                </label>
                <label className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="price-mode"
                    checked={priceMode === "base"}
                    onChange={() => setPriceMode("base")}
                    className="mt-1 accent-[var(--accent)]"
                  />
                  <span className="flex-1">
                    Type one price per material
                    {priceMode === "base" && (
                      <span className="mt-2 block space-y-2">
                        {products.length === 0 && (
                          <span className="block text-[12px] text-text-mid">
                            {categoryName} has no products yet. Add the model with no price,
                            then create a product for it.
                          </span>
                        )}
                        {products.flatMap((p) =>
                          (portions.length ? portions : [""]).map((part) => {
                            const key = part ? `${p.id}:${part}` : p.id;
                            return (
                              <span key={key} className="flex items-center gap-3">
                                <span className="w-56 truncate text-[12.5px] text-text-mid">
                                  {p.title}
                                  {part && ` · ${PORTION_LABEL[part]}`}
                                </span>
                                <input
                                  aria-label={`Price for ${p.title}${part ? ` ${part}` : ""}`}
                                  inputMode="decimal"
                                  placeholder="₹"
                                  value={basePrices[key] ?? ""}
                                  onChange={(e) =>
                                    setBasePrices((x) => ({
                                      ...x,
                                      [key]: e.target.value.replace(/[^0-9.]/g, ""),
                                    }))
                                  }
                                  className="h-9 w-28 rounded-[6px] border border-hairline bg-surface-2 px-2 text-right text-[13px]"
                                />
                              </span>
                            );
                          }),
                        )}
                        <span className="block text-[12px] text-text-mid">
                          Leave a material empty to not sell it on this model.
                        </span>
                      </span>
                    )}
                  </span>
                </label>
                <label className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="price-mode"
                    checked={priceMode === "none"}
                    onChange={() => setPriceMode("none")}
                    className="mt-1 accent-[var(--accent)]"
                  />
                  <span>Not yet — I will price it later</span>
                </label>
              </div>
            </fieldset>

            <div className="mt-5 flex flex-wrap items-end gap-5">
              {priceMode !== "none" && (
                <label className="block text-[12px] font-bold uppercase tracking-[0.08em] text-text-low">
                  Stock per skin
                  <input
                    value={stock}
                    onChange={(e) => setStock(e.target.value.replace(/[^0-9]/g, ""))}
                    inputMode="numeric"
                    className="mt-2 block h-10 w-24 rounded-[8px] border border-hairline bg-surface-2 px-3 text-[13px] normal-case tracking-normal text-text-hi"
                  />
                </label>
              )}
              <label className="block text-[12px] font-bold uppercase tracking-[0.08em] text-text-low">
                Cutting layout (optional)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setDiagram(e.target.files?.[0] ?? null)}
                  className="mt-2 block text-[12.5px] normal-case tracking-normal text-text-mid file:mr-3 file:rounded-[6px] file:border-0 file:bg-surface-2 file:px-3 file:py-2 file:font-bold file:text-text-hi"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={add}
              disabled={pending || !brand.trim() || !name.trim()}
              className="mt-5 h-11 rounded-full bg-accent px-6 text-[14px] font-bold text-black disabled:opacity-40"
            >
              {pending ? "Adding…" : "Add model"}
            </button>
          </div>
        )}
      </div>

      {/* controls */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${rows.length.toLocaleString("en-IN")} models`}
          aria-label="Search devices"
          autoComplete="off"
          className="h-11 min-w-[240px] flex-1 rounded-[8px] border border-hairline bg-surface-1 px-4 text-[14px] text-text-hi placeholder:text-text-low focus:border-accent focus:outline-none"
        />
        <span className="text-[13px] text-text-low">
          {brands.length} brand{brands.length === 1 ? "" : "s"}
          {unpriced > 0 && ` · ${unpriced} with nothing to buy`}
        </span>
      </div>

      {result && (
        <p
          role="status"
          className={`mb-5 text-[13px] font-bold ${
            result.ok ? "text-success" : "text-danger"
          }`}
        >
          {result.message}
        </p>
      )}

      {/* list */}
      {rows.length === 0 ? (
        <Empty
          title={`No ${categoryName.toLowerCase()} yet`}
          body="Add the first one above, or import a price list."
        />
      ) : grouped.length === 0 ? (
        <Empty
          title="Nothing matches"
          body={`No model in ${categoryName} matches “${query}”.`}
        />
      ) : (
        <div className="space-y-8">
          {grouped.map(([brandName, items]) => (
            <section key={brandName}>
              <h2 className="mb-3 flex items-center gap-3 text-[15px] font-bold tracking-tight text-text-hi">
                {brandName}
                <span className="text-[12px] font-normal text-text-low">
                  {items.length}
                </span>
              </h2>

              <div className="overflow-hidden rounded-[14px] border border-hairline bg-surface-1">
                <ul>
                  {items.map((row) => (
                    <li
                      key={row.id}
                      className={`flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-hairline px-5 py-3.5 last:border-0 ${
                        row.active ? "" : "opacity-55"
                      }`}
                    >
                      {editing?.id === row.id ? (
                        <>
                          <input
                            value={editing.brand}
                            onChange={(e) =>
                              setEditing({ ...editing, brand: e.target.value })
                            }
                            aria-label="Brand"
                            className="h-10 w-[150px] rounded-[6px] border border-accent bg-surface-2 px-3 text-[14px] text-text-hi focus:outline-none"
                          />
                          <input
                            value={editing.name}
                            onChange={(e) =>
                              setEditing({ ...editing, name: e.target.value })
                            }
                            aria-label="Model name"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === "Enter") save();
                              if (e.key === "Escape") setEditing(null);
                            }}
                            className="h-10 min-w-[200px] flex-1 rounded-[6px] border border-accent bg-surface-2 px-3 text-[14px] text-text-hi focus:outline-none"
                          />
                          <span className="flex basis-full flex-wrap items-center gap-2 text-[12px]">
                            {isLaptop &&
                              PORTIONS.map((p) => {
                                const on = editPortions.includes(p);
                                return (
                                  <button
                                    key={p}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() =>
                                      setEditPortions((x) =>
                                        on ? x.filter((y) => y !== p) : [...x, p],
                                      )
                                    }
                                    className={`h-8 rounded-[6px] border px-2.5 font-bold ${
                                      on ? "border-accent bg-accent text-black" : "border-hairline text-text-mid"
                                    }`}
                                  >
                                    {on && "✓ "}
                                    {PORTION_LABEL[p]}
                                  </button>
                                );
                              })}
                            <label className="flex items-center gap-2 text-text-mid">
                              Cutting layout
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={(e) => setEditDiagram(e.target.files?.[0] ?? null)}
                                className="text-[12px] file:mr-2 file:rounded-[6px] file:border-0 file:bg-surface-2 file:px-2 file:py-1 file:font-bold file:text-text-hi"
                              />
                            </label>
                          </span>
                          <button
                            type="button"
                            onClick={save}
                            disabled={pending}
                            className="h-10 rounded-[8px] bg-accent px-4 text-[13px] font-bold text-black disabled:opacity-50"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditing(null)}
                            className="h-10 px-2 text-[13px] text-text-mid hover:text-text-hi"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2 text-[14px] font-bold text-text-hi">
                              {row.name}
                              {!row.active && <Pill tone="warning">Off</Pill>}
                              {row.portions.length > 0 && (
                                <span className="text-[11.5px] font-normal text-text-mid">
                                  {row.portions.map((p) => PORTION_LABEL[p]?.split(" ")[0] ?? p).join(" + ")}
                                </span>
                              )}
                              {row.layoutDiagramUrl && <Pill tone="accent">Layout</Pill>}
                              {row.active && row.onSale === 0 && (
                                <Pill tone="danger">Nothing to buy</Pill>
                              )}
                            </span>
                          </span>

                          <span
                            title="How many materials (Printed, Korean...) this model is on sale in"
                            className="w-[140px] shrink-0 whitespace-nowrap text-right text-[12.5px] text-text-mid"
                          >
                            {row.onSale} of {row.skins} materials
                          </span>

                          {/* Fixed columns, so every row's actions line up
                              even when View is not shown. */}
                          <span className="grid shrink-0 grid-cols-[52px_52px_84px_60px] items-center text-[12px] font-bold">
                            {row.active && row.onSale > 0 ? (
                              <Link
                                href={shopUrl(category, row)}
                                target="_blank"
                                className={`${ACTION} text-text-low hover:bg-surface-2 hover:text-text-hi`}
                              >
                                View
                              </Link>
                            ) : (
                              <span aria-hidden />
                            )}
                            <button
                              type="button"
                              onClick={() => startEdit(row)}
                              className={`${ACTION} text-accent hover:bg-accent/10`}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => toggle(row)}
                              disabled={pending}
                              className={`${ACTION} text-text-low hover:bg-surface-2 hover:text-text-hi disabled:opacity-40`}
                            >
                              {row.active ? "Switch off" : "Switch on"}
                            </button>
                            <button
                              type="button"
                              onClick={() => remove(row)}
                              disabled={pending}
                              className={`${ACTION} text-text-low hover:bg-danger/15 hover:text-danger disabled:opacity-40`}
                            >
                              Delete
                            </button>
                          </span>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

/** One row action: same height and centring in every column. */
const ACTION =
  "inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[6px] px-2 transition-colors";

/**
 * Where this device lives on the shop.
 *
 * Built from the brand and model names, not from the stored slug:
 * that one is internal ("phone-iphone-iphone-11") and deliberately
 * never appears in a URL.
 */
function shopUrl(category: string, row: AdminModelRow): string {
  return `/skins/${category}/${urlSlug(row.brand)}/${urlSlug(row.name)}`;
}

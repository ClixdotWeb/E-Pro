"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Card, Empty, Pill } from "./ui";
import { moveModelToGroup, saveGroupPrices } from "@/app/admin/actions";
import type { CategoryPriceGroups, PriceGroupRow } from "@/lib/catalog";

type Result = { ok: boolean; message: string } | null;

export function PriceGroups({ categories }: { categories: CategoryPriceGroups[] }) {
  const [slug, setSlug] = useState(categories[0]?.slug ?? "");
  const [query, setQuery] = useState("");
  const category = categories.find((c) => c.slug === slug) ?? categories[0];

  const q = query.trim().toLowerCase();
  const shown = useMemo(() => {
    if (!category) return [];
    return category.groups
      .map((g, i) => ({ group: g, n: i + 1 }))
      .filter(
        ({ group }) =>
          !q ||
          group.models.some((m) => `${m.brand} ${m.name}`.toLowerCase().includes(q)),
      );
  }, [category, q]);

  if (!category) {
    return (
      <Empty
        title="Nothing priced yet"
        body="Once a category has models with skins, its price groups show here."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        {categories.map((c) => (
          <button
            key={c.slug}
            type="button"
            aria-pressed={c.slug === category.slug}
            onClick={() => {
              setSlug(c.slug);
              setQuery("");
            }}
            className={`h-10 rounded-[8px] border px-4 text-[13px] font-bold transition-colors ${
              c.slug === category.slug
                ? "border-accent bg-accent text-black"
                : "border-hairline text-text-mid hover:border-hairline-strong hover:text-text-hi"
            }`}
          >
            {c.name}
            <span className="ml-2 font-normal opacity-70">{c.groups.length}</span>
          </button>
        ))}

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Find a ${category.name.toLowerCase()} model`}
          aria-label="Find a model"
          className="ml-auto h-10 w-full rounded-[8px] border border-hairline bg-surface-1 px-4 text-[14px] text-text-hi placeholder:text-text-low focus:border-accent focus:outline-none sm:w-[260px]"
        />
      </div>

      <p className="text-[13px] text-text-mid">
        Models with the same prices are one group. Change a group&apos;s price and
        every model in it changes.
      </p>

      {shown.length === 0 && (
        <p className="text-[13px] text-text-low">No {category.name} model matches that.</p>
      )}

      {shown.map(({ group, n }) => (
        <GroupCard
          key={`${category.slug}:${group.key}`}
          n={n}
          group={group}
          category={category}
          query={q}
        />
      ))}
    </div>
  );
}

function GroupCard({
  n,
  group,
  category,
  query,
}: {
  n: number;
  group: PriceGroupRow;
  category: CategoryPriceGroups;
  query: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result>(null);
  const [open, setOpen] = useState(false);

  const initial = Object.fromEntries(
    Object.entries(group.prices).map(([p, paise]) => [p, String(paise / 100)]),
  );
  const [draft, setDraft] = useState<Record<string, string>>(initial);
  const changed = Object.keys(draft).some((p) => draft[p] !== initial[p]);

  const brands = [...new Set(group.models.map((m) => m.brand))];
  const others = category.groups
    .map((g, i) => ({ g, n: i + 1 }))
    .filter(({ g }) => g.key !== group.key);
  const models = query
    ? group.models.filter((m) => `${m.brand} ${m.name}`.toLowerCase().includes(query))
    : group.models;

  function save() {
    const ok = window.confirm(
      `Change the price on all ${group.models.length} model${group.models.length === 1 ? "" : "s"} in Group ${n}?`,
    );
    if (!ok) return;
    start(async () => {
      const r = await saveGroupPrices(
        group.models.map((m) => m.id),
        draft,
      );
      setResult(r);
      if (r.ok) router.refresh();
    });
  }

  function move(modelId: string, name: string, toKey: string) {
    const to = others.find(({ g }) => g.key === toKey);
    if (!to) return;
    if (!window.confirm(`Move ${name} to Group ${to.n}? It takes that group's prices.`))
      return;
    start(async () => {
      const r = await moveModelToGroup(modelId, to.g.prices);
      setResult(r.ok ? { ok: true, message: `${name} moved to Group ${to.n}.` } : r);
      if (r.ok) router.refresh();
    });
  }

  return (
    <Card
      title={`Group ${n} · ${group.models.length} model${group.models.length === 1 ? "" : "s"}`}
      hint={brands.slice(0, 6).join(", ") + (brands.length > 6 ? ` +${brands.length - 6} more` : "")}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {category.finishes.map((f) => {
          const has = group.prices[f.productId] !== undefined;
          return (
            <label key={f.productId} className="min-w-0">
              <span className="mb-2 flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.08em] text-text-low">
                {f.label}
                {f.status === "DRAFT" && <Pill tone="warning">Not on sale</Pill>}
              </span>
              {has ? (
                <span className="flex items-center gap-2">
                  <span className="text-[13px] text-text-low">Rs.</span>
                  <input
                    value={draft[f.productId] ?? ""}
                    onChange={(e) => setDraft({ ...draft, [f.productId]: e.target.value })}
                    inputMode="decimal"
                    className="h-11 w-full min-w-0 rounded-[8px] border border-hairline bg-surface-2 px-3 text-right text-[15px] font-bold tabular-nums text-text-hi focus:border-accent focus:outline-none"
                  />
                </span>
              ) : (
                <span className="block h-11 pt-3 text-[13px] text-text-low">Not cut</span>
              )}
            </label>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={!changed || pending}
          className="h-10 rounded-[8px] bg-accent px-5 text-[13px] font-bold text-black disabled:opacity-40"
        >
          {pending ? "Saving…" : "Save prices"}
        </button>
        {changed && !pending && (
          <button
            type="button"
            onClick={() => setDraft(initial)}
            className="h-10 rounded-[8px] border border-hairline px-4 text-[13px] text-text-mid hover:text-text-hi"
          >
            Undo
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="text-[13px] font-bold text-accent hover:underline"
        >
          {open || query ? "Hide models" : `Show ${group.models.length} models`}
        </button>
        {result && (
          <p
            role="status"
            className={`text-[13px] font-bold ${result.ok ? "text-success" : "text-danger"}`}
          >
            {result.message}
          </p>
        )}
      </div>

      {(open || query) && (
        <ul className="mt-5 divide-y divide-hairline rounded-[10px] border border-hairline">
          {models.map((m) => (
            <li
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-[13.5px]"
            >
              <span className="text-text-hi">
                <span className="text-text-low">{m.brand} · </span>
                {m.name}
              </span>
              {others.length > 0 && (
                <select
                  value=""
                  disabled={pending}
                  onChange={(e) => move(m.id, m.name, e.target.value)}
                  aria-label={`Move ${m.name} to another group`}
                  className="h-9 rounded-[6px] border border-hairline bg-surface-2 px-2 text-[12.5px] text-text-mid focus:border-accent focus:outline-none"
                >
                  <option value="">Move to…</option>
                  {others.map(({ g, n: on }) => (
                    <option key={g.key} value={g.key}>
                      Group {on} ({g.key.split("/").filter((x) => x !== "-").map((p) => `Rs.${Number(p) / 100}`).join(" / ")})
                    </option>
                  ))}
                </select>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

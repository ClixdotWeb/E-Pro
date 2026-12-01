"use client";

import { useEffect, useRef, useState } from "react";
import { Switch } from "@/components/admin/ui";
import type { Tutorial } from "@/lib/tutorial";
import type { Strings } from "@/lib/tutorial/strings";
import { Glyph, Thumb, clock } from "./parts";

/**
 * Everything in the tutorial, beside it.
 *
 * Two ways in: the topics, and every sentence spoken. The search looks
 * through both, because "where was the bit about refunds" is a
 * question about words, not about which topic they were filed under.
 */
export function TutorialSidebar({
  tutorial,
  strings,
  at,
  current,
  watched,
  autoNext,
  onAutoNext,
  onJump,
  onReset,
}: {
  tutorial: Tutorial;
  strings: Strings;
  at: number;
  current: string;
  watched: string[];
  autoNext: boolean;
  onAutoNext: () => void;
  onJump: (t: number) => void;
  onReset: () => void;
}) {
  const { topics, thumbs } = tutorial;
  const [tab, setTab] = useState<"topics" | "transcript">("topics");
  const [query, setQuery] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  const done = topics.filter((t) => watched.includes(t.id)).length;
  const q = query.trim().toLowerCase();
  const cueKey = topics
    .find((t) => t.id === current)
    ?.cues.find((c) => at >= c.s && at < c.e)?.s;

  // Keep whatever is playing in view, by scrolling this list and never
  // the page - someone reading further down must not be yanked back up.
  useEffect(() => {
    const list = listRef.current;
    const on = list?.querySelector<HTMLElement>("[data-on=true]");
    if (!list || !on || q) return;
    const r = on.getBoundingClientRect();
    const box = list.getBoundingClientRect();
    if (r.top < box.top || r.bottom > box.bottom)
      list.scrollBy({ top: r.top - box.top - box.height / 3 });
  }, [current, cueKey, tab, q]);

  const hits = q
    ? topics.flatMap((t) => {
        const inTopic = [t.title, t.blurb, ...t.learn].some((s) =>
          s.toLowerCase().includes(q),
        );
        const lines = t.cues.filter((c) => c.text.toLowerCase().includes(q));
        return inTopic || lines.length ? [{ t, lines }] : [];
      })
    : [];

  return (
    <aside
      aria-label={strings.topicsLabel}
      className="flex max-h-[720px] min-h-0 flex-col overflow-hidden rounded-[14px] border border-hairline bg-surface-1"
    >
      <div className="border-b border-hairline p-5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[13.5px] font-bold text-text-hi">
            {done === topics.length
              ? strings.allWatched
              : strings.watchedOf(done, topics.length)}
          </p>
          {done > 0 && (
            <button
              type="button"
              onClick={onReset}
              className="text-[12px] font-bold text-text-mid hover:text-text-hi"
            >
              {strings.reset}
            </button>
          )}
        </div>
        <span
          role="progressbar"
          aria-label={strings.watched}
          aria-valuenow={done}
          aria-valuemin={0}
          aria-valuemax={topics.length}
          className="mt-3 block h-[5px] overflow-hidden rounded-full bg-surface-3"
        >
          <span
            className="block h-full rounded-full bg-accent transition-[width] duration-300"
            style={{ width: `${(done / topics.length) * 100}%` }}
          />
        </span>

        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="text-[13px] text-text-mid">{strings.autoNext}</span>
          <Switch on={autoNext} onChange={onAutoNext} label={strings.autoNext} />
        </div>

        <label className="relative mt-4 block">
          <span className="sr-only">{strings.search}</span>
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-text-low">
            <Glyph name="search" size={15} />
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={strings.search}
            className="h-10 w-full rounded-[8px] border border-hairline bg-surface-2 pl-10 pr-3 text-[13.5px] text-text-hi placeholder:text-text-low focus:border-accent focus:outline-none"
          />
        </label>

        {!q && (
          <div className="mt-4 flex gap-2">
            {(["topics", "transcript"] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-pressed={tab === id}
                className={`h-9 flex-1 rounded-full border text-[13px] font-bold transition-colors ${
                  tab === id
                    ? "border-accent bg-accent text-black"
                    : "border-hairline text-text-mid hover:border-hairline-strong hover:text-text-hi"
                }`}
              >
                {id === "topics" ? strings.topics : strings.transcript}
              </button>
            ))}
          </div>
        )}
      </div>

      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-2.5">
        {q ? (
          hits.length === 0 ? (
            <p className="px-3 py-8 text-center text-[13px] leading-relaxed text-text-mid">
              {strings.nothing(query.trim())}
            </p>
          ) : (
            hits.map(({ t, lines }) => (
              <div key={t.id} className="mb-2">
                <button
                  type="button"
                  onClick={() => onJump(t.start)}
                  className="flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-left text-[13.5px] font-bold text-text-hi hover:bg-surface-2"
                >
                  {t.title}
                  <span className="text-[12px] font-medium tabular-nums text-text-low">
                    {clock(t.start)}
                  </span>
                </button>
                {lines.map((c) => (
                  <Line key={c.s} at={c.s} text={c.text} on={false} onJump={onJump} />
                ))}
              </div>
            ))
          )
        ) : tab === "topics" ? (
          <ol>
            {topics.map((t, i) => {
              const on = t.id === current;
              const seen = watched.includes(t.id);
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    data-on={on}
                    aria-current={on ? "true" : undefined}
                    onClick={() => onJump(t.start)}
                    className={`relative flex w-full items-center gap-3 rounded-[10px] p-2 text-left transition-colors ${
                      on ? "bg-accent-soft" : "hover:bg-surface-2"
                    }`}
                  >
                    {on && (
                      <span aria-hidden className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-accent" />
                    )}
                    <span className="relative w-[92px] shrink-0 overflow-hidden rounded-[7px] border border-hairline">
                      <Thumb thumbs={thumbs} at={t.start + 5} className="w-full" />
                      {on && (
                        <span
                          aria-hidden
                          className="absolute bottom-0 left-0 h-[3px] bg-accent"
                          style={{ width: `${Math.min(100, ((at - t.start) / (t.end - t.start)) * 100)}%` }}
                        />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-[13.5px] font-bold ${on ? "text-accent" : "text-text-hi"}`}>
                        {i > 0 && `${i}. `}
                        {t.title}
                      </span>
                      <span className="mt-0.5 block text-[12px] tabular-nums text-text-mid">
                        {on ? strings.nowShowing : clock(t.end - t.start)}
                      </span>
                    </span>
                    {seen && (
                      <span className="text-accent" title={strings.watched}>
                        <Glyph name="check" size={16} />
                        <span className="sr-only">{strings.watched}</span>
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          topics.map((t) => (
            <div key={t.id} className="mb-3">
              <p className="px-3 pb-1 pt-2 text-[13px] font-bold text-text-hi">{t.title}</p>
              {t.cues.map((c) => (
                <Line key={c.s} at={c.s} text={c.text} on={t.id === current && c.s === cueKey} onJump={onJump} />
              ))}
            </div>
          ))
        )}
      </div>
    </aside>
  );
}

function Line({
  at,
  text,
  on,
  onJump,
}: {
  at: number;
  text: string;
  on: boolean;
  onJump: (t: number) => void;
}) {
  return (
    <button
      type="button"
      data-on={on}
      onClick={() => onJump(at)}
      className={`flex w-full gap-3 rounded-[8px] px-3 py-2 text-left text-[13px] leading-relaxed transition-colors ${
        on ? "bg-accent-soft text-text-hi" : "text-text-mid hover:bg-surface-2 hover:text-text-hi"
      }`}
    >
      <span className="w-9 shrink-0 tabular-nums text-accent">{clock(at)}</span>
      <span>{text}</span>
    </button>
  );
}

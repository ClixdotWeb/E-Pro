"use client";

import type { Lang } from "@/lib/tutorial";

/** Each language is named in itself, whichever one is showing. */
const LANGS: { id: Lang; name: string }[] = [
  { id: "en", name: "English" },
  { id: "ml", name: "മലയാളം" },
];

export function LanguageSwitch({
  lang,
  label,
  onChange,
}: {
  lang: Lang;
  label: string;
  onChange: (lang: Lang) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="mb-8 inline-flex rounded-full border border-hairline bg-surface-1 p-1"
    >
      {LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          lang={l.id}
          onClick={() => onChange(l.id)}
          aria-pressed={l.id === lang}
          className={`h-9 rounded-full px-5 text-[13px] font-bold transition-colors ${
            l.id === lang
              ? "bg-accent text-black"
              : "text-text-mid hover:text-text-hi"
          }`}
        >
          {l.name}
        </button>
      ))}
    </div>
  );
}

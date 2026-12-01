"use client";

import { LANGS, LANG_NAME, type Lang } from "@/lib/tutorial";

/** Which voice the video has. Nothing else on the page changes. */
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
    <div role="group" aria-label={label} className="mb-8 flex items-center gap-3">
      <span aria-hidden className="text-[13px] text-text-mid">
        {label}
      </span>
      <span className="inline-flex rounded-full border border-hairline bg-surface-1 p-1">
        {LANGS.map((l) => (
          <button
            key={l}
            type="button"
            lang={l}
            onClick={() => onChange(l)}
            aria-pressed={l === lang}
            className={`h-9 rounded-full px-5 text-[13px] font-bold transition-colors ${
              l === lang
                ? "bg-accent text-black"
                : "text-text-mid hover:text-text-hi"
            }`}
          >
            {LANG_NAME[l]}
          </button>
        ))}
      </span>
    </div>
  );
}

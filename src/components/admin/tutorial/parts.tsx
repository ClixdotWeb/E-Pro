"use client";

import type { Tutorial } from "@/lib/tutorial";

/** Small pieces the tutorial player is built from. */

export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const GLYPHS = {
  play: <path d="M8 5.2v13.6L19 12z" fill="currentColor" stroke="none" />,
  pause: (
    <path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor" stroke="none" />
  ),
  prev: <path d="M18.5 6v12L9 12zM6 6v12" />,
  next: <path d="M5.5 6v12L15 12zM18 6v12" />,
  back10: (
    <>
      <path d="M4.5 9.5A8.2 8.2 0 1 1 3.8 13M4 4.8v4.9h4.9" />
      <text x="12.2" y="15.6" textAnchor="middle" fontSize="7.4" fontWeight="700" fill="currentColor" stroke="none">10</text>
    </>
  ),
  fwd10: (
    <>
      <path d="M19.5 9.5a8.2 8.2 0 1 0 .7 3.5M20 4.8v4.9h-4.9" />
      <text x="11.8" y="15.6" textAnchor="middle" fontSize="7.4" fontWeight="700" fill="currentColor" stroke="none">10</text>
    </>
  ),
  volume: <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />,
  muted: <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5" />,
  captions: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="M10.5 10.4a2 2 0 1 0 0 3.2M17 10.4a2 2 0 1 0 0 3.2" />
    </>
  ),
  keys: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
      <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8" />
    </>
  ),
  pip: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <rect x="12" y="11.5" width="6" height="4.5" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  theatre: <rect x="2.5" y="7" width="19" height="10" rx="2" />,
  full: <path d="M4 9V4.5h4.5M20 9V4.5h-4.5M4 15v4.5h4.5M20 15v4.5h-4.5" />,
  unfull: <path d="M8.5 4.5V9H4M15.5 4.5V9H20M8.5 19.5V15H4M15.5 19.5V15H20" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M4.5 12.5l5 5 10-11" />,
  chevron: <path d="M9 5l7 7-7 7" />,
  search: <path d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3" />,
} as const;

export type GlyphName = keyof typeof GLYPHS;

export function Glyph({ name, size = 20 }: { name: GlyphName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {GLYPHS[name]}
    </svg>
  );
}

export function ControlButton({
  name,
  label,
  onClick,
  className = "grid",
  disabled,
  pressed,
}: {
  name: GlyphName;
  label: string;
  onClick: () => void;
  className?: string;
  disabled?: boolean;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={`relative h-9 w-9 shrink-0 place-items-center rounded-[6px] text-white/85 transition-colors hover:text-white disabled:opacity-35 ${className}`}
    >
      <Glyph name={name} size={21} />
      {pressed && (
        <span aria-hidden className="absolute bottom-0.5 h-[2px] w-4 rounded-full bg-accent" />
      )}
    </button>
  );
}

/** One frame of the video, cut out of the preview sheet. */
export function Thumb({
  thumbs,
  at,
  className = "",
}: {
  thumbs: Tutorial["thumbs"];
  at: number;
  className?: string;
}) {
  const i = Math.max(0, Math.floor(at / thumbs.every));
  const col = i % thumbs.cols;
  const row = Math.min(thumbs.rows - 1, Math.floor(i / thumbs.cols));

  return (
    <span
      aria-hidden
      className={`block aspect-video bg-black ${className}`}
      style={{
        backgroundImage: "url(/tutorial/thumbs.jpg)",
        backgroundSize: `${thumbs.cols * 100}% ${thumbs.rows * 100}%`,
        backgroundPosition: `${(col / (thumbs.cols - 1)) * 100}% ${
          thumbs.rows > 1 ? (row / (thumbs.rows - 1)) * 100 : 0
        }%`,
      }}
    />
  );
}

const SHORTCUTS: [string, string][] = [
  ["Space or K", "Play or pause"],
  ["J / L", "Back or forward 10 seconds"],
  ["← / →", "Back or forward 5 seconds"],
  ["P / N", "Previous or next topic"],
  ["0 – 9", "Jump through the video"],
  ["< / >", "Slower or faster"],
  ["C", "Captions"],
  ["M", "Sound"],
  ["F", "Full screen"],
  ["T", "Wide view"],
  ["I", "Small window"],
  ["?", "Show this list"],
];

export function Shortcuts({ onClose }: { onClose: () => void }) {
  return (
    <div
      role="dialog"
      aria-label="Keyboard shortcuts"
      className="absolute inset-0 z-10 grid place-items-center overflow-y-auto bg-black/85 p-5"
      onClick={onClose}
    >
      <div className="w-full max-w-[620px]" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <p className="text-[16px] font-bold">Keyboard shortcuts</p>
          <ControlButton name="close" label="Close" onClick={onClose} />
        </div>
        <dl className="grid gap-x-8 gap-y-2 text-[13px] sm:grid-cols-2">
          {SHORTCUTS.map(([key, what]) => (
            <div key={key} className="flex items-center justify-between gap-4 border-b border-white/10 pb-2">
              <dt className="order-2 whitespace-nowrap rounded-[6px] bg-white/15 px-2 py-0.5 text-[12px] font-bold">
                {key}
              </dt>
              <dd className="text-white/80">{what}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

"use client";

import { THEME_COLOR, THEME_KEY, type Theme } from "@/lib/theme";

/**
 * Switches between dark and light and remembers it.
 *
 * Deliberately holds no React state. The theme lives in `data-theme`
 * on <html>, put there before first paint, and CSS picks the icon from
 * it: a sun while it is dark, a moon while it is light. That means the
 * markup is the same on the server and in the browser, and several
 * toggles on one page cannot disagree with each other.
 */
export function ThemeToggle({ className = "" }: { className?: string }) {
  function toggle() {
    const root = document.documentElement;
    const next: Theme =
      root.getAttribute("data-theme") === "light" ? "dark" : "light";

    root.setAttribute("data-theme", next);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", THEME_COLOR[next]);

    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Storage blocked: the switch still works for this page.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={`rounded-[var(--r-sm)] p-2 text-text-mid hover:text-text-hi ${className}`}
    >
      {/* Drawn to match the header's search, account and cart icons:
          19px on a 24 grid, 1.7 stroke, round ends. */}
      <svg
        width="19"
        height="19"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path
          className="light:hidden"
          d="M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
        />
        <path
          className="hidden light:block"
          d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a7 7 0 0 0 10.7 10.7z"
        />
      </svg>
      {/* display:none text is not announced, so only one is read out */}
      <span className="light:hidden">
        <span className="sr-only">Switch to light theme</span>
      </span>
      <span className="hidden light:block">
        <span className="sr-only">Switch to dark theme</span>
      </span>
    </button>
  );
}

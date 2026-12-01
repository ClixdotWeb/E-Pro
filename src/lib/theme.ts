/**
 * Dark and light, shared by the script that runs before first paint
 * and the button that switches between them.
 *
 * Dark is the brand's own look, so it is what everyone gets until they
 * choose otherwise - the operating system's preference is not asked.
 */
export type Theme = "dark" | "light";

export const THEME_KEY = "epro-theme";

/** The browser chrome on a phone. Matches --surface-0 in each theme. */
export const THEME_COLOR: Record<Theme, string> = {
  dark: "#000000",
  light: "#ffffff",
};

/**
 * Runs in <head>, before anything is painted, so a visitor who chose
 * light never sees a black flash first. It must stay self-contained:
 * it is serialised into the document, not bundled. Storage can throw
 * when cookies are blocked, and then the shop is simply dark.
 */
export const THEME_SCRIPT = `(function(){try{if(localStorage.getItem("${THEME_KEY}")==="light"){document.documentElement.setAttribute("data-theme","light");var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content","${THEME_COLOR.light}")}}catch(e){}})()`;

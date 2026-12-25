// node record.mjs <base> <email> <pwfile> [--dry]
// Records the dashboard with a CDP screencast (crisp 1920x1080 frames) and
// logs when each sentence starts, so audio and captions line up exactly.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { SCENES } from "./script.mjs";

const [, , BASE, EMAIL, PWFILE] = process.argv;
const DRY = process.argv.includes("--dry");
const ONLY = process.env.ONLY?.split(",");
const OUT = path.resolve("out");
const FRAMES = path.join(OUT, "frames");
fs.rmSync(FRAMES, { recursive: true, force: true });
fs.mkdirSync(FRAMES, { recursive: true });
const durations = DRY ? null : JSON.parse(fs.readFileSync(path.join(OUT, "durations.json"), "utf8"));
const GAP = 0.45, SCENE_GAP = 0.9;

const browser = await chromium.launch({ executablePath: path.join(process.env.LOCALAPPDATA, "ms-playwright/chromium-1255/chrome-win64/chrome.exe") });
const login = await browser.newContext();
const lp = await login.newPage();
await lp.goto(BASE + "/login?next=/admin");
await lp.locator('input[type="email"]').fill(EMAIL);
await lp.locator('input[name="password"]').fill(fs.readFileSync(PWFILE, "utf8").trim());
await lp.locator('button[type="submit"]').click();
await lp.waitForURL((u) => u.pathname.startsWith("/admin"));
const state = await login.storageState();
await login.close();

const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 4 / 3, storageState: state, colorScheme: "dark" });
await ctx.addInitScript(() => {
  const mk = () => {
    if (document.getElementById("__tc")) return;
    const st = document.createElement("style");
    st.textContent = `#__tc{position:fixed;z-index:2147483647;pointer-events:none;width:26px;height:26px;margin:-3px 0 0 -3px;transition:left .6s cubic-bezier(.4,0,.2,1),top .6s cubic-bezier(.4,0,.2,1)}
#__th{position:fixed;z-index:2147483646;pointer-events:none;border:3px solid #22c55e;border-radius:12px;box-shadow:0 0 0 6px rgba(34,197,94,.18);opacity:0;transition:opacity .25s,left .5s,top .5s,width .5s,height .5s}
#__tc.down{transform:scale(.82)}`;
    document.documentElement.appendChild(st);
    const c = document.createElement("div");
    c.id = "__tc";
    c.innerHTML = `<svg width="26" height="26" viewBox="0 0 24 24"><path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
    const p = JSON.parse(sessionStorage.getItem("__tcp") || '{"x":720,"y":400}');
    c.style.left = p.x + "px"; c.style.top = p.y + "px";
    const hl = document.createElement("div"); hl.id = "__th";
    document.documentElement.appendChild(hl);
    document.documentElement.appendChild(c);
  };
  window.__tc = {
    move(x, y) { mk(); const c = document.getElementById("__tc"); c.style.left = x + "px"; c.style.top = y + "px"; sessionStorage.setItem("__tcp", JSON.stringify({ x, y })); },
    hl(r) { mk(); const h = document.getElementById("__th"); if (!r) { h.style.opacity = 0; return; } const pad = 6; Object.assign(h.style, { left: r.x - pad + "px", top: r.y - pad + "px", width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px", opacity: 1 }); },
    press(on) { mk(); document.getElementById("__tc").classList.toggle("down", on); },
  };
  document.addEventListener("DOMContentLoaded", () => window.__tc.move(...Object.values(JSON.parse(sessionStorage.getItem("__tcp") || '{"x":720,"y":400}'))));
});
const page = await ctx.newPage();
page.setDefaultTimeout(15000);

const cdp = await ctx.newCDPSession(page);
const frames = [];
let fi = 0;
cdp.on("Page.screencastFrame", async (f) => {
  const file = `f${String(fi++).padStart(6, "0")}.jpg`;
  fs.writeFileSync(path.join(FRAMES, file), Buffer.from(f.data, "base64"));
  frames.push({ t: f.metadata.timestamp, file });
  cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Date.now() / 1000;
const problems = [];
const h = {
  page,
  demoFolder: path.resolve("demo-folder/Design Patterns"),
  text: (t, exact = false) => (typeof t === "string" && exact ? page.getByText(t, { exact: true }) : page.getByText(t)).first(),
  link: (n) => page.getByRole("link", { name: n }).first(),
  button: (n) => page.getByRole("button", { name: n }).first(),
  cardLink: (n) => page.locator("main a", { hasText: n }).first(),
  async go(p) { await page.goto(BASE + p, { waitUntil: "networkidle" }); await settle(); },
  async point(loc) {
    await loc.scrollIntoViewIfNeeded({ timeout: 8000 });
    await sleep(250);
    const b = await loc.boundingBox();
    if (!b) throw new Error("no box");
    await page.evaluate(([x, y, r]) => { window.__tc.move(x, y); window.__tc.hl(r); }, [b.x + Math.min(b.width / 2, 60), b.y + b.height / 2, b]);
    await sleep(650);
  },
  async click(loc, { wait = false } = {}) {
    await h.point(loc);
    await page.evaluate(() => window.__tc.press(true)); await sleep(120);
    await page.evaluate(() => window.__tc.hl(null));
    await loc.click();
    await page.evaluate(() => window.__tc?.press(false)).catch(() => {});
    if (wait) { await page.waitForLoadState("networkidle"); await settle(); }
    else await sleep(500);
  },
  async type(loc, text) { await h.click(loc); await loc.pressSequentially(text, { delay: 70 }); },
  async select(loc, re) {
    await h.point(loc);
    const opts = await loc.locator("option").evaluateAll((o) => o.map((x) => [x.value, x.textContent]));
    const hit = opts.find(([, t]) => re.test(t.trim()));
    if (!hit) throw new Error("no option " + re);
    await loc.selectOption(hit[0]);
  },
};
async function settle() {
  await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 8000 }).catch(() => {});
  await page.evaluate(() => { window.__tc.hl(null); const p = JSON.parse(sessionStorage.getItem("__tcp") || '{"x":720,"y":400}'); window.__tc.move(p.x, p.y); }).catch(() => {});
  await sleep(300);
}

// start on the first screen, then start filming
await page.goto(BASE + "/admin", { waitUntil: "networkidle" });
await settle();
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: 1920, maxHeight: 1080 });
await sleep(800);
const T0 = now();
const timeline = [];
let n = 0;
for (const sc of SCENES) {
  if (ONLY && !ONLY.includes(sc.id)) { n += sc.steps.length; continue; }
  const scene = { id: sc.id, start: now() - T0, steps: [] };
  for (const st of sc.steps) {
    const idx = n++;
    const t = now();
    await page.evaluate(() => window.__tc?.hl(null)).catch(() => {});
    const dur = DRY ? 1.2 : durations[idx];
    const started = t - T0;
    if (st.act) {
      try { await st.act(h); } catch (e) { problems.push(`${sc.id} #${idx} "${st.say.slice(0, 40)}": ${e.message.split("\n")[0]}`); }
    }
    const left = t + dur + GAP - now();
    if (left > 0) await sleep(left * 1000);
    scene.steps.push({ idx, s: started, e: started + dur });
  }
  await sleep(SCENE_GAP * 1000);
  scene.end = now() - T0;
  timeline.push(scene);
}
await page.evaluate(() => window.__tc?.hl(null)).catch(() => {});
await sleep(1500);
const END = now() - T0;
await cdp.send("Page.stopScreencast");
await sleep(500);
fs.writeFileSync(path.join(OUT, "timeline.json"), JSON.stringify({ T0, END, scenes: timeline, frames }, null, 1));
console.log("frames", frames.length, "length", END.toFixed(1), "s");
console.log("PROBLEMS:", problems.length ? "\n" + problems.join("\n") : "none");
await browser.close();

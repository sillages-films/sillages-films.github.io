/* Petit pilote de Chrome, sans dépendance : sert le site en local et simule un téléphone ou un ordinateur. */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";

/** Milieu de la partie visible d'un élément `e` : une bande de l'accueil est un lien plein écran découpé (clip-path: inset). */
export const MILIEU = `((e) => { const r = e.getBoundingClientRect(), m = /inset\\(([\\d.]+)px 0(?:px)? ([\\d.]+)px/.exec(getComputedStyle(e).clipPath) || [0, 0, 0]; return [r.left + r.width / 2, (r.top + +m[1] + r.bottom - +m[2]) / 2]; })`;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", webp: "image/webp", jpg: "image/jpeg", png: "image/png", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", woff2: "font/woff2" };
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

export async function start(root) {
  const srv = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split("?")[0]);
    if (p === "/") p = "/index.html";
    const f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    const n = fs.statSync(f).size, h = { "content-type": MIME[f.split(".").pop()] || "application/octet-stream", "accept-ranges": "bytes" };
    const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || "");
    if (m) {
      const a = +m[1], b = m[2] ? +m[2] : n - 1;
      r.writeHead(206, { ...h, "content-range": `bytes ${a}-${b}/${n}`, "content-length": b - a + 1 });
      fs.createReadStream(f, { start: a, end: b }).pipe(r);
    } else { r.writeHead(200, { ...h, "content-length": n }); fs.createReadStream(f).pipe(r); }
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const base = `http://localhost:${srv.address().port}/`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sillages-"));
  const ch = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((r) => { let b = ""; ch.stderr.on("data", (d) => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) r(m[0]); }); });
  const ws = new WebSocket(url);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const wait = new Map(), subs = new Set();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (!m.id) return subs.forEach((f) => f(m));
    const w = wait.get(m.id); if (!w) return; wait.delete(m.id);
    m.error ? w[1](Error(m.error.message)) : w[0](m.result);
  };
  const send = (method, params = {}, sessionId) => new Promise((a, b) => { const n = ++id; setTimeout(() => { if (wait.delete(n)) b(Error(`Chrome ne répond pas (${method})`)); }, 15000).unref(); wait.set(n, [a, b]); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });

  /** Ouvre `url` dans un onglet neuf. o : { phone, reduced, block: [motifs], attente } */
  async function page(url, o, fn) {
    const { browserContextId } = await send("Target.createBrowserContext");
    const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const s = (m, p) => send(m, p, sessionId);
    const errors = [];
    const sub = (m) => {
      if (m.sessionId !== sessionId) return;
      if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description?.split("\n")[0] || m.params.exceptionDetails.text);
      if (m.method === "Network.responseReceived" && m.params.response.status >= 400) errors.push(`${m.params.response.status} ${m.params.response.url.replace(base, "")}`);
      if (m.method === "Log.entryAdded" && /Content Security Policy/.test(m.params.entry.text)) errors.push(m.params.entry.text.slice(0, 140));
    };
    subs.add(sub);
    for (const d of ["Page", "Runtime", "Network", "Log"]) await s(`${d}.enable`);
    await s("Emulation.setFocusEmulationEnabled", { enabled: true }); // plusieurs onglets à la fois : chacun se croit au premier plan
    const size = (w, h) => s("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: o.phone ? 2 : 1, mobile: !!o.phone, screenOrientation: { type: w < h ? "portraitPrimary" : "landscapePrimary", angle: w < h ? 0 : 90 } });
    await size(...(o.taille || (o.phone ? [390, 844] : [1440, 900])));
    if (o.phone) await s("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    if (o.reduced) await s("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    if (o.block) await s("Network.setBlockedURLs", { urls: o.block });
    const ev = async (x) => {
      const r = await s("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const touch = (type, p) => s("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
    const at = async (x, y) => {
      if (o.phone) { await touch("touchStart", [x, y]); await touch("touchEnd"); }
      else for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await s("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 });
    };
    /** Touche le centre de l'élément, et vérifie que rien ne le recouvre. */
    const tap = async (sel) => {
      const p = await ev(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find((e) => { const r = e.getBoundingClientRect(); return r.width && r.height; });
        if (!e) return null; const [x, y] = ${MILIEU}(e), t = document.elementFromPoint(x, y);
        return [x, y, !!t && (e.contains(t) || t.contains(e)), t && (t.className || t.tagName)]; })()`);
      if (!p) throw Error(`introuvable : ${sel}`);
      if (!p[2]) throw Error(`recouvert : ${sel} (par ${p[3]}, en ${Math.round(p[0])},${Math.round(p[1])})`);
      await at(p[0], p[1]);
    };
    const swipe = async (a, b) => { await touch("touchStart", a); for (let i = 1; i <= 12; i++) { await touch("touchMove", [a[0] + ((b[0] - a[0]) * i) / 12, a[1] + ((b[1] - a[1]) * i) / 12]); await sleep(16); } await touch("touchEnd"); };
    const key = async (k, v = 0) => { for (const type of ["keyDown", "keyUp"]) await s("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: v, ...(k === "Enter" && type === "keyDown" ? { text: "\r" } : {}) }); };
    /** Attend que l'expression soit vraie (au plus `max` ms). */
    const until = async (x, max = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < max) { try { if (await ev(x)) return true; } catch {} await sleep(120); } return false; };
    const shot = async (f, jpeg) => fs.writeFileSync(f, Buffer.from((await s("Page.captureScreenshot", jpeg ? { format: "jpeg", quality: 82 } : { format: "png" })).data, "base64"));
    await s("Page.navigate", { url: base + url });
    try {
      if (o.attente) await sleep(o.attente);
      else { await until(`document.documentElement.classList.contains("is-loaded")`, 15000); await sleep(900); }
      return await fn({ s, ev, at, tap, swipe, key, until, size, shot, errors });
    } finally { subs.delete(sub); await send("Target.disposeBrowserContext", { browserContextId }); }
  }
  const stop = async () => { ws.close(); ch.kill(); srv.close(); srv.closeAllConnections(); await sleep(400); fs.rmSync(dir, { recursive: true, force: true }); };
  return { page, stop, base };
}

/*
 * Scène 3D pilotée par le défilement : le gabarit commun aux trois univers.
 * La scène est calculée d'avance en images (media/scenes/<univers>/<format>/001.webp…) et peinte dans un canvas ;
 * l'appareil n'a donc aucune 3D à calculer. Pour ajouter la voiture ou le yacht : déposer les images dans
 * media/scenes/, puis remplir `scenes` dans config.js. Rien d'autre à changer.
 */
import { t } from "../i18n.js?v=33";
import { phonePortrait } from "../media.js?v=33";

const gsap = window.gsap;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const AHEAD = 7, BEHIND = 4;      // images gardées prêtes autour de la position : la mémoire du téléphone reste légère
const PARALLEL = 6;

const frameUrl = (cfg, i) => `${cfg.dir}/${innerWidth > innerHeight ? "16x9" : "9x16"}/${String(i + 1).padStart(3, "0")}.webp?v=${window.SITE.version}`;
/** La première image, pour la charger avant d'ouvrir la page. */
export const firstFrame = (cfg) => frameUrl(cfg, 0);

/** @returns {{ ready: Promise, destroy(): void } | null} */
export function createScrollScene(hero, cfg, { reduced }) {
  const box = hero.querySelector(".media");
  const wide = innerWidth > innerHeight;
  const n = cfg.frames;
  const url = (i) => frameUrl(cfg, i);
  const canvas = document.createElement("canvas");
  canvas.className = "scene__canvas";
  canvas.setAttribute("aria-hidden", "true");
  const small = phonePortrait.matches; // téléphone couché : les images larges sont réduites en les ouvrant
  canvas.width = !wide ? 720 : small ? 1280 : 1920; canvas.height = !wide ? 1280 : small ? 720 : 1080;
  box.replaceChildren(canvas);
  const ctx = canvas.getContext("2d", { alpha: false });

  const files = new Array(n), live = new Map(), busy = new Set();
  let dead = false, cur = 0, shown = -1, started = false;
  const abort = new AbortController();

  const paint = (i, bmp) => { ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height); shown = i; };

  /* ─── Téléchargement : une image sur huit d'abord (la scène répond tout de suite), puis les autres ─── */
  const get = async (i) => {
    if (files[i] || dead) return;
    const r = await fetch(url(i), { signal: abort.signal });
    if (r.ok) files[i] = await r.blob();
  };
  async function fill() {
    if (started) return;
    started = true;
    const order = [], seen = new Set();
    for (const s of [8, 4, 2, 1]) for (let i = 0; i < n; i += s) if (!seen.has(i)) { seen.add(i); order.push(i); }
    const worker = async () => { while (order.length && !dead) await get(order.shift()).catch(() => {}); };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
  }

  /* ─── Décodage : seulement autour de la position ─── */
  const decode = async (i) => {
    if (i < 0 || i >= n || live.has(i) || busy.has(i) || !files[i]) return;
    busy.add(i);
    try {
      const b = await (wide && small ? createImageBitmap(files[i], { resizeWidth: 1280 }) : createImageBitmap(files[i]));
      if (dead) b.close(); else live.set(i, b);
    } catch (e) {} finally { busy.delete(i); }
  };
  const nearest = (i) => {
    for (let d = 0; d < 9; d++) for (const j of [i - d, i + d]) if (files[j]) return j;
    return -1;
  };

  /* ─── Textes ─── */
  const notes = cfg.notes.map((c) => {
    const p = document.createElement("p");
    p.className = "scene__note";
    p.textContent = t(c.text);
    hero.querySelector(".scene__pin").append(p);
    return { ...c, el: p, on: false };
  });
  const title = hero.querySelector(".c-hero__mask");

  const still = reduced ? cfg.still : 0;
  const ready = get(still).then(() => decode(still)).then(() => { const b = live.get(still); if (b) paint(still, b); }).catch(() => {});

  let prev = 0;
  const tick = (time, delta) => {
    const r = hero.getBoundingClientRect();
    if (r.bottom < -innerHeight || r.top > innerHeight * 2) return;
    fill();
    const about = hero.querySelector(".c-about"); // ordinateur : le texte passe par-dessus la dernière image
    const track = Math.max(1, hero.offsetHeight - canvas.parentElement.offsetHeight - (about ? about.offsetHeight : 0));
    const goal = clamp(-r.top / track) * (n - 1);
    cur += (goal - cur) * (1 - Math.exp(-Math.min(delta, 64) / 90)); // suit le doigt sans à-coup
    if (Math.abs(goal - cur) < 0.05) cur = goal;
    const i = Math.round(cur), dir = cur >= prev ? 1 : -1;
    prev = cur;
    const j = nearest(i);
    if (j >= 0) {
      decode(j);
      for (let k = 1; k <= AHEAD; k++) decode(i + k * dir);
    }
    if (i !== shown) {
      let best = -1;
      live.forEach((b, k) => { if (best < 0 || Math.abs(k - i) < Math.abs(best - i)) best = k; });
      if (best >= 0 && best !== shown) paint(best, live.get(best));
    }
    live.forEach((b, k) => { const d = (k - i) * dir; if ((d > AHEAD + 2 || d < -BEHIND) && k !== shown && live.size > 2) { b.close(); live.delete(k); } });
    const p = cur / (n - 1);
    title.classList.toggle("is-off", p > 0.09);
    notes.forEach((c) => { const on = p >= c.from && p < c.to; if (on !== c.on) { c.on = on; c.el.classList.toggle("is-on", on); } });
  };
  if (!reduced) gsap.ticker.add(tick);
  else notes.forEach((c) => c.el.remove());

  return {
    ready,
    destroy() {
      dead = true;
      abort.abort();
      gsap.ticker.remove(tick);
      live.forEach((b) => b.close());
      live.clear();
      notes.forEach((c) => c.el.remove());
    },
  };
}

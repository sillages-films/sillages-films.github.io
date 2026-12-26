/*
 * Ordinateur : les trois univers en bandes sur tout l'écran (accueil et menu Films). Un seul film à trois étages, peint dans
 * un seul canvas : Chrome ne lit qu'une vidéo. La bande visée par la souris s'ouvre, les deux autres se resserrent et s'assombrissent.
 */
import { reducedMotion, versioned } from "../media.js?v=34";

const gsap = window.gsap;
const TW = 1920, TH = 640;          // un étage du film
const BIG = 0.52;                   // part de l'écran prise par la bande ouverte
const FOOT = 240;                   // hauteur du bloc de texte, voile compris (ordinateur.css)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** La page touchée s'ouvrira depuis cette bande (transition « Cinéma », wake.js). */
export function openFrom(top, bottom) {
  const s = document.documentElement.style;
  if (top == null) { s.removeProperty("--o-top"); s.removeProperty("--o-bot"); return; }
  s.setProperty("--o-top", `${Math.max(0, top).toFixed(1)}px`);
  s.setProperty("--o-bot", `${Math.max(0, innerHeight - bottom).toFixed(1)}px`);
}

/**
 * @param {HTMLElement} host    occupe tout l'écran
 * @param {HTMLElement[]} links les trois liens, posés l'un sur l'autre ; chacun est découpé à la forme de sa bande
 */
export function wideBands(host, links, { inMenu = false } = {}) {
  const { src, poster } = window.SITE.media.bands;
  const still = reducedMotion.matches, hover = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const canvas = document.createElement("canvas"), v = document.createElement("video"), img = new Image();
  canvas.className = "bands-film";
  canvas.setAttribute("aria-hidden", "true");
  v.className = "hero__source";
  v.muted = v.loop = v.playsInline = true;
  ["muted", "loop", "playsinline"].forEach((a) => v.setAttribute(a, ""));
  v.setAttribute("aria-hidden", "true");
  v.preload = "none";
  host.prepend(canvas, v);
  const g = canvas.getContext("2d");
  const feet = links.map((a) => a.querySelector(".band__foot"));

  let W = 1, H = 1, over = 0, d = 1, hot = -1, alive = true, wanted = false, dirty = true, asked = 0;
  const edge = [0, 0, 0, 0], goal = [0, 0, 0, 0], dim = [0, 0, 0];
  const open = inMenu && !still ? [0, 0, 0] : [1, 1, 1];

  const aim = () => {
    const s = H - over;
    const part = [0, 1, 2].map((i) => (hot < 0 ? 1 / 3 : i === hot ? BIG : (1 - BIG) / 2));
    goal[0] = 0; goal[1] = over + s * part[0]; goal[2] = goal[1] + s * part[1]; goal[3] = H;
  };
  const span = (i) => {
    const a = edge[i], b = edge[i + 1], half = ((b - a) / 2) * open[i], m = (a + b) / 2;
    return [Math.round(m - half), Math.round(m + half)];
  };

  const paint = () => {
    const from = v.readyState >= 2 ? v : img.naturalWidth ? img : null;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, W, H);
    for (let i = 0; i < 3; i++) {
      const [t, b] = span(i), h = b - t;
      if (h <= 0) continue;
      if (from) {
        const k = Math.max(W / TW, (edge[i + 1] - edge[i]) / TH), w = W / k, sh = h / k;
        const mid = (edge[i] + (i ? 0 : over) + edge[i + 1]) / 2;                 // le sujet au milieu de la partie libre
        g.drawImage(from, (TW - w) / 2, i * TH + clamp(TH / 2 - (mid - t) / k, 0, TH - sh), w, sh, 0, t, W, h);
      } else { g.fillStyle = "#0e1114"; g.fillRect(0, t, W, h); }
      if (dim[i] > 0.004) { g.fillStyle = `rgba(14,17,20,${dim[i].toFixed(3)})`; g.fillRect(0, t, W, h); }
      links[i].style.clipPath = `inset(${t}px 0 ${H - b}px 0)`;
      feet[i].style.transform = `translate3d(0,${b - FOOT}px,0)`;
    }
  };

  const tick = (time, delta) => {
    const k = still ? 1 : 1 - Math.exp(-Math.min(delta, 50) / 130);
    let moved = dirty;
    for (let i = 0; i < 4; i++) { const m = goal[i] - edge[i]; if (Math.abs(m) > 0.2) { edge[i] += m * k; moved = true; } else if (m) { edge[i] = goal[i]; moved = true; } }
    for (let i = 0; i < 3; i++) { const to = hot >= 0 && i !== hot ? 0.5 : 0, m = to - dim[i]; if (Math.abs(m) > 0.004) { dim[i] += m * k; moved = true; } }
    if (moved) { dirty = false; paint(); }
  };

  /* ─── Lecture : une image du film, un dessin ─── */
  const next = () => { asked = v.requestVideoFrameCallback ? v.requestVideoFrameCallback(frame) : setTimeout(frame, 33); };
  const frame = () => { asked = 0; if (!alive) return; dirty = true; if (!v.paused) next(); };
  const covered = () => !inMenu && document.documentElement.classList.contains("has-films-menu");
  const start = () => { if (alive && wanted && v.paused && !covered()) v.play().catch(() => {}); };
  v.addEventListener("playing", () => { if (!asked) next(); });
  img.onload = () => { dirty = true; };
  img.src = versioned(poster);
  window.addEventListener("pointerup", start, { passive: true });

  const aimAt = (i) => { if (i === hot) return; hot = i; links.forEach((a, j) => a.classList.toggle("is-dim", i >= 0 && j !== i)); aim(); };
  const offs = [];
  const on = (el, n, f) => { el.addEventListener(n, f); offs.push(() => el.removeEventListener(n, f)); };
  links.forEach((a, i) => {
    if (hover) on(a, "pointerenter", () => aimAt(i));
    on(a, "focus", () => { if (a.matches(":focus-visible")) aimAt(i); });
    on(a, "blur", () => aimAt(-1));
    on(a, "click", () => { const y = host.getBoundingClientRect().top, [t, b] = span(i); openFrom(y + t, y + b); });
  });
  if (hover) on(host, "pointerleave", () => aimAt(-1));

  const api = {
    fit() {
      W = host.clientWidth; H = host.clientHeight;
      over = document.querySelector(".header").offsetHeight;
      d = clamp(TW / W, 1, devicePixelRatio || 1);
      canvas.width = Math.round(W * d); canvas.height = Math.round(H * d);
      aim(); goal.forEach((y, i) => { edge[i] = y; });
      dirty = true; tick(0, 0);
    },
    load() { if (!v.src && !still) { v.preload = "auto"; v.src = versioned(src); } },
    play(yes) {
      if (still) return;
      if (yes) { wanted = true; api.load(); start(); } else if (wanted) { wanted = false; v.pause(); }
    },
    /** Menu : les bandes s'ouvrent l'une après l'autre depuis leur milieu, ou se referment. */
    reveal(yes) {
      gsap.killTweensOf(open);
      if (still) { open.fill(yes ? 1 : 0); dirty = true; return gsap.timeline(); }
      const redraw = () => { dirty = true; };
      const tl = gsap.timeline({ onUpdate: redraw });
      [0, 1, 2].forEach((i) => tl.to(open, { [i]: yes ? 1 : 0, duration: yes ? 0.8 : 0.35, ease: yes ? "expo.out" : "power3.in" }, yes ? i * 0.07 : 0));
      return tl;
    },
    destroy() {
      alive = false; wanted = false;
      gsap.ticker.remove(tick); gsap.killTweensOf(open);
      window.removeEventListener("pointerup", start);
      window.removeEventListener("resize", api.fit);
      offs.forEach((f) => f());
      v.pause(); v.removeAttribute("src"); v.load(); v.remove(); canvas.remove();
      links.forEach((a) => { a.style.clipPath = ""; a.classList.remove("is-dim"); });
    },
  };
  window.addEventListener("resize", api.fit);
  gsap.ticker.add(tick);
  api.fit();
  return api;
}

/*
 * Téléphone : l'accueil et l'ouverture des pages univers.
 *  · Accueil : le métal et le logo, puis les trois univers en bandes sur un seul écran (la page y descend simplement),
 *    puis le showreel, qui s'ouvre par le milieu (wake.js).
 *  · Un seul film joue à la fois.
 */
import { playOnly, playSlot, reducedMotion, versioned } from "../media.js?v=34";
import { fitFont } from "./ui.js?v=34";
import { reveals } from "./reveal.js?v=34";
import { openIn } from "./wake.js?v=34";

const gsap = window.gsap; const SITE = window.SITE;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** Largeur disponible pour un titre, marges déduites (couché, la barre prend la droite de l'écran). */
const room = (el) => { const c = getComputedStyle(el); return el.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); };

/** Titre découpé en lettres, lu d'un seul tenant par les lecteurs d'écran. */
export function letters(el) {
  const txt = el.textContent.trim();
  el.setAttribute("aria-label", txt);
  el.innerHTML = [...txt].map((c, i) => `<span class="c" style="--i:${i}" aria-hidden="true">${c === " " ? "&nbsp;" : c}</span>`).join("");
  return txt;
}

/**
 * Les trois bandes de l'accueil et du menu Films (`inMenu`) : un seul film à trois étages, découpé dans trois canvas. Le téléphone ne lit
 * qu'une vidéo, et les trois univers bougent ensemble.
 */
const TIERS = [{ y: 0, h: 900, fx: 0.5 }, { y: 900, h: 720, fx: 0.5 }, { y: 1620, h: 720, fx: 0.5 }];
export function bandFilms(list, canvases, inMenu = false) {
  const { src, poster } = SITE.media.phone.bands;
  const v = document.createElement("video"), img = new Image();
  v.className = "hero__source";
  v.muted = v.loop = v.playsInline = true;
  ["muted", "loop", "playsinline"].forEach((a) => v.setAttribute(a, ""));
  v.setAttribute("aria-hidden", "true");
  v.preload = "none";
  list.append(v);
  let alive = true, wanted = false, asked = 0;
  const paint = () => {
    const from = v.readyState >= 2 ? v : img.naturalWidth ? img : null;
    if (!from) return;
    canvases.forEach((c, i) => {
      if (!c.width) return;
      const t = TIERS[i], k = Math.min(1080 / c.width, t.h / c.height), w = c.width * k, h = c.height * k;
      c.getContext("2d", { alpha: false }).drawImage(from, (1080 - w) * t.fx, t.y + (t.h - h) / 2, w, h, 0, 0, c.width, c.height);
    });
  };
  const next = () => { asked = v.requestVideoFrameCallback ? v.requestVideoFrameCallback(frame) : setTimeout(frame, 33); };
  const frame = () => { asked = 0; if (!alive) return; paint(); if (!v.paused) next(); };
  const onPlay = () => { if (!asked) next(); };
  // menu Films ouvert : son film joue seul, celui de la page attend dessous
  const covered = () => !inMenu && document.documentElement.classList.contains("has-films-menu");
  const start = () => { if (alive && wanted && v.paused && !covered()) v.play().catch(() => {}); }; // refusé (économie d'énergie) : l'image fixe reste
  v.addEventListener("playing", onPlay);
  img.onload = paint;
  img.src = versioned(poster);
  window.addEventListener("touchend", start, { passive: true });
  return {
    fit() {
      const d = Math.min(devicePixelRatio || 1, 3);
      canvases.forEach((c) => {
        const w = Math.round(c.offsetWidth * d), h = Math.round(c.offsetHeight * d), k = Math.min(1, 1080 / w);
        c.width = Math.round(w * k); c.height = Math.round(h * k);
      });
      paint();
    },
    load() { if (!v.src && !reducedMotion.matches) { v.preload = "auto"; v.src = versioned(src); } },
    play(on) {
      if (reducedMotion.matches || on === wanted) return;
      wanted = on;
      if (on) { this.load(); start(); } else v.pause();
    },
    destroy() {
      alive = false; wanted = false;
      window.removeEventListener("touchend", start);
      v.removeEventListener("playing", onPlay);
      v.pause(); v.removeAttribute("src"); v.load(); v.remove();
    },
  };
}

export function initHomePhone(ctx) {
  const { container: root } = ctx;
  const offs = [], splits = [];
  const worlds = root.querySelector(".worlds");
  const list = worlds.querySelector(".worlds__list");
  const bands = [...list.querySelectorAll(".band")];
  const layer = list.querySelector(".layer");
  const slot = layer.querySelector(".media")._slot;
  const word = letters(layer.querySelector(".world__word"));
  const still = reducedMotion.matches;
  const LAST = 2;
  const films = bandFilms(list, bands.map((b) => b.querySelector(".band__img")));
  offs.push(() => films.destroy());

  let unit = 1, active = null, last = -1;
  const fit = () => {
    unit = list.offsetHeight;
    list.style.setProperty("--world-fs", `${fitFont([word], room(layer.querySelector(".world")), Math.min(list.offsetWidth * 0.2, innerHeight * 0.2))}px`);
    films.fit();
    last = -1;
  };

  const draw = () => {
    // 0 : le haut de l'accueil ; 1 : les trois univers ; 2 : le showreel
    const y = clamp((scrollY - worlds.offsetTop) / unit + 1, 0, LAST + 1);
    if (Math.abs(y - last) < 0.0005) return;
    last = y;
    // un petit palier au début et à la fin : les univers se posent avant que le showreel n'arrive
    const p = still ? (y >= 1.5 ? 1 : 0) : clamp((y - 1.04) / 0.88);
    layer.style.visibility = p <= 0 ? "hidden" : "visible";
    bands.forEach((b) => { b.style.visibility = p >= 1 ? "hidden" : ""; });
    if (p > 0) openIn(layer, p, unit);
    layer.style.setProperty("--p", p.toFixed(3));
    if (y > 0.5) slot.load(y > 0.9); // l'image fixe d'abord, puis le film
    const on = y >= 1.5 && y < LAST + 0.7;
    films.play(y > 0.12 && y < 1.5); // un seul film à la fois : les univers, puis le showreel
    if (on !== active) { active = on; layer.classList.toggle("is-on", on); playOnly([slot], on ? 0 : -1); }
  };

  fit(); draw();
  const onResize = () => { fit(); draw(); };
  window.addEventListener("resize", onResize);
  gsap.ticker.add(draw);
  offs.push(() => { window.removeEventListener("resize", onResize); gsap.ticker.remove(draw); });

  // le film des univers part au premier geste : l'arrivée sur le site reste légère
  const wake = () => films.load();
  ["touchstart", "scroll"].forEach((n) => window.addEventListener(n, wake, { passive: true, once: true }));
  offs.push(() => ["touchstart", "scroll"].forEach((n) => window.removeEventListener(n, wake)));

  const play = root.querySelector("[data-reel]");
  const openReel = () => ctx.lightbox.open([slot], 0, layer);
  play.addEventListener("click", openReel);
  offs.push(() => play.removeEventListener("click", openReel));

  // l'écran se pose de lui-même sur les univers, puis sur le showreel
  if (!still) document.documentElement.classList.add("has-snap");
  offs.push(() => document.documentElement.classList.remove("has-snap"));

  // un glissement arrêté à mi-chemin : l'aimantation du navigateur ne rattrape pas tout, on finit le trajet
  // dans le sens du geste, dès 15 % d'écran parcouru
  let rest = 0, held = false, from = scrollY, way = 1;
  const settle = () => {
    clearTimeout(rest);
    if (Math.abs(scrollY - from) > 2) { way = scrollY > from ? 1 : -1; from = scrollY; }
    if (held || still) return;
    rest = setTimeout(() => {
      const y = (scrollY - worlds.offsetTop) / unit + 1, to = way > 0 ? Math.ceil(y - 0.15) : Math.floor(y + 0.15);
      if (!document.documentElement.classList.contains("has-snap") || y < 0 || y > LAST || Math.abs(y - to) < 0.01) return;
      window.scrollTo({ top: worlds.offsetTop + (to - 1) * unit, behavior: "smooth" });
    }, 160);
  };
  const hold = (e) => { held = e.touches.length > 0; settle(); };
  const touches = ["touchstart", "touchend", "touchcancel"];
  window.addEventListener("scroll", settle, { passive: true });
  touches.forEach((n) => window.addEventListener(n, hold, { passive: true }));
  offs.push(() => {
    clearTimeout(rest);
    window.removeEventListener("scroll", settle);
    touches.forEach((n) => window.removeEventListener(n, hold));
  });

  const g = gsap.context(() => reveals(root, splits), root);
  return {
    intro: () => gsap.timeline(),
    destroy() { offs.forEach((f) => f()); splits.forEach((s) => s.revert()); g.revert(); },
  };
}

/** Le titre des pages univers (téléphone et ordinateur) : en bas à gauche, comme sur l'accueil. */
export function openingPhone(hero) {
  const word = hero.querySelector(".c-hero__word");
  const txt = letters(word);
  const fit = () => hero.style.setProperty("--hero-fs", `${fitFont([txt], room(hero.querySelector(".c-hero__mask")), Math.min(innerWidth * 0.2, innerHeight * 0.2))}px`);
  fit();
  window.addEventListener("resize", fit);
  return {
    shown: () => hero.classList.contains("is-on"),
    show: () => {
      hero.classList.add("is-on");
      const m = hero.querySelector(".media");
      if (!reducedMotion.matches) playSlot(m && m._slot, true); // le film part avec la page, sans attendre d'être repéré à l'écran
    },
    destroy: () => { window.removeEventListener("resize", fit); hero.classList.remove("is-on"); word.textContent = txt; },
  };
}

/** Univers suivant (téléphone et ordinateur) : son film s'ouvre quand il arrive ; on y va en touchant l'écran. */
export function nextPhone(next) {
  const layer = next.querySelector(".layer");
  const word = next.querySelector(".c-next__word");
  const slot = layer.querySelector(".media")._slot;
  const txt = letters(word);
  let H = 1, on = false;
  const fit = () => {
    H = layer.offsetHeight;
    next.style.setProperty("--next-fs", `${fitFont([txt], room(next.querySelector(".c-next__sticky")), Math.min(innerWidth * 0.2, innerHeight * 0.2))}px`);
  };
  const draw = () => {
    const top = next.getBoundingClientRect().top;
    if (top > innerHeight * 2 || top < -H * 2) return;
    slot.load(top < innerHeight * 1.2);
    const p = reducedMotion.matches ? 1 : clamp((innerHeight * 0.95 - top) / (H * 0.8));
    openIn(layer, p, H);
    const now = p > 0.6;
    if (now !== on) { on = now; layer.classList.toggle("is-on", on); playOnly([slot], on ? 0 : -1); }
  };
  fit(); draw();
  window.addEventListener("resize", fit);
  gsap.ticker.add(draw);
  return () => { window.removeEventListener("resize", fit); gsap.ticker.remove(draw); word.textContent = txt; };
}

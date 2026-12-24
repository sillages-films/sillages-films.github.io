/*
 * Téléphone : l'accueil et l'ouverture des pages univers.
 *  · Accueil : le métal et le logo, puis yacht, automobile, aviation et showreel en plein écran. En défilant,
 *    chaque film s'ouvre dans le précédent comme un sillage (wake.js). Toucher l'écran ouvre l'univers.
 *  · Un seul film joue à la fois.
 */
import { playOnly, reducedMotion } from "../media.js?v=29";
import { fitFont } from "./ui.js?v=29";
import { reveals } from "./reveal.js?v=29";
import { openIn } from "./wake.js?v=29";

const gsap = window.gsap;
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

export function initHomePhone(ctx) {
  const { container: root } = ctx;
  const offs = [], splits = [];
  const worlds = root.querySelector(".worlds");
  const list = worlds.querySelector(".worlds__list");
  const layers = [...list.querySelectorAll(".layer")];
  const slots = layers.map((l) => l.querySelector(".media")._slot);
  const words = layers.map((l) => letters(l.querySelector(".world__word")));
  const still = reducedMotion.matches;

  let unit = 1, W = 1, active = -2, last = -1;
  const fit = () => {
    W = list.offsetWidth; unit = list.offsetHeight;
    list.style.setProperty("--world-fs", `${fitFont(words, room(layers[0].querySelector(".world")), Math.min(W * 0.2, innerHeight * 0.2))}px`);
    last = -1;
  };

  const activate = (i) => {
    if (i === active) return;
    active = i;
    layers.forEach((l, j) => l.classList.toggle("is-on", j === i));
    playOnly(slots, i);
  };

  const draw = () => {
    // 0 : le haut de l'accueil ; 1 : Yacht plein écran ; 2 : Automobile…
    const y = clamp((scrollY - worlds.offsetTop) / unit + 1, 0, layers.length + 1);
    if (Math.abs(y - last) < 0.0005) return;
    last = y;
    layers.forEach((l, i) => {
      const raw = clamp(y - i);
      // un petit palier au début et à la fin : l'image se pose avant que la suivante n'arrive
      // de l'accueil à Yacht, rien ne s'ouvre : la page descend simplement
      const p = i === 0 ? 1 : still ? (raw >= 0.5 ? 1 : 0) : clamp((raw - 0.04) / 0.88);
      const covered = y >= i + 2;
      l.style.visibility = p <= 0 || covered ? "hidden" : "visible";
      if (p > 0 && !covered) openIn(l, p, unit);
      l.style.setProperty("--p", p.toFixed(3));
      if (y > i - 0.9 && slots[i]) slots[i].load(y > i - 0.6); // l'image fixe d'abord, puis le film
    });
    activate(y > layers.length + 0.7 ? -1 : Math.round(y) - 1);
  };

  fit(); draw();
  const onResize = () => { fit(); draw(); };
  window.addEventListener("resize", onResize);
  gsap.ticker.add(draw);
  offs.push(() => { window.removeEventListener("resize", onResize); gsap.ticker.remove(draw); });
  // le premier film se prépare dès que la page est posée
  const idle = setTimeout(() => slots[0] && slots[0].load(), 1200);
  offs.push(() => clearTimeout(idle));

  const play = root.querySelector("[data-reel]");
  const openReel = () => ctx.lightbox.open([slots[3]], 0, layers[3]);
  play.addEventListener("click", openReel);
  offs.push(() => play.removeEventListener("click", openReel));

  // l'écran se pose de lui-même sur chaque univers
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
      if (!document.documentElement.classList.contains("has-snap") || y < 0 || y > layers.length || Math.abs(y - to) < 0.01) return;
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

/** Le titre des pages univers : en bas à gauche, à portée de regard et de pouce, comme sur l'accueil. */
export function openingPhone(hero) {
  const word = hero.querySelector(".c-hero__word");
  const txt = letters(word);
  const fit = () => hero.style.setProperty("--hero-fs", `${fitFont([txt], room(hero.querySelector(".c-hero__mask")), Math.min(innerWidth * 0.2, innerHeight * 0.2))}px`);
  fit();
  window.addEventListener("resize", fit);
  return {
    show: () => hero.classList.add("is-on"),
    destroy: () => { window.removeEventListener("resize", fit); hero.classList.remove("is-on"); word.textContent = txt; },
  };
}

/** Univers suivant : son film s'ouvre quand il arrive ; on y va en touchant l'écran. */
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

/*
 * Point d'entrée : scroll fluide, langue, thème, navigation Barba et vues.
 */
import { buildMedia, releaseMedia, tickMedia, initMediaObserver, phonePortrait } from "./media.js?v=34";
import { initialLang, saveLang, applyI18n, lang, pageTitle } from "./i18n.js?v=34";
import { magnetic, rollLinks, motion, progress } from "./anim/ui.js?v=34";
import { filmsMenu } from "./anim/filmsmenu.js?v=34";
import { specularButtons } from "./anim/specular.js?v=34";
import { runLoader } from "./anim/preloader.js?v=34";
import { initHome } from "./anim/home.js?v=34";
import { initCategory } from "./anim/category.js?v=34";
import { initLegal } from "./anim/legal.js?v=34";
import { createLightbox } from "./anim/lightbox.js?v=34";
import { transitions, bands } from "./anim/transitions.js?v=34";

const { gsap, ScrollTrigger, SplitText, Flip, CustomEase, Lenis, barba } = window;
gsap.registerPlugin(ScrollTrigger, SplitText, Flip, CustomEase);

const html = document.documentElement;
const params = new URLSearchParams(location.search);
// les outils de test (?debug) ne répondent qu'en local, jamais sur le site en ligne
const debug = params.has("debug") && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const canHover = matchMedia("(hover: hover) and (pointer: fine)").matches;

if ("scrollRestoration" in history) history.scrollRestoration = "manual";
if (reduced) gsap.globalTimeline.timeScale(6);

/* ─── Scroll fluide ─── */
const lenis = reduced ? null : new Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.95 });
if (lenis) {
  lenis.on("scroll", () => { ScrollTrigger.update(); motion.vel = lenis.velocity; });
  gsap.ticker.add((t) => lenis.raf(t * 1000));
} else {
  let last = scrollY;
  window.addEventListener("scroll", () => { motion.vel = scrollY - last; last = scrollY; }, { passive: true });
}
gsap.ticker.lagSmoothing(0);

initMediaObserver();
gsap.ticker.add((time) => {
  tickMedia(time);
  if (!lenis) motion.vel *= 0.85;
});

/* ─── Interface fixe ─── */
const lightbox = createLightbox({ lenis });
const header = document.querySelector(".header");
magnetic(header);
rollLinks(header);
const films = filmsMenu({ header, lenis, reduced });
// l'en-tête prend un fond dès que le contenu passe dessous (après l'ouverture plein écran) : rien ne glisse sous le logo
function solidHeader() {
  const page = [...document.querySelectorAll('[data-barba="container"]')].filter((c) => c.style.display !== "none").pop();
  const top = page && page.querySelector(".hero, .c-hero");
  header.classList.toggle("is-solid", scrollY > (top ? top.offsetHeight - header.offsetHeight : 8));
}
addEventListener("scroll", solidHeader, { passive: true });
addEventListener("resize", solidHeader);
// téléphone : décalage qui place les mots du menu au milieu de l'écran
if (phonePortrait.matches) {
  const nav = header.querySelector(".header__nav"), tools = header.querySelector(".header__tools");
  const first = nav.querySelector('a:not([data-i18n="nav.home"])'), last = tools.querySelector("button:last-of-type");
  const ink = (el) => { const g = document.createRange(); g.selectNodeContents(el); return g.getBoundingClientRect(); };
  const center = () => {
    if (html.classList.contains("has-films-menu")) return; // « Films » devient « Fermer » : il reste sous le doigt
    const x = new DOMMatrix(getComputedStyle(nav).transform).m41; // la place sans décalage
    header.style.setProperty("--mid", `${((innerWidth - (ink(first).left + ink(last).right - 2 * x)) / 2).toFixed(1)}px`);
  };
  const seen = new ResizeObserver(center);
  [header, first, ...tools.querySelectorAll("button")].forEach((e) => seen.observe(e));
  document.fonts && document.fonts.ready.then(center);
}
// téléphone : le mot touché s'éclaire et les autres s'effacent, assez longtemps pour se voir même sur un toucher bref
if (phonePortrait.matches) {
  let off = 0, since = 0;
  const clear = () => { header.classList.remove("is-pressing"); header.querySelectorAll(".is-pressed").forEach((e) => e.classList.remove("is-pressed")); };
  header.addEventListener("pointerdown", (e) => {
    const el = e.target.closest("a, button");
    if (!el) return;
    clearTimeout(off); clear();
    since = performance.now();
    header.classList.add("is-pressing"); el.classList.add("is-pressed");
  });
  const release = () => { clearTimeout(off); off = setTimeout(clear, Math.max(0, 320 - (performance.now() - since))); };
  ["pointerup", "pointercancel"].forEach((n) => addEventListener(n, release));
}

/* ─── Vues ─── */
const app = {
  lenis, reduced, view: null,

  mount(container, via) {
    const ns = container.dataset.barbaNamespace;
    html.dataset.page = ns; // le fond continu du téléphone : l'accueil part du haut (logo), les autres pages juste après

    const ctx = {
      container, lenis, reduced, via, canHover, lightbox,
      go: (url, el) => barba.go(url, el),
    };
    const v = ns === "home" ? initHome(ctx) : ns === "category" ? initCategory(ctx) : initLegal(ctx);
    const offs = [magnetic(container), rollLinks(container), progress(container, lenis), specularButtons(container)];
    app.view = {
      intro: v.intro, ready: v.ready,
      destroy() { offs.forEach((f) => f()); v.destroy(); },
    };
    ScrollTrigger.refresh();
    solidHeader();
    metal();
    return app.view;
  },

  closeMenu() { films && films.clear(); },

  unmount(container) {
    if (app.view) app.view.destroy();
    app.view = null;
    releaseMedia(container);
    ScrollTrigger.getAll().forEach((st) => { if (st.trigger && container.contains(st.trigger)) st.kill(); });
    // Barba garde l'ancienne page dans le DOM jusqu'à la fin de l'entrée : on la sort du flux
    container.style.display = "none";
  },

  /** Retour ou suivant du navigateur : la page revient là où on l'avait laissée. */
  recall(next, trigger) {
    app.recalled = /^(back|forward|popstate)$/.test(String(trigger));
    if (app.recalled) jump(places[pathOf(next.url.path)] || 0);
  },

  async first(container) {
    await document.fonts.ready;
    applyI18n(document, initialLang());
    buildMedia(container);
    document.title = pageTitle(container);
    app.mount(container, "once");
    if (phonePortrait.matches || container.dataset.barbaNamespace === "home") {
      // l'accueil, et tout le site au téléphone : pas d'ouverture animée ; la page se lève du noir dès que le métal est prêt
      await firstTile();
      metal();
      html.classList.add("is-loaded");
      app.view.intro && app.view.intro(true);
      gsap.fromTo(document.body, { opacity: 0 }, { opacity: 1, duration: 0.7, ease: "power2.out", clearProps: "opacity" });
      settle();
      return;
    }
    await runLoader({
      reduced,
      onReveal: () => {
        app.view.intro && app.view.intro(true);
      },
    });
    settle();
  },
};

/** Position de départ : celle d'avant un rechargement, sinon l'ancre de l'adresse. */
function settle() {
  const nav = performance.getEntriesByType("navigation")[0];
  const y = places[pathOf(location.pathname)];
  if (nav && nav.type === "reload" && y) jump(y); else scrollToHash(location.hash, true);
}

/**
 * Le métal brossé : un seul fond continu, en panneaux posés bout à bout. L'accueil commence au premier (logo compris),
 * les autres pages au deuxième ; après le dernier, l'image continue en miroir, puis en boucle.
 *  · Écran droit (téléphone) : panneaux 9:16, avec 16 px de recouvrement.
 *  · Écran large (ordinateur, téléphone couché) : panneaux 16:9 ; sur l'accueil, le premier couvre tout l'écran, logo au centre.
 */
let fond = null;
const WIDE = 16 / 9;
const wideMetal = () => !phonePortrait.matches || innerWidth > innerHeight;
/** Fichier du panneau n° k (0 = celui du logo), et s'il est retourné. */
function panel(k, wide) {
  if (!wide) return { src: `assets/brand/fond-mobile/fond-${k < 11 ? k + 1 : ((k - 11) % 10) + 2}.webp`, flip: false };
  const j = (k - 6) % 10, flip = k >= 6 && j < 5;
  return { src: `assets/brand/fond-large/fond-${k < 6 ? k + 1 : flip ? 6 - j : j - 3}.webp`, flip };
}
function metal() {
  const wrap = document.querySelector('[data-barba="wrapper"]');
  if (!fond) {
    fond = document.createElement("div");
    fond.className = "fond";
    fond.setAttribute("aria-hidden", "true");
    document.body.prepend(fond);
    new ResizeObserver(metal).observe(wrap);
  }
  const wide = wideMetal(), home = html.dataset.page === "home", start = home ? 0 : 1, H = wrap.offsetHeight, vw = html.clientWidth;
  const hero = home && wrap.querySelector('[data-barba-namespace="home"] .hero'), screen = hero ? hero.offsetHeight : 0;
  const tile = wide ? Math.ceil(Math.max(vw / WIDE, screen)) : (innerWidth * 2560) / 1440;
  const lift = wide && home ? Math.round((tile - screen) / 2) : 0; // le logo au milieu de l'écran, quel que soit son format
  fond.style.height = `${H}px`;
  // téléphone, accueil : sous le showreel, le métal reprend là où il tombe sur le site en ligne (4,643 panneaux au-dessus du
  // contact), pour garder exactement la même lumière derrière « Contact ». Sur ordinateur, il y tombe de lui-même.
  const covered = (i) => home && phonePortrait.matches && (i === 2 || i === 3); // jamais visibles : l'écran des univers et le showreel les couvrent
  const contact = home && phonePortrait.matches && wrap.querySelector('[data-barba-namespace="home"] .contact');
  const shift = contact ? contact.getBoundingClientRect().top - wrap.getBoundingClientRect().top - 4.643 * tile : 0;
  const n = Math.ceil((H + lift - Math.min(shift, 0)) / tile), key = `${start}${wide}`;
  if (fond.dataset.start !== key) { fond.replaceChildren(); fond.dataset.start = key; }
  while (fond.children.length > n) fond.lastChild.remove();
  for (let i = fond.children.length; i < n; i++) {
    const { src, flip } = panel(i + start, wide), img = new Image();
    img.alt = ""; img.decoding = "async"; img.width = wide ? 2560 : 1440; img.height = wide ? 1440 : 2576;
    if (i) {
      // les panneaux suivants se chargent dès que la page est posée : en descendant vite, le métal est déjà là
      img.loading = "lazy";
      if (!covered(i)) setTimeout(() => { img.loading = "eager"; img.decode().catch(() => {}); }, 1800);
    }
    if (!covered(i)) img.src = src;
    if (flip) img.style.transform = "scaleY(-1)";
    img.style.zIndex = -i;
    fond.append(img);
  }
  [...fond.children].forEach((img, i) => {
    const down = contact && i > 1 ? shift : 0;
    if (wide) { // 1 px de recouvrement : aucun filet entre deux panneaux, même à un zoom non entier
      const w = Math.ceil(tile * WIDE);
      Object.assign(img.style, { top: `${Math.round(i * tile - lift + down)}px`, height: `${tile + 1}px`, width: `${w}px`, left: `${Math.round((vw - w) / 2)}px` });
    } else img.style.top = `calc(var(--tile) * ${i}${contact && i > 1 ? ` + ${shift.toFixed(1)}px` : ""})`;
    img.hidden = covered(i);
  });
}

/** Attend le premier panneau du fond continu (au plus 2,5 s). */
function firstTile() {
  const img = new Image();
  img.src = panel(html.dataset.page === "home" ? 0 : 1, wideMetal()).src;
  return Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
}
// un téléphone garde la même mise en page dans les deux sens. Une tablette ou une fenêtre qui change de format
// recharge la page, à la même hauteur, et jamais pendant un film
phonePortrait.addEventListener("change", function reload() {
  if (lightbox.isOpen()) { setTimeout(reload, 500); return; }
  location.reload();
});

/* ─── Mémoire des positions : revenir en arrière ou recharger ramène au même endroit ─── */
const KEY = "sillages:positions";
let places = {};
try { places = JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch (e) {}
const pathOf = (p) => p.replace(/index\.html$/, "");
function remember(path = location.pathname) {
  places[pathOf(path)] = Math.round(scrollY);
  try { sessionStorage.setItem(KEY, JSON.stringify(places)); } catch (e) {}
}
window.addEventListener("pagehide", () => remember());
function jump(y) {
  ScrollTrigger.refresh();
  if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
  window.scrollTo(0, y);
}

// accès de test uniquement : ?debug
if (debug) window.__site = { app, lenis, ScrollTrigger };

/* ─── Navigation dans la page ─── */
function scrollToHash(hash, immediate) {
  if (!hash) return false;
  let el = null;
  try { el = document.querySelector('[data-barba="container"]').querySelector(hash); } catch (e) { return false; }
  if (!el) return false;
  let y = el.getBoundingClientRect().top + scrollY;
  // une section épinglée (la liste des univers, glissée sous l'accueil) n'est en place qu'à la fin de son épinglage
  const pin = ScrollTrigger.getAll().find((st) => st.pin === el);
  if (pin) y = Math.max(y, pin.end);
  glide(y, immediate);
  return true;
}

/** Défilement doux vers `y`. L'aimantation des écrans du téléphone est suspendue pendant le trajet. */
function glide(y, immediate) {
  const snap = html.classList.contains("has-snap");
  html.classList.remove("has-snap");
  const end = () => { if (snap && html.dataset.page === "home") html.classList.add("has-snap"); };
  if (lenis) lenis.scrollTo(y, { immediate, duration: phonePortrait.matches ? 1.1 : 1.8, easing: (t) => 1 - Math.pow(1 - t, 4), onComplete: end });
  else { window.scrollTo({ top: y, behavior: "auto" }); end(); }
}

const samePage = (url) => url.pathname.replace(/index\.html$/, "") === location.pathname.replace(/index\.html$/, "");
window.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest("a[href]");
  if (!a || a.target === "_blank" || e.metaKey || e.ctrlKey) return;
  // ces liens ont leur propre action (ouvrir une photo, ouvrir ou fermer le menu Films) : on les laisse faire
  if (a.matches("[data-lightbox], [aria-controls], .films-menu__item")) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return;
  if (!url.hash) {
    // déjà sur cette page (« Home » ou le logo, sur l'accueil) : on remonte en haut
    if (samePage(url)) {
      e.preventDefault();
      e.stopPropagation();
      glide(0);
    }
    return;
  }
  if (samePage(url)) {
    e.preventDefault();
    e.stopPropagation();
    if (!scrollToHash(url.hash) && url.hash === "#contact") barba.go("index.html#contact");
  }
}, true);

/* ─── Langue ─── */
document.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", async () => {
  const l = b.dataset.lang;
  if (l === lang()) return;
  saveLang(l);
  const container = document.querySelector('[data-barba="container"]');
  const y = scrollY;
  lenis && lenis.stop();
  await bands.cover(reduced);
  if (app.view) app.view.destroy();
  applyI18n(document, l);
  document.title = pageTitle(container);
  app.mount(container, "lang");
  if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
  else window.scrollTo(0, y);
  ScrollTrigger.refresh();
  await bands.reveal(reduced);
  lenis && lenis.start();
}));

/* ─── Barba ─── */
barba.hooks.beforeEnter(({ next }) => {
  // Barba ne change que le contenu : l'adresse canonique suit la page affichée
  const canon = next.html && next.html.match(/<link rel="canonical" href="([^"]+)"/);
  if (canon) document.querySelectorAll('link[rel="canonical"], meta[property="og:url"]').forEach((el) => el.setAttribute(el.tagName === "LINK" ? "href" : "content", canon[1]));
  applyI18n(next.container, lang());
  buildMedia(next.container);
  document.title = pageTitle(next.container);
});
barba.hooks.after(({ next }) => {
  ScrollTrigger.refresh();
  lenis && lenis.start();
  if (!app.recalled) scrollToHash(location.hash);
  app.recalled = false;
  void next;
});

barba.hooks.beforeLeave(({ current }) => remember(current.url.path || location.pathname));
html.classList.add("is-js"); // tout est prêt : le secours de style.css n'a plus lieu d'être
barba.init({
  preventRunning: true,
  timeout: 8000,
  prevent: ({ el }) => el.hasAttribute("data-no-barba") || el.target === "_blank" || (el.getAttribute("href") || "").startsWith("#"),
  transitions: transitions(app),
});

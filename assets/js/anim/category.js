/*
 * Pages univers : l'ouverture (film ou scène 3D) avec son titre en bas à gauche, « About » qui passe par-dessus sur ordinateur,
 * les films en carrousel, le mur de photos, et l'univers suivant qui s'ouvre sur tout l'écran.
 */
import { splitWords } from "./ui.js?v=33";
import { reveals } from "./reveal.js?v=33";
import { playSlot, filmReel, phonePortrait } from "../media.js?v=33";
import { openingPhone, nextPhone } from "./phone.js?v=33";
import { createScrollScene } from "./scrollscene.js?v=33";
import { createCarousel } from "./carousel.js?v=33";

const gsap = window.gsap;
const ST = window.ScrollTrigger;

function bindHover(card, media, canHover) {
  if (!canHover) return () => {};
  const enter = () => {
    playSlot(media._slot, true);
    gsap.to(media, { scale: 1.035, duration: 1.4, ease: "expo.out", overwrite: true });
  };
  const leave = () => {
    playSlot(media._slot, false);
    gsap.to(media, { scale: 1, duration: 1.4, ease: "expo.out", overwrite: true });
  };
  card.addEventListener("pointerenter", enter);
  card.addEventListener("pointerleave", leave);
  return () => {
    card.removeEventListener("pointerenter", enter);
    card.removeEventListener("pointerleave", leave);
  };
}

export function initCategory(ctx) {
  const { container: root, canHover, reduced } = ctx;
  const offs = [];
  const splits = [];

  const hero = root.querySelector(".c-hero");
  const mask = hero.querySelector(".c-hero__mask");
  const hmedia = hero.querySelector(".media");
  const meta = hero.querySelector(".c-hero__meta");
  const about = hero.querySelector(".c-about");
  const phone = phonePortrait.matches;
  let scene = null;
  const opening = openingPhone(hero);
  offs.push(opening.destroy);
  const cfg = hero.classList.contains("is-scene") && window.SITE.scenes[hmedia.dataset.kind];
  if (cfg) { scene = createScrollScene(hero, cfg, ctx); offs.push(scene.destroy); }
  offs.push(nextPhone(root.querySelector(".c-next")));
  if (!phone && !cfg && !reduced) {
    // un seul film à la fois : celui de l'ouverture s'arrête avant que le carrousel ne joue le sien
    let on = null;
    const watch = () => {
      if (document.documentElement.classList.contains("has-films-menu")) return;
      const now = hero.getBoundingClientRect().bottom > innerHeight * 0.6;
      if (now !== on) { on = now; if (opening.shown()) playSlot(hmedia._slot, on); else on = null; }
    };
    gsap.ticker.add(watch);
    offs.push(() => gsap.ticker.remove(watch));
  }

  const g = gsap.context(() => {
    /* ─── OUVERTURE (ordinateur) : le texte monte par-dessus l'image, qui s'assombrit ─── */
    if (!phone) {
      const before = { trigger: about || hero, start: about ? "top bottom" : "bottom bottom", end: about ? "top 35%" : "bottom 35%", scrub: true };
      gsap.fromTo(hero.querySelector(".c-hero__veil"), { opacity: 0 }, { opacity: 1, ease: "none", scrollTrigger: before });
      const notes = hero.querySelectorAll(".scene__note");
      if (notes.length) gsap.fromTo(notes, { opacity: 1 }, { opacity: 0, ease: "none", immediateRender: false, scrollTrigger: { ...before, end: "top 70%" } });
      gsap.fromTo(cfg ? [meta] : [mask, meta], { opacity: 1, y: 0 }, { opacity: 0, y: -40, ease: "none", immediateRender: false, scrollTrigger: { ...before, end: about ? "top 55%" : "bottom 60%" } });
    }

    /* ─── ABOUT ─── */
    const text = root.querySelector(".c-about__text"); // absent sur téléphone tenu droit
    if (text) {
    const sw = splitWords(text);
    splits.push(sw);
    gsap.to(sw.words, {
      opacity: 1, stagger: 0.06, ease: "none",
      scrollTrigger: { trigger: text, start: "top 82%", end: "bottom 58%", scrub: true },
    });
    }

    /* ─── PHOTOS : mur de galerie ─── */
    const stills = root.querySelector(".stills");
    const wall = stills && wallLayout(stills);
    if (wall) offs.push(wall.destroy);

    /* ─── GALERIE ─── */
    const galleries = {};
    root.querySelectorAll("[data-gallery]").forEach((gEl) => {
      const cards = [...gEl.querySelectorAll("[data-lightbox]")];
      galleries[gEl.dataset.gallery] = cards;
      cards.forEach((card, i) => {
        const m = card.querySelector(".media");
        const inner = card.querySelector(".card__inner");
        // dans le mur de photos, les images d'une même rangée se dévoilent l'une après l'autre
        const row = card.closest(".stills__row");
        const st = { trigger: card, start: "top 90%" };
        const delay = row ? [...row.children].indexOf(card) * 0.08 : 0;
        // volet net de bas en haut, l'image se pose en même temps : une seule direction, pas de rebond
        gsap.fromTo(inner, { clipPath: "inset(100% 0% 0% 0%)" }, {
          clipPath: "inset(0% 0% 0% 0%)", duration: 1.6, ease: "expo.inOut", delay, scrollTrigger: st,
        });
        gsap.fromTo(m, { scale: 1.2 }, { scale: 1, duration: 2.2, ease: "expo.out", delay: delay + 0.15, scrollTrigger: st, immediateRender: false });
        offs.push(bindHover(card, m, canHover));
        const open = (e) => {
          e.preventDefault();
          ctx.lightbox.open(cards.map((c) => c.querySelector(".media")._slot), i, m);
        };
        card.addEventListener("click", open);
        offs.push(() => card.removeEventListener("click", open));
      });
    });

    /* ─── FILMS : carrousel circulaire ; toucher la carte de face ouvre le film ─── */
    root.querySelectorAll(".films[data-films]").forEach((reel) => {
      const films = filmReel(reel.dataset.films);
      const ring = reel.querySelector(".films__ring");
      const title = reel.querySelector(".films__title");
      const onChange = (e) => { title.textContent = films[e.detail.film].card.title; };
      ring.addEventListener("carousel:change", onChange);
      const slots = films.map((f) => f.slot);
      const c = createCarousel(ring, films.map((f) => f.card), (i, from) => ctx.lightbox.open(slots, i, from));
      offs.push(() => { c.destroy(); ring.removeEventListener("carousel:change", onChange); });
    });

    reveals(root, splits);
  }, root);

  function intro() { opening.show(); return gsap.timeline(); }

  function destroy() {
    offs.forEach((f) => f());
    splits.forEach((s) => s.revert());
    g.revert();
  }

  return { intro, destroy, ready: scene && scene.ready };
}

/**
 * Mur de photos « justifié » : chaque rangée, la dernière comprise, occupe toute la largeur ;
 * sa hauteur s'ajuste pour tomber juste. Les photos gardent leur format.
 * Toutes les photos sont affichées d'emblée.
 */
function wallLayout(stills) {
  const track = stills.querySelector(".stills__track");
  const cards = [...track.querySelectorAll(".card")];
  if (!cards.length) return null;
  const ratio = (c) => {
    const [w, h] = (c.querySelector(".media").dataset.ratio || "4:5").split(":").map(Number);
    return w / h || 0.8;
  };
  const ar = cards.map(ratio);
  let lastW = 0;

  function layout() {
    const W = track.clientWidth;
    if (!W || W === lastW) return;
    lastW = W;
    const gap = parseFloat(getComputedStyle(track).rowGap) || 0; // l'écart réel, en px
    const target = innerWidth > 900 ? Math.min(Math.max(innerHeight * 0.36, 240), 420) : 150;
    // on cherche le découpage (dans l'ordre) où toutes les rangées sont pleines et le plus près de la hauteur voulue
    const n = cards.length;
    const best = [{ cost: 0, from: 0, h: 0 }];
    for (let end = 1; end <= n; end++) {
      best[end] = { cost: Infinity, from: 0, h: target };
      for (let from = end - 1, sum = 0; from >= 0; from--) {
        sum += ar[from];
        const h = (W - gap * (end - from - 1)) / sum;
        if (h <= 0) break;
        const cost = best[from].cost + Math.log(h / target) ** 2;
        if (cost < best[end].cost) best[end] = { cost, from, h };
      }
    }
    const rows = [];
    for (let end = n; end > 0; end = best[end].from) {
      const { from, h } = best[end];
      rows.unshift({ idx: Array.from({ length: end - from }, (_, k) => from + k), h });
    }
    track.replaceChildren(...rows.map((r) => {
      const row = document.createElement("div");
      row.className = "stills__row";
      r.idx.forEach((i) => {
        cards[i].style.width = `${(ar[i] * r.h).toFixed(1)}px`;
        cards[i].style.height = `${r.h.toFixed(1)}px`;
        row.appendChild(cards[i]);
      });
      return row;
    }));
  }

  let t = 0;
  const onResize = () => { clearTimeout(t); t = setTimeout(() => { layout(); ST.refresh(); }, 150); };
  window.addEventListener("resize", onResize);
  layout();
  return { destroy: () => { window.removeEventListener("resize", onResize); } };
}

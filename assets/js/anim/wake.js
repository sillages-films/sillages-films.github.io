/*
 * Le passage d'une image à la suivante, sur téléphone et ordinateur : showreel, univers suivant, changement de page.
 * L'image s'ouvre depuis une ligne au milieu de l'écran, comme un format cinéma qui s'élargit.
 */

import { firstFrame } from "./scrollscene.js?v=33";
import { openFrom } from "./bands.js?v=33";

const gsap = window.gsap;

/** L'image `el` arrive : `p` de 0 (absente) à 1 (tout l'écran). */
export function openIn(el, p, H = el.offsetHeight) {
  el.style.clipPath = p >= 1 ? "" : `inset(${(((1 - p) * H) / 2).toFixed(1)}px 0)`;
}

/** Le haut de la page à venir, chargé d'avance : rien ne se fige pendant l'ouverture. */
function preload(container) {
  const hero = container.querySelector(".c-hero"), m = hero && hero.querySelector(".media");
  if (!m) return null;
  const scene = hero.classList.contains("is-scene") && window.SITE.scenes[m.dataset.kind];
  const src = scene ? firstFrame(scene) : m._slot && m._slot.poster;
  if (!src) return null;
  const img = new Image();
  img.src = src;
  return Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 900))]);
}

/**
 * Transition entre les pages : une seule ouverture, depuis le milieu ou depuis la bande touchée (`openFrom`, bands.js). L'écran touché reste en place, figé par le navigateur,
 * et la vraie page s'ouvre par-dessus depuis le milieu (telephone.css et ordinateur.css, « Passage d'une page à l'autre »).
 * Navigateur sans cette fonction : la nouvelle page se lève du noir.
 */
export function wakeTransition(app, toTop) {
  const html = document.documentElement;
  return {
    name: "sillage",
    custom: () => !app.reduced,
    async leave() { app.lenis && app.lenis.stop(); },
    async enter({ current, next, trigger }) {
      next.container.style.display = "none"; // la page touchée reste seule à l'écran jusqu'à l'ouverture
      await preload(next.container);
      const swap = async () => {
        app.unmount(current.container);
        app.closeMenu();
        next.container.style.display = "";
        toTop();
        app.mount(next.container, "sillage");
        app.recall(next, trigger);
        if (app.view.ready) await Promise.race([app.view.ready, new Promise((r) => setTimeout(r, 700))]);
        app.view.intro && app.view.intro(false);
      };
      if (!document.startViewTransition) {
        await swap();
        await gsap.fromTo(next.container, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "power2.out", clearProps: "opacity" });
        return;
      }
      html.classList.add("is-opening");
      const move = document.startViewTransition(swap);
      move.ready.catch(() => {}); // onglet caché : la page change sans mouvement
      try { await move.updateCallbackDone; await move.finished; } finally { html.classList.remove("is-opening"); openFrom(null); }
    },
  };
}

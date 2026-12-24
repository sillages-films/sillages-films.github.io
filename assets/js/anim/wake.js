/*
 * Le passage d'une image à la suivante sur téléphone : univers de l'accueil, univers suivant, changement de page.
 * L'image s'ouvre depuis une ligne au milieu de l'écran, comme un format cinéma qui s'élargit.
 */

const gsap = window.gsap;

/** L'image `el` arrive : `p` de 0 (absente) à 1 (tout l'écran). */
export function openIn(el, p, H = el.offsetHeight) {
  el.style.clipPath = p >= 1 ? "" : `inset(${(((1 - p) * H) / 2).toFixed(1)}px 0)`;
}

/** Ce qui recouvre l'écran s'ouvre par le milieu et laisse voir la page. */
export function openOut(el, p, H = el.offsetHeight) {
  const a = ((1 - p) * H) / 2, b = H - a;
  el.style.clipPath = `polygon(0 0, 100% 0, 100% ${a}px, 0 ${a}px, 0 ${b}px, 100% ${b}px, 100% 100%, 0 100%)`;
}

/** L'image affichée par un film, figée : la page peut changer dessous sans recharger quoi que ce soit. */
function still(slot) {
  const v = slot && slot.node;
  const box = document.createElement("div");
  box.className = "sillage";
  if (v && v.tagName === "VIDEO") {
    if (v.readyState >= 2) {
      const c = document.createElement("canvas");
      c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext("2d").drawImage(v, 0, 0);
      box.append(c);
    } else if (slot.poster) {
      const i = new Image(); i.src = slot.poster; i.alt = ""; box.append(i);
    }
  }
  document.body.append(box);
  return box;
}

const run = (from, to, duration, ease, step) => {
  const s = { p: from };
  return gsap.to(s, { p: to, duration, ease, onUpdate: () => step(s.p) });
};

/** Transition entre les pages du téléphone. */
export function wakeTransition(app, phone, toTop) {
  return {
    name: "sillage",
    custom: () => phone && !app.reduced,
    async leave({ current, trigger }) {
      app.lenis && app.lenis.stop();
      const media = trigger && trigger.closest && trigger.closest(".layer")?.querySelector(".media");
      const box = still(media && media._slot);
      // depuis le menu Films ou les bandes de l'accueil : l'image choisie s'ouvre en plein écran, puis laisse place à la page
      const thumb = trigger && trigger.querySelector && trigger.querySelector(".films-menu__thumb img, .band__img");
      if (thumb) {
        const copy = thumb.cloneNode();
        if (copy.getContext && thumb.width) copy.getContext("2d").drawImage(thumb, 0, 0); // une bande de l'accueil : l'image du moment
        box.append(copy);
      }
      app.pending = { box };
      if (media) {
        // l'image touchée reste à l'écran
        const r = media.closest(".layer").getBoundingClientRect();
        if (Math.abs(r.top) > 2) { gsap.set(box, { y: r.top }); await gsap.to(box, { y: 0, duration: 0.4, ease: "expo.out" }); gsap.set(box, { clearProps: "transform" }); }
      } else {
        const H = box.offsetHeight;
        openIn(box, 0, H);
        await run(0, 1, 0.5, "power2.inOut", (p) => openIn(box, p, H));
      }
      app.unmount(current.container);
    },
    async enter({ next, trigger }) {
      toTop();
      app.mount(next.container, "sillage");
      app.recall(next, trigger);
      const { box } = app.pending;
      app.pending = null;
      if (app.view.ready) await Promise.race([app.view.ready, new Promise((r) => setTimeout(r, 900))]);
      app.view.intro && app.view.intro(false);
      const H = box.offsetHeight;
      await run(0, 1, 0.9, "expo.inOut", (p) => openOut(box, p, H));
      box.remove();
    },
  };
}

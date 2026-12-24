/*
 * Le passage d'une image à la suivante, commun à tout le téléphone : écrans de l'accueil, univers suivant, changement de page.
 * Trois versions à comparer, toutes à bords droits. Une fois le choix fait, n'en garder qu'une.
 *   cinema : l'image s'ouvre depuis une ligne au milieu, comme un format cinéma qui s'élargit
 *   rideau : l'image monte et recouvre la précédente, qui recule un peu
 *   cadre  : l'image arrive en petit cadre, puis s'agrandit jusqu'aux bords
 */

const gsap = window.gsap;
const STYLES = ["cinema", "rideau", "cadre"];
export const PASSAGE = (() => {
  let v = null;
  try { v = localStorage.getItem("sillages-passage"); } catch {} // posé par la page d'aperçu
  return STYLES.includes(v) ? v : "cinema";
})();

const mix = (a, b, p) => a + (b - a) * p;
const part = (p, a, b) => Math.min(1, Math.max(0, (p - a) / (b - a)));

/** L'image `el` arrive : `p` de 0 (absente) à 1 (tout l'écran). */
export function openIn(el, p, W = el.offsetWidth, H = el.offsetHeight) {
  if (p >= 1) { el.style.clipPath = el.style.transform = ""; return; }
  if (PASSAGE === "rideau") { el.style.transform = `translate3d(0, ${((1 - p) * H).toFixed(1)}px, 0)`; return; }
  if (PASSAGE === "cinema") { const c = ((1 - p) * H) / 2; el.style.clipPath = `inset(${c.toFixed(1)}px 0)`; return; }
  const up = part(p, 0, 0.5), grow = part(p, 0.42, 1), g = grow * grow * (3 - 2 * grow);
  const w = mix(W * 0.62, W, g), h = mix(H * 0.42, H, g), y = (1 - up) * (1 - up) * H * 0.72;
  const x = (W - w) / 2, t = (H - h) / 2 + y;
  el.style.clipPath = `inset(${t.toFixed(1)}px ${x.toFixed(1)}px ${Math.max(0, H - t - h).toFixed(1)}px)`;
}

/** L'image d'avant, pendant que la suivante arrive (`q` de 0 à 1). */
export function recede(el, q, H) {
  if (PASSAGE === "rideau") el.style.transform = q > 0 ? `translate3d(0, ${(-q * H * 0.24).toFixed(1)}px, 0)` : "";
}

/** Ce qui recouvre l'écran s'en va et laisse voir la page. */
export function openOut(el, p, W = innerWidth, H = el.offsetHeight) {
  if (PASSAGE === "rideau") { el.style.transform = `translate3d(0, ${(-p * H).toFixed(1)}px, 0)`; return; }
  if (PASSAGE === "cinema") {
    const a = ((1 - p) * H) / 2, b = H - a;
    el.style.clipPath = `polygon(0 0, 100% 0, 100% ${a}px, 0 ${a}px, 0 ${b}px, 100% ${b}px, 100% 100%, 0 100%)`;
    return;
  }
  openIn(el, Math.min(0.9999, 1 - p), W, H);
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
      // depuis le menu Films : l'image choisie s'ouvre en plein écran, puis laisse place à la page
      const thumb = trigger && trigger.querySelector && trigger.querySelector(".films-menu__thumb img");
      if (thumb) box.append(thumb.cloneNode());
      app.pending = { box };
      if (media) {
        // l'image touchée reste à l'écran
        const r = media.closest(".layer").getBoundingClientRect();
        if (Math.abs(r.top) > 2) { gsap.set(box, { y: r.top }); await gsap.to(box, { y: 0, duration: 0.4, ease: "expo.out" }); gsap.set(box, { clearProps: "transform" }); }
      } else {
        const H = box.offsetHeight;
        openIn(box, 0, innerWidth, H);
        await run(0, 1, 0.5, "power2.inOut", (p) => openIn(box, p, innerWidth, H));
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
      await run(0, 1, 0.9, "expo.inOut", (p) => openOut(box, p, innerWidth, H));
      box.remove();
    },
  };
}

/*
 * Le sillage : l'ouverture commune à tout le téléphone. Une image s'ouvre dans la précédente comme le sillage
 * d'un bateau vu du ciel, à l'angle du A du logo (sillage de Kelvin, 19,47° de part et d'autre).
 */

const gsap = window.gsap;
export const KELVIN = Math.tan((19.47 * Math.PI) / 180);

/** Pointe et base du sillage pour `p` de 0 (fermé) à 1 (tout l'écran). Le bateau est à la pointe, il monte. */
function shape(p, W, H) {
  const from = H, to = -W / 2 / KELVIN - 2;
  const y = from + (to - from) * p, half = (H - y) * KELVIN;
  return { x: W / 2, y, half };
}

/** Découpe qui montre l'intérieur du sillage. */
export function wakeIn(el, p, W = el.offsetWidth, H = el.offsetHeight) {
  if (p >= 1) { el.style.clipPath = ""; return; }
  const { x, y, half } = shape(p, W, H);
  el.style.clipPath = `polygon(${x}px ${y.toFixed(1)}px, ${(x + half).toFixed(1)}px ${H}px, ${(x - half).toFixed(1)}px ${H}px)`;
}

/** Découpe inverse : ce qui recouvre l'écran s'ouvre et laisse voir la page. */
export function wakeOut(el, p, W = innerWidth, H = el.offsetHeight) {
  const { x, y, half } = shape(p, W, H);
  el.style.clipPath = `polygon(${-half - W}px ${-H * 4}px, ${W * 2 + half}px ${-H * 4}px, ${W * 2 + half}px ${H}px, ${(x + half).toFixed(1)}px ${H}px, ${x}px ${y.toFixed(1)}px, ${(x - half).toFixed(1)}px ${H}px, ${-half - W}px ${H}px)`;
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
        if (Math.abs(r.top) > 2) { gsap.set(box, { y: r.top }); await gsap.to(box, { y: 0, duration: 0.4, ease: "expo.out" }); }
      } else {
        wakeIn(box, 0, innerWidth, box.offsetHeight);
        await run(0, 1, 0.5, "power2.in", (p) => wakeIn(box, p, innerWidth, box.offsetHeight));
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
      await run(0, 1, 0.95, "expo.inOut", (p) => wakeOut(box, p));
      box.remove();
    },
  };
}

/*
 * Transitions entre pages (Barba) : l'ouverture « Cinéma » (wake.js) partout ;
 * les volets (`bands`) servent au changement de langue et quand les animations sont réduites.
 */
import { wakeTransition } from "./wake.js?v=34";

const gsap = window.gsap;

/** Transition par défaut : la ligne se trace, l'écran se referme sur elle, puis s'ouvre de part et d'autre. */
export const bands = {
  parts: () => ({
    top: document.querySelector(".bands__half--top"),
    bot: document.querySelector(".bands__half--bot"),
  }),
  cover(fast) {
    const { top, bot } = this.parts();
    const d = fast ? 0.25 : 1;
    return gsap.timeline()
      .fromTo([top, bot], { scaleY: 0 }, { scaleY: 1, duration: 0.7 * d, ease: "expo.inOut" });
  },
  reveal(fast) {
    const { top, bot } = this.parts();
    const d = fast ? 0.25 : 1;
    return gsap.timeline()
      .to([top, bot], { scaleY: 0, duration: 1 * d, ease: "expo.inOut" }, 0.1 * d);
  },
};

export function transitions(app) {
  const { reduced } = app;
  const toTop = () => {
    if (app.lenis) app.lenis.scrollTo(0, { immediate: true, force: true });
    window.scrollTo(0, 0);
  };

  return [
    wakeTransition(app, toTop),
    {
      name: "bands",
      async once({ next }) {
        await app.first(next.container);
      },
      async leave({ current }) {
        app.lenis && app.lenis.stop();
        await bands.cover(reduced);
        app.unmount(current.container);
      },
      async enter({ next, trigger }) {
        toTop();
        app.mount(next.container, "bands");
        app.recall(next, trigger);
        const r = bands.reveal(reduced);
        gsap.delayedCall(reduced ? 0 : 0.35, () => app.view.intro && app.view.intro(false));
        await r;
      },
    },
  ];
}

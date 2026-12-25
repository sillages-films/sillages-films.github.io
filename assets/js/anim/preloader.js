/*
 * Préloader des pages autres que l'accueil : le nom monte de sa ligne de base, puis l'écran s'ouvre.
 * (L'accueil et le téléphone se lèvent simplement du noir, voir app.js.)
 */
const gsap = window.gsap;

export function runLoader({ reduced, onReveal }) {
  return new Promise((resolve) => {
    const L = document.querySelector(".loader");
    if (!L) { onReveal && onReveal(); resolve(); return; }
    const top = L.querySelector(".loader__half--top");
    const bot = L.querySelector(".loader__half--bot");
    const mark = L.querySelector(".loader__mark");
    const by = L.querySelector(".loader__by");
    const k = reduced ? 0.15 : 1;
    // le nom est caché sous sa ligne de base
    const CLOSED = "inset(100% 0% 0% 0%)";

    gsap.set(mark, { clipPath: CLOSED });
    gsap.set(by, { opacity: 0 });

    const tl = gsap.timeline({
      onComplete: () => {
        document.documentElement.classList.add("is-loaded");
        resolve();
      },
    });

    // 1. le nom monte de sa ligne de base, 2. le texte en fondu
    tl.to(mark, { clipPath: "inset(0% 0% 0% 0%)", duration: 1.1 * k, ease: "expo.out" }, 0.7 * k)
      .to(by, { opacity: 1, duration: 0.3 * k, ease: "power1.out" }, 1.1 * k)
      .to(by, { opacity: 0, duration: 0.3 * k, ease: "power1.in" }, "+=0.5")
      .addLabel("open");

    // le nom redescend avant l'ouverture
    tl.to(mark, { clipPath: CLOSED, duration: 0.6 * k, ease: "power3.in" }, "open-=0.1")
      .addLabel("open", ">-0.1");

    tl.add(() => onReveal && onReveal(), "open")
      .to(top, { scaleY: 0, duration: 1.3 * k, ease: "expo.inOut" }, "open")
      .to(bot, { scaleY: 0, duration: 1.3 * k, ease: "expo.inOut" }, "open");
  });
}

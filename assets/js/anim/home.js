/*
 * Accueil sur ordinateur : le métal brossé et le logo gravé (posés par app.js), comme au téléphone. On descend simplement
 * vers les trois univers en bandes, qui jouent leur film (bands.js). Puis showreel, contact.
 */
import { splitChars } from "./ui.js?v=34";
import { reveals } from "./reveal.js?v=34";
import { phonePortrait, playSlot } from "../media.js?v=34";
import { initHomePhone, letters } from "./phone.js?v=34";
import { wideBands, openFrom } from "./bands.js?v=34";

const gsap = window.gsap;
const ST = window.ScrollTrigger;

export function initHome(ctx) {
  if (phonePortrait.matches) return initHomePhone(ctx);
  const { container: root, reduced } = ctx;
  const offs = [];
  const splits = [];

  const g = gsap.context(() => {
    /* ─── UNIVERS : trois bandes, un seul film ─── */
    const worlds = root.querySelector(".worlds");
    const list = worlds.querySelector(".worlds__list");
    const words = [...list.querySelectorAll(".world__word")];
    const names = words.map((w) => letters(w));
    offs.push(() => words.forEach((w, i) => { w.textContent = names[i]; }));
    const bands = wideBands(list, [...list.querySelectorAll(".world")]);
    offs.push(() => bands.destroy());

    // au clavier, atteindre une bande y amène la page
    const jumpTo = (y, o) => (ctx.lenis ? ctx.lenis.scrollTo(y, o) : window.scrollTo(0, y));
    const reach = (e) => { if (e.target.matches(":focus-visible")) jumpTo(worlds.offsetTop, { immediate: true, force: true }); };
    worlds.addEventListener("focusin", reach);
    offs.push(() => worlds.removeEventListener("focusin", reach));

    /* ─── Un seul film à la fois : les bandes, puis le showreel ─── */
    const reelBox = root.querySelector(".reel"), reelSlot = reelBox.querySelector(".media")._slot;
    let turn = "";
    const direct = () => {
      if (document.documentElement.classList.contains("has-films-menu")) { turn = ""; return; } // le menu joue le sien
      const H = innerHeight, w = worlds.getBoundingClientRect(), r = reelBox.getBoundingClientRect();
      list.classList.toggle("is-on", w.top < H * 0.55);
      if (w.bottom < H * 0.95) reelSlot.load(); // dès que l'on quitte les bandes, pas avant
      const now = w.top > H * 0.92 ? "none" : w.bottom > H * 0.45 ? "bands" : r.bottom > 0 ? "reel" : "none";
      if (now === turn) return;
      turn = now;
      bands.play(now === "bands");
      if (!reduced) playSlot(reelSlot, now === "reel");
    };
    direct();
    gsap.ticker.add(direct);
    // le film des bandes se prépare une fois l'accueil posé : il joue déjà quand on arrive dessus
    const early = setTimeout(() => bands.load(), 1500);
    offs.push(() => { gsap.ticker.remove(direct); clearTimeout(early); });

    /* ─── L'écran finit de se poser sur les bandes quand le geste s'arrête en chemin (comme au téléphone) ─── */
    if (ctx.lenis) {
      let rest = 0, from = scrollY, way = 1;
      const settle = () => {
        clearTimeout(rest);
        if (Math.abs(scrollY - from) > 2) { way = scrollY > from ? 1 : -1; from = scrollY; }
        rest = setTimeout(() => {
          const p = scrollY / worlds.offsetTop;
          if (ctx.lenis.isStopped || p < 0.02 || p > 0.98 || (way > 0 ? p < 0.15 : p > 0.85)) return;
          ctx.lenis.scrollTo(way > 0 ? worlds.offsetTop : 0, { duration: 0.9, easing: (t) => 1 - Math.pow(1 - t, 4) });
        }, 180);
      };
      window.addEventListener("scroll", settle, { passive: true });
      offs.push(() => { clearTimeout(rest); window.removeEventListener("scroll", settle); });
    }

    /* ─── SHOWREEL ─── */
    const reel = root.querySelector(".reel");
    const frame = reel.querySelector(".reel__frame");
    const rmedia = frame.querySelector(".media");
    const [w1, w2] = reel.querySelectorAll(".reel__title span");
    const rt = gsap.timeline({ defaults: { ease: "none" } });
    rt.fromTo(frame, { clipPath: "inset(31% 29% 31% 29%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 1 }, 0)
      .fromTo(rmedia, { scale: 1.45 }, { scale: 1, duration: 1 }, 0)
      // les deux mots s'écartent sans sortir de l'écran (moins sur téléphone)
      .fromTo(w1, { xPercent: 0 }, { xPercent: innerWidth < 600 ? -28 : -70, duration: 1 }, 0)
      .fromTo(w2, { xPercent: 0 }, { xPercent: innerWidth < 600 ? 28 : 70, duration: 1 }, 0)
      .fromTo(reel.querySelector(".reel__hint"), { opacity: 0 }, { opacity: 1, duration: 0.2 }, 0.75);
    ST.create({ trigger: reel, start: "top top", end: "+=140%", pin: true, scrub: 1, animation: rt });
    const openReel = () => ctx.lightbox.open([rmedia._slot], 0, rmedia);
    reel.addEventListener("click", openReel);
    offs.push(() => reel.removeEventListener("click", openReel));

    /* ─── CONTACT / PIED ─── */
    const big = root.querySelector(".footer__big");
    if (big) {
      const s = splitChars(big);
      splits.push(s);
      gsap.from(s.chars, { yPercent: 100, duration: 1.6, ease: "expo.out", stagger: 0.06, scrollTrigger: { trigger: big, start: "top 95%" } });
    }

    reveals(root, splits);
  }, root);

  const intro = () => gsap.timeline(); // la page se lève du noir (app.js)

  function destroy() {
    offs.forEach((f) => f());
    splits.forEach((s) => s.revert());
    g.revert();
  }

  return { intro, destroy };
}

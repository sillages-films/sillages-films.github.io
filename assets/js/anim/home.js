/*
 * Accueil sur ordinateur : triptyque et nom ; au scroll, la caméra passe par l'ouverture du A du nom
 * et l'on arrive sur les trois univers en bandes, qui jouent leur film (bands.js). Puis showreel, contact.
 */
import { splitChars } from "./ui.js?v=33";
import { reveals } from "./reveal.js?v=33";
import { createName } from "./name.js?v=33";
import { phonePortrait, playSlot } from "../media.js?v=33";
import { initHomePhone, letters } from "./phone.js?v=33";
import { wideBands, openFrom } from "./bands.js?v=33";

const gsap = window.gsap;
const ST = window.ScrollTrigger;

export function initHome(ctx) {
  if (phonePortrait.matches) return initHomePhone(ctx);
  const { container: root, reduced, canHover } = ctx;
  const offs = [];
  const splits = [];
  let name = null;

  const g = gsap.context(() => {
    /* ─── HERO ─── les trois films, le nom chromé ; au scroll, la traversée du A (voir plus bas) */
    const hero = root.querySelector(".hero");
    const tri = hero.querySelector(".hero__tri");
    const tagline = hero.querySelector(".hero__tagline");
    const labels = hero.querySelectorAll(".hero__label");

    // le nom chromé (voir name.js) ; le chrome se choisit dans config.js ou avec ?chrome=ardoise|neutre|froid|fort|miroir|doux|tube|aplat
    const key = new URLSearchParams(location.search).get("chrome") || window.SITE.nameChrome || "ardoise";
    name = createName(hero, hero.querySelector(".hero__mark"), key);
    // reduced, ou après un changement de langue (la page est remontée sans rejouer l'entrée) : le nom est déjà ouvert
    if (reduced || ctx.via === "lang") { name.open.h = name.full; name.light.x = 1; }
    name.draw();
    const redraw = () => name.draw();
    window.addEventListener("resize", redraw);
    ST.addEventListener("refresh", redraw);
    offs.push(() => { window.removeEventListener("resize", redraw); ST.removeEventListener("refresh", redraw); name.svg.remove(); });

    if (reduced) {
      const ht = gsap.timeline({ defaults: { ease: "none" } });
      ht.fromTo([name.svg, tagline, ...labels], { opacity: 1 }, { opacity: 0, duration: 0.3, immediateRender: false }, 0)
        .fromTo(tri, { yPercent: 0 }, { yPercent: 22, duration: 1 }, 0);
      ST.create({ trigger: hero, start: "top top", end: "bottom top", scrub: true, animation: ht });
    } else {
      /* Passage vers la liste : la liste attend, immobile, juste derrière le hero ; la caméra avance vers le A,
       * de plus en plus vite, et passe par son ouverture. Les films s'effacent derrière la porte : on est dans la liste,
       * déjà en place. La traversée est finie avant que la liste ne se mette à défiler : en remontant, le nom
       * ne revient que lorsqu'on revient vraiment à l'accueil. */
      const under = root.querySelector(".worlds");
      const tuck = () => { under.style.marginTop = `${-hero.offsetHeight}px`; }; // la liste glisse sous le hero
      tuck();
      ST.addEventListener("refreshInit", tuck);
      offs.push(() => { ST.removeEventListener("refreshInit", tuck); under.style.marginTop = ""; });
      const GATE = "+=90%";
      const gate = ST.create({ trigger: hero, start: "top top", end: GATE, pin: under, pinSpacing: true });
      // au clavier, atteindre une bande y amène la page, porte du A passée
      const reach = (e) => { if (e.target.matches(":focus-visible")) ctx.lenis.scrollTo(gate.end, { immediate: true, force: true }); };
      under.addEventListener("focusin", reach);
      offs.push(() => under.removeEventListener("focusin", reach));
      const pz = gsap.timeline({ defaults: { ease: "none" } });
      pz.to([tagline, ...labels], { opacity: 0, duration: 0.12 }, 0)
        .to(name.cam, { c: 1, duration: 1, ease: "power2.inOut", onUpdate: name.draw }, 0)
        .to(name.cam, { z: 1, duration: 1, ease: "power3.in", onUpdate: name.draw }, 0)
        .to([tri, hero.querySelector(".hero__shade")], { opacity: 0, duration: 0.35, ease: "power1.inOut" }, 0.55);
      // une fois la porte passée, le hero (transparent) ne doit plus couvrir la liste ni capter le curseur
      const through = (p) => {
        hero.style.pointerEvents = p > 0.5 ? "none" : "";
        hero.style.visibility = p > 0.985 ? "hidden" : "";
      };
      ST.create({
        trigger: hero, start: "top top", end: GATE, pin: true, pinSpacing: false, scrub: true, animation: pz,
        onUpdate: (self) => through(self.progress),
        onLeave: () => through(1),
        onEnterBack: (self) => through(self.progress),
      });
      offs.push(() => through(0));
    }

    // légère inclinaison au curseur, comme avant
    if (canHover && !reduced) {
      const rx = gsap.quickTo(tri, "rotationX", { duration: 1.6, ease: "power3.out" });
      const ry = gsap.quickTo(tri, "rotationY", { duration: 1.6, ease: "power3.out" });
      const onMove = (e) => {
        ry((e.clientX / innerWidth - 0.5) * 4);
        rx((e.clientY / innerHeight - 0.5) * -2.6);
      };
      window.addEventListener("pointermove", onMove, { passive: true });
      offs.push(() => window.removeEventListener("pointermove", onMove));
    }
    // chaque film de l'accueil ouvre son univers, comme les bandes
    tri.querySelectorAll(".hero__panel").forEach((panel, i) => {
      const go = () => { openFrom(null); ctx.go(window.SITE.categories[i].url); };
      panel.addEventListener("click", go);
      offs.push(() => panel.removeEventListener("click", go));
    });

    /* ─── UNIVERS : trois bandes, un seul film ─── */
    const worlds = root.querySelector(".worlds");
    const list = worlds.querySelector(".worlds__list");
    const words = [...list.querySelectorAll(".world__word")];
    const names = words.map((w) => letters(w));
    offs.push(() => words.forEach((w, i) => { w.textContent = names[i]; }));
    const bands = wideBands(list, [...list.querySelectorAll(".world")]);
    offs.push(() => bands.destroy());

    /* ─── Un seul film à la fois : le triptyque, puis les bandes, puis le showreel ─── */
    const reelBox = root.querySelector(".reel"), reelSlot = reelBox.querySelector(".media")._slot;
    let turn = "";
    const direct = () => {
      if (document.documentElement.classList.contains("has-films-menu")) { turn = ""; return; } // le menu joue le sien
      const H = innerHeight, w = worlds.getBoundingClientRect(), r = reelBox.getBoundingClientRect();
      const inside = reduced ? w.top < H * 0.5 : scrollY > H * 0.5; // la porte du A est presque passée
      if (scrollY > H * 0.05) bands.load();
      if (inside && w.bottom < H * 0.95) reelSlot.load(); // dès que l'on quitte les bandes, pas avant
      const now = !inside ? "tri" : w.bottom > H * 0.45 ? "bands" : r.bottom > 0 ? "reel" : "none";
      if (now === turn) return;
      turn = now;
      list.classList.toggle("is-on", now !== "tri");
      tri._trio && tri._trio.hold(now !== "tri");
      bands.play(now === "bands");
      if (!reduced) playSlot(reelSlot, now === "reel");
    };
    direct();
    gsap.ticker.add(direct);
    offs.push(() => gsap.ticker.remove(direct));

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

  /** Entrée du hero : le nom chromé s'ouvre du centre et la lumière le traverse ; la phrase et les légendes se posent. */
  function intro(first) {
    const hero = root.querySelector(".hero");
    const tri = hero.querySelector(".hero__tri");
    const tl = gsap.timeline();
    if (!reduced && name) {
      tl.fromTo(name.open, { h: 0 }, { h: name.full, duration: 1.6, ease: "expo.inOut", onUpdate: name.draw }, first ? 0.3 : 0.4)
        .fromTo(name.light, { x: -1 }, { x: 1, duration: 1.8, ease: "power2.inOut", onUpdate: name.draw }, first ? 1.2 : 1.3);
      // en arrivant d'une autre page, les films se posent comme avant ; à l'ouverture, intro.js les amène
      if (!first) {
        tl.fromTo(tri, { scale: 0.84, gap: "24px" }, { scale: 1, gap: "2px", duration: 2.6, ease: "expo.out" }, 0)
          .fromTo(hero.querySelectorAll(".hero__panel .media"), { scale: 1.2 }, { scale: 1, duration: 2.6, ease: "expo.out", immediateRender: false }, 0);
      }
    }
    tl.fromTo(hero.querySelector(".hero__tagline"), { opacity: 0, y: 12 }, { opacity: 0.85, y: 0, duration: 1.2, ease: "expo.out" }, 0.9)
      .fromTo(hero.querySelectorAll(".hero__label"), { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 1.2, ease: "expo.out", stagger: 0.12 }, 0.8);
    return tl;
  }

  function destroy() {
    offs.forEach((f) => f());
    splits.forEach((s) => s.revert());
    g.revert();
  }

  return { intro, destroy };
}

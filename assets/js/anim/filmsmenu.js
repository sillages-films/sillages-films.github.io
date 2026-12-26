/*
 * Menu « Films » de l'en-tête : les trois univers en bandes sur tout l'écran, qui jouent leur film.
 * Téléphone : le film de l'accueil, découpé par bandFilms. Ordinateur : bands.js, la bande visée par la souris s'ouvre.
 * Se ferme en touchant « Films » de nouveau, avec Échap ou en choisissant un univers.
 */
import { phonePortrait, versioned } from "../media.js?v=34";
import { t } from "../i18n.js?v=34";
import { pushOverlay, popOverlay } from "./overlay.js?v=34";
import { bandFilms } from "./phone.js?v=34";
import { wideBands } from "./bands.js?v=34";

const gsap = window.gsap;

const WORLDS = [
  { id: "yacht", url: "yacht.html" },
  { id: "auto", url: "auto.html" },
  { id: "aviation", url: "aviation.html" },
];

export function filmsMenu({ header, lenis, reduced }) {
  const toggle = header.querySelector('.header__nav a[data-i18n="nav.work"]');
  if (!toggle) return null;

  const phone = phonePortrait.matches;
  const menu = document.createElement("div");
  menu.className = "films-menu";
  menu.id = "films-menu";
  menu.hidden = true;
  menu.innerHTML = `
    <div class="films-menu__veil"></div>
    <ul class="films-menu__stage">${WORLDS.map((w) => `
      <li class="films-menu__slot">
        <a class="films-menu__item" href="${w.url}">${phone ? `
          <span class="films-menu__thumb"><canvas></canvas></span>
          <span class="films-menu__name" data-i18n="cat.${w.id}"></span>` : `
          <span class="band__foot"><span class="world__word" data-i18n="cat.${w.id}"></span><span class="world__desc" data-i18n="list.${w.id}"></span></span>`}
        </a>
      </li>`).join("")}
    </ul>`;
  header.before(menu);

  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-controls", menu.id);
  toggle.setAttribute("data-no-barba", "");

  const veil = menu.querySelector(".films-menu__veil");
  const items = [...menu.querySelectorAll(".films-menu__item")];
  const thumbs = menu.querySelectorAll(".films-menu__thumb > *");
  let open = false, tl = null;
  // l'image fixe du film est prête d'avance, le film ne se charge qu'à l'ouverture du menu
  new Image().src = versioned((phone ? SITE.media.phone : SITE.media).bands.poster);
  let film = null, waiting = [];
  const fit = () => film && film.fit();
  const playFilm = () => {
    if (!film) {
      waiting = [...document.querySelectorAll("video")].filter((v) => !v.paused);
      waiting.forEach((v) => v.pause());
      film = phone ? bandFilms(menu, [...thumbs], true) : wideBands(menu.querySelector(".films-menu__stage"), items, { inMenu: true });
      window.addEventListener("resize", fit);
    }
    film.fit();
    film.play(true);
  };
  /** `resume` : la page est toujours là dessous, ses films reprennent. */
  const stopFilm = (resume) => {
    if (!film) return;
    film.destroy(); film = null;
    window.removeEventListener("resize", fit);
    if (resume) waiting.forEach((v) => v.isConnected && v.play().catch(() => {}));
    waiting = [];
  };
  // téléphone : pendant que le menu est ouvert, « Films » devient « Fermer »
  const label = (key) => {
    if (!phone) return;
    toggle.dataset.i18n = key;
    toggle.setAttribute("aria-label", t(key));
    toggle.querySelectorAll("span").forEach((s) => { s.textContent = t(key); });
  };

  const markCurrent = () => {
    const here = location.pathname.split("/").pop() || "index.html";
    items.forEach((a) => {
      const cur = a.getAttribute("href") === here;
      a.classList.toggle("is-current", cur);
      if (cur) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
  };

  function show(byKeyboard) {
    if (open) return;
    open = true;
    markCurrent();
    menu.hidden = false;
    document.documentElement.classList.add("has-films-menu");
    toggle.setAttribute("aria-expanded", "true");
    playFilm();
    lenis && lenis.stop();
    tl && tl.kill();
    tl = gsap.timeline();
    tl.fromTo(veil, { opacity: 0 }, { opacity: 1, duration: 0.6, ease: "power2.out" }, 0);
    if (reduced) {
      tl.fromTo(items, { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0.1);
      if (!phone) tl.add(film.reveal(true), 0);
    } else if (phone) {
      // trois bandes horizontales qui s'ouvrent l'une après l'autre
      tl.fromTo(items, { clipPath: "inset(50% 0% 50% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.75, ease: "expo.out", stagger: 0.06 }, 0)
        .fromTo(thumbs, { scale: 1.14 }, { scale: 1, duration: 1.1, ease: "expo.out", stagger: 0.06 }, 0);
    } else {
      tl.add(film.reveal(true), 0);
    }
    // au clavier, on entre dans le menu ; à la souris ou au doigt, rien n'est présélectionné
    if (byKeyboard) items[0].focus({ preventScroll: true });
    document.addEventListener("keydown", onKey);
    pushOverlay(() => hide());
    label("menu.close");
  }

  /** Referme le menu ; résolu dès que l'on peut naviguer. */
  function hide({ focus = false, stay = false } = {}) {
    if (!open) return Promise.resolve();
    open = false;
    const ready = popOverlay();
    // vers une autre page : le menu reste à l'écran, la page s'ouvre par-dessus, puis clear() le retire
    if (stay) { document.removeEventListener("keydown", onKey); return ready; }
    label("nav.work");
    document.documentElement.classList.remove("has-films-menu");
    toggle.setAttribute("aria-expanded", "false");
    document.removeEventListener("keydown", onKey);
    lenis && lenis.start();
    tl && tl.kill();
    tl = gsap.timeline({ onComplete: () => { menu.hidden = true; stopFilm(true); gsap.set([...items, veil], { clearProps: "opacity,visibility,clipPath" }); } });
    if (reduced) tl.to(items, { opacity: 0, duration: 0.2 }, 0);
    else if (phone) tl.to(items, { clipPath: "inset(50% 0% 50% 0%)", duration: 0.35, ease: "power3.in" }, 0);
    else tl.add(film.reveal(false), 0);
    tl.to(veil, { opacity: 0, duration: 0.45, ease: "power2.inOut" }, 0.12);
    if (focus) toggle.focus({ preventScroll: true });
    return ready;
  }

  /** Retire le menu d'un coup, sous la page qui s'ouvre. */
  function clear() {
    if (menu.hidden) return;
    open = false;
    tl && tl.kill();
    menu.hidden = true;
    stopFilm(false);
    gsap.set([...items, ...thumbs, veil], { clearProps: "all" });
    document.documentElement.classList.remove("has-films-menu");
    toggle.setAttribute("aria-expanded", "false");
    label("nav.work");
  }

  function onKey(e) {
    if (e.key === "Escape") { e.preventDefault(); hide({ focus: true }); return; }
    if (["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft"].includes(e.key)) {
      e.preventDefault();
      const fwd = e.key === "ArrowDown" || e.key === "ArrowRight";
      const i = items.indexOf(document.activeElement);
      items[fwd ? (i + 1) % items.length : (i - 1 + items.length) % items.length].focus({ preventScroll: true });
    }
  }

  toggle.addEventListener("click", (e) => {
    e.preventDefault();
    if (open) hide(); else show(e.detail === 0);
  });
  menu.addEventListener("click", (e) => { if (!e.target.closest(".films-menu__item")) hide(); });
  // un lien du menu ou de l'en-tête, menu ouvert : le menu se referme d'abord, puis le lien agit
  window.addEventListener("click", (e) => {
    if (!open || e.metaKey || e.ctrlKey) return;
    const a = e.target.closest && e.target.closest(".films-menu__item, .header a[href]");
    if (!a || a === toggle) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const here = a.classList.contains("is-current"); // déjà sur cette page : on referme simplement
    const away = new URL(a.href).pathname.replace(/index\.html$/, "") !== location.pathname.replace(/index\.html$/, "");
    hide({ stay: !reduced && away }).then(() => { if (!here) a.click(); });
  }, true);

  return { hide, clear };
}

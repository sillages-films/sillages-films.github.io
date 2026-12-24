/*
 * Menu « Films » de l'en-tête. Toucher « Films » ouvre un voile sombre où les trois univers
 * s'étagent en profondeur, comme des tirages posés l'un derrière l'autre : le plus proche en bas
 * à gauche, les suivants qui s'éloignent vers le haut et la droite. Au survol, l'univers visé
 * s'avance et les autres s'effacent. Toucher un univers ouvre sa page.
 * Téléphone : trois bandes plein écran, qui jouent le même film que les trois univers de l'accueil.
 * Se ferme en touchant « Films » de nouveau, en touchant le voile, avec Échap ou en choisissant un univers.
 */
import { phonePortrait, versioned } from "../media.js?v=33";
import { t } from "../i18n.js?v=33";
import { pushOverlay, popOverlay } from "./overlay.js?v=33";
import { bandFilms } from "./phone.js?v=33";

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
  const poster = (id) => {
    const h = SITE.media[id] && SITE.media[id].hero;
    const src = h && typeof h === "object" ? h.poster : "";
    return src ? `${src}${SITE.version ? `?v=${SITE.version}` : ""}` : "";
  };

  const menu = document.createElement("div");
  menu.className = "films-menu";
  menu.id = "films-menu";
  menu.hidden = true;
  menu.innerHTML = `
    <div class="films-menu__veil"></div>
    <ul class="films-menu__stage">${WORLDS.map((w) => `
      <li class="films-menu__slot">
        <a class="films-menu__item" href="${w.url}">
          <span class="films-menu__thumb">${phone ? "<canvas></canvas>" : `<img src="${poster(w.id)}" alt="" decoding="async">`}</span>
          <span class="films-menu__name" data-i18n="cat.${w.id}"></span>
          <span class="films-menu__desc" data-i18n="list.${w.id}"></span>
        </a>
      </li>`).join("")}
    </ul>
    <p class="films-menu__hint" data-i18n="menu.hint"></p>`;
  header.before(menu);

  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-controls", menu.id);
  toggle.setAttribute("data-no-barba", "");

  const veil = menu.querySelector(".films-menu__veil");
  const items = [...menu.querySelectorAll(".films-menu__item")];
  const thumbs = menu.querySelectorAll(".films-menu__thumb > *");
  const hint = menu.querySelector(".films-menu__hint");
  let open = false, tl = null;
  // téléphone : l'image fixe du film est prête d'avance, le film ne se charge qu'à l'ouverture du menu
  if (phone) new Image().src = versioned(SITE.media.phone.bands.poster);
  let film = null, waiting = [];
  const fit = () => film && film.fit();
  const playFilm = () => {
    if (!phone) return;
    if (!film) {
      waiting = [...document.querySelectorAll("video")].filter((v) => !v.paused);
      waiting.forEach((v) => v.pause());
      film = bandFilms(menu, [...thumbs], true);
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
      tl.fromTo([...items, hint], { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0.1);
    } else if (phone) {
      // trois bandes horizontales qui s'ouvrent l'une après l'autre
      tl.fromTo(items, { clipPath: "inset(50% 0% 50% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.75, ease: "expo.out", stagger: 0.06 }, 0)
        .fromTo(thumbs, { scale: 1.14 }, { scale: 1, duration: 1.1, ease: "expo.out", stagger: 0.06 }, 0);
    } else {
      // les tirages arrivent du fond, le plus proche d'abord
      tl.fromTo(items, { opacity: 0, z: -620, x: 140, y: -40 },
        { opacity: 1, z: 0, x: 0, y: 0, duration: 1.2, ease: "expo.out", stagger: 0.09, clearProps: "transform" }, 0.05)
        .fromTo(thumbs, { scale: 1.3 }, { scale: 1, duration: 1.5, ease: "expo.out", stagger: 0.09 }, 0.05)
        .fromTo(hint, { opacity: 0 }, { opacity: 1, duration: 0.8, ease: "power2.out" }, 0.5);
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
    // téléphone, vers une autre page : le menu reste à l'écran, la page s'ouvre par-dessus, puis clear() le retire
    if (stay) { document.removeEventListener("keydown", onKey); return ready; }
    label("nav.work");
    document.documentElement.classList.remove("has-films-menu");
    toggle.setAttribute("aria-expanded", "false");
    document.removeEventListener("keydown", onKey);
    lenis && lenis.start();
    tl && tl.kill();
    tl = gsap.timeline({ onComplete: () => { menu.hidden = true; stopFilm(true); gsap.set([...items, hint, veil], { clearProps: "all" }); } });
    if (reduced) tl.to([...items, hint], { opacity: 0, duration: 0.2 }, 0);
    else if (phone) tl.to(items, { clipPath: "inset(50% 0% 50% 0%)", duration: 0.35, ease: "power3.in" }, 0);
    else tl.to(items, { opacity: 0, z: -320, x: 60, duration: 0.4, ease: "power3.in", stagger: { each: 0.04, from: "end" } }, 0)
      .to(hint, { opacity: 0, duration: 0.2 }, 0);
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
    gsap.set([...items, ...thumbs, hint, veil], { clearProps: "all" });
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
  // toucher le voile, ou à côté des tirages, referme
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
    hide({ stay: phone && !reduced && away }).then(() => { if (!here) a.click(); });
  }, true);

  return { hide, clear };
}

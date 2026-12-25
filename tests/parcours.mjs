/*
 * Les 8 parcours essentiels (téléphone), ceux de l'ordinateur, plus les contrôles communs. Rien à installer (Node 22+ et Chrome).
 *   node tests/parcours.mjs                 tout
 *   node tests/parcours.mjs --seul 2,9      certains parcours, par leur numéro
 *   node tests/parcours.mjs --dossier ../v3 un autre dossier du site
 */
import path from "node:path";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { start, sleep, MILIEU } from "./chrome.mjs";

const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const ROOT = path.resolve(arg("--dossier") || path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
const ONLY = arg("--seul");
const TEL = { phone: true }, PC = {};
const PAGES = ["index.html", "yacht.html", "auto.html", "aviation.html"];
const ok = (c, msg) => { if (!c) throw Error(msg); };
const { page, stop } = await start(ROOT);

const PATH = `location.pathname`;
const LB = `document.querySelector(".lightbox").classList.contains("is-open")`;
const MENU = `!document.querySelector(".films-menu").hidden`;
const FILMS = `[aria-controls="films-menu"]`;
const top = (sel, dy = 0) => `(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].pop(); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - ${dy}); })()`;
/** Défile comme un visiteur, jusqu'à ce que l'élément soit à l'écran et que rien ne le recouvre. */
async function montre(p, sel) {
  for (let i = 0; i < 40; i++) {
    if (await p.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}), [x, y] = ${MILIEU}(e), t = document.elementFromPoint(x, y); return y > 60 && y < innerHeight - 60 && !!t && e.contains(t); })()`)) { await sleep(1000); return; }
    await p.ev("window.scrollBy(0, innerHeight * 0.25)"); await sleep(150);
  }
  throw Error(`on n'atteint jamais ${sel} en défilant`);
}
/** Ouvre un film : toucher une carte du carrousel, n'importe laquelle. */
async function film(p, side = false) {
  await p.ev(top(".films__ring", 260));
  ok(await p.until(`document.querySelector(".films__ring").dataset.ready !== undefined`), "le carrousel n'apparaît pas");
  await sleep(2200);
  const c = await p.ev(`(() => { const r = document.querySelector(".films__ring").getBoundingClientRect(); return [r.left + r.width * ${side ? 0.16 : 0.5}, r.top + r.height / 2]; })()`);
  await p.at(...c);
  ok(await p.until(LB, 2500), side ? "un appui sur une carte de côté n'ouvre pas le film" : "un appui sur une carte n'ouvre pas le film");
  await sleep(1400);
}
const SMALL = (root = "document") => `[...${root}.querySelectorAll("a[href], button")].filter((e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width && r.height && c.visibility !== "hidden" && (r.width < 43.5 || r.height < 43.5); }).map((e) => (e.getAttribute("aria-label") || e.textContent.trim()).slice(0, 22) + " " + Math.round(e.getBoundingClientRect().width) + "x" + Math.round(e.getBoundingClientRect().height))`;

const T = {
  "1 univers": async () => {
    for (const o of [TEL, PC]) await page("index.html", o, async (p) => {
      await montre(p, `.world[href="yacht.html"]`);
      await p.tap(`.world[href="yacht.html"]`);
      ok(await p.until(`${PATH} === "/yacht.html"`), "Yacht ne s'ouvre pas");
      await sleep(2200);
      ok(await p.ev(`(() => { const h = [...document.querySelectorAll("h1")].pop(), r = h.getBoundingClientRect(); return r.width > 80 && r.top >= 0 && r.bottom <= innerHeight; })()`), "le titre Yacht n'est pas à l'écran");
      ok(/YACHT/.test(await p.ev("document.title")), "mauvais titre d'onglet");
      ok(!p.errors.length, p.errors.join(" | "));
    });
  },
  "2 menu films": async () => {
    await page("index.html", TEL, async (p) => {
      await p.tap(FILMS); ok(await p.until(MENU, 1500), "le menu ne s'ouvre pas"); await sleep(1400);
      const vus = `(() => { const v = document.querySelector(".films-menu video"); return !!v && !v.paused && v.currentTime > 0.2 && [...document.querySelectorAll("video")].every((x) => x === v || x.paused); })()`;
      ok(await p.until(vus, 4000), "menu ouvert : le film des trois univers ne joue pas, ou pas seul");
      await p.tap(`.films-menu__item[href="auto.html"]`);
      ok(await p.until(`${PATH} === "/auto.html" && !(${MENU})`), "choisir un univers ne l'ouvre pas");
    });
    await page("index.html", TEL, async (p) => {
      await p.tap(FILMS); await sleep(1500);
      await p.tap(`.header__nav a[href="#contact"]`); await sleep(2600);
      ok(!(await p.ev(MENU)), "menu ouvert, Contact : le menu reste");
      ok(await p.ev(`(() => { const r = document.querySelector("#contact").getBoundingClientRect(); return r.top < innerHeight * 0.6 && r.bottom > 0; })()`), "menu ouvert, Contact : la page ne bouge pas");
    });
    await page("yacht.html", TEL, async (p) => {
      await p.tap(FILMS); await sleep(1500);
      await p.tap(`.header a[href="index.html"]`);
      ok(await p.until(`${PATH} === "/index.html"`), "Accueil ne s'ouvre pas"); await sleep(1500);
      ok(!(await p.ev(MENU)), "menu ouvert, Accueil : le menu couvre la page");
    });
  },
  "3 carrousel et film": async () => page("yacht.html", TEL, async (p) => {
    await film(p, true);
    const src = `document.querySelector(".lightbox video").currentSrc`;
    const a = await p.ev(src);
    await p.tap(`[data-lb="next"]`); await sleep(1500);
    ok((await p.ev(src)) !== a, "Suivant ne change pas de film");
    const r = await p.ev(`(() => { const r = document.querySelector(".lightbox video").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    ok(await p.until(`!document.querySelector(".lightbox video").paused`, 5000), "le film ne joue pas");
    await p.at(...r); await sleep(300);
    if (!(await p.ev(`document.querySelector(".lightbox video").paused`))) { await p.at(...r); await sleep(300); }
    ok(await p.ev(`document.querySelector(".lightbox video").paused`), "toucher le film ne le met pas en pause");
    await p.tap(`[data-lb="close"]`);
    ok(await p.until(`!(${LB})`, 3000), "Fermer ne ferme pas"); await sleep(600);
    const y = await p.ev("scrollY");
    await p.swipe([195, 420], [195, 200]); await sleep(900);
    ok((await p.ev("scrollY")) > y + 60, "la page ne défile plus au doigt sur le carrousel");
    ok(!p.errors.length, p.errors.join(" | "));
  }),
  "4 rotation et retour": async () => {
    await page("index.html", TEL, async (p) => {
      await montre(p, `.world[href="yacht.html"]`);
      const y = await p.ev("scrollY");
      await p.tap(`.world[href="yacht.html"]`); ok(await p.until(`${PATH} === "/yacht.html"`), "Yacht ne s'ouvre pas"); await sleep(2500);
      await film(p); const yf = await p.ev("scrollY");
      await p.ev("window.__temoin = 1");
      await p.size(844, 390); await sleep(1800);
      ok(await p.ev(`!!window.__temoin && ${LB}`), "tourner le téléphone ferme le film");
      ok(await p.ev(`(() => { const r = document.querySelector(".lightbox video").getBoundingClientRect(); return r.top >= -1 && r.bottom <= innerHeight + 1 && r.width > 100; })()`), "film coupé à l'horizontale");
      await p.size(390, 844); await sleep(1000);
      await p.ev("history.back()"); await sleep(1800);
      ok((await p.ev(PATH)) === "/yacht.html" && !(await p.ev(LB)), "retour, film ouvert : le film ne se ferme pas simplement");
      ok(Math.abs((await p.ev("scrollY")) - yf) < 60, "position perdue en fermant le film");
      await p.ev("history.back()"); ok(await p.until(`${PATH} === "/index.html"`), "retour à l'accueil impossible"); await sleep(2200);
      ok(Math.abs((await p.ev("scrollY")) - y) < 120, `position perdue au retour (${y} puis ${await p.ev("Math.round(scrollY)")})`);
    });
  },
  "5 bas de page": async () => page("yacht.html", TEL, async (p) => {
    for (let i = 0; i < 90; i++) { await p.ev("window.scrollBy(0, 380)"); await sleep(70); if (await p.ev("scrollY + innerHeight >= document.documentElement.scrollHeight - 4")) break; }
    await sleep(1500);
    ok((await p.ev(PATH)) === "/yacht.html", "la page change toute seule avant le pied de page");
    await p.tap(`.footer a[href="privacy.html"]`); ok(await p.until(`${PATH} === "/privacy.html"`), "Confidentialité ne s'ouvre pas"); await sleep(1800);
    await p.ev("history.back()"); ok(await p.until(`${PATH} === "/yacht.html"`), "retour impossible"); await sleep(2500);
    await p.ev(`(() => { const e = document.querySelector("[data-next]").closest("section"); window.scrollTo(0, e.getBoundingClientRect().bottom + scrollY - innerHeight - 4); })()`); await sleep(1500);
    ok((await p.ev(PATH)) === "/yacht.html", "l'univers suivant s'ouvre sans qu'on le demande");
    await p.tap("[data-next]"); ok(await p.until(`${PATH} === "/auto.html"`), "l'univers suivant ne s'ouvre pas au toucher");
  }),
  "6 whatsapp": async () => {
    for (const u of PAGES) for (const l of ["en", "fr"]) await page(`${u}?lang=${l}`, TEL, async (p) => {
      const r = await p.ev(`[...document.querySelectorAll("[data-wa]")].map((a) => { const u = new URL(a.href); return u.host === "wa.me" && /^\\/\\d{8,15}$/.test(u.pathname) && (u.searchParams.get("text") || "").length > 20 && a.target === "_blank" && a.rel.includes("noopener") && u.searchParams.get("text"); })`);
      ok(r.length && r.every(Boolean), `${u} ${l} : lien WhatsApp incorrect`);
      ok(l === "fr" ? /^Bonjour/.test(r[0]) : /^Hello/.test(r[0]), `${u} ${l} : message dans la mauvaise langue`);
    });
  },
  "7 langue": async () => page("index.html", TEL, async (p) => {
    await p.tap(`[data-lang="fr"]`); ok(await p.until(`document.documentElement.lang === "fr"`), "le bouton FR ne répond pas"); await sleep(2200);
    const vides = `[...document.querySelectorAll("[data-i18n]")].filter((e) => !e.textContent.trim()).map((e) => e.dataset.i18n)`;
    ok(!(await p.ev(vides)).length, `textes vides : ${await p.ev(vides)}`);
    await p.tap(FILMS); await sleep(1400); await p.tap(`.films-menu__item[href="aviation.html"]`);
    ok(await p.until(`${PATH} === "/aviation.html"`), "Aviation ne s'ouvre pas"); await sleep(2000);
    ok((await p.ev("document.documentElement.lang")) === "fr" && !(await p.ev(vides)).length, "langue perdue en changeant de page");
    await p.s("Page.reload"); await sleep(3500);
    ok((await p.ev("document.documentElement.lang")) === "fr", "langue perdue au rechargement");
    const c = await p.ev(`(() => { const a = Object.keys(SITE.i18n.en), b = Object.keys(SITE.i18n.fr); return [...a.filter((k) => !b.includes(k)), ...b.filter((k) => !a.includes(k))]; })()`);
    ok(!c.length, `textes sans traduction : ${c}`);
  }),
  "8 conditions difficiles": async () => {
    const vu = `(() => { const l = document.querySelector(".loader"); return (!l || getComputedStyle(l).display === "none" || getComputedStyle(l).visibility === "hidden" || +getComputedStyle(l).opacity < 0.05) && +getComputedStyle(document.body).opacity > 0.9; })()`;
    const fautes = [];
    const essai = async (nom, u, o, fn) => { try { await page(u, o, fn); } catch (e) { fautes.push(`${nom} : ${e.message}`); } };
    await essai("script absent, ordi", "yacht.html", { block: ["*gsap.min.js*"], attente: 8000 }, async (p) => ok(await p.ev(vu), "la page reste cachée"));
    await essai("script absent, tél.", "yacht.html", { ...TEL, block: ["*gsap.min.js*"], attente: 6000 }, async (p) => ok(await p.ev(vu), "la page reste cachée"));
    await essai("sans WebGL", "index.html?gl=0", PC, async (p) => ok(await p.ev(vu), "la page reste cachée"));
    await essai("film absent", "yacht.html", { ...TEL, block: ["*show.mp4*", "*kensho.mp4*", "*maluca.mp4*", "*amo.mp4*"] }, async (p) => { await film(p); ok(await p.until(`/unavailable|indisponible/i.test(document.querySelector(".lightbox").innerText)`, 5000), "aucun message"); });
    await essai("animations réduites", "index.html", { reduced: true }, async (p) => ok((await p.ev(`[...document.querySelectorAll("video")].filter((v) => !v.paused).length`)) === 0, "des films jouent seuls"));
    await essai("clavier", "index.html", PC, async (p) => {
      const vus = []; for (let i = 0; i < 16; i++) { await p.key("Tab", 9); vus.push(await p.ev(`(document.activeElement.closest(".reel") ? "showreel" : "")`)); }
      ok(vus.includes("showreel"), "showreel inaccessible");
    });
    await essai("clavier dans un film", "yacht.html", PC, async (p) => {
      await p.ev(top(".films__ring", 260)); await sleep(3500); await p.ev(`document.querySelector(".films__ring").focus()`); await p.key("Enter", 13);
      ok(await p.until(LB, 2500), "Entrée n'ouvre pas le film"); await sleep(1200);
      for (let i = 0; i < 6; i++) { await p.key("Tab", 9); ok(await p.ev(`!!document.activeElement.closest(".lightbox") || document.activeElement === document.body`), "le clavier part derrière le film"); }
      await p.key("Escape", 27); ok(await p.until(`!(${LB})`, 3000), "Échap ne ferme pas");
    });
    ok(!fautes.length, fautes.join(" · "));
  },
  "9 ordinateur": async () => {
    const joue = `[...document.querySelectorAll("video")].filter((v) => !v.paused).map((v) => v.currentSrc.split("/").pop().split("?")[0])`;
    const titre = `(() => { const h = [...document.querySelectorAll("h1")].pop(), c = h.querySelector(".c"), r = h.getBoundingClientRect(); return !!c && getComputedStyle(c).transform === "none" && r.top > innerHeight * 0.5 && r.bottom < innerHeight; })()`;
    const survol = (p, x, y) => p.s("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    const suite = {
      accueil: async () => page("index.html", PC, async (p) => {
        const metal = await p.ev(`(() => { const i = document.querySelector(".fond img"), r = i.getBoundingClientRect(); return i.naturalWidth > 0 && r.left <= 0 && r.right >= innerWidth && r.top <= 0 && Math.abs(r.top + r.height / 2 - innerHeight / 2) < 3; })()`);
        ok(metal, "accueil : le métal ne couvre pas l'écran, ou le logo n'est pas au milieu");
        ok(!(await p.ev(joue)).length, `accueil : ${await p.ev(joue)}`);
        await p.ev("window.scrollTo(0, innerHeight)");
        ok(await p.until(`${joue}.join() === "univers-ordi.mp4"`), `bandes : ${await p.ev(joue)}`); await sleep(1200);
        await survol(p, 700, 500); await sleep(1200);
        const h = await p.ev(`(() => { const m = document.querySelectorAll(".band .world")[1].style.clipPath.match(/inset\\(([\\d.]+)px 0(?:px)? ([\\d.]+)px/); return m && 1 - (+m[1] + +m[2]) / innerHeight; })()`);
        ok(h > 0.42, `la bande visée ne s'ouvre pas (${h})`);
        await p.at(700, 500); ok(await p.until(`${PATH} === "/auto.html"`), "la bande touchée n'ouvre pas Automotive");
        ok(await p.until(titre, 5000), "Automotive : titre absent"); await sleep(600);
        ok((await p.ev(joue)).length === 1, `Automotive : ${await p.ev(joue)}`);
        ok(!p.errors.length, p.errors.join(" | "));
      }),
      showreel: async () => page("index.html", PC, async (p) => {
        await p.ev("window.scrollTo(0, innerHeight)"); await sleep(1500);
        await p.ev(top(".reel", 0)); await sleep(2500);
        const v = await p.ev(joue); ok(v.length === 1 && v[0] !== "univers-ordi.mp4", `showreel : ${v}`);
      }),
      menu: async () => page("yacht.html", PC, async (p) => {
        ok(await p.until(titre, 5000), "Yacht : titre absent");
        await p.tap(FILMS); await sleep(1500);
        ok(await p.until(`${joue}.join() === "univers-ordi.mp4"`), `menu : ${await p.ev(joue)}`);
        await p.tap(FILMS); ok(await p.until(`!(${MENU})`, 2500), "le menu ne se referme pas");
        ok(await p.until(`${joue}.length === 1`, 3000), `menu fermé : ${await p.ev(joue)}`);
        await p.tap(FILMS); await sleep(1500); await p.at(700, 820);
        ok(await p.until(`${PATH} === "/aviation.html" && !(${MENU})`), "Aviation ne s'ouvre pas depuis le menu");
        ok(await p.until(titre, 5000), "Aviation : titre absent");
        const px = `(() => { const c = document.querySelector(".scene__canvas"); return [...c.getContext("2d").getImageData(c.width / 2, c.height / 2, 1, 1).data].join(); })()`;
        const a = await p.ev(px); await p.ev("window.scrollTo(0, innerHeight * 1.6)"); await sleep(2500);
        ok((await p.ev(px)) !== a, "la scène du jet n'avance pas au défilement");
        ok(!p.errors.length, p.errors.join(" | "));
      }),
      carrousel: async () => { await Promise.all([[1440, 900], [1920, 1080], [1024, 768]].map((taille) => page("yacht.html", { taille }, async (p) => {
        ok(!(await p.ev(`document.querySelectorAll(".c-about").length`)), "« About » est encore là");
        await p.ev(top(".films__ring", 200)); await sleep(4000);
        const c = await p.ev(`(() => { const b = document.querySelector(".films__ring").getBoundingClientRect(); const t = [...document.querySelectorAll(".circular-carousel__card")].filter((x) => x.style.visibility !== "hidden").flatMap((x) => [...x.children]).map((x) => x.getBoundingClientRect()).filter((r) => r.right > 0 && r.left < innerWidth); return t.length ? Math.round(Math.max(...t.map((r) => Math.max(b.top - r.top, r.bottom - b.bottom)))) + 0 : 999; })()`);
        ok(c <= 0, `carrousel coupé de ${c} px en ${taille}`);
        const f = await p.ev(`(() => { const a = [...document.querySelectorAll(".fond img")].map((i) => i.getBoundingClientRect()); return a.every((r, i) => !i || (a[i - 1].bottom >= r.top && a[i - 1].bottom - r.top < 3)); })()`);
        ok(f, `un vide entre deux panneaux du métal en ${taille}`);
        ok(!p.errors.length, p.errors.join(" | "));
      }))); },
      suivant: async () => page("yacht.html", PC, async (p) => {
        for (let i = 0; i < 80 && !(await p.ev("scrollY + innerHeight >= document.documentElement.scrollHeight - 4")); i++) {
          await p.ev("window.scrollBy(0, 300)"); await sleep(90);
          const v = await p.ev(joue); ok(v.length <= 1, `deux films à la fois : ${v}`);
        }
        await sleep(1500);
        ok(await p.ev(`(() => { const r = document.querySelector(".c-next .layer").getBoundingClientRect(); return r.top <= 1 && Math.abs(r.bottom - innerHeight) < 2; })()`), "l'univers suivant ne remplit pas l'écran");
        await p.tap("[data-next]"); ok(await p.until(`${PATH} === "/auto.html"`), "l'univers suivant ne s'ouvre pas"); ok(await p.until(titre, 5000), "titre absent après l'univers suivant");
      }),
      tailles: async () => { await Promise.all([[1920, 1080], [1024, 768], [1280, 640]].map(async (taille) => { for (const u of PAGES) await page(u, { taille }, async (p) => {
        const d = await p.ev("document.documentElement.scrollWidth - innerWidth"); ok(d <= 0, `${u} en ${taille} déborde de ${d} px`);
        ok(!p.errors.length, `${u} ${p.errors.join(" | ")}`);
      }); })); },
    };
    const f = (await Promise.all(Object.values(suite).map((fn) => fn().catch((e) => e.message)))).filter(Boolean);
    ok(!f.length, f.join(" · "));
  },
  "C1 boutons 44 px": async () => {
    const f = [];
    for (const u of [...PAGES, "legal.html", "privacy.html"]) await page(u, TEL, async (p) => {
      f.push(...(await p.ev(SMALL())).map((x) => `${u} ${x}`));
      const d = await p.ev("document.documentElement.scrollWidth - innerWidth"); if (d > 0) f.push(`${u} déborde de ${d} px`);
      if (p.errors.length) f.push(`${u} ${p.errors.join(" | ")}`);
      if (u === "yacht.html") { await p.tap(FILMS); await sleep(1500); f.push(...(await p.ev(SMALL(`document.querySelector(".films-menu")`))).map((x) => `menu ${x}`)); await p.tap(FILMS); await sleep(900); await film(p); f.push(...(await p.ev(SMALL(`document.querySelector(".lightbox")`))).map((x) => `film ${x}`)); }
    });
    ok(!f.length, [...new Set(f)].join(" · "));
  },
  "C2 sécurité des pages": async () => {
    const f = [];
    for (const h of fs.readdirSync(ROOT).filter((x) => x.endsWith(".html") && !x.startsWith("apercu"))) {
      const t = fs.readFileSync(path.join(ROOT, h), "utf8"), csp = (t.match(/Content-Security-Policy" content="([^"]+)"/) || [])[1];
      if (!csp) { f.push(`${h} sans protection`); continue; }
      const map = (t.match(/<script type="importmap">([\s\S]*?)<\/script>/) || [])[1];
      if (map && !csp.includes(createHash("sha256").update(map).digest("base64"))) f.push(`${h} : empreinte fausse`);
      if (/script-src[^;]*unsafe/.test(csp) || /\son\w+="/.test(t)) f.push(`${h} : script en ligne permis`);
    }
    ok(!f.length, f.join(" · "));
  },
};

let ko = 0;
const jobs = Object.entries(T).filter(([n]) => !ONLY || ONLY.split(",").some((o) => n.startsWith(o)));
const run = async () => { for (let j; (j = jobs.shift()); ) { const [n, fn] = j, t = Date.now(); try { await fn(); console.log(`OK     ${n} (${((Date.now() - t) / 1000).toFixed(0)} s)`); } catch (e) { ko++; console.log(`ÉCHEC  ${n} : ${e.message}`); } } };
await Promise.all([run(), run(), run()]);
await stop();
console.log(ko ? `${ko} échec(s)` : "Tout passe");
process.exit(ko ? 1 : 0);

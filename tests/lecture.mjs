// La vidéo d'ouverture de Yacht et d'Automobile doit jouer après chaque passage, même quand l'appareil est chargé.
// node tests/lecture.mjs [bandes|menu|suivant] : chaque trajet 4 fois, avec des captures en rafale pour ralentir Chrome
import path from "node:path"; import { fileURLToPath } from "node:url";
import { start, sleep } from "./chrome.mjs";
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const quoi = process.argv[2] || "bandes";
const trajets = {
  bandes: [["index.html", '.band .world[href="auto.html"]', "auto"], ["index.html", '.band .world[href="yacht.html"]', "yacht"]],
  menu: [["index.html", '.films-menu__item[href="auto.html"]', "auto"], ["index.html", '.films-menu__item[href="yacht.html"]', "yacht"]],
  suivant: [["yacht.html", ".c-next .c-next__sticky", "auto"], ["aviation.html", ".c-next .c-next__sticky", "yacht"]],
}[quoi];
const { page, stop } = await start(R);
let rates = 0;
for (let k = 0; k < 8; k++) {
  const [de, sel, cat] = trajets[k % 2];
  await page(de, { phone: true }, async (q) => {
    await q.ev(quoi === "suivant" ? "scrollTo(0, 1e6)" : "scrollTo(0, innerHeight)"); await sleep(1200);
    if (quoi === "menu") { await q.ev("document.querySelector('[aria-controls=films-menu]').click()"); await sleep(1100); }
    let go = true;
    const rec = (async () => { while (go) await q.s("Page.captureScreenshot", { format: "jpeg", quality: 60 }).catch(() => {}); })();
    await q.ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
    const la = await q.until(`location.pathname.endsWith("/${cat}.html")`); await sleep(1500);
    go = false; await rec;
    const v = await q.ev("(() => { const v = document.querySelector('.c-hero video'); return v && { joue: !v.paused, t: +v.currentTime.toFixed(2), src: !!v.src }; })()");
    const ok = la && v && v.joue && v.t > 0.2 && !q.errors.length;
    if (!ok) rates++;
    console.log(ok ? "OK    " : "ÉCHEC ", quoi, cat, JSON.stringify(v), q.errors.join());
  }).catch((e) => { rates++; console.log("ÉCHEC ", quoi, cat, e.message); });
}
await Promise.race([stop().catch(() => {}), sleep(1500)]); process.exit(rates ? 1 : 0);

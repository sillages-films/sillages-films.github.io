// Relève, image par image, la caméra et le jet de la scène Three.js pour les rejouer dans Blender.
// Mêmes 300 images (10 s à 30 i/s) et même correspondance scroll -> temps que tools/video.js.
// Lancer depuis aviation-jet/ avec un serveur sur le port 8765 :  node tools/bake_camera.js
// Écrit blender/camera_bake.json (16:9 et 9:16).
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const out = {};
  for (const [tag, w, h] of [['16x9', 320, 180], ['9x16', 180, 320]]) {
    const page = await b.newPage({ viewport: { width: w, height: h } });
    await page.addInitScript(() => { window.RENDER_MODE = true; });
    await page.goto('http://localhost:8765/index.html');
    await page.waitForFunction(() => window.sceneReady === true);
    const n = 300, fps = 30, frames = [];
    for (let i = 0; i < n; i++) {
      const p = i / (n - 1), t = 2 + i / fps;
      frames.push(await page.evaluate(([p, t]) => { window.renderAt(p, t); return window.state(); }, [p, t]));
    }
    const K = [0, 0.17, 0.40, 0.52, 0.68, 0.80, 1.0], keys = [];
    for (const p of K) keys.push(await page.evaluate(p => { window.renderP(p, 5.0); return window.state(); }, p));
    out[tag] = { frames, keys };
    await page.close();
  }
  fs.writeFileSync('blender/camera_bake.json', JSON.stringify(out));
  await b.close();
})();

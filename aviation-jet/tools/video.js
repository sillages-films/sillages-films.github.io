const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [w, h, out, secs, fps] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.log('pageerror:', e.message));
  await page.addInitScript(() => { window.RENDER_MODE = true; });
  await page.goto('http://localhost:8765/' + (process.env.PAGE || 'index.html'));
  await page.waitForFunction(() => window.sceneReady === true, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  const n = Math.round(secs * fps);
  for (let i = 0; i < n; i++) {
    const p = i / (n - 1), t = 2 + i / fps;
    await page.evaluate(([p, t]) => window.renderAt(p, t), [p, t]);
    await page.screenshot({ path: `${out}/f${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 95 });
    if (i % 60 === 0) console.log('frame', i, '/', n);
  }
  await browser.close();
})();

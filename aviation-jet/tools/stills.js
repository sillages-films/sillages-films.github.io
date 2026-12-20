const { chromium } = require('playwright');
(async () => {
  const [w, h, out, ...ps] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  page.on('console', m => console.log('console:', m.text()));
  page.on('pageerror', e => console.log('pageerror:', e.message));
  await page.addInitScript(() => { window.RENDER_MODE = true; });
  await page.goto('http://localhost:8765/' + (process.env.PAGE || 'index.html'));
  await page.waitForFunction(() => window.sceneReady === true, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  for (const p of ps) {
    const t0 = Date.now();
    await page.evaluate(p => window.renderP ? window.renderP(+p, 3.0) : window.renderAt(+p, 3.0), p);
    await page.screenshot({ path: `${out}/still_${p}.png` });
    console.log('p', p, Date.now() - t0, 'ms');
  }
  await browser.close();
})();

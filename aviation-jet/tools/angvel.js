const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const page = await b.newPage({ viewport: { width: 640, height: 360 } });
  await page.addInitScript(() => { window.RENDER_MODE = true; });
  await page.goto('http://localhost:8765/index.html');
  await page.waitForFunction(() => window.sceneReady === true);
  const r = await page.evaluate(() => {
    const out = []; let prev = null;
    for (let i = 0; i <= 300; i++) { window.renderAt(i / 300, 2); const d = window.camDir(); if (prev) out.push(Math.acos(Math.min(1, d[0]*prev[0]+d[1]*prev[1]+d[2]*prev[2])) * 180 / Math.PI); prev = d; }
    return out;
  });
  const seg = r.slice(30, 120);
  console.log('frames 30-120 deg/frame:', seg.map(x => x.toFixed(2)).join(' '));
  console.log('max', Math.max(...seg).toFixed(2), 'at frame', 30 + seg.indexOf(Math.max(...seg)));
  await b.close();
})();

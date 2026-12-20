const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const page = await b.newPage({ viewport: { width: 640, height: 360 } });
  await page.addInitScript(() => { window.RENDER_MODE = true; });
  await page.goto('http://localhost:8765/' + (process.env.PAGE || 'index.html'));
  await page.waitForFunction(() => window.sceneReady === true);
  const r = await page.evaluate(() => { const o = []; for (let p = 0.24; p <= 0.561; p += 0.02) { window.renderP(p, 2); const d = window.dbg(); o.push([p.toFixed(2), ...d.cam.map(x => x.toFixed(1)), 'jetz', d.jet[2].toFixed(1), 'relz', (d.cam[2] - d.jet[2]).toFixed(1)].join(' ')); } return o; });
  console.log(r.join('\n')); await b.close();
})();

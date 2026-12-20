const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const page = await b.newPage({ viewport: { width: 640, height: 360 } });
  await page.addInitScript(() => { window.RENDER_MODE = true; });
  await page.goto('http://localhost:8765/index.html');
  await page.waitForFunction(() => window.sceneReady === true);
  console.log(JSON.stringify(await page.evaluate(() => { window.renderP(0.45, 0); return window.dbg().box; })));
  await b.close();
})();

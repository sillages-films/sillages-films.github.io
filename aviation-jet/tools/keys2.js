const { chromium } = require('playwright');
(async () => {
  const [w, h, out] = process.argv.slice(2);
  const K = [['K1_cabine',0],['K2_hublot',0.17],['K3_arrivee_du_jet',0.40],['K4_cockpit',0.52],['K5_reacteur',0.68],['K6_empennage',0.80],['K7_le_jet_s_eloigne',1.0]];
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
  const page = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  await page.addInitScript(() => { window.RENDER_MODE = true; });
  await page.goto('http://localhost:8765/index.html');
  await page.waitForFunction(() => window.sceneReady === true, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  for (const [n, p] of K) { await page.evaluate(p => window.renderP(p, 5.0), p); await page.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 92 }); }
  await b.close();
})();

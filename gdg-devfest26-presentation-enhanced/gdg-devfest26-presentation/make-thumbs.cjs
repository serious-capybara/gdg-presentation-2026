// Renders a thumbnail of every slide for the companion's slide sorter: node make-thumbs.cjs [playwright dir]
// Re-run after changing slides. Writes assets/thumbs/<slide key>.jpg (1280x720 render, ~640px JPEG).
const pw = require(process.argv[2] ? require('path').join(process.argv[2], 'node_modules/playwright') : 'playwright');
(async () => {
  const b = await pw.chromium.launch({ channel: 'chromium' }), p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 0.5 });
  await p.addInitScript(() => { localStorage.setItem('gfx', JSON.stringify({ preset: 'medium', lens: 'off', res: 1 })); localStorage.setItem('ui', JSON.stringify({ controls: 'hidden' })); });
  await p.goto('http://localhost:8090'); await p.waitForTimeout(2000);
  const keys = await p.evaluate(() => window.__slides.map(s => s.key));
  for (const [i, k] of keys.entries()) {
    await p.evaluate(i => window.__deck.goTo(i), i); await p.waitForTimeout(k === 'opener' ? 4000 : 2600);
    await p.screenshot({ path: `assets/thumbs/${k}.jpg`, type: 'jpeg', quality: 72 }); process.stdout.write(k + ' ');
  }
  console.log(`\n${keys.length} thumbnails`); await b.close();
})();

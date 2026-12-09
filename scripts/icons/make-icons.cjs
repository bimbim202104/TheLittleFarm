// Renders scripts/icons/icon.html to the PNG icons in public/.
// Usage: node scripts/icons/make-icons.cjs   (needs Playwright + Chromium)
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const src = 'file://' + path.join(__dirname, 'icon.html');
const out = path.join(__dirname, '..', '..', 'public');
const targets = [
  ['apple-touch-icon.png', 180, false], // iPad / iPhone home screen
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true], // Android adaptive icon
  ['favicon-32.png', 32, false],
];

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  for (const [name, size, pad] of targets) {
    const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: size / 512 });
    await page.goto(src + (pad ? '?pad=1' : ''));
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(out, name), omitBackground: false });
    await page.close();
    console.log('wrote', name);
  }
  await browser.close();
})();

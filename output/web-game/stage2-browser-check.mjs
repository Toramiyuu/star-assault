import { chromium } from 'playwright';
import fs from 'node:fs';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
page.on('pageerror', (error) => errors.push(error.stack || error.message));

await page.goto('http://127.0.0.1:5202/?dev=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => {
  try { return JSON.parse(window.render_game_to_text?.() || '{}').activeScenes?.includes('Menu'); }
  catch { return false; }
}, null, { timeout: 45000 });
await page.keyboard.press('s');
await page.waitForSelector('#sandbox-panel', { state: 'visible', timeout: 20000 });
await page.locator('.sb-wgrid[data-id="W34"]').click();
await page.waitForFunction(() => document.querySelector('#sb-wid')?.textContent === 'W34');

const result = await page.evaluate(() => ({
  weaponIds: [...document.querySelectorAll('.sb-wgrid')].map((button) => button.dataset.id),
  levelLabels: [...document.querySelectorAll('.sb-lvl')].map((button) => button.textContent),
  selectedId: document.querySelector('#sb-wid')?.textContent,
  selectedName: document.querySelector('#sb-wname')?.textContent,
  selectedIcon: document.querySelector('#sb-wicon')?.getAttribute('src'),
  state: JSON.parse(window.render_game_to_text?.() || '{}'),
}));

await page.screenshot({ path: 'output/web-game/stage2-sandbox-w34.png', fullPage: true });
await browser.close();

if (result.weaponIds.length !== 10) throw new Error(`Expected 10 sandbox weapons, got ${result.weaponIds.length}`);
if (result.levelLabels.join(',') !== 'L1,L2,L3,L4') throw new Error(`Unexpected levels: ${result.levelLabels}`);
if (result.selectedId !== 'W34' || result.selectedName !== 'Inferno Trail') throw new Error(`W34 selection failed: ${JSON.stringify(result)}`);
if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`);
fs.writeFileSync('output/web-game/stage2-browser-result.json', JSON.stringify({ ...result, errors }, null, 2));
console.log(JSON.stringify({ weapons: result.weaponIds.length, levels: result.levelLabels, selected: result.selectedName, activeScenes: result.state.activeScenes, errors }));

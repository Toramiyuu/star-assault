import { chromium } from 'playwright';
import fs from 'node:fs';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
page.on('pageerror', (error) => errors.push(error.stack || error.message));
await page.goto('http://127.0.0.1:5204/?dev=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => {
  try { return JSON.parse(window.render_game_to_text?.() || '{}').activeScenes?.includes('Menu'); } catch { return false; }
}, null, { timeout: 45000 });
await page.keyboard.press('s');
await page.waitForSelector('#sandbox-panel', { state: 'visible', timeout: 20000 });

const setup = await page.evaluate(() => {
  const scene = window.__GAME__.scene.getScene('Sandbox');
  const equip = scene.equipWeapon(' w34 ', 999);
  const beforeEvolution = scene.weaponManager.weapons.get('W34').getEffectiveMechanics();
  scene.upgradeManager.ownedUpgrades.set('STAT_LIFESTEAL', 1);
  const evolved = scene.upgradeManager.checkEvolution('W34');
  const afterEvolution = scene.weaponManager.weapons.get('W34').getEffectiveMechanics();
  scene.equipWeapon('W28', 4);
  scene.upgradeManager.checkSynergies();
  const heatDeath = scene.upgradeManager.activeSynergies.has('Heat Death');

  scene.resetPlayer();
  scene.equipWeapon('W10', 3);
  const weaponIds = ['W01','W06','W10','W14','W18','W20','W23','W28','W32','W34'];
  const passiveIds = ['STAT_HP','STAT_DMG','STAT_SPD','STAT_SHIELD','STAT_CRIT','STAT_LIFESTEAL'];
  weaponIds.forEach((id) => scene.upgradeManager.ownedUpgrades.set(id, id === 'W10' ? 3 : 4));
  passiveIds.forEach((id) => scene.upgradeManager.ownedUpgrades.set(id, 3));
  scene.upgradeManager.triggerCardSelection();
  const first = scene.upgradeManager.cardUI.cards[0];
  return {
    equip: { id: equip.id, level: equip.level }, evolved,
    evolutionImproved: afterEvolution.durationMs > beforeEvolution.durationMs,
    heatDeath,
    offeredId: first.data.upgrade.id,
    progress: first.data.progress?.summaryLines || [],
  };
});

await page.screenshot({ path: 'output/web-game/stage2-remediation-evolution-ready.png', fullPage: true });
await page.evaluate(() => {
  const scene = window.__GAME__.scene.getScene('Sandbox');
  const first = scene.upgradeManager.cardUI.cards[0];
  scene.upgradeManager.cardUI._onCardSelected(first.container, first.data);
});
await page.waitForFunction(() => {
  const scene = window.__GAME__.scene.getScene('Sandbox');
  return scene.weaponManager.weapons.get('W10')?.level === 4 && scene.weaponManager.weapons.get('W10')?.evolved;
}, null, { timeout: 5000 });

const meta = await page.evaluate(() => {
  const scene = window.__GAME__.scene.getScene('Sandbox');
  scene.upgradeManager.triggerCardSelection();
  const ids = scene.upgradeManager.cardUI.cards.map((card) => card.data.upgrade.id);
  const original = scene.upgradeManager.applyUpgrade.bind(scene.upgradeManager);
  scene.__metaApplied = null;
  scene.upgradeManager.applyUpgrade = (id) => { scene.__metaApplied = id; return original(id); };
  const first = scene.upgradeManager.cardUI.cards[0];
  scene.upgradeManager.cardUI._onCardSelected(first.container, first.data);
  return { ids };
});
await page.waitForFunction(() => Boolean(window.__GAME__.scene.getScene('Sandbox').__metaApplied), null, { timeout: 5000 });
const result = await page.evaluate(() => {
  const scene = window.__GAME__.scene.getScene('Sandbox');
  return { metaApplied: scene.__metaApplied, activeScenes: JSON.parse(window.render_game_to_text()).activeScenes };
});
await page.screenshot({ path: 'output/web-game/stage2-remediation-final.png', fullPage: true });
await browser.close();

if (setup.equip.id !== 'W34' || setup.equip.level !== 4 || !setup.evolved || !setup.evolutionImproved || !setup.heatDeath) throw new Error(`Runtime setup failed: ${JSON.stringify(setup)}`);
if (setup.offeredId !== 'W10' || !setup.progress.some((line) => line.startsWith('EVOLUTION READY:'))) throw new Error(`Evolution card failed: ${JSON.stringify(setup)}`);
if (meta.ids.length !== 3 || new Set(meta.ids).size !== 3 || !meta.ids.every((id) => id.startsWith('META-'))) throw new Error(`Meta fallback failed: ${JSON.stringify(meta)}`);
if (result.metaApplied !== meta.ids[0] || errors.length) throw new Error(`Final acceptance failed: ${JSON.stringify({ result, errors })}`);
fs.writeFileSync('output/web-game/stage2-remediation-browser-result.json', JSON.stringify({ setup, meta, result, errors }, null, 2));
console.log(JSON.stringify({ setup, meta, result, errors }));

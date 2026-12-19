import { chromium } from 'playwright';
import fs from 'node:fs';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
page.on('pageerror', (error) => errors.push(error.stack || error.message));

await page.goto('http://127.0.0.1:5205/?dev=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => {
  try { return JSON.parse(window.render_game_to_text?.() || '{}').activeScenes?.includes('Menu'); } catch { return false; }
}, null, { timeout: 45000 });
await page.keyboard.press('s');
await page.waitForSelector('#sandbox-panel', { state: 'visible', timeout: 20000 });

const fired = await page.evaluate(() => {
  const scene = window.__GAME__.scene.getScene('Sandbox');
  scene.resetPlayer();
  const equipped = scene.equipWeapon('W28', 1);
  const weapon = scene.weaponManager.weapons.get('W28');
  scene.__w28Acceptance = { landed: false, tickCalls: 0, snapshot: null };
  const spawnZone = weapon._spawnFireZone.bind(weapon);
  weapon._spawnFireZone = (x, y, mechanics) => {
    scene.__w28Acceptance.landed = true;
    scene.__w28Acceptance.snapshot = { ...mechanics };
    return spawnZone(x, y, mechanics);
  };
  weapon.getEnemiesInRadius = () => {
    scene.__w28Acceptance.tickCalls += 1;
    return [];
  };
  const before = weapon.getEffectiveMechanics();
  weapon.fire();
  weapon.setLevel(4);
  weapon.onEvolution();
  return { equipped: { id: equipped.id, level: equipped.level }, before };
});

await page.waitForFunction(() => {
  const state = window.__GAME__.scene.getScene('Sandbox').__w28Acceptance;
  return state?.landed && state.tickCalls >= 1;
}, null, { timeout: 7000 });

const w28 = await page.evaluate(() => {
  const scene = window.__GAME__.scene.getScene('Sandbox');
  const weapon = scene.weaponManager.weapons.get('W28');
  return {
    ...scene.__w28Acceptance,
    currentLevel: weapon.level,
    evolved: weapon.evolved,
    activeZones: weapon._activeZones,
  };
});

const upgradeUI = await page.evaluate(() => {
  const scene = window.__GAME__.scene.getScene('Sandbox');
  scene.equipWeapon('W10', 3);
  const weaponIds = ['W01','W06','W10','W14','W18','W20','W23','W28','W32','W34'];
  const passiveIds = ['STAT_HP','STAT_DMG','STAT_SPD','STAT_SHIELD','STAT_CRIT','STAT_LIFESTEAL'];
  weaponIds.forEach((id) => scene.upgradeManager.ownedUpgrades.set(id, id === 'W10' ? 3 : 4));
  passiveIds.forEach((id) => scene.upgradeManager.ownedUpgrades.set(id, 3));
  scene.upgradeManager.triggerCardSelection();
  const cards = scene.upgradeManager.cardUI.cards.map((card) => ({
    id: card.data.upgrade.id,
    progress: card.data.progress?.summaryLines || [],
  }));
  return { cards, activeScenes: JSON.parse(window.render_game_to_text()).activeScenes };
});

await page.screenshot({ path: 'output/web-game/stage2-second-review-w28-upgrade-ui.png', fullPage: true });
await browser.close();

const expectedSnapshot = fired.before;
if (fired.equipped.id !== 'W28' || fired.equipped.level !== 1) throw new Error(`W28 equip failed: ${JSON.stringify(fired)}`);
if (!w28.landed || w28.tickCalls < 1 || w28.activeZones < 1) throw new Error(`W28 callback path failed: ${JSON.stringify(w28)}`);
for (const key of ['radius', 'dmg', 'durationMs', 'tickMs', 'throwDurationMs']) {
  if (w28.snapshot?.[key] !== expectedSnapshot[key]) throw new Error(`W28 snapshot mismatch for ${key}: ${JSON.stringify({ expectedSnapshot, w28 })}`);
}
if (w28.currentLevel !== 4 || !w28.evolved) throw new Error(`W28 mutation control failed: ${JSON.stringify(w28)}`);
const w10Card = upgradeUI.cards.find((card) => card.id === 'W10');
if (!w10Card?.progress.some((line) => line.startsWith('EVOLUTION READY:'))) throw new Error(`Upgrade UI failed: ${JSON.stringify(upgradeUI)}`);
if (errors.length) throw new Error(`Browser errors: ${JSON.stringify(errors)}`);

const result = { fired, w28, upgradeUI, errors };
fs.writeFileSync('output/web-game/stage2-second-review-browser-result.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));

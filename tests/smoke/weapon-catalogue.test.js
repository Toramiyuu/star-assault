import assert from 'node:assert/strict';
import {
  WEAPON_CATALOGUE,
  WEAPON_IDS,
  WEAPON_ID_ALIASES,
  WEAPON_SYNERGIES,
  PROGRESSION_PREREQUISITE_IDS,
  getEvolutionProgress,
  getSynergyProgress,
  normalizeWeaponId,
  validateWeaponCatalogue,
} from '../../src/config/weaponCatalogue.js';
import { UPGRADES } from '../../src/config/upgrades.js';
import { WEAPON_CONFIGS, WEAPON_RATINGS, WEAPON_STATS } from '../../src/config/weapons.js';
import { UpgradeManager } from '../../src/systems/UpgradeManager.js';
import { UpgradeCardUI } from '../../src/ui/UpgradeCardUI.js';
import { WeaponManager, WEAPON_REGISTRY, resolveRuntimeWeaponId } from '../../src/systems/WeaponManager.js';
import { equipSandboxWeapon, removeSandboxWeapon, resetSandboxWeaponState } from '../../src/scenes/SandboxWeaponState.js';

const weaponUpgrades = UPGRADES.filter((entry) => entry.type === 'weapon');
assert.equal(WEAPON_IDS.length, 10, 'catalogue exposes exactly ten current weapons');
assert.equal(weaponUpgrades.length, 10, 'upgrade pool exposes all ten current weapons');
assert.ok(weaponUpgrades.some((entry) => entry.id === 'W34' && entry.name === 'Inferno Trail'), 'W34 is the restored tenth upgrade');
for (const id of PROGRESSION_PREREQUISITE_IDS) assert.ok(UPGRADES.some((entry) => entry.id === id), `${id} is an obtainable progression prerequisite`);

for (const id of WEAPON_IDS) {
  const definition = WEAPON_CATALOGUE[id];
  assert.equal(definition.levels.length, definition.maxLevel, `${id} has reachable levels`);
  assert.equal(WEAPON_CONFIGS[id].name, definition.name, `${id} config derives from catalogue`);
  assert.equal(WEAPON_STATS[id].levels, definition.levels, `${id} stats derive from catalogue`);
  assert.equal(WEAPON_RATINGS[id], definition.ratings, `${id} ratings derive from catalogue`);
  assert.ok(WEAPON_REGISTRY.has(id), `${id} has a runtime factory`);
}
assert.doesNotThrow(() => validateWeaponCatalogue({ runtimeIds: WEAPON_REGISTRY.keys(), throwOnFatal: true }));
assert.throws(() => validateWeaponCatalogue({ runtimeIds: ['W01'], throwOnFatal: true }), /missing runtime factory/);

assert.equal(normalizeWeaponId(' w34 '), 'W34', 'canonical IDs are trim/case normalized');
assert.equal(normalizeWeaponId('b04'), 'W06', 'legacy IDs are case-insensitive aliases');
for (const [legacy, canonical] of Object.entries(WEAPON_ID_ALIASES)) {
  assert.ok(WEAPON_CATALOGUE[canonical], `${legacy} alias points to an obtainable weapon`);
}

for (const recipe of WEAPON_SYNERGIES) {
  const owned = new Map();
  recipe.pair.forEach((ingredient, index) => {
    if (ingredient.startsWith('_ANY_')) {
      const rarity = ingredient.slice(5).toLowerCase();
      const match = WEAPON_IDS.find((id) => WEAPON_CATALOGUE[id].rarity === rarity);
      assert.ok(match, `${recipe.id} wildcard ${ingredient} has an obtainable match`);
      owned.set(match, recipe.minLevels[index]);
    } else {
      assert.ok(WEAPON_CATALOGUE[ingredient], `${recipe.id} ingredient ${ingredient} is obtainable`);
      owned.set(ingredient, recipe.minLevels[index]);
    }
  });
  const progress = getSynergyProgress(owned).find((entry) => entry.id === recipe.id);
  assert.equal(progress.ready, true, `${recipe.id} becomes ready from its declared ingredients`);
  for (const legacy of recipe.legacyPair) {
    if (!legacy.startsWith('_ANY_')) assert.ok(WEAPON_CATALOGUE[normalizeWeaponId(legacy)], `${recipe.id} legacy ingredient ${legacy} resolves`);
  }
}

const evolutionOwned = new Map([['W10', 3], ['STAT_DMG', 1]]);
assert.equal(getEvolutionProgress('w10', evolutionOwned).ready, false, 'evolution is not ready below catalogue max');
evolutionOwned.set('W10', WEAPON_CATALOGUE.W10.maxLevel);
assert.equal(getEvolutionProgress('W10', evolutionOwned).ready, true, 'evolution is ready exactly at catalogue max');

function makeScene() {
  const noop = () => {};
  return {
    waveManager: { currentWave: 12 }, playerLuck: 0,
    shipEvolution: { getWeaponSlots: () => 4, getWeaponMaxLevel: () => 4 },
    weaponManager: { weapons: new Map(), addWeapon: noop },
    events: { emit: noop, on: noop, off: noop }, time: { now: 1000 },
    audio: { playSFX: noop }, statLogger: null,
    playerStats: { addFlat: noop, addPercent: noop, removeFlat: noop, removePercent: noop },
  };
}

function makeRuntimeWeapon(id) {
  const scene = makeScene();
  const manager = { scene, getCooldownMultiplier: () => 1 };
  const WeaponClass = WEAPON_REGISTRY.get(id);
  const instance = new WeaponClass(scene, manager, id);
  instance.onLevelChanged = () => {};
  instance.setLevel(4);
  return instance;
}

const evolutionImprovement = {
  W01: (before, after) => after.knockback > 0,
  W06: (before, after) => after.ricochet > 0,
  W10: (before, after) => after.dmg > before.dmg,
  W14: (before, after) => after.dmg > before.dmg && after.radius > before.radius,
  W18: (before, after) => after.bounceDamageGrowth > before.bounceDamageGrowth,
  W20: (before, after) => after.chains > before.chains && after.chains >= 10,
  W23: (before, after) => after.orbitSpeed > before.orbitSpeed && after.hitRadius > before.hitRadius,
  W28: (before, after) => after.radius > before.radius && after.maxZones > before.maxZones,
  W32: (before, after) => after.freezeDurationMs > before.freezeDurationMs && after.boltDamage > before.boltDamage,
  W34: (before, after) => after.durationMs > before.durationMs && after.maxZones > before.maxZones,
};

for (const id of WEAPON_IDS) {
  const weapon = makeRuntimeWeapon(id);
  for (let level = 1; level <= 4; level++) {
    weapon.setLevel(level);
    assert.equal(weapon.getBaseMechanics(), WEAPON_CATALOGUE[id].levels[level - 1], `${id} L${level} resolves catalogue mechanics`);
  }
  weapon.setLevel(4);
  const before = weapon.getEffectiveMechanics();
  assert.equal(weapon.onEvolution(), true, `${id} applies evolution once`);
  const after = weapon.getEffectiveMechanics();
  assert.ok(evolutionImprovement[id](before, after), `${id} evolution improves observable mechanics`);
  assert.equal(weapon.onEvolution(), false, `${id} evolution is idempotent`);
  assert.deepEqual(weapon.getEffectiveMechanics(), after, `${id} second evolution does not stack`);

  const evolutionScene = makeScene();
  const gatedWeapon = makeRuntimeWeapon(id);
  gatedWeapon.evolved = false;
  evolutionScene.weaponManager.weapons.set(id, gatedWeapon);
  const manager = new UpgradeManager(evolutionScene, () => 0);
  manager._showEvolutionBanner = () => {};
  manager.ownedUpgrades.set(id, 3);
  manager.ownedUpgrades.set(WEAPON_CATALOGUE[id].evolutionPassive, 1);
  assert.equal(manager.checkEvolution(id), false, `${id} cannot evolve below max`);
  manager.ownedUpgrades.set(id, 4);
  manager.ownedUpgrades.delete(WEAPON_CATALOGUE[id].evolutionPassive);
  assert.equal(manager.checkEvolution(id), false, `${id} cannot evolve without prerequisite`);
  manager.ownedUpgrades.set(WEAPON_CATALOGUE[id].evolutionPassive, 1);
  assert.equal(manager.checkEvolution(id), true, `${id} evolves at L4 with prerequisite`);
  assert.equal(manager.checkEvolution(id), false, `${id} manager evolution is exactly-once`);
}

const cappedManager = new UpgradeManager(makeScene(), () => 0);
for (const upgrade of UPGRADES) {
  cappedManager.ownedUpgrades.set(upgrade.id, upgrade.maxLevel);
  if (upgrade.type === 'weapon') cappedManager.weaponSlots.set(upgrade.id, upgrade.maxLevel);
}
const fallbackCards = cappedManager.drawCards(3);
assert.equal(fallbackCards.length, 3, 'fully capped builds still receive three useful choices');
assert.equal(new Set(fallbackCards.map((card) => card.upgrade.id)).size, 3, 'fallback choices are distinct');
assert.ok(fallbackCards.every((card) => card.upgrade.isMeta), 'capped weapon/passive cards are never re-offered');

for (const recipe of WEAPON_SYNERGIES) {
  const owned = new Map();
  recipe.pair.forEach((ingredient, index) => {
    const rarity = ingredient.startsWith('_ANY_') ? ingredient.slice(5).toLowerCase() : null;
    const id = rarity ? WEAPON_IDS.find((candidate) => WEAPON_CATALOGUE[candidate].rarity === rarity && !owned.has(candidate)) : ingredient;
    owned.set(id, recipe.minLevels[index]);
  });
  const progress = getSynergyProgress(owned).find((entry) => entry.id === recipe.id);
  const scene = makeScene();
  const before = [];
  progress.ingredients.forEach((ingredient) => {
    const weapon = makeRuntimeWeapon(ingredient.ownedId);
    scene.weaponManager.weapons.set(ingredient.ownedId, weapon);
    before.push(weapon.getEffectiveMechanics());
  });
  const manager = new UpgradeManager(scene, () => 0);
  manager._showSynergyBanner = () => {};
  manager.ownedUpgrades = owned;
  manager.checkSynergies();
  assert.ok(manager.activeSynergies.has(recipe.name), `${recipe.id} activates on real weapon instances`);
  progress.ingredients.forEach((ingredient, index) => {
    const weapon = scene.weaponManager.weapons.get(ingredient.ownedId);
    assert.notDeepEqual(weapon.getEffectiveMechanics(), before[index], `${recipe.id} changes ${ingredient.ownedId} mechanics`);
  });
  const once = progress.ingredients.map((ingredient) => scene.weaponManager.weapons.get(ingredient.ownedId).getEffectiveMechanics());
  manager.checkSynergies();
  progress.ingredients.forEach((ingredient, index) => {
    assert.deepEqual(scene.weaponManager.weapons.get(ingredient.ownedId).getEffectiveMechanics(), once[index], `${recipe.id} is idempotent`);
  });
}

assert.equal(resolveRuntimeWeaponId(' b01 '), 'B01', 'runtime lookup preserves exact legacy factory IDs');
assert.equal(normalizeWeaponId('b01'), 'W18', 'progression lookup still translates legacy aliases');
const legacyScene = makeScene();
const legacyManager = new WeaponManager(legacyScene);
const legacyWeapon = legacyManager.addWeapon('b01', 1);
assert.equal(legacyWeapon?.id, 'B01', 'addWeapon constructs the B01 legacy factory');
assert.ok(legacyManager.weapons.has('B01'), 'legacy runtime is stored under its exact ID');

const sandboxScene = makeScene();
const sandboxWeaponManager = new WeaponManager(sandboxScene);
const sandboxUpgradeManager = new UpgradeManager(sandboxScene, () => 0);
sandboxScene.weaponManager = sandboxWeaponManager;
sandboxScene.upgradeManager = sandboxUpgradeManager;
const sandboxContext = {
  weaponManager: sandboxWeaponManager,
  upgradeManager: sandboxUpgradeManager,
  shipEvolution: sandboxScene.shipEvolution,
};
const equipped = equipSandboxWeapon(sandboxContext, ' w34 ', 999);
assert.equal(equipped.id, 'W34');
assert.equal(equipped.level, 4);
assert.equal(sandboxWeaponManager.weapons.get('W34')?.level, 4);
assert.equal(sandboxUpgradeManager.weaponSlots.get('W34'), 4);
assert.equal(sandboxUpgradeManager.ownedUpgrades.get('W34'), 4);
sandboxUpgradeManager.ownedUpgrades.set('STAT_LIFESTEAL', 1);
sandboxUpgradeManager._showEvolutionBanner = () => {};
assert.equal(sandboxUpgradeManager.checkEvolution('W34'), true, 'sandbox ownership can trigger real evolution');
assert.equal(equipSandboxWeapon(sandboxContext, 'W28', 4)?.id, 'W28');
sandboxUpgradeManager._showSynergyBanner = () => {};
sandboxUpgradeManager.checkSynergies();
assert.ok(sandboxUpgradeManager.activeSynergies.has('Heat Death'), 'sandbox ownership can trigger real synergy');
removeSandboxWeapon(sandboxContext, 'w34');
assert.equal(sandboxWeaponManager.weapons.has('W34'), false);
assert.equal(sandboxUpgradeManager.weaponSlots.has('W34'), false);
assert.equal(sandboxUpgradeManager.ownedUpgrades.has('W34'), false);
removeSandboxWeapon(sandboxContext, 'W28');

for (const id of ['W01', 'W06', 'W10', 'W14']) {
  sandboxUpgradeManager.weaponSlots.set(id, 1);
  sandboxUpgradeManager.ownedUpgrades.set(id, 1);
}
const beforeRejected = [sandboxWeaponManager.weapons.size, sandboxUpgradeManager.weaponSlots.size, sandboxUpgradeManager.ownedUpgrades.size];
assert.equal(equipSandboxWeapon(sandboxContext, 'W18', 2), null, 'over-slot sandbox equip is rejected');
assert.equal(equipSandboxWeapon(sandboxContext, 'NOT_A_WEAPON', 2), null, 'invalid sandbox equip is rejected');
assert.deepEqual([sandboxWeaponManager.weapons.size, sandboxUpgradeManager.weaponSlots.size, sandboxUpgradeManager.ownedUpgrades.size], beforeRejected, 'rejected equips do not partially mutate state');
sandboxUpgradeManager.weaponSlots.clear();
sandboxUpgradeManager.ownedUpgrades.clear();

const resetWeapon = makeRuntimeWeapon('W01');
resetWeapon.applySynergy('TEST', { count: 1 });
sandboxWeaponManager.weapons.set('W01', resetWeapon);
sandboxUpgradeManager.weaponSlots.set('W01', 4);
sandboxUpgradeManager.ownedUpgrades.set('W01', 4);
sandboxUpgradeManager.activeSynergies.add('TEST');
Object.assign(sandboxContext, {
  playerStats: { reset: () => { sandboxContext.playerCurrentHP = 100; sandboxContext.playerMaxHP = 100; } },
  playerCurrentHP: 100, playerMaxHP: 100, sandboxPanel: { onReset: () => {} },
});
resetSandboxWeaponState(sandboxContext);
assert.equal(sandboxWeaponManager.weapons.size, 0, 'sandbox reset removes runtimes');
assert.equal(sandboxUpgradeManager.ownedUpgrades.size, 0, 'sandbox reset clears ownership');
assert.equal(sandboxUpgradeManager.activeSynergies.size, 0, 'sandbox reset clears synergy activation');

const progressManager = new UpgradeManager(makeScene(), () => 0);
progressManager.ownedUpgrades.set('W01', 1);
progressManager.weaponSlots.set('W01', 1);
const synergyPreview = progressManager.getUpgradeProgress('W18');
assert.ok(synergyPreview.synergies.some((entry) => entry.id === 'GALAXY_SPRAY' && entry.readyAfterPick), 'card data previews a completed synergy');
assert.ok(synergyPreview.summaryLines.some((line) => line === 'SYNERGY READY: Galaxy Spray'), 'card data includes concise synergy UI copy');
progressManager.activeSynergies.add('Galaxy Spray');
assert.equal(progressManager.getUpgradeProgress('W18').synergies.some((entry) => entry.id === 'GALAXY_SPRAY'), false, 'active synergy is not advertised ready again');
const multiManager = new UpgradeManager(makeScene(), () => 0);
multiManager.ownedUpgrades.set('W18', 1);
multiManager.ownedUpgrades.set('W32', 1);
const multiPreview = multiManager.getUpgradeProgress('W01');
assert.ok(multiPreview.summaryLines.includes('2 SYNERGIES READY'), 'multiple completions are surfaced as a count');
progressManager.ownedUpgrades.set('W10', 3);
progressManager.ownedUpgrades.set('STAT_DMG', 1);
const evolutionPreview = progressManager.getUpgradeProgress('W10');
assert.equal(evolutionPreview.evolution.ready, true, 'card data previews max-level evolution');
assert.ok(evolutionPreview.summaryLines.some((line) => line.startsWith('EVOLUTION READY:')), 'card data includes concise evolution UI copy');

let routedMetaId = null;
let directMetaApply = 0;
const metaManager = { applyUpgrade: (id) => { routedMetaId = id; }, onCardSelected: () => {} };
const metaUI = new UpgradeCardUI({
  audio: { playCardSelect: () => {} }, tweens: { add: () => {} },
  time: { paused: true, delayedCall: (_delay, callback) => callback() },
}, metaManager);
metaUI.cards = [];
metaUI._cleanup = () => {};
metaUI._onCardSelected({}, { upgrade: { id: 'META-SCORE', isMeta: true, _apply: () => { directMetaApply++; } } });
assert.equal(routedMetaId, 'META-SCORE', 'meta selection routes through UpgradeManager.applyUpgrade');
assert.equal(directMetaApply, 0, 'card UI never applies meta reward directly');

console.log('weapon-catalogue: 10/10 catalogue, aliases, 8/8 synergies, evolution, capped fallback, and progress UI data PASS');

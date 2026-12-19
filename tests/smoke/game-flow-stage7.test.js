import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  REDUCED_MOTION_STORAGE_KEY,
  getReducedMotion,
  setReducedMotion,
  motionDuration,
} from '../../src/systems/AccessibilitySettings.js';
import { ArenaManager } from '../../src/systems/ArenaManager.js';
import {
  SCRAPYARD_MERCHANT_WAVES, SCRAPYARD_TIER_ITEMS, ScrapyardPanel, getScrapyardTierKey,
} from '../../src/ui/ScrapyardPanel.js';
import { UpgradeManager } from '../../src/systems/UpgradeManager.js';
import { UpgradeCardUI } from '../../src/ui/UpgradeCardUI.js';
import { PauseReason } from '../../src/systems/PauseManager.js';
import { WeaponManager } from '../../src/systems/WeaponManager.js';
import { CameraFXManager } from '../../src/systems/CameraFXManager.js';
import { triggerBlink, updateBoostHeat } from '../../src/scenes/GameScenePlayer.js';
import { expireWaveScopedBuffs, updateTimedRunBuffs } from '../../src/systems/RunBuffService.js';
import { PlayerStats } from '../../src/systems/PlayerStats.js';
import { shouldOfferScrapyard } from '../../src/systems/WaveManager.js';
import { resolvePlayerDamage } from '../../src/systems/CombatResolver.js';
import { GroundDropManager } from '../../src/systems/GroundDropManager.js';

class MemoryStorage {
  constructor() { this.values = new Map(); }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

// Reduced motion follows explicit persisted choice before the OS fallback.
{
  const storage = new MemoryStorage();
  assert.equal(getReducedMotion({ storage, matchMedia: () => ({ matches: true }) }), true);
  storage.setItem(REDUCED_MOTION_STORAGE_KEY, '0');
  assert.equal(getReducedMotion({ storage, matchMedia: () => ({ matches: true }) }), false);
  assert.equal(setReducedMotion(true, { storage }), true);
  assert.equal(storage.getItem(REDUCED_MOTION_STORAGE_KEY), '1');
  assert.equal(motionDuration({ reducedMotion: true }, 500), 0);
  assert.equal(motionDuration({ reducedMotion: false }, 500), 500);
}

// Daily ranked runs share a seed but remain replayable, with each result finalized once.
{
  const previousStorage = globalThis.localStorage;
  const storage = new MemoryStorage();
  globalThis.localStorage = storage;
  let now = new Date('2026-07-12T10:00:00.000Z');
  const clock = () => new Date(now);
  const arena = new ArenaManager({ now: clock });
  assert.equal(arena.getSeed(), 'starassault-daily-2026-07-12');
  assert.equal(arena.canPlay(), true);
  const first = arena.beginAttempt({ ranked: true });
  const second = arena.beginAttempt({ ranked: true });
  assert.equal(first.started, true);
  assert.equal(second.started, true);
  assert.notEqual(first.attemptId, second.attemptId);
  assert.equal(arena.canPlay(), true);
  assert.equal(new ArenaManager({ now: clock }).canPlay(), true, 'reload preserves unlimited same-day replay');
  const finalized = arena.recordAttempt({ finalScore: 1234, waveReached: 4 }, { attemptId: first.attemptId });
  assert.equal(finalized.recorded, true);
  assert.equal(finalized.attempt.status, 'completed');
  assert.equal(arena.getHighScore(), 1234);
  assert.equal(arena.recordAttempt({ finalScore: 9999 }, { attemptId: first.attemptId }).recorded, false);
  assert.equal(arena.recordAttempt({ finalScore: 9999, waveReached: 7 }, { attemptId: second.attemptId }).recorded, true);
  assert.equal(arena.getHighScore(), 9999);
  assert.equal(arena.getTodayAttempt().id, second.attemptId);
  assert.equal(arena.getRules().unlimitedRankedAttempts, true);
  now = new Date('2026-07-13T00:00:01.000Z');
  assert.equal(arena.canPlay(), true);
  assert.equal(arena.getSeed(), 'starassault-daily-2026-07-13');
  globalThis.localStorage = previousStorage;
}

// Production merchant stops expose all five tiers inside the twelve-wave campaign.
{
  const reached = new Set(SCRAPYARD_MERCHANT_WAVES.map(getScrapyardTierKey));
  assert.deepEqual([...reached], ['M1', 'M2', 'M3', 'M4', 'M5']);
  assert.deepEqual(SCRAPYARD_MERCHANT_WAVES, [2, 4, 7, 8, 10]);
  assert.deepEqual(
    Array.from({ length: 12 }, (_, index) => index + 1)
      .filter((wave) => shouldOfferScrapyard({ wave, credits: 500 })),
    [2, 4, 7, 8, 10],
  );
  assert.equal(shouldOfferScrapyard({ wave: 4, credits: 0 }), true, 'boss unlock stop remains available');
  assert.equal(shouldOfferScrapyard({ wave: 2, credits: 0 }), false, 'ordinary shop requires spendable credits');

  const flat = [];
  const percent = [];
  const removedPercent = [];
  const scene = {
    time: { now: 1000 },
    waveManager: { currentWave: 2 },
    playerStats: {
      addFlat: (stat, value) => flat.push([stat, value]),
      addPercent: (stat, value) => percent.push([stat, value]),
      removePercent: (stat, value) => removedPercent.push([stat, value]),
    },
    hud: { showAmplifierTimer: (seconds) => { scene.timer = seconds; } },
    playerMaxHP: 100,
    hp: 30,
  };
  const item = (tier, id) => SCRAPYARD_TIER_ITEMS[tier].find((entry) => entry.id === id);
  item('M1', 'ammo_dump').apply(scene);
  assert.equal(scene._ammoDumpExpiresAfterWave, 3);
  assert.deepEqual(percent.pop(), ['playerFireRate', 0.5]);
  assert.equal(expireWaveScopedBuffs(scene, 2), false, 'Ammo Dump survives the shop and current clear');
  scene.player = { x: 1, y: 2 };
  assert.equal(expireWaveScopedBuffs(scene, 3), true, 'Ammo Dump expires after exactly the next wave');
  assert.deepEqual(removedPercent, [['playerFireRate', 0.5]]);
  item('M4', 'regen_core').apply(scene);
  assert.deepEqual(flat.pop(), ['playerHPRegen', 120]);
  item('M4', 'life_core').apply(scene);
  assert.deepEqual(flat.pop(), ['playerMaxHP', 50]);
  item('M5', 'apex_amp').apply(scene);
  assert.equal(scene._amplifierDamageMultiplier, 1.8);
  assert.equal(scene._amplifierFireRateMultiplier, 1.4);
  assert.equal(scene.timer, 120);
  item('M5', 'void_cannon').apply(scene);
  assert.equal(scene._amplifierDamageMultiplier, 2);
  assert.equal(scene._amplifierFireRateMultiplier, 1);
  assert.equal(percent.length, 0, 'temporary Void Cannon does not leak a permanent stat modifier');
  assert.equal(updateTimedRunBuffs(scene, scene._amplifierExpiry - 1), false);
  assert.equal(updateTimedRunBuffs(scene, scene._amplifierExpiry), true);
  assert.equal(scene._amplifierDamageMultiplier, 1);
}

// Permanent boost/regen shop rewards alter the real authoritative stats and heat model.
{
  const statScene = {};
  const playerStats = new PlayerStats(statScene);
  const item = (tier, id) => SCRAPYARD_TIER_ITEMS[tier].find((entry) => entry.id === id);
  item('M1', 'thermal_plating').apply({ playerStats });
  item('M2', 'liquid_cooling').apply({ playerStats });
  item('M4', 'regen_core').apply({ playerStats });
  assert.equal(statScene.playerBoostMax, 125);
  assert.ok(Math.abs(statScene.playerBoostCooling - 0.6) < 1e-9);
  assert.equal(statScene.playerHPRegen, 130, 'Regen Core adds the full advertised 120 HP/min');

  const heat = { playerBoostHeat: 124, playerBoostMax: statScene.playerBoostMax,
    playerBoostCooling: statScene.playerBoostCooling, playerOverheated: false };
  updateBoostHeat(heat, true, 1000 / 60);
  assert.ok(Math.abs(heat.playerBoostHeat - 124.8) < 1e-9);
  assert.equal(heat.playerOverheated, false);
  updateBoostHeat(heat, true, 1000 / 60);
  assert.equal(heat.playerBoostHeat, 125);
  assert.equal(heat.playerOverheated, true);
  updateBoostHeat(heat, false, 1000);
  assert.equal(Math.round(heat.playerBoostHeat), 89, 'Liquid Cooling consumes its authoritative recovery stat');
}

// Scrapyard purchases synchronize both credit displays, preserve card identity,
// and close on the UI clock after the second purchase.
{
  let closeCallback = null;
  let closeDelay = null;
  let closeScope = null;
  let panelCredits = null;
  let purchaseLabel = null;
  let hudCredits = null;
  let flushed = 0;
  let closed = 0;
  const styleNode = () => ({ setStyle() {} });
  const hitZone = () => ({ removeAllListeners() {}, setInteractive() {} });
  const scene = {
    credits: 1430,
    hud: { updateCredits(value) { hudCredits = value; } },
    statLogger: { logCreditsSpent() {} },
    audio: { playScrapyardPurchase() {} },
    showFloatingText() {},
    resources: {
      timeout(callback, delay, scope) {
        closeCallback = callback;
        closeDelay = delay;
        closeScope = scope;
        return { destroy() {} };
      },
    },
    add: { text: () => ({ setOrigin() { return this; }, setAngle() { return this; } }) },
    upgradeManager: { flushQueuedSelections() { flushed++; } },
  };
  const panel = Object.create(ScrapyardPanel.prototype);
  Object.assign(panel, {
    scene,
    active: true,
    _purchaseCount: 0,
    _creditsText: { setText(value) { panelCredits = value; } },
    _purchaseLabel: { setText(value) { purchaseLabel = value; } },
    _drawCard() {},
    _timerEvent: null,
    _keyHandler: null,
    _pauseToken: { release() {} },
    _onClose: () => { closed++; },
    container: { add() {}, destroy() {} },
  });
  const makeCard = (id) => ({
    item: { id }, card: {}, hitZone: hitZone(), nameText: styleNode(),
    descText: styleNode(), costText: styleNode(), cx: 0, cy: 0, purchased: false,
  });
  const firstCard = makeCard('shield_boost');
  const secondCard = makeCard('xp_surge');
  const remainingCard = makeCard('shield_recharge');
  panel._cards = [firstCard, secondCard, remainingCard];

  panel._purchaseItem({ id: 'shield_boost', name: 'Shield Boost', cost: 550, apply() {} }, firstCard);
  panel._purchaseItem({ id: 'xp_surge', name: 'XP Surge', cost: 480, apply() {} }, secondCard);

  assert.equal(scene.credits, 400, '1430 - 550 - 480 leaves exactly 400 credits');
  assert.equal(hudCredits, 400, 'paused HUD is synchronized immediately');
  assert.equal(panelCredits, '400 CR');
  assert.equal(purchaseLabel, '2 / 2 purchased');
  assert.equal(firstCard.purchased, true);
  assert.equal(secondCard.purchased, true);
  assert.equal(remainingCard.purchased, false);
  assert.equal(closeDelay, 350);
  assert.equal(closeScope, 'ui', 'auto-close uses the clock that remains live while paused');
  closeCallback();
  assert.equal(panel.active, false);
  assert.equal(flushed, 1);
  assert.equal(closed, 1);
}

// Multiple level-ups earned behind the Scrapyard are never stacked or lost.
{
  const modalReasons = new Set([PauseReason.MODAL]);
  let shows = 0;
  let pauseAcquires = 0;
  const scene = {
    cutscenePlaying: false,
    scrapyard: { active: true },
    pauseManager: { has: (reason) => modalReasons.has(reason) },
    statLogger: { logUpgradeOffer() {} },
    time: { delayedCall() {} },
    tweens: { add() {} },
    player: {},
  };
  const manager = Object.create(UpgradeManager.prototype);
  Object.assign(manager, {
    scene,
    _pendingLevelUpSelections: 0,
    _pendingWeaponSelections: 0,
    cardUI: {
      active: false,
      show() { this.active = true; shows++; return true; },
      settleForPausedClock() {},
    },
    drawCards: () => [{ upgrade: { id: 'P01', rarity: 'COMMON' }, currentLevel: 0 }],
    _clearProgressionBanners() {},
    _acquireUpgradePause() { pauseAcquires++; },
    _releaseUpgradePause() {},
    checkSynergies() {},
  });

  manager.triggerCardSelection();
  manager.triggerCardSelection();
  manager.triggerCardSelection();
  assert.equal(shows, 0, 'no choice opens over the live Scrapyard');
  assert.equal(manager._pendingLevelUpSelections, 3);

  scene.scrapyard.active = false;
  modalReasons.clear();
  assert.equal(manager.flushQueuedSelections(), true);
  assert.equal(shows, 1);
  assert.equal(manager._pendingLevelUpSelections, 2);
  assert.equal(pauseAcquires, 1);

  manager.cardUI.active = false;
  manager.onCardSelected();
  assert.equal(shows, 2, 'the next earned choice opens only after the first is selected');
  assert.equal(manager._pendingLevelUpSelections, 1);
  manager.cardUI.active = false;
  manager.onCardSelected();
  assert.equal(shows, 3);
  assert.equal(manager._pendingLevelUpSelections, 0);

  const guardedUI = Object.create(UpgradeCardUI.prototype);
  guardedUI.active = true;
  assert.equal(guardedUI.show([]), false, 'a live card screen cannot be overwritten');
}

// Runtime combat consumes the exact advertised amplifier multipliers.
{
  const manager = Object.create(WeaponManager.prototype);
  manager.scene = {
    playerCooldown: 0,
    playerDamage: 10,
    playerCritMult: 1.5,
    _amplifierActive: true,
    _amplifierDamageMultiplier: 1.8,
    _amplifierFireRateMultiplier: 1.4,
    upgradeManager: null,
  };
  assert.equal(manager.getCooldownMultiplier(), 1 / 1.4);
  assert.equal(manager.getFinalDamage(false), 10, 'run damage is centralized in CombatResolver');
}

// Both projectile/finalized and direct/base catalogue damage receive one amplifier multiplier.
{
  const makeTarget = (hp = 100) => {
    const data = new Map([['hp', hp]]);
    return { active: true, getData: (key) => data.get(key), setData: (key, value) => data.set(key, value) };
  };
  const scene = {
    _amplifierActive: true,
    _amplifierDamageMultiplier: 1.8,
    playerCritMult: 1.5,
    scoreManager: { recordShot() {}, recordHit() {} },
    statLogger: { logAttack() {} },
    events: { emit() {} },
  };
  const projectileTarget = makeTarget();
  const directTarget = makeTarget();
  assert.equal(resolvePlayerDamage(scene, projectileTarget, {
    weaponId: 'W01', attackId: 'w01-real-path', finalDamage: 10,
  }).appliedDamage, 18);
  assert.equal(resolvePlayerDamage(scene, directTarget, {
    weaponId: 'W14', attackId: 'w14-real-path', baseDamage: 10, critEligible: false,
  }).appliedDamage, 18);
}

// Every unlockable ground-drop type has an observable collection effect.
{
  const collectedXP = [];
  const scene = {
    time: { now: 500 },
    audio: { playPickup() {} },
    xpManager: {
      collectAllOrbs: () => 75,
      addXP: (amount, source) => collectedXP.push([amount, source]),
    },
    credits: 10,
    hud: { updateCredits(value) { scene.lastCredits = value; } },
    player: { x: 0, y: 0 },
    showFloatingText() {},
  };
  const manager = new GroundDropManager(scene, () => 0.5);
  manager._playCollectBurst = () => {};
  manager._collectDrop({ type: 'magnet', sprite: null });
  assert.equal(scene._dropFireRateBoostActive, undefined);
  manager._collectDrop({ type: 'boost', sprite: null });
  assert.equal(scene._dropFireRateBoostActive, true);
  assert.equal(scene._dropFireRateMultiplier, 1.3);
  manager._collectDrop({ type: 'elite_shard', sprite: null });
  assert.deepEqual(collectedXP.pop(), [100, 'eliteShard']);
  assert.equal(scene.credits, 110);
  assert.equal(scene.lastCredits, 110);
  assert.equal(updateTimedRunBuffs(scene, 10499), false);
  assert.equal(updateTimedRunBuffs(scene, 10500), true);
  assert.equal(scene._dropFireRateBoostActive, false);

  const enemyData = new Map([
    ['hp', 20], ['isBoss', false], ['enemyType', 'grunt'], ['isElite', false], ['faction', 'ufo'],
  ]);
  const enemy = {
    active: true, x: 5, y: 6,
    getData: (key) => enemyData.get(key),
    setData(key, value) { enemyData.set(key, value); return this; },
    setActive(value) { this.active = value; return this; },
    setVisible() { return this; },
    destroy() { this.destroyed = true; this.active = false; },
  };
  const fragment = { setScale() { return this; }, setDepth() { return this; }, setAlpha() { return this; }, destroy() {} };
  let removed = 0;
  const bombScene = {
    enemies: { getChildren: () => [enemy] },
    audio: { playPickup() {}, playEnemyDeath() {} },
    scoreManager: {
      score: 0, scoreMultiplier: 1,
      recordShot() {}, recordHit() {}, getStreakMultiplier: () => 1,
      addKill() { this.score += 10; return 10; },
    },
    events: { emit() {} },
    explosions: { play() {} },
    textures: { exists: () => false },
    add: { image: () => fragment },
    tweens: { add() {} },
    waveManager: { currentWave: 1, onEnemyRemoved: () => { removed++; } },
    cameraFX: { flash() {}, shake() {}, recordKill() {}, _recentKillTimestamps: [] },
  };
  const bombManager = new GroundDropManager(bombScene, () => 0.5);
  bombManager._playCollectBurst = () => {};
  bombManager._collectDrop({ type: 'bomb', sprite: null });
  assert.equal(enemyData.get('hp'), 0);
  assert.equal(enemy.destroyed, true);
  assert.equal(removed, 1);
  assert.equal(bombScene.scoreManager.score, 10, 'bomb kill keeps the canonical score path');
}

// Touch Blink uses the same guarded gameplay action as keyboard Blink.
{
  let delayed = 0;
  const scene = {
    blinkUnlocked: true,
    blinkOnCooldown: false,
    controlsLocked: false,
    cutscenePlaying: false,
    player: { rotation: Math.PI / 2, x: 10, y: 20 },
    time: { delayedCall: () => { delayed++; } },
  };
  assert.equal(triggerBlink(scene), true);
  assert.equal(scene.player.x, 210);
  assert.equal(scene.blinkOnCooldown, true);
  assert.equal(delayed, 1);
  assert.equal(triggerBlink(scene), false);
}

// Reduced-motion camera methods are inert while static state feedback remains available.
{
  let shakes = 0;
  const fx = Object.create(CameraFXManager.prototype);
  fx.reducedMotion = true;
  fx.camera = { shake: () => { shakes++; }, flash: () => { shakes++; } };
  fx.scene = { pauseManager: { acquire: () => { shakes++; } } };
  fx.shake(100, 0.1);
  fx.flash(100);
  fx.hitStop(100);
  assert.equal(shakes, 0);
}

// Static wiring guards the complete keyboard/touch/flow surface.
{
  const source = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
  const menu = source('src/scenes/MenuScene.js');
  const starter = source('src/scenes/StarterSelectScene.js');
  const upgrade = source('src/ui/UpgradeCardUI.js');
  const runLoad = source('src/scenes/RunLoadScene.js');
  const results = source('src/scenes/ResultsScene.js');
  const game = source('src/scenes/GameScene.js');
  const player = source('src/scenes/GameScenePlayer.js');
  const pause = source('src/ui/PauseMenu.js');
  const scrapyard = source('src/ui/ScrapyardPanel.js');
  const dialogue = source('src/narrative/DialogueBox.js');
  const accessibility = source('src/systems/AccessibilitySettings.js');
  assert.match(menu, /beginAttempt/);
  assert.doesNotMatch(menu, /keydown-D/);
  assert.match(starter, /Digit\(\[1-3\]\)/);
  assert.match(upgrade, /_selectCardIndex/);
  assert.match(runLoad, /_onRetryKey/);
  assert.match(results, /RETURN TO MENU/);
  assert.match(game, /__touchGameAction/);
  assert.match(player, /touchBoostHeld/);
  assert.match(pause, /for \(let p = 0; p < 4; p\+\+\)/);
  assert.doesNotMatch(scrapyard, /removePercent\?\.\('playerFireRate', 0\.5\)/);
  assert.match(scrapyard, /event\.key === 'Escape'/);
  assert.match(dialogue, /reducedMotion \? 0 : DIALOGUE_BOX_UI_DELAYS\.INPUT_GRACE/);
  assert.match(dialogue, /if \(isReducedMotion\(this\.scene\)\)/);
  assert.match(starter, /showChoiceDetail/);
  assert.match(upgrade, /showChoiceDetail/);
  assert.match(accessibility, /choice-detail-panel/);
}

console.log('Stage 7 game-flow, daily-run, accessibility, touch, and reward-integrity checks passed.');

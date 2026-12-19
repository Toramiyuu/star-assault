import { getWeaponDefinition, getWeaponLevelMechanics } from '../config/weaponCatalogue.js';
import { createTargetHitId, registerPlayerAttack, resolvePlayerDamage } from '../systems/CombatResolver.js';
import { getRunStream } from '../systems/RunRngService.js';

export class WeaponSubsystem {
  constructor(scene, manager, id) {
    this.scene = scene;
    this.manager = manager;
    this.id = id;
    this.level = 0;
    this.lastFireTime = 0;
    this.active = true;
    this.evolved = false;
    this._synergyEffects = new Map();
    this._ownedTimers = new Set();
    this._ownedTweens = new Set();
    this._ownedObjects = new Set();
    this._destroyed = false;
    this.random = getRunStream(scene, `weapons/${id}`);
    this.cosmeticRandom = getRunStream(scene, `weapons/${id}/cosmetic`);
  }

  getBaseInterval() {
    return this.getEffectiveMechanics().intervalMs ?? 1000;
  }

  getInterval() {
    return this.getBaseInterval() * this.manager.getCooldownMultiplier();
  }

  setLevel(level) {
    const maxLevel = getWeaponDefinition(this.id)?.maxLevel ?? 4;
    this.level = Math.max(1, Math.min(Number(level) || 1, maxLevel));
    this.onLevelChanged(this.level);
    return this.level;
  }

  getBaseMechanics(level = this.level) {
    return getWeaponLevelMechanics(this.id, level) || {};
  }

  getEffectiveMechanics(level = this.level) {
    const mechanics = { ...this.getBaseMechanics(level) };
    if (this.evolved) this._mergeMechanicEffects(mechanics, getWeaponDefinition(this.id)?.evolution?.effects);
    for (const effects of this._synergyEffects.values()) this._mergeMechanicEffects(mechanics, effects);
    return mechanics;
  }

  _mergeMechanicEffects(mechanics, effects = {}) {
    const multipliers = {
      damageMultiplier: 'dmg', radiusMultiplier: 'radius', orbitSpeedMultiplier: 'orbitSpeed',
      boltDamageMultiplier: 'boltDamage', chainRangeMultiplier: 'chainRange',
    };
    for (const [key, value] of Object.entries(effects || {})) {
      const target = multipliers[key];
      if (target) mechanics[target] = (mechanics[target] ?? 0) * value;
      else if (typeof value === 'number') mechanics[key] = (mechanics[key] ?? 0) + value;
      else mechanics[key] = value;
    }
    return mechanics;
  }

  onEvolution() {
    if (this.evolved) return false;
    this.evolved = true;
    this.onLevelChanged(this.level);
    return true;
  }

  applySynergy(synergyId, effects) {
    if (!synergyId || this._synergyEffects.has(synergyId)) return false;
    this._synergyEffects.set(synergyId, Object.freeze({ ...(effects || {}) }));
    this.onLevelChanged(this.level);
    return true;
  }

  hasSynergy(synergyId) {
    return this._synergyEffects.has(synergyId);
  }

  resetProgressionEffects() {
    this.evolved = false;
    this.resetSynergyEffects();
  }

  resetSynergyEffects() {
    this._synergyEffects.clear();
    this.onLevelChanged(this.level);
  }

  onLevelChanged(level) {
    // Override per weapon
  }

  update(time, delta) {
    if (!this.active) return;
    const interval = this.getInterval();
    if (time - this.lastFireTime >= interval) {
      // Skip firing when there are no enemies nearby — saves bullets + SFX in
      // empty space (playtest 2026-04-24). Weapons that intentionally fire
      // without targets (auras, zone-denial traps) can override
      // _firesWithoutTarget() to return true.
      if (!this._firesWithoutTarget() && !this._anyEnemyInViewport()) {
        return;
      }
      this.lastFireTime = time;
      this.fire(time);
    }
  }

  // Override to return true if this weapon should fire even with no enemies
  // present (e.g. persistent aura-style weapons where the aura exists regardless).
  _firesWithoutTarget() { return false; }

  _anyEnemyInViewport(margin = 250) {
    const cam = this.scene?.cameras?.main;
    const enemies = this.scene?.enemies?.getChildren?.();
    if (!cam || !enemies) return true; // fail-open — preserve current behavior
    const wv = cam.worldView;
    const minX = wv.x - margin, maxX = wv.x + wv.width + margin;
    const minY = wv.y - margin, maxY = wv.y + wv.height + margin;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;
      if (e.x >= minX && e.x <= maxX && e.y >= minY && e.y <= maxY) return true;
    }
    // Also count active bosses as valid targets even if they're partially off-screen
    const boss = this.scene.boss;
    if (boss?.aaxBoss?.sprite?.active) return true;
    if (boss?._activeAreaBoss?.sprite?.active) return true;
    return false;
  }

  fire(time) {
    // Override per weapon
  }

  drawEffects(graphics, time) {
    // Override for continuous rendering (lasers, vortexes)
  }

  /** Ratio of current playerDamage to base (10). Used to scale weapon damage. */
  getDamageMultiplier() {
    return (this.scene.playerDamage || 10) / 10;
  }

  spawnBullet(x, y, vx, vy, opts = {}) {
    // Auto-tag bullets with weapon ID for per-weapon damage tracking
    if (!opts.weaponId) opts.weaponId = this.id;
    return this.manager.spawnBullet(x, y, vx, vy, opts);
  }

  beginAttack() {
    return this.manager.beginAttack?.(this.id) || registerPlayerAttack(this.scene, this.id);
  }

  resolveDamage(target, context = {}) {
    const resolvedContext = { ...context, weaponId: context.weaponId || this.id };
    return this.manager.resolveDamage?.(target, resolvedContext)
      || resolvePlayerDamage(this.scene, target, resolvedContext);
  }

  createHitId(attackId, target, suffix = '') {
    return createTargetHitId(attackId, target, suffix);
  }

  getEnemiesInRadius(cx, cy, radius) {
    return this.manager.getEnemiesInRadius(cx, cy, radius);
  }

  getClosestEnemy(origin = this.scene.player, excludedEnemies = [], excludedIds = []) {
    if (!origin || (origin === this.scene.player && !origin.active)) return null;
    const excluded = new Set(excludedEnemies || []);
    const ids = new Set(excludedIds || []);
    const targetId = (enemy) => enemy?.getData?.('enemyId') ?? enemy?.getData?.('id') ?? enemy?.id ?? enemy?.name;
    const valid = (enemy) => {
      if (!enemy?.active || excluded.has(enemy) || ids.has(targetId(enemy))) return false;
      const hp = enemy.getData?.('hp');
      return hp == null || hp > 0;
    };
    let closest = null;
    let minDist = Infinity;
    this.scene.enemies.getChildren().forEach((e) => {
      if (!valid(e)) return;
      const d = Math.hypot(e.x - origin.x, e.y - origin.y);
      if (d < minDist) { minDist = d; closest = e; }
    });
    const boss = this.scene.boss;
    if (boss?.active && valid(boss.aaxBoss?.sprite)) {
      const d = Math.hypot(boss.aaxBoss.sprite.x - origin.x, boss.aaxBoss.sprite.y - origin.y);
      if (d < minDist) { minDist = d; closest = boss.aaxBoss.sprite; }
    }
    // Area bosses (boss_01, boss_02, boss_03)
    const areaBoss = boss?._activeAreaBoss;
    if (areaBoss && !areaBoss._isDead && valid(areaBoss.sprite)) {
      const d = Math.hypot(areaBoss.sprite.x - origin.x, areaBoss.sprite.y - origin.y);
      if (d < minDist) { minDist = d; closest = areaBoss.sprite; }
    }
    return closest;
  }

  onCreate() {
    // Override
  }

  onDestroy() {
    this._disposeOwnedResources();
  }

  _trackTimer(timer) {
    if (!timer || this._destroyed) {
      timer?.remove?.(false);
      return timer;
    }
    if (this._ownedTimers.has(timer)) return timer;
    this._ownedTimers.add(timer);
    const originalRemove = timer.remove?.bind(timer);
    if (originalRemove) {
      timer.remove = (...args) => {
        this._ownedTimers.delete(timer);
        return originalRemove(...args);
      };
    }
    const callback = timer.callback;
    if (typeof callback === 'function') {
      timer.callback = (...args) => {
        if (this._destroyed) return;
        try { return callback.apply(timer.callbackScope, args); }
        finally {
          if (!timer.loop && (timer.repeatCount ?? timer.repeat ?? 0) <= 0) {
            this._ownedTimers.delete(timer);
            originalRemove?.(false);
          }
        }
      };
    }
    return timer;
  }

  _trackTween(tween) {
    if (!tween || this._destroyed) {
      tween?.stop?.();
      tween?.remove?.();
      return tween;
    }
    if (this._ownedTweens.has(tween)) return tween;
    this._ownedTweens.add(tween);
    const forget = () => this._ownedTweens.delete(tween);
    tween.once?.('complete', forget);
    tween.once?.('stop', forget);
    tween.once?.('destroy', forget);
    const originalRemove = tween.remove?.bind(tween);
    if (originalRemove) tween.remove = (...args) => { forget(); return originalRemove(...args); };
    return tween;
  }

  _trackObject(object) {
    if (!object || this._destroyed) {
      object?.destroy?.();
      return object;
    }
    if (this._ownedObjects.has(object)) return object;
    this._ownedObjects.add(object);
    const originalDestroy = object.destroy?.bind(object);
    if (originalDestroy) object.destroy = (...args) => {
      this._ownedObjects.delete(object);
      return originalDestroy(...args);
    };
    return object;
  }

  _disposeOwnedResources() {
    if (this._destroyed) return false;
    this._destroyed = true;
    for (const timer of [...this._ownedTimers]) timer?.remove?.(false);
    for (const tween of [...this._ownedTweens]) { tween?.stop?.(); tween?.remove?.(); }
    for (const object of [...this._ownedObjects]) object?.destroy?.();
    this._ownedTimers.clear();
    this._ownedTweens.clear();
    this._ownedObjects.clear();
    return true;
  }
}

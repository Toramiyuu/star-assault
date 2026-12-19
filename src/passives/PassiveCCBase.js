/**
 * PassiveCCBase.js — Base class for all passive CC abilities.
 *
 * NOT extending WeaponSubsystem — passives don't use WeaponManager's
 * bullet pool or cooldown multiplier. Standalone lifecycle: onCreate,
 * update, drawEffects, onDestroy.
 */
export class PassiveCCBase {
  constructor(scene, manager) {
    this.scene = scene;
    this.manager = manager; // PassiveCCManager instance
    this.level = 0;
    this.active = true;
  }

  setLevel(level) {
    this.level = level;
    this.onLevelChanged(level);
  }

  onLevelChanged(level) {}

  update(time, delta) {}

  drawEffects(graphics, time) {}

  onCreate() {}

  onDestroy() {}

  beginAttack(source = 'passive') {
    return this.manager.beginAttack(this.id || source);
  }

  resolveDamage(target, context = {}) {
    const weaponId = context.weaponId || this.id || 'passive';
    return this.manager.resolveDamage(target, { ...context, weaponId });
  }
}

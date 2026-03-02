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
}

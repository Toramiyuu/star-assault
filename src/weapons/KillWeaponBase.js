/**
 * KillWeaponBase.js - Base class for all Kill-category weapons (K01-K08)
 *
 * Kill weapons are behavior-driven systems that are activated by UpgradeManager
 * and updated each frame by WeaponManager. Each weapon implements its own
 * onActivate/onDeactivate/onLevelUp/onUpdate methods.
 *
 * Unlike WeaponSubsystem (which uses physics bullets), Kill weapons manage
 * their own visual objects (Graphics circles, tweens, timers) and have
 * behavior-evolving levels rather than stat inflation.
 */
export class KillWeaponBase {
  constructor(scene) {
    this.scene = scene;
    this.level = 0;
    this.active = false;
    /**
     * ACT button cooldown in ms after onActivateButton() fires.
     * 0 = weapon self-manages state (Ripcord, Molt); bypass global cooldown.
     * Subclasses override in constructor to set weapon-specific cooldown.
     */
    this.activateCooldown = 8000;
  }

  /**
   * Activate this weapon in the given scene.
   * Called by WeaponManager.activateKill() on first pick-up.
   * @param {Phaser.Scene} scene
   */
  activate(scene) {
    this.scene = scene;
    this.active = true;
    this.onActivate();
  }

  /**
   * Deactivate this weapon (e.g., scene shutdown).
   */
  deactivate() {
    this.active = false;
    this.onDeactivate();
  }

  /**
   * Called by UpgradeManager when the player levels up this weapon.
   * @param {number} n - new level (1-3)
   */
  setLevel(n) {
    this.level = n;
    this.onLevelUp(n);
  }

  /**
   * Called every frame by WeaponManager.update().
   * @param {number} delta - ms since last frame
   */
  update(delta) {
    if (this.active) this.onUpdate(delta);
  }

  // ---- Override hooks ----

  /** Called when weapon becomes active for the first time. */
  onActivate() {}

  /** Called when weapon is deactivated (scene shutdown, game over). */
  onDeactivate() {}

  /** Called when level changes. Default: noop — override for behavior evolution. */
  onLevelUp(n) {}

  /** Called each frame while active. */
  onUpdate(delta) {}
}

/**
 * ControlWeaponBase.js - Base class for all Control-category weapons (C01-C08)
 *
 * Control weapons change enemy movement or behavior (orbit, scramble, override,
 * stick/wall, etc). They are activated by UpgradeManager and updated each
 * frame by WeaponManager.
 *
 * Mirrors KillWeaponBase. Active-button weapons additionally implement
 * triggerActive() which WeaponManager routes from the player action button.
 */
export class ControlWeaponBase {
  constructor(scene) {
    this.scene = scene;
    this.level = 0;
    this.active = false;
  }

  /**
   * Activate this weapon in the given scene.
   * Called by WeaponManager.activateControl() on first pick-up.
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

  /**
   * Called when the player presses the active action button while this
   * weapon is at the front of the activeWeaponQueue.
   * Only relevant for active-button weapons (C03, C04, C08).
   */
  triggerActive() {}

  // ---- Override hooks ----

  /** Called when weapon becomes active for the first time. */
  onActivate() {}

  /** Called when weapon is deactivated (scene shutdown, game over). */
  onDeactivate() {}

  /** Called when level changes. Override for behavior evolution. */
  onLevelUp(n) {}

  /** Called each frame while active. */
  onUpdate(delta) {}
}

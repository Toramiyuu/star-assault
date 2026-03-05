import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W08 SeekerWand — rapid single homing shots toward nearest enemy (VS Magic Wand-style).
 *
 * Fires one bullet toward the nearest enemy at a very fast rate (600-200ms).
 * Simple direct-aim — no mid-flight homing required.
 * Evolution (L5 + PS08): bullets pierce once (pierce:1).
 */
export class W08_SeekerWand extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    this._intervals = [600, 500, 400, 300, 200];
  }

  getBaseInterval() {
    return this._intervals[(this.level - 1)] ?? 600;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;

    const target = this.manager.getClosestEnemy();
    if (!target) return;

    const speed = 550;
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const vx = (dx / len) * speed;
    const vy = (dy / len) * speed;

    this.spawnBullet(player.x, player.y, vx, vy, {
      textureKey: 'weapon_icon_W08',
      noRotation: true,
      scale: 0.12,
      pierce: this.evolved ? 1 : 0,
    });
  }

  onEvolution() {
    this.evolved = true;
    console.log('[W08_SeekerWand] Evolved — piercing bullets');
  }
}

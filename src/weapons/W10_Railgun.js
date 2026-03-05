import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W10 Railgun — facing-direction piercing shot (Survivor.io Revolver-style).
 *
 * The FIRST directional weapon — reads scene.facingAngle to fire in the direction
 * the player is moving. When stationary, defaults to upward (-PI/2).
 * Fires a single high-damage bullet with pierce:99 (hits all enemies in line).
 * Evolution (L5 + PS10): damage doubled and bullet speed increased to 1500.
 */
export class W10_Railgun extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    this._intervals = [2500, 2200, 1800, 1400, 1000];
    this._damages = [40, 50, 65, 80, 100];
  }

  getBaseInterval() {
    return this._intervals[(this.level - 1)] ?? 2500;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;

    // Read facing direction — default upward if not set
    const angle = this.scene.facingAngle ?? -Math.PI / 2;
    const speed = this.evolved ? 1500 : 1200;
    const dmg = this._damages[(this.level - 1)] ?? 40;
    const effectiveDmg = this.evolved ? dmg * 2 : dmg;

    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;

    this.spawnBullet(player.x, player.y, vx, vy, {
      textureKey: 'weapon_icon_W10',
      noRotation: true,
      scale: 0.18,
      pierce: 99,
      damage: effectiveDmg,
    });
  }

  onEvolution() {
    this._damages = [80, 100, 130, 160, 200];
    this.evolved = true;
    console.log('[W10_Railgun] Evolved — doubled damage, 1500 speed');
  }
}

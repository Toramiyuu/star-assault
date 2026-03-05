import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W01 PulseRing — omnidirectional ring of bullets (Survivor.io Lightchaser-style).
 *
 * Fires a ring of 8/8/12/12/16 bullets in all directions every 600-300ms.
 * Evolution (L5 + PS01): adds knockback to nearby enemies on each ring fire.
 */
export class W01_PulseRing extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    this._intervals = [600, 550, 480, 400, 300];
    this._counts = [8, 8, 12, 12, 16];
    this._speeds = [350, 365, 380, 400, 420];
  }

  getBaseInterval() {
    return this._intervals[(this.level - 1)] ?? 600;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;

    const count = this._counts[(this.level - 1)] ?? 8;
    const speed = this._speeds[(this.level - 1)] ?? 350;

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      this.spawnBullet(player.x, player.y, vx, vy, {
        textureKey: 'weapon_icon_W01',
        noRotation: true,
        scale: 0.12,
      });
    }

    // Evolution: knockback nearby enemies on ring fire
    if (this.evolved) {
      const nearby = this.manager.getEnemiesInRadius(player.x, player.y, 80);
      for (const e of nearby) {
        if (!e.body) continue;
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        const force = 200;
        e.body.setVelocity(
          (e.body.velocity.x ?? 0) + (dx / len) * force,
          (e.body.velocity.y ?? 0) + (dy / len) * force
        );
      }
    }
  }

  onEvolution() {
    this.evolved = true;
    console.log('[W01_PulseRing] Evolved — knockback ring activated');
  }
}

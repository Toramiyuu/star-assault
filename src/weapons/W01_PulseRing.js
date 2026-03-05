import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W01 PulseRing — omnidirectional ring of bullets (Survivor.io Lightchaser-style).
 *
 * L1:  6 bullets, 1000ms, 10 dmg
 * L2:  9 bullets,  750ms, 14 dmg
 * L3: 12 bullets,  500ms, 20 dmg — dense storm every 0.5s
 */
export class W01_PulseRing extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    this._intervals = [1000, 750, 500];
    this._counts    = [6, 9, 12];
    this._speeds    = [340, 370, 415];
    this._damages   = [10, 14, 20];
  }

  getBaseInterval() {
    return this._intervals[(this.level - 1)] ?? 1000;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;

    const count = this._counts[(this.level - 1)] ?? 5;
    const speed = this._speeds[(this.level - 1)] ?? 340;
    const dmg   = this._damages[(this.level - 1)] ?? 8;

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      this.spawnBullet(player.x, player.y, vx, vy, {
        textureKey: 'weapon_icon_W01',
        noRotation: true,
        scale: 0.10,
        damage: dmg,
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

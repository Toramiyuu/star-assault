import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W01 PulseRing — omnidirectional ring of bullets (Survivor.io Lightchaser-style).
 *
 * L1:  5 bullets, 1000ms, 8 dmg  — sparse ring, deliberate pace
 * L2:  6 bullets,  850ms, 10 dmg
 * L3:  8 bullets,  700ms, 12 dmg — visibly more bullets
 * L4: 10 bullets,  550ms, 15 dmg
 * L5: 14 bullets,  400ms, 20 dmg — dense storm every 0.4s
 * Evolution: knockback nearby enemies on each ring fire.
 */
export class W01_PulseRing extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    this._intervals = [1000, 850, 700, 550, 400];
    this._counts    = [5, 6, 8, 10, 14];
    this._speeds    = [340, 355, 370, 390, 415];
    this._damages   = [8, 10, 12, 15, 20];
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

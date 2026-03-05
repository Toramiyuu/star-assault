import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W04 ExtinctionPulse — full-screen AoE wipe on long cooldown (Troll Bomb-style).
 *
 * L1: 12s cooldown, 30 dmg,  1 shockwave ring
 * L2: 11s cooldown, 40 dmg,  1 shockwave ring
 * L3:  9.5s cooldown, 55 dmg, 2 concentric shockwave rings
 * L4:  8s cooldown, 70 dmg,  2 rings + brighter flash
 * L5:  6s cooldown, 90 dmg,  3 rings + full white flash
 * Evolution: surviving enemies slowed 50% for 2s.
 */
export class W04_ExtinctionPulse extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    this._intervals  = [12000, 11000, 9500, 8000, 6000];
    this._damages    = [30, 40, 55, 70, 90];
    this._ringCounts = [1, 1, 2, 2, 3]; // visual shockwave rings per level
  }

  getBaseInterval() {
    return this._intervals[(this.level - 1)] ?? 12000;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;

    const dmg   = this._damages[(this.level - 1)] ?? 30;
    const rings  = this._ringCounts[(this.level - 1)] ?? 1;

    // Full-screen AoE (2000px radius covers 1080x1920 screen)
    this.manager.damageEnemiesInRadius(player.x, player.y, 2000, dmg);

    // Camera flash — more intense at higher levels
    const flashIntensity = 150 + rings * 35; // 185/185/220/220/255
    this.scene.cameras.main.flash(200 + rings * 40, flashIntensity, flashIntensity, 255);

    // Expanding shockwave rings — more rings at higher levels
    for (let r = 0; r < rings; r++) {
      const delay = r * 80; // stagger rings
      this.scene.time.delayedCall(delay, () => {
        if (!player.active) return;
        const ring = this.scene.add.circle(player.x, player.y, 60, 0xaaddff, 0.0)
          .setStrokeStyle(3 + r, 0x88ccff).setDepth(25);
        this.scene.tweens.add({
          targets: ring,
          scaleX: 12 - r * 2,
          scaleY: 12 - r * 2,
          alpha: 0,
          duration: 500,
          ease: 'Quad.easeOut',
          onComplete: () => { if (ring?.scene) ring.destroy(); },
        });
      });
    }

    // Sprite visual: weapon icon expands from player
    const img = this.scene.add.image(player.x, player.y, 'weapon_icon_W04')
      .setScale(0.5).setDepth(25).setAlpha(0.85);
    this.scene.tweens.add({
      targets: img,
      scaleX: 4.0,
      scaleY: 4.0,
      alpha: 0,
      duration: 500,
      ease: 'Quad.easeOut',
      onComplete: () => { if (img?.scene) img.destroy(); },
    });

    // Evolution: slow surviving enemies
    if (this.evolved) {
      const survivors = this.manager.getEnemiesInRadius(player.x, player.y, 2000);
      for (const e of survivors) {
        if (!e.active || !e.body) continue;
        const origVx = e.body.velocity.x;
        const origVy = e.body.velocity.y;
        e.body.setVelocity(origVx * 0.5, origVy * 0.5);
        // Restore speed after 2s
        this.scene.time.delayedCall(2000, () => {
          if (e.active && e.body) {
            e.body.setVelocity(origVx, origVy);
          }
        });
      }
    }
  }

  onEvolution() {
    this.evolved = true;
    console.log('[W04_ExtinctionPulse] Evolved — EMP stun after pulse');
  }
}

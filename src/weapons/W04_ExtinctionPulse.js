import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W04 ExtinctionPulse — full-screen AoE wipe on long cooldown (Troll Bomb-style).
 *
 * Uses a 2000px radius to cover the entire 1080x1920 screen.
 * Visual: white camera flash on fire.
 * Evolution (L5 + PS04): EMP stun — surviving enemies are slowed 50% for 2s.
 */
export class W04_ExtinctionPulse extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    this._intervals = [12000, 11000, 9500, 8000, 6000];
    this._damages = [30, 40, 55, 70, 90];
  }

  getBaseInterval() {
    return this._intervals[(this.level - 1)] ?? 12000;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;

    const dmg = this._damages[(this.level - 1)] ?? 30;

    // Full-screen AoE (2000px radius covers 1080x1920 screen)
    this.manager.damageEnemiesInRadius(player.x, player.y, 2000, dmg);

    // Camera flash
    this.scene.cameras.main.flash(200, 255, 255, 255);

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

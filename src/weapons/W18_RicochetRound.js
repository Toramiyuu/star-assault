/**
 * W18 RicochetRound — VS Runetracer / Infinite-pierce wall-bouncing bullet
 *
 * Fires a bullet in a random direction with near-infinite pierce (pierce:999).
 * The bullet bounces off all 4 screen edges using manual velocity reflection.
 *
 * Levels:
 *   L1: 1500ms, 3000ms lifetime, 1 bullet, 30 dmg
 *   L2: 1200ms, 3500ms lifetime, 1 bullet, 50 dmg
 *   L3:  900ms, 4200ms lifetime, 2 bullets (opposite), 75 dmg
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
// GAME import removed — wall bounce now uses camera.worldView (Phase 18-02)

const WALL_MARGIN  = 20;

export class W18_RicochetRound extends WeaponSubsystem {
  getBaseInterval() {
    return this.getEffectiveMechanics().intervalMs;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;
    this.scene.audio?.playWeaponRicochet?.();

    const mechanics = this.getEffectiveMechanics();
    const lifetime = mechanics.lifetimeMs;
    const count = mechanics.count;
    const baseAngle = this.random() * Math.PI * 2;

    for (let n = 0; n < count; n++) {
      const angle = baseAngle + (n * (Math.PI * 2 / count)); // evenly spread
      this._fireRound(player, angle, lifetime);
    }
  }

  _fireRound(player, angle, lifetime) {
    const mechanics = this.getEffectiveMechanics();
    const dmg = mechanics.dmg;
    const vx = Math.cos(angle) * mechanics.speed;
    const vy = Math.sin(angle) * mechanics.speed;

    const useLudo = this.scene.textures.exists('w18_ricochet');
    const bullet = this.spawnBullet(player.x, player.y, vx, vy, {
      textureKey: useLudo ? 'w18_ricochet' : 'cp_enemy_shot_1',
      frame: useLudo ? 0 : undefined,
      scale: useLudo ? 0.25 : 0.11,
      blendMode: Phaser.BlendModes.ADD,
      pierce: mechanics.pierce,
      damage: dmg,
      angularVelocity: 240,
      hitElement: 'energy',
    });

    if (!bullet) return;

    // Animate through spritesheet frames
    let mf = useLudo ? 0 : 1;
    const maxFrames = useLudo ? 16 : 5;
    const mTimer = this.scene.time.addEvent({
      delay: 50, loop: true,
      callback: () => {
        if (!bullet.active) { mTimer.remove(); return; }
        if (useLudo) {
          mf = (mf + 1) % maxFrames;
          bullet.setFrame(mf);
        } else {
          mf = (mf % 5) + 1;
          bullet.setTexture(`cp_enemy_shot_${mf}`);
        }
      },
    });
    bullet.setData('_w18AnimTimer', mTimer);

    // Bounce timer — velocity reflection on wall hit
    const bounceTimer = this.scene.time.addEvent({
      delay: 16,
      loop: true,
      callback: () => {
        if (!bullet.active) {
          bounceTimer.remove(false);
          return;
        }
        const body = bullet.body;
        if (!body) return;

        // Camera-relative wall bounce — ricochet off visible viewport edges
        const wv = this.scene.cameras.main.worldView;
        let bounced = false;
        if (bullet.x < wv.x + WALL_MARGIN || bullet.x > wv.x + wv.width - WALL_MARGIN) {
          body.setVelocityX(-body.velocity.x);
          bullet.x = Phaser.Math.Clamp(bullet.x, wv.x + WALL_MARGIN + 1, wv.x + wv.width - WALL_MARGIN - 1);
          bounced = true;
        }
        if (bullet.y < wv.y + WALL_MARGIN || bullet.y > wv.y + wv.height - WALL_MARGIN) {
          body.setVelocityY(-body.velocity.y);
          bullet.y = Phaser.Math.Clamp(bullet.y, wv.y + WALL_MARGIN + 1, wv.y + wv.height - WALL_MARGIN - 1);
          bounced = true;
        }
        if (bounced) {
          // Momentum: +10% damage per bounce
          const currentDmg = bullet.getData('damage') || 10;
          bullet.setData('damage', Math.round(currentDmg * (1 + mechanics.bounceDamageGrowth)));
          // Visual feedback for bounce power-up
          if (bullet.preFX) {
            bullet.preFX.clear();
            bullet.preFX.addGlow(0xffffff, 2, 0, false, 0.1, 8);
          }
          
          // Update rotation to match new velocity
          bullet.setRotation(Math.atan2(body.velocity.y, body.velocity.x) + Math.PI / 2);
          // Reset pierce count on bounce so it can hit the same enemies again
          bullet.setData('pierceCount', 0);
          // L4: spawn a small fragment on each wall bounce
          if (this.level >= 4) {
            const fragAngle = this.random() * Math.PI * 2;
            const fvx = Math.cos(fragAngle) * 400;
            const fvy = Math.sin(fragAngle) * 400;
            const frag = this.spawnBullet(bullet.x, bullet.y, fvx, fvy, {
              textureKey: useLudo ? 'w18_ricochet' : 'cp_enemy_shot_3',
              frame: useLudo ? 0 : undefined,
              scale: useLudo ? 0.15 : 0.07,
              blendMode: Phaser.BlendModes.ADD,
              pierce: 2,
              damage: Math.round(dmg * mechanics.fragmentDamageMultiplier),
              tint: 0xff6644,
            });
            if (frag) frag.setTint(0xff6644);
          }
        }
      },
    });
    bullet.setData('_w18BounceTimer', bounceTimer);

    // Override out-of-bounds destroy
    bullet.update = function () {
      // Intentionally empty — bounce timer manages wall checks
    };

    // Auto-destroy after lifetime
    const lifetimeTimer = this.scene.time.delayedCall(lifetime, () => {
      bounceTimer.remove(false);
      if (bullet?.active) {
        bullet.setActive(false).setVisible(false);
        if (bullet.body) bullet.body.enable = false;
      }
    });
    bullet.setData('_w18LifetimeTimer', lifetimeTimer);
  }
}

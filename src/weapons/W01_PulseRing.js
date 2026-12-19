import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W01 PulseRing — omnidirectional ring of bullets (Survivor.io Lightchaser-style).
 *
 * L1:  4 bullets, 1500ms, 2 pierce — starter ring
 * L2:  6 bullets, 1100ms, 2 pierce — solid coverage
 * L3:  8 bullets,  800ms, 2 pierce — dense storm
 * L4: 12 bullets,  600ms, 2 pierce, 45 DMG — SUPERNOVA RING: bullets explode on hit (60px splash)
 */
export class W01_PulseRing extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
  }

  getBaseInterval() {
    return this.getEffectiveMechanics().intervalMs;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;
    this.scene.audio?.playWeaponPulseRing?.();

    const mechanics = this.getEffectiveMechanics();
    const { count, speed, dmg, pierce, maxRange } = mechanics;

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      const bullet = this.spawnBullet(player.x, player.y, vx, vy, {
        textureKey: 'w01_pulse_ring',
        frame: 0,
        scale: this.level >= 4 ? 0.55 : 0.4,
        blendMode: Phaser.BlendModes.ADD,
        damage: dmg,
        pierce,
        hitElement: 'energy',
      });

      if (bullet) {
        const startX = player.x;
        const startY = player.y;
        const maxDist = maxRange;

        // Bullet will self-destruct after animation completes
        bullet.setTint(this.level >= 4 ? 0xffdd22 : 0xffaa44);
        let mf = 0;
        const mTimer = this.scene.time.addEvent({
          delay: 73, loop: true,
          callback: () => {
            if (!bullet.active) { mTimer.remove(); return; }

            // Range check
            const dist = Phaser.Math.Distance.Between(bullet.x, bullet.y, startX, startY);
            if (dist > maxDist) {
              mTimer.remove();
              bullet.setActive(false).setVisible(false);
              if (bullet.body) bullet.body.enable = false;
              return;
            } else if (dist > maxDist * 0.7) {
              // Fade out as it reaches range limit
              bullet.setAlpha(1 - (dist - maxDist * 0.7) / (maxDist * 0.3));
            } else {
              bullet.setAlpha(1); // Ensure full alpha if within range
            }

            mf = (mf + 1) % 36;
            bullet.setFrame(mf);
            if (mf === 35) { // Last frame of animation
              mTimer.remove();
              bullet.setActive(false).setVisible(false);
              if (bullet.body) bullet.body.enable = false;
            }
          },
        });
        bullet.setData('_w01AnimTimer', mTimer);
      }

      // L4: tag bullet for splash damage on hit
      if (bullet && this.level >= 4) {
        bullet.setData('splash', true);
        bullet.setData('splashRadius', mechanics.splashRadius);
        bullet.setData('splashDamage', Math.round(dmg * mechanics.splashMultiplier));
      }
    }

    // Evolution: knockback nearby enemies on ring fire
    if (mechanics.knockback) {
      const nearby = this.manager.getEnemiesInRadius(player.x, player.y, mechanics.knockbackRadius);
      for (const e of nearby) {
        if (!e.body) continue;
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        const force = mechanics.knockback;
        e.body.setVelocity(
          (e.body.velocity.x ?? 0) + (dx / len) * force,
          (e.body.velocity.y ?? 0) + (dy / len) * force
        );
      }
    }
  }

  onEvolution() {
    return super.onEvolution();
  }
}

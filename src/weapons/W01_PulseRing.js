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
    this.evolved = false;
    // L2 nerfs (playtest 2026-04-23): "crazy OP" — reduced dmg 20->15, count 6->5, interval 1100->1300.
    // L1 slight buff (12->15) for starter parity with W06 (now 2-dart starter).
    this._intervals = [1500, 1300, 800, 600];
    this._counts    = [4, 5, 8, 12];
    this._speeds    = [300, 330, 370, 420];
    this._damages   = [15, 15, 32, 45];
    this._pierce    = 0;
  }

  getBaseInterval() {
    return this._intervals[(this.level - 1)] ?? 1000;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;
    this.scene.audio?.playWeaponPulseRing?.();

    const count = this._counts[(this.level - 1)] ?? 5;
    const speed = this._speeds[(this.level - 1)] ?? 340;
    const dmg   = this._damages[(this.level - 1)] ?? 8;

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
        pierce: this._pierce,
        hitElement: 'energy',
      });

      if (bullet) {
        const startX = player.x;
        const startY = player.y;
        const maxDist = 400;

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
      }

      // L4: tag bullet for splash damage on hit
      if (bullet && this.level >= 4) {
        bullet.setData('splash', true);
        bullet.setData('splashRadius', 60);
        bullet.setData('splashDamage', Math.round(dmg * 0.5));
      }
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

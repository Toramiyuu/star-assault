import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W10 Railgun — heavy tracking piercing shot.
 *
 * Homes toward nearest enemy like TrackerBolts but fires at ~45% the rate,
 * hits twice as wide, and pierces through 2 enemies. Heavier, slower turn
 * rate gives it a "heavy ordnance" feel vs TrackerBolts' nimble darts.
 *
 * L1: 1 slug, 3100ms, 50 dmg,  pierce 2
 * L2: 1 slug, 2200ms, 85 dmg,  pierce 2
 * L3: 2 slugs, 1550ms, 130 dmg, pierce 3 — twin railguns
 * L4: 2+1 slugs, 1100ms, 180 dmg, pierce 4 — ORBITAL STRIKE: twin + delayed 3rd
 */
export class W10_Railgun extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    // ~45% fire rate of TrackerBolts [1400,1000,700,500] → [3100,2200,1550,1100]
    this._intervals  = [3100, 2200, 1550, 1100];
    this._damages    = [50, 85, 130, 180];
    this._pierces    = [2, 2, 3, 4];
    this._beamCounts = [1, 1, 2, 2];
    this._speed      = 320; // same projectile speed as TrackerBolts
    this._turnRate   = 0.04; // radians per homing tick — slower than TrackerBolts for heavy feel
  }

  getBaseInterval() {
    return this._intervals[(this.level - 1)] ?? 3100;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;
    this.scene.audio?.playWeaponRailgun?.();

    const target = this.manager.getClosestEnemy();
    if (!target) return;

    const dmg = this._damages[(this.level - 1)] ?? 50;
    const effectiveDmg = this.evolved ? dmg * 2 : dmg;
    const pierce = this._pierces[(this.level - 1)] ?? 2;
    const beams = this._beamCounts[(this.level - 1)] ?? 1;
    const speed = this._speed;

    for (let b = 0; b < beams; b++) {
      // Offset for twin slugs at L3+
      const ox = beams > 1 ? (b === 0 ? -25 : 25) : 0;
      const stagger = b * 100;

      if (stagger > 0) {
        this.scene.time.delayedCall(stagger, () => {
          if (!player?.active) return;
          const t = this.manager.getClosestEnemy();
          if (!t) return;
          this._fireSlug(player, t, ox, speed, effectiveDmg, pierce);
        });
      } else {
        this._fireSlug(player, target, ox, speed, effectiveDmg, pierce);
      }
    }

    // L4 Orbital Strike: delayed 3rd heavy slug after 250ms
    if (this.level >= 4) {
      this.scene.time.delayedCall(250, () => {
        if (!player?.active) return;
        const t = this.manager.getClosestEnemy();
        if (!t) return;
        this._fireSlug(player, t, 0, speed, Math.round(effectiveDmg * 1.3), pierce + 1, 0xff4444);
      });
    }
  }

  _fireSlug(player, target, offsetX, speed, damage, pierce, tintOverride) {
    const dx = target.x - (player.x + offsetX);
    const dy = target.y - player.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const vx = (dx / len) * speed;
    const vy = (dy / len) * speed;

    const useLudo = this.scene.textures.exists('w10_railgun');
    const bullet = this.spawnBullet(player.x + offsetX, player.y, vx, vy, {
      textureKey: useLudo ? 'w10_railgun' : 'cp_missile3_fly_0',
      frame: useLudo ? 0 : undefined,
      scale: 0.54, // double width of TrackerBolts (0.27) — wider hitbox
      pierce,
      damage,
      hitElement: 'energy',
    });

    if (!bullet) return;

    if (tintOverride) bullet.setTint(tintOverride);

    // Wider physics body to match visual scale
    if (bullet.body) {
      bullet.body.setSize(bullet.width * 0.8, bullet.height * 0.8);
    }

    // Homing: steer toward nearest enemy every 50ms (slower turn rate than TrackerBolts)
    const turnRate = this._turnRate;
    const homingTimer = this.scene.time.addEvent({
      delay: 50,
      loop: true,
      callback: () => {
        if (!bullet.active) { homingTimer.remove(); return; }
        if (bullet.getData('_locked')) { 
          // Locked: maintain current velocity angle, homing disabled
          homingTimer.remove();
          bullet.setData('pierce', 999); // Post-hit infinite pierce
          return; 
        }

        // Find current nearest enemy for continuous retargeting
        const closest = this.manager.getClosestEnemy();
        if (!closest?.active) return;

        // Current velocity angle
        const curAngle = Math.atan2(bullet.body.velocity.y, bullet.body.velocity.x);
        // Desired angle toward target
        const targetAngle = Math.atan2(closest.y - bullet.y, closest.x - bullet.x);

        // Calculate shortest angle difference
        let diff = targetAngle - curAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;

        // Clamp turn to turnRate (heavy sluggish steering)
        const steer = Phaser.Math.Clamp(diff, -turnRate, turnRate);
        const newAngle = curAngle + steer;

        bullet.body.setVelocity(
          Math.cos(newAngle) * speed,
          Math.sin(newAngle) * speed,
        );
        // Rotate sprite to face travel direction
        bullet.setRotation(newAngle + Math.PI / 2);
      },
    });

    // Animate sprite frames
    let mf = 0;
    const maxFrames = useLudo ? 16 : 10;
    const animTimer = this.scene.time.addEvent({
      delay: 50,
      loop: true,
      callback: () => {
        if (!bullet.active) { animTimer.remove(); return; }
        mf = (mf + 1) % maxFrames;
        if (useLudo) bullet.setFrame(mf);
        else bullet.setTexture(`cp_missile3_fly_${mf}`);
        if (tintOverride) bullet.setTint(tintOverride);
      },
    });
  }

  onEvolution() {
    this._damages = [100, 170, 260, 360];
    this.evolved = true;
  }
}

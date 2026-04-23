import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W06 TrackerBolts — single homing dart that continuously steers toward the nearest enemy.
 *
 * L1: 1 dart, 1800ms — one focused homing shot
 * L2: 2 darts, 1300ms — pair of homing bolts
 * L3: 3 darts, 900ms  — three-dart volley
 * L4: 5 darts, 700ms  — SWARM SALVO: 30 DMG, darts split into 2 on kill
 *
 * Darts use continuous homing: velocity updates every 50ms toward the locked target.
 * Speed: 320 (noticeably slower than Railgun's 1200+).
 */
export class W06_TrackerBolts extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    this._intervals = [950, 780, 620, 500];
    this._counts    = [2, 3, 4, 6]; // L1 was 1 — starter felt too slow (playtest 2026-04-23)
    this._damages   = [4, 5, 7, 9];
    this._speed     = 320;
  }

  getBaseInterval() {
    return this._intervals[(this.level - 1)] ?? 1800;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;
    this.scene.audio?.playWeaponTrackerBolts?.();

    const count  = this._counts[(this.level - 1)] ?? 1;
    const target = this.manager.getClosestEnemy();
    if (!target) return;

    const speed = this._speed;

    for (let i = 0; i < count; i++) {
      // Stagger multi-dart volleys so they don't all hit the same target simultaneously
      const staggerDelay = i * 110; // enough spread to reduce instant burst stacking
      const ox = count > 1 ? ((i / (count - 1)) - 0.5) * 20 : 0;

      const dmg = this._damages[(this.level - 1)] ?? 20;

      if (staggerDelay > 0) {
        this.scene.time.delayedCall(staggerDelay, () => {
          if (!player?.active) return;
          const t = this.manager.getClosestEnemy();
          if (!t) return;
          this._fireSingleBolt(player, t, ox, speed, dmg);
        });
        continue;
      }

      const dx = target.x - player.x;
      const dy = target.y - player.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const vx = (dx / len) * speed;
      const vy = (dy / len) * speed;
      const useLudo = this.scene.textures.exists('w06_tracker_bolt');
      const bullet = this.spawnBullet(player.x + ox, player.y, vx, vy, {
        textureKey: useLudo ? 'w06_tracker_bolt' : 'cp_missile2_fly_0',
        frame: useLudo ? 0 : undefined,
        scale: this.level >= 4 ? 0.35 : 0.27,
        blendMode: Phaser.BlendModes.ADD,
        damage: dmg,
        hitElement: 'energy',
      });

      if (bullet) {
        // Frame animation — Ludo spritesheet (16 frames) or CraftPix fallback (10 frames)
        let mf = 0;
        const maxFrames = useLudo ? 16 : 10;
        const mTimer = this.scene.time.addEvent({
          delay: 50, loop: true,
          callback: () => {
            if (!bullet.active) { mTimer.remove(); return; }
            mf = (mf + 1) % maxFrames;
            if (useLudo) { bullet.setFrame(mf); }
            else { bullet.setTexture(`cp_missile2_fly_${mf}`); }
          },
        });

        // Continuous homing — steer toward target every 50ms
        const hTimer = this.scene.time.addEvent({
          delay: 50, loop: true,
          callback: () => {
            if (!bullet.active) { hTimer.remove(); return; }
            if (!target.active) return; // keep last heading if target dies
            const ex = target.x - bullet.x;
            const ey = target.y - bullet.y;
            const el = Math.sqrt(ex * ex + ey * ey) || 1;
            bullet.setVelocity((ex / el) * speed, (ey / el) * speed);
            bullet.setRotation(Math.atan2(ey, ex) + Math.PI / 2);
          },
        });
      }

      // L4: tag bullet for split-on-kill (spawns 2 new homing darts when enemy dies)
      if (bullet && this.level >= 4) {
        bullet.setData('splitOnKill', true);
        bullet.setData('splitWeaponId', 'W06');
      }

      if (this.evolved && bullet) {
        bullet.setData('ricochet', true);
        bullet.setData('ricochetTarget', target);
      }
    }
  }

  _fireSingleBolt(player, target, ox, speed, dmg) {
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const vx = (dx / len) * speed;
    const vy = (dy / len) * speed;

    const useLudo = this.scene.textures.exists('w06_tracker_bolt');
    const bullet = this.spawnBullet(player.x + ox, player.y, vx, vy, {
      textureKey: useLudo ? 'w06_tracker_bolt' : 'cp_missile2_fly_0',
      frame: useLudo ? 0 : undefined,
      scale: this.level >= 4 ? 0.35 : 0.27,
      blendMode: Phaser.BlendModes.ADD,
      damage: dmg,
      hitElement: 'energy',
    });
    if (bullet) {
      let mf = 0;
      const maxFrames = useLudo ? 16 : 10;
      const mTimer = this.scene.time.addEvent({
        delay: 50, loop: true,
        callback: () => {
          if (!bullet.active) { mTimer.remove(); return; }
          mf = (mf + 1) % maxFrames;
          if (useLudo) bullet.setFrame(mf);
          else bullet.setTexture(`cp_missile2_fly_${mf}`);
        },
      });
      const hTimer = this.scene.time.addEvent({
        delay: 50, loop: true,
        callback: () => {
          if (!bullet.active) { hTimer.remove(); return; }
          if (!target.active) return;
          const ex = target.x - bullet.x;
          const ey = target.y - bullet.y;
          const el = Math.sqrt(ex * ex + ey * ey) || 1;
          bullet.setVelocity((ex / el) * speed, (ey / el) * speed);
          bullet.setRotation(Math.atan2(ey, ex) + Math.PI / 2);
        },
      });
      if (this.level >= 4) {
        bullet.setData('splitOnKill', true);
        bullet.setData('splitWeaponId', 'W06');
      }
      if (this.evolved) {
        bullet.setData('ricochet', true);
        bullet.setData('ricochetTarget', target);
      }
    }
  }

  onEvolution() {
    this.evolved = true;
    console.log('[W06_TrackerBolts] Evolved — ricochet on hit');
  }
}

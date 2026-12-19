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
  }

  getBaseInterval() {
    return this.getEffectiveMechanics().intervalMs;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;
    this.scene.audio?.playWeaponTrackerBolts?.();

    const mechanics = this.getEffectiveMechanics();
    const count = mechanics.count;
    const target = this.getClosestEnemy(player);
    if (!target) return;

    const speed = mechanics.speed;

    for (let i = 0; i < count; i++) {
      // Stagger multi-dart volleys so they don't all hit the same target simultaneously
      const staggerDelay = i * 110; // enough spread to reduce instant burst stacking
      const ox = count > 1 ? ((i / (count - 1)) - 0.5) * 20 : 0;

      const dmg = mechanics.dmg;

      if (staggerDelay > 0) {
        this.scene.time.delayedCall(staggerDelay, () => {
          if (!player?.active) return;
          const t = this.getClosestEnemy(player);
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
        this._configurePrimaryBullet(bullet, target, mechanics);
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
        bullet.setData('_w06AnimTimer', mTimer);

        this._attachHoming(bullet, target, speed);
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
      const mechanics = this.getEffectiveMechanics();
      this._configurePrimaryBullet(bullet, target, mechanics);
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
      bullet.setData('_w06AnimTimer', mTimer);
      this._attachHoming(bullet, target, speed);
    }
  }

  _configurePrimaryBullet(bullet, target, mechanics = this.getEffectiveMechanics()) {
    bullet.setData('splitOnKill', Boolean(mechanics.splitOnKill));
    bullet.setData('splitWeaponId', mechanics.splitOnKill ? 'W06' : null);
    bullet.setData('ricochet', Boolean(mechanics.ricochet));
    bullet.setData('ricochetTarget', mechanics.ricochet ? target : null);
    bullet.setData('_w06RicochetUsed', false);
    bullet.setData('_w06RicochetTarget', null);
    bullet.setData('_w06SplitTarget', null);
  }

  _attachHoming(bullet, initialTarget, speed, excludedEnemies = []) {
    const previousTimer = bullet.getData?.('_w06HomingTimer');
    previousTimer?.remove?.(false);
    bullet.setData('_w06HomingTimer', null);
    bullet.setData('_w06HomingTarget', null);
    let target = initialTarget;
    const terminate = () => {
      bullet.setActive?.(false);
      bullet.setVisible?.(false);
      if (bullet.body) {
        bullet.body.enable = false;
        bullet.body.setVelocity?.(0, 0);
      }
    };
    const timer = this.scene.time.addEvent({
      delay: 50,
      loop: true,
      callback: () => {
        if (!bullet.active) { timer.remove(); return; }
        const hp = target?.getData?.('hp');
        if (!target?.active || (hp != null && hp <= 0)) {
          target = this.getClosestEnemy(bullet, excludedEnemies);
          if (!target) { terminate(); timer.remove(); return; }
          bullet.setData('_w06HomingTarget', target);
        }
        let dx = target.x - bullet.x;
        let dy = target.y - bullet.y;
        let length = Math.hypot(dx, dy);
        if (length < 0.001) {
          target = this.getClosestEnemy(bullet, [...excludedEnemies, target]);
          if (!target) { terminate(); timer.remove(); return; }
          bullet.setData('_w06HomingTarget', target);
          dx = target.x - bullet.x;
          dy = target.y - bullet.y;
          length = Math.hypot(dx, dy);
          if (length < 0.001) { terminate(); timer.remove(); return; }
        }
        bullet.setVelocity((dx / length) * speed, (dy / length) * speed);
        bullet.setRotation(Math.atan2(dy, dx) + Math.PI / 2);
      },
    });
    bullet.setData('_w06HomingTarget', target);
    bullet.setData('_w06HomingTimer', timer);
    return timer;
  }

  spawnSplitDarts(killedEnemy, sourceMeta, damage) {
    const mechanics = this.getEffectiveMechanics();
    const speed = mechanics.speed || 320;
    const sourceCrit = sourceMeta?.getData ? sourceMeta.getData('isCrit') : sourceMeta?.isCrit;
    const sourceElement = sourceMeta?.getData ? sourceMeta.getData('hitElement') : sourceMeta?.hitElement;
    const origin = { x: killedEnemy.x, y: killedEnemy.y };
    const selected = [];
    const children = [];
    for (let index = 0; index < 2; index++) {
      const target = this.getClosestEnemy(origin, [killedEnemy, ...selected]);
      if (!target) break;
      let dx = target.x - origin.x;
      let dy = target.y - origin.y;
      let length = Math.hypot(dx, dy);
      if (length < 0.001) {
        const fallbackAngle = index === 0 ? -Math.PI / 4 : Math.PI / 4;
        dx = Math.cos(fallbackAngle);
        dy = Math.sin(fallbackAngle);
        length = 1;
      }
      const offset = index === 0 ? -15 : 15;
      const child = this.spawnBullet(origin.x + offset, origin.y, (dx / length) * speed, (dy / length) * speed, {
        textureKey: 'cp_missile2_fly_0',
        scale: 0.10,
        blendMode: Phaser.BlendModes.ADD,
        damage,
        isCrit: sourceCrit || false,
        hitElement: sourceElement || 'energy',
        weaponId: 'W06',
      });
      selected.push(target);
      if (!child) continue;
      child.setTint?.(0x44ffaa);
      child.setData('damage', damage);
      child.setData('weaponId', 'W06');
      child.setData('isCrit', sourceCrit || false);
      child.setData('splitOnKill', false);
      child.setData('splitWeaponId', null);
      child.setData('ricochet', false);
      child.setData('_w06RicochetUsed', true);
      child.setData('_w06SplitTarget', target);
      this._attachHoming(child, target, speed, [killedEnemy]);
      children.push(child);
    }
    return children;
  }

  tryRicochet(bullet, hitEnemy) {
    const mechanics = this.getEffectiveMechanics();
    if (!mechanics.ricochet || bullet.getData('_w06RicochetUsed')) return null;
    const source = {
      damage: bullet.getData('damage'),
      isCrit: bullet.getData('isCrit') || false,
      hitElement: bullet.getData('hitElement') || 'energy',
      textureKey: bullet.texture?.key || 'cp_missile2_fly_0',
      scale: bullet.scaleX || 0.27,
    };
    const target = this.getClosestEnemy(hitEnemy, [hitEnemy]);
    const distance = target ? Math.hypot(target.x - hitEnemy.x, target.y - hitEnemy.y) : Infinity;
    if (!target || distance <= 0 || distance > mechanics.ricochetRange) return null;
    bullet.setData('_w06RicochetUsed', true);
    const speed = mechanics.speed;
    const dx = target.x - hitEnemy.x;
    const dy = target.y - hitEnemy.y;
    const length = Math.hypot(dx, dy) || 1;
    const ricochet = this.spawnBullet(hitEnemy.x, hitEnemy.y, (dx / length) * speed, (dy / length) * speed, {
      textureKey: source.textureKey,
      scale: source.scale,
      damage: 1,
      hitElement: source.hitElement,
      noTrail: true,
    });
    if (!ricochet) return null;
    ricochet.setData('damage', source.damage);
    ricochet.setData('weaponId', 'W06');
    ricochet.setData('isCrit', source.isCrit);
    ricochet.setData('pierce', 0);
    ricochet.setData('pierceCount', 0);
    ricochet.setData('splitOnKill', false);
    ricochet.setData('splitWeaponId', null);
    ricochet.setData('ricochet', false);
    ricochet.setData('_w06RicochetUsed', true);
    ricochet.setData('_w06RicochetTarget', target);
    return ricochet;
  }

  onEvolution() {
    return super.onEvolution();
  }
}

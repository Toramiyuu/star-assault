/**
 * W28 NovaBomb — Survivor.io Molotov / Fire Zone style
 *
 * Throws a bomb to a random position 200-400px from the player.
 * On landing: spawns a lingering fire zone that deals damage every 300ms.
 *
 * Levels:
 *   L1: 5000ms interval, 100px radius, 12 dmg/tick
 *   L2: 3800ms interval, 130px radius, 21 dmg/tick
 *   L3: 2500ms interval, 165px radius, 35 dmg/tick
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { killEnemy } from '../utils/CombatUtils.js';

// L1 3500 was a middle ground between the original 5200 (felt broken on wave 1)
// and the 2500 overcorrection (decimated wave 1). L2-L4 unchanged — L4 still top-tier.
const INTERVALS  = [3500, 4300, 3400, 3000];
const RADII      = [90, 115, 145, 175];
const TICK_DMGS  = [10, 18, 28, 40];
const BOMB_COUNTS = [1, 1, 1, 2];
const MAX_FIRE_ZONES = 3; // cap concurrent fire zones to prevent stacking abuse

const THROW_DURATION = 600;  // ms projectile travels to target
const FIRE_DURATIONS = [2500, 3000, 3500, 4000]; // ms fire zone persists per level
const FIRE_TICK      = 350;

export class W28_NovaBomb extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._activeZones = 0; // track concurrent fire zones
  }

  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 5000;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;
    if (this._activeZones >= MAX_FIRE_ZONES) return; // cap concurrent zones
    this.scene.audio?.playWeaponNovaBomb?.();

    const radius = RADII[this.level - 1] ?? 100;
    const dmg    = Math.round((TICK_DMGS[this.level - 1] ?? 12) * this.getDamageMultiplier());
    const bombCount = BOMB_COUNTS[this.level - 1] ?? 1;

    for (let bi = 0; bi < bombCount; bi++) {
      this._throwBomb(player, radius, dmg, bi, bombCount);
    }
  }

  _throwBomb(player, radius, dmg, bombIndex, totalBombs) {
    // Target: closest enemy, or random fallback if none active
    const target = this.getClosestEnemy();
    let tx, ty;
    if (target) {
      // Spread multiple bombs around the target
      const spread = totalBombs > 1 ? 80 : 30;
      tx = target.x + (Math.random() - 0.5) * spread * 2;
      ty = target.y + (Math.random() - 0.5) * spread * 2;
    } else {
      const angle  = Math.random() * Math.PI * 2;
      const dist   = 200 + Math.random() * 200;
      tx = player.x + Math.cos(angle) * dist;
      ty = player.y + Math.sin(angle) * dist;
    }

    // Throw projectile — Ludo spritesheet > CraftPix bomb > primitive circle
    const useLudo = this.scene.textures.exists('w28_nova_bomb');
    const hasBombSprite = useLudo || this.scene.textures.exists('cp_bomb2_idle_0');
    let bomb, bombGlow = null;
    if (useLudo) {
      bomb = this.scene.add.sprite(player.x, player.y, 'w28_nova_bomb', 0)
        .setScale(0.18).setDepth(22).setBlendMode(Phaser.BlendModes.ADD);
    } else if (hasBombSprite) {
      bomb = this.scene.add.image(player.x, player.y, 'cp_bomb2_idle_0')
        .setScale(0.18).setDepth(22).setBlendMode(Phaser.BlendModes.ADD);
    } else {
      bomb = this.scene.add.circle(player.x, player.y, 10, 0xff4400).setDepth(22);
      bombGlow = this.scene.add.circle(player.x, player.y, 16, 0xff8800, 0.4).setDepth(21);
    }

    if (hasBombSprite) {
      this.scene.tweens.add({ targets: bomb, rotation: Math.PI * 4, duration: THROW_DURATION });
      let bf = 0;
      const bTimer = this.scene.time.addEvent({
        delay: 50, loop: true,
        callback: () => {
          if (!bomb?.scene) { bTimer.remove(); return; }
          bf = (bf + 1) % (useLudo ? 16 : 10);
          if (useLudo) { bomb.setFrame(bf); }
          else { bomb.setTexture(`cp_bomb2_idle_${bf}`); }
        },
      });
    }

    this.scene.tweens.add({
      targets: bombGlow ? [bomb, bombGlow] : bomb,
      x: tx, y: ty,
      duration: THROW_DURATION,
      ease: 'Quad.easeIn',
      onComplete: () => {
        if (bomb?.scene) bomb.destroy();
        if (bombGlow?.scene) bombGlow.destroy();
        const fireDur = FIRE_DURATIONS[this.level - 1] ?? 3000;
        this._spawnFireZone(tx, ty, radius, dmg, fireDur);
      },
    });
  }

  _spawnFireZone(cx, cy, radius, dmg, duration = 3000) {
    this._activeZones++;
    // Auto-decrement when zone expires
    this.scene.time.delayedCall(duration, () => { this._activeZones = Math.max(0, this._activeZones - 1); });

    // Animated explosion burst on landing
    const explKey = this.scene.textures.exists('cp_bomb2_expl_0') ? 'cp_bomb2_expl'
      : (this.scene.textures.exists('cp_bomb1_expl_0') ? 'cp_bomb1_expl' : null);
    if (explKey) {
      const expl = this.scene.add.image(cx, cy, `${explKey}_0`)
        .setScale(0.45).setDepth(24).setBlendMode(Phaser.BlendModes.ADD);
      let ef = 0;
      this.scene.time.addEvent({
        delay: 40, repeat: 8,
        callback: () => {
          ef++;
          if (!expl?.scene) return;
          if (ef > 8) { expl.destroy(); return; }
          expl.setTexture(`${explKey}_${ef}`);
        },
      });
    }

    // Persistent fire zone visual — Ludo sprite or Graphics fallback
    const useLudoZone = this.scene.textures.exists('vfx_fire_zone');
    let zoneGfx;

    if (useLudoZone) {
      const zoneScale = (radius / 128) * 0.85;
      zoneGfx = this.scene.add.sprite(cx, cy, 'vfx_fire_zone', 0)
        .setScale(zoneScale).setDepth(6).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.8);
      let zf = 0;
      const zt = this.scene.time.addEvent({
        delay: 70, loop: true,
        callback: () => {
          if (!zoneGfx?.active) { zt.remove(); return; }
          zf = (zf + 1) % 16;
          zoneGfx.setFrame(zf);
          zoneGfx.setAngle(Math.random() * 10 - 5); // subtle jitter
        },
      });

      // Pulse alpha
      this.scene.tweens.add({
        targets: zoneGfx,
        alpha: { from: 0.8, to: 0.4 },
        duration: 600,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });

      // Fade out over last 800ms
      this.scene.time.delayedCall(duration - 800, () => {
        if (!zoneGfx?.scene) return;
        this.scene.tweens.killTweensOf(zoneGfx);
        zt.remove();
        this.scene.tweens.add({
          targets: zoneGfx,
          alpha: 0,
          duration: 800,
          onComplete: () => { if (zoneGfx?.scene) zoneGfx.destroy(); },
        });
      });
    } else {
      zoneGfx = this.scene.add.graphics().setDepth(6);
      const drawZone = (alpha) => {
        zoneGfx.clear();
        zoneGfx.lineStyle(2, 0xff6600, alpha * 0.5);
        zoneGfx.strokeCircle(cx, cy, radius);
        zoneGfx.fillStyle(0xff4400, alpha * 0.08);
        zoneGfx.fillCircle(cx, cy, radius);
        zoneGfx.fillStyle(0xff8800, alpha * 0.12);
        zoneGfx.fillCircle(cx, cy, radius * 0.35);
      };
      drawZone(1);

      const pulseObj = { alpha: 1 };
      const pulseTween = this.scene.tweens.add({
        targets: pulseObj,
        alpha: 0.4,
        duration: 600,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
        onUpdate: () => { if (zoneGfx?.scene) drawZone(pulseObj.alpha); },
      });

      this.scene.time.delayedCall(duration - 800, () => {
        if (!zoneGfx?.scene) return;
        pulseTween.stop();
        this.scene.tweens.add({
          targets: zoneGfx,
          alpha: 0,
          duration: 800,
          onComplete: () => { if (zoneGfx?.scene) zoneGfx.destroy(); },
        });
      });
    }

    let elapsed = 0;
    const tickTimer = this.scene.time.addEvent({
      delay: FIRE_TICK,
      repeat: Math.floor(duration / FIRE_TICK) - 1,
      callback: () => {
        if (!this.scene) return;
        elapsed += FIRE_TICK;

        // Damage enemies in zone
        const enemies = this.getEnemiesInRadius(cx, cy, radius);
        const boss = this.scene.boss;
        for (const e of enemies) {
          // Route boss sprites through takeDamage()
          if (boss?.aaxBoss?.sprite === e) {
            boss.aaxBoss.takeDamage(dmg);
            if (this.scene.floatingText) this.scene.floatingText.spawnHit(e.x, e.y - 20, dmg);
            continue;
          }
          const areaBoss = boss?._activeAreaBoss;
          if (areaBoss && areaBoss.sprite === e) {
            areaBoss.takeDamage(dmg);
            if (this.scene.floatingText) this.scene.floatingText.spawnHit(e.x, e.y - 20, dmg);
            continue;
          }

          let hp = (e.getData('hp') || 0) - dmg;
          e.setData('hp', hp);
          e.setTint(0xff4400);
          this.scene.time.delayedCall(100, () => { if (e.active) e.clearTint(); });
          if (hp <= 0 && e.active) {
            if (this.scene.floatingText) {
              const isElite = e.getData('isElite');
              this.scene.floatingText.spawn(e.x, e.y, dmg, isElite ? 'elite' : 'kill');
            }
            this.scene.time.delayedCall(0, () => { if (e.active) killEnemy(this.scene, e); });
          } else if (this.scene.floatingText) {
            this.scene.floatingText.spawnHit(e.x, e.y - 20, dmg);
          }
        }

        if (elapsed >= duration) {
          tickTimer.remove();
        }
      },
    });
  }

  onDestroy() {
    // Individual fire zones clean themselves up via timers
  }
}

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

// L1 3500 was a middle ground between the original 5200 (felt broken on wave 1)
// and the 2500 overcorrection (decimated wave 1). L2-L4 unchanged — L4 still top-tier.
export class W28_NovaBomb extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._activeZones = 0; // track concurrent fire zones
    this._pendingZones = 0;
  }

  getBaseInterval() {
    return this.getEffectiveMechanics().intervalMs;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;
    const mechanics = Object.freeze({
      ...this.getEffectiveMechanics(),
      dmg: Math.round(this.getEffectiveMechanics().dmg * this.getDamageMultiplier()),
    });
    const availableZones = Math.max(0, mechanics.maxZones - this._activeZones - this._pendingZones);
    if (availableZones === 0) return;
    this.scene.audio?.playWeaponNovaBomb?.();

    const bombCount = Math.min(mechanics.count, availableZones);

    for (let bi = 0; bi < bombCount; bi++) {
      this._pendingZones++;
      this._throwBomb(player, mechanics, bi, bombCount, this.beginAttack());
    }
  }

  _throwBomb(player, mechanics, bombIndex, totalBombs, attackId) {
    // Target: closest enemy, or random fallback if none active
    const target = this.getClosestEnemy();
    let tx, ty;
    if (target) {
      // Spread multiple bombs around the target
      const spread = totalBombs > 1 ? 80 : 30;
      tx = target.x + (this.random() - 0.5) * spread * 2;
      ty = target.y + (this.random() - 0.5) * spread * 2;
    } else {
      const angle  = this.random() * Math.PI * 2;
      const dist   = 200 + this.random() * 200;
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
    this._trackObject(bomb);
    if (bombGlow) this._trackObject(bombGlow);

    if (hasBombSprite) {
      this._trackTween(this.scene.tweens.add({ targets: bomb, rotation: Math.PI * 4, duration: mechanics.throwDurationMs }));
      let bf = 0;
      const bTimer = this._trackTimer(this.scene.time.addEvent({
        delay: 50, loop: true,
        callback: () => {
          if (!bomb?.scene) { bTimer.remove(); return; }
          bf = (bf + 1) % (useLudo ? 16 : 10);
          if (useLudo) { bomb.setFrame(bf); }
          else { bomb.setTexture(`cp_bomb2_idle_${bf}`); }
        },
      }));
    }

    this._trackTween(this.scene.tweens.add({
      targets: bombGlow ? [bomb, bombGlow] : bomb,
      x: tx, y: ty,
      duration: mechanics.throwDurationMs,
      ease: 'Quad.easeIn',
      onComplete: () => {
        if (bomb?.scene) bomb.destroy();
        if (bombGlow?.scene) bombGlow.destroy();
        this._pendingZones = Math.max(0, this._pendingZones - 1);
        if (this._destroyed) return;
        this._spawnFireZone(tx, ty, mechanics, attackId);
      },
    }));
  }

  _spawnFireZone(cx, cy, mechanics, attackId) {
    const { radius, dmg, durationMs: duration, tickMs } = mechanics;
    this._activeZones++;
    // Auto-decrement when zone expires
    this._trackTimer(this.scene.time.delayedCall(duration, () => { this._activeZones = Math.max(0, this._activeZones - 1); }));

    // Animated explosion burst on landing
    const explKey = this.scene.textures.exists('cp_bomb2_expl_0') ? 'cp_bomb2_expl'
      : (this.scene.textures.exists('cp_bomb1_expl_0') ? 'cp_bomb1_expl' : null);
    if (explKey) {
      const expl = this.scene.add.image(cx, cy, `${explKey}_0`)
        .setScale(0.45).setDepth(24).setBlendMode(Phaser.BlendModes.ADD);
      this._trackObject(expl);
      let ef = 0;
      this._trackTimer(this.scene.time.addEvent({
        delay: 40, repeat: 8,
        callback: () => {
          ef++;
          if (!expl?.scene) return;
          if (ef > 8) { expl.destroy(); return; }
          expl.setTexture(`${explKey}_${ef}`);
        },
      }));
    }

    // Persistent fire zone visual — Ludo sprite or Graphics fallback
    const useLudoZone = this.scene.textures.exists('vfx_fire_zone');
    let zoneGfx;

    if (useLudoZone) {
      const zoneScale = (radius / 128) * 0.85;
      zoneGfx = this.scene.add.sprite(cx, cy, 'vfx_fire_zone', 0)
        .setScale(zoneScale).setDepth(6).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.8);
      this._trackObject(zoneGfx);
      let zf = 0;
      const zt = this._trackTimer(this.scene.time.addEvent({
        delay: 70, loop: true,
        callback: () => {
          if (!zoneGfx?.active) { zt.remove(); return; }
          zf = (zf + 1) % 16;
          zoneGfx.setFrame(zf);
          zoneGfx.setAngle(this.cosmeticRandom() * 10 - 5);
        },
      }));

      // Pulse alpha
      this._trackTween(this.scene.tweens.add({
        targets: zoneGfx,
        alpha: { from: 0.8, to: 0.4 },
        duration: 600,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      }));

      // Fade out over last 800ms
      this._trackTimer(this.scene.time.delayedCall(Math.max(0, duration - 800), () => {
        if (!zoneGfx?.scene) return;
        this.scene.tweens.killTweensOf(zoneGfx);
        zt.remove();
        this._trackTween(this.scene.tweens.add({
          targets: zoneGfx,
          alpha: 0,
          duration: 800,
          onComplete: () => { if (zoneGfx?.scene) zoneGfx.destroy(); },
        }));
      }));
    } else {
      zoneGfx = this.scene.add.graphics().setDepth(6);
      this._trackObject(zoneGfx);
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
      const pulseTween = this._trackTween(this.scene.tweens.add({
        targets: pulseObj,
        alpha: 0.4,
        duration: 600,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
        onUpdate: () => { if (zoneGfx?.scene) drawZone(pulseObj.alpha); },
      }));

      this._trackTimer(this.scene.time.delayedCall(Math.max(0, duration - 800), () => {
        if (!zoneGfx?.scene) return;
        pulseTween.stop();
        this._trackTween(this.scene.tweens.add({
          targets: zoneGfx,
          alpha: 0,
          duration: 800,
          onComplete: () => { if (zoneGfx?.scene) zoneGfx.destroy(); },
        }));
      }));
    }

    let elapsed = 0;
    const tickTimer = this._trackTimer(this.scene.time.addEvent({
      delay: tickMs,
      repeat: Math.floor(duration / tickMs) - 1,
      callback: () => {
        if (this._destroyed || !this.scene) return;
        elapsed += tickMs;

        // Damage enemies in zone
        const enemies = this.getEnemiesInRadius(cx, cy, radius);
        for (let enemyIndex = 0; enemyIndex < enemies.length; enemyIndex++) {
          const e = enemies[enemyIndex];
          const result = this.resolveDamage(e, {
            weaponId: this.id, source: 'persistent-zone', attackId,
            hitId: `${attackId}:tick:${elapsed}:target:${enemyIndex}`,
            baseDamage: dmg, critEligible: true, element: 'fire', status: 'burn',
          });
          e.setTint(0xff4400);
          this._trackTimer(this.scene.time.delayedCall(100, () => { if (e.active) e.clearTint(); }));
          if (result.killed) {
            if (this.scene.floatingText) {
              const isElite = e.getData('isElite');
              this.scene.floatingText.spawn(e.x, e.y, result.appliedDamage, isElite ? 'elite' : 'kill');
            }
          } else if (this.scene.floatingText) {
            this.scene.floatingText.spawnHit(e.x, e.y - 20, result.appliedDamage);
          }
        }

        if (elapsed >= duration) {
          tickTimer.remove();
        }
      },
    }));
  }

  onDestroy() {
    this._disposeOwnedResources();
    this._activeZones = 0;
    this._pendingZones = 0;
  }
}

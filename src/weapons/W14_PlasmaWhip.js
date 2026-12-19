/**
 * W14 PlasmaWhip — VS Whip / Alternating left-right melee arc
 *
 * Fires alternating arc sweeps left and right relative to scene.facingAngle.
 * Drawn as a graphic arc; damages all enemies in a semicircle on that side.
 *
 * Levels:
 *   L1: 900ms, radius 150, 45 dmg
 *   L2: 700ms, radius 175, 70 dmg
 *   L3: 500ms, radius 200, 110 dmg
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { flashEnemy } from '../utils/CombatUtils.js';
import { LightningRenderer } from '../systems/LightningRenderer.js';

export class W14_PlasmaWhip extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._whipSide = 1; // toggles between +1 (right) and -1 (left)
  }

  getBaseInterval() {
    return this.getEffectiveMechanics().intervalMs;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;
    this.scene.audio?.playWeaponPlasmaWhip?.();

    // Aim toward nearest enemy; fall back to facing angle
    const target = this.manager.getClosestEnemy();
    let base;
    if (target) {
      base = Math.atan2(target.y - player.y, target.x - player.x);
    } else {
      base = this.scene.facingAngle ?? -Math.PI / 2;
    }
    // L4 Storm Lash: hit both sides simultaneously
    const mechanics = this.getEffectiveMechanics();
    const sides = mechanics.sides > 1 ? [1, -1] : [this._whipSide];
    this._whipSide = -this._whipSide;

    const radius = mechanics.radius;
    const dmg = Math.round(mechanics.dmg * this.getDamageMultiplier());
    const isL4   = this.level >= 4;
    const attackId = this.beginAttack();

    for (const side of sides) {
      // Arc sweep: from base + side*0.1 to base + side*1.4 (about 75° arc)
      const startAngle = base + side * 0.1;
      const endAngle   = base + side * 1.4;

      const tipAngle = startAngle + (endAngle - startAngle) / 2;
      const hasSheet = this.scene.textures.exists('w14_plasma_whip');

      if (hasSheet) {
        // Spritesheet whip — position at arc midpoint, rotated to face direction
        const whipScale = (radius * 2) / 256; // scale 256px frame to cover radius
        const tipX = player.x + Math.cos(tipAngle) * radius * 0.5;
        const tipY = player.y + Math.sin(tipAngle) * radius * 0.5;
        const spr = this.scene.add.sprite(tipX, tipY, 'w14_plasma_whip', 0)
          .setDepth(14).setScale(whipScale).setBlendMode(Phaser.BlendModes.ADD)
          .setRotation(tipAngle + Math.PI / 2).setAlpha(0.9);
        if (isL4) spr.setTint(0xff4444);
        let mf = 0;
        const timer = this.scene.time.addEvent({
          delay: 16, loop: true,
          callback: () => {
            if (!spr.active) { timer.remove(); return; }
            mf++;
            if (mf >= 25) { spr.destroy(); timer.remove(); return; }
            spr.setFrame(mf);
          },
        });
        this.scene.tweens.add({
          targets: spr, alpha: 0, duration: 25 * 16, ease: 'Quad.easeIn',
          onComplete: () => { if (spr?.scene) spr.destroy(); },
        });
      } else {
        // Fallback: Graphics arc
        const g = this.scene.add.graphics().setDepth(14).setBlendMode(Phaser.BlendModes.ADD);
        const steps = 20;
        const range = endAngle - startAngle;
        const drawArc = (lineW, color, alpha) => {
          g.lineStyle(lineW, color, alpha);
          g.beginPath();
          for (let i = 0; i <= steps; i++) {
            const a = startAngle + (i / steps) * range;
            if (i === 0) g.moveTo(player.x + Math.cos(a) * radius, player.y + Math.sin(a) * radius);
            else g.lineTo(player.x + Math.cos(a) * radius, player.y + Math.sin(a) * radius);
          }
          g.strokePath();
        };
        drawArc(36, isL4 ? 0xaa0000 : 0x6600aa, 0.20);
        drawArc(20, isL4 ? 0xff4444 : 0xaa44ff, 0.40);
        drawArc(10, isL4 ? 0xff8888 : 0xdd88ff, 0.70);
        drawArc(4,  0xffffff, 1.00);
        this.scene.tweens.add({ targets: g, alpha: 0, duration: 140, ease: 'Quad.easeOut', onComplete: () => g.destroy() });
      }

      // Damage all enemies in the arc
      const enemies = this.manager.getEnemiesInRadius(player.x, player.y, radius);
      for (const e of enemies) {
        if (!e.active) continue;

        // Angular filter: check if enemy is on this side's arc
        const ex    = e.x - player.x;
        const ey    = e.y - player.y;
        const eAngle = Math.atan2(ey, ex);
        let diff = eAngle - base;
        while (diff > Math.PI)  diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;
        if (side > 0 && (diff < 0 || diff > 1.5)) continue;
        if (side < 0 && (diff > 0 || diff < -1.5)) continue;

        // Tip Bonus: outer 20% deals 2x damage
        const distToEnemy = Math.hypot(ex, ey);
        const isTip = distToEnemy > radius * 0.8;
        let finalDmg = isTip ? dmg * mechanics.tipMultiplier : dmg;

        // Shield Breaker: 3x damage to shields
        let shield = e.getData('shield') || 0;
        if (shield > 0) {
          const boostedShieldDmg = Math.round(finalDmg * mechanics.shieldMultiplier);
          this.resolveDamage(e, {
            weaponId: this.id, source: 'melee-shield', attackId,
            hitId: this.createHitId(attackId, e, `shield-${side}`),
            finalDamage: finalDmg, shieldDamage: boostedShieldDmg,
            allowLifeSteal: false,
          });
          flashEnemy(this.scene, e, 0x44ffff, 60);
          this.scene.showFloatingText?.(e.x, e.y - 50, 'SHIELD BREAK!', '#44ffff');
          if ((e.getData('shield') || 0) > 0) continue;
        }

        this.scene.audio?.playHitMelee?.();
        flashEnemy(this.scene, e, isL4 ? 0xff4444 : 0xcc88ff, 60);
        if (isTip) flashEnemy(this.scene, e, 0xffaa00, 80);

        const kx = e.x, ky = e.y;
        const result = this.resolveDamage(e, {
          weaponId: this.id, source: 'melee-cast', attackId,
          hitId: this.createHitId(attackId, e, `health-${side}`),
          baseDamage: finalDmg, critEligible: true, ignoreShield: true, element: 'melee',
        });
        if (result.killed) {
          if (this.scene.floatingText) {
            const isElite = e.getData('isElite');
            this.scene.floatingText.spawn(e.x, e.y, result.appliedDamage, isElite ? 'elite' : 'kill');
          }
          // L4: kills explode (50px, 40% of whip damage)
          if (isL4) {
            this.manager.damageEnemiesInRadius(kx, ky, mechanics.killSplashRadius, Math.round(finalDmg * mechanics.killSplashMultiplier), {
              weaponId: this.id, source: 'kill-splash', attackId,
              tickId: `${attackId}:splash:${kx}:${ky}`, allowLifeSteal: false,
            });
            // Lightning radial burst instead of filled circle
            const eg = this.scene.add.graphics().setDepth(17);
            LightningRenderer.renderRadial(eg, kx, ky, 5, mechanics.killSplashRadius, {
              color: 0xff4400,
              alpha: 0.7,
              thickness: 2,
              subdivisions: 3,
              branchProb: 0.1,
            });
            this.scene.tweens.add({ targets: eg, alpha: 0, duration: 180, onComplete: () => eg.destroy() });
          }
        } else if (this.scene.floatingText) {
          this.scene.floatingText.spawnHit(e.x, e.y - 20, result.appliedDamage);
        }
      }
    }
  }
}

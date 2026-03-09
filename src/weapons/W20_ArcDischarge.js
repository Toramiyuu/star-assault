/**
 * W20 ArcDischarge — Survivor.io Lightning Emitter / Chain lightning
 *
 * Chains lightning from player to N nearest enemies in sequence.
 * Each hop draws a lightning line and deals full damage.
 * Uses a visited Set to prevent hitting the same enemy twice in one chain.
 *
 * Levels:
 *   L1: 2000ms, 3 chains, 50 dmg
 *   L2: 1600ms, 5 chains, 80 dmg
 *   L3: 1200ms, 7 chains, 120 dmg + stun
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { killEnemy, flashEnemy } from '../utils/CombatUtils.js';

const INTERVALS    = [2000, 1600, 1200, 900];
const CHAIN_COUNTS = [3, 5, 7, 10];
const DAMAGES      = [50, 80, 120, 160];
const CHAIN_RANGE  = 250;

export class W20_ArcDischarge extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._evolved = false;
  }

  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 3000;
  }

  onEvolution() {
    this._evolved = true;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;
    this.scene.audio?.playWeaponArcDischarge?.();

    const chainCount = this._evolved
      ? [5, 8, 10][this.level - 1] ?? 5
      : CHAIN_COUNTS[this.level - 1] ?? 3;
    const dmg = DAMAGES[this.level - 1] ?? 25;

    // Start from nearest enemy to player
    const first = this._getClosestEnemyTo(player.x, player.y, null);
    if (!first) return;

    const visited = new Set();
    const chain   = []; // [{from, to}] lightning hops
    let prev  = { x: player.x, y: player.y };
    let current = first;

    for (let i = 0; i < chainCount; i++) {
      if (!current) break;
      visited.add(current);
      chain.push({ from: { ...prev }, to: { x: current.x, y: current.y } });

      // Deal damage + electric hit sound
      this.scene.audio?.playHitElectric?.();
      flashEnemy(this.scene, current, 0xffff00, 80);
      let hp = (current.getData('hp') || 0) - dmg;
      current.setData('hp', hp);

      // L3+ stun: freeze enemy briefly (L3: 0.8s, L4: 1.2s)
      if (this.level >= 3 && !current.getData('_frozen')) {
        current.setData('_frozen', true);
        current.setTint(0xffff88);
        if (current.body) current.body.setVelocity(0, 0);
        const stunTarget = current;
        const stunDur = this.level >= 4 ? 1200 : 800;
        this.scene.time.delayedCall(stunDur, () => {
          if (stunTarget?.active) {
            stunTarget.setData('_frozen', false);
            if (stunTarget.getData('isElite')) stunTarget.setTint(0xffd700);
            else {
              const bt = stunTarget.getData('baseTint');
              bt ? stunTarget.setTint(bt) : stunTarget.clearTint();
            }
          }
        });
      }
      if (hp <= 0 && current.active) {
        // Kill — capture reference before it's destroyed
        const killed = current;
        current = this._getClosestEnemyTo(current.x, current.y, visited);
        prev    = { x: killed.x, y: killed.y };
        this.scene.time.delayedCall(0, () => {
          if (killed.active) killEnemy(this.scene, killed);
        });
        continue;
      }

      // Next hop
      const next = this._getClosestEnemyTo(current.x, current.y, visited);
      prev = { x: current.x, y: current.y };
      current = next;
    }

    // L4 Tesla Overload: arcs back through visited enemies (50% damage return pass)
    if (this.level >= 4 && chain.length > 1) {
      const backDmg = Math.round(dmg * 0.5);
      for (const e of visited) {
        if (!e.active) continue;
        let bhp = (e.getData('hp') || 0) - backDmg;
        e.setData('hp', bhp);
        flashEnemy(this.scene, e, 0x88ffff, 60);
        if (bhp <= 0 && e.active) {
          this.scene.time.delayedCall(0, () => { if (e.active) killEnemy(this.scene, e); });
        }
      }
      // Add return arcs to the chain visual (reversed)
      for (let ri = chain.length - 1; ri > 0; ri--) {
        chain.push({ from: chain[ri].to, to: chain[ri - 1].to });
      }
    }

    // Draw lightning chain — Ludo sprite bolts stretched between hop points
    const boltSprites = [];
    const hasLightning = this.scene.textures.exists('vfx_lightning_bolt');
    const hasNode = this.scene.textures.exists('w20_arc_node');

    for (const hop of chain) {
      const dx = hop.to.x - hop.from.x;
      const dy = hop.to.y - hop.from.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const angle = Math.atan2(dy, dx);
      const mx = (hop.from.x + hop.to.x) / 2;
      const my = (hop.from.y + hop.to.y) / 2;

      if (hasLightning) {
        // Stretch lightning bolt sprite between hop points
        const bolt = this.scene.add.sprite(mx, my, 'vfx_lightning_bolt', Math.floor(Math.random() * 9))
          .setDepth(16).setAlpha(0.9).setBlendMode(Phaser.BlendModes.ADD)
          .setRotation(angle).setDisplaySize(dist, 30);
        boltSprites.push(bolt);
      } else {
        // Fallback: thin Graphics line
        const g = this.scene.add.graphics().setDepth(16);
        g.lineStyle(3, 0xffff44, 0.5);
        g.lineBetween(hop.from.x, hop.from.y, hop.to.x, hop.to.y);
        boltSprites.push(g);
      }

      // Impact node at target
      if (hasNode) {
        const node = this.scene.add.sprite(hop.to.x, hop.to.y, 'w20_arc_node', 0)
          .setScale(0.35).setDepth(18).setAlpha(0.85).setBlendMode(Phaser.BlendModes.ADD);
        let nf = 0;
        const nt = this.scene.time.addEvent({
          delay: 48, loop: true,
          callback: () => {
            if (!node.active) { nt.remove(); return; }
            nf++;
            if (nf >= 25) { node.destroy(); nt.remove(); return; }
            node.setFrame(nf);
          },
        });
        boltSprites.push(node);
      } else if (hasLightning) {
        // Use hit spark VFX at impact point
        const spark = this.scene.add.sprite(hop.to.x, hop.to.y, 'vfx_hit_spark', 0)
          .setScale(0.18).setDepth(18).setBlendMode(Phaser.BlendModes.ADD);
        let sf = 0;
        const st = this.scene.time.addEvent({
          delay: 40, loop: true,
          callback: () => { sf++; if (sf >= 9 || !spark.active) { st.remove(); if (spark.scene) spark.destroy(); return; } spark.setFrame(sf); },
        });
        boltSprites.push(spark);
      }
    }

    // Flash at player origin
    if (hasLightning) {
      const flash = this.scene.add.sprite(player.x, player.y, 'vfx_hit_spark', 0)
        .setScale(0.22).setDepth(17).setBlendMode(Phaser.BlendModes.ADD);
      let ff = 0;
      const ft = this.scene.time.addEvent({
        delay: 35, loop: true,
        callback: () => { ff++; if (ff >= 9 || !flash.active) { ft.remove(); if (flash.scene) flash.destroy(); return; } flash.setFrame(ff); },
      });
      boltSprites.push(flash);
    } else if (hasNode) {
      const flash = this.scene.add.sprite(player.x, player.y, 'w20_arc_node', 0)
        .setScale(0.40).setDepth(17).setAlpha(0.9).setBlendMode(Phaser.BlendModes.ADD);
      this.scene.tweens.add({ targets: flash, alpha: 0, scale: 0.6, duration: 200, onComplete: () => flash.destroy() });
      boltSprites.push(flash);
    }

    // Fade out all bolt sprites after 350ms
    for (const spr of boltSprites) {
      this.scene.tweens.add({
        targets: spr,
        alpha: 0,
        duration: 350,
        ease: 'Quad.easeOut',
        onComplete: () => { if (spr?.scene) spr.destroy(); },
      });
    }
  }

  /**
   * Get the nearest active enemy to (cx, cy) that is not in the visited Set
   * and is within CHAIN_RANGE distance.
   *
   * @param {number} cx
   * @param {number} cy
   * @param {Set|null} visited
   * @returns {Phaser.GameObjects.Sprite|null}
   */
  _getClosestEnemyTo(cx, cy, visited) {
    let closest  = null;
    let minDist  = CHAIN_RANGE;

    this.scene.enemies.getChildren().forEach((e) => {
      if (!e.active) return;
      if (visited && visited.has(e)) return;
      const dx = e.x - cx;
      const dy = e.y - cy;
      const d  = Math.sqrt(dx * dx + dy * dy);
      if (d < minDist) {
        minDist  = d;
        closest  = e;
      }
    });

    return closest;
  }
}

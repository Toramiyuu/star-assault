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

const INTERVALS    = [2000, 1600, 1200];
const CHAIN_COUNTS = [3, 5, 7];
const DAMAGES      = [50, 80, 120];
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

      // Deal damage
      flashEnemy(this.scene, current, 0xffff00, 80);
      let hp = (current.getData('hp') || 0) - dmg;
      current.setData('hp', hp);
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

    // Draw all lightning lines
    const g = this.scene.add.graphics().setDepth(16);
    for (const hop of chain) {
      // Main bolt
      g.lineStyle(3, 0xffff00, 1.0);
      g.lineBetween(hop.from.x, hop.from.y, hop.to.x, hop.to.y);
      // Glow
      g.lineStyle(8, 0xffff44, 0.3);
      g.lineBetween(hop.from.x, hop.from.y, hop.to.x, hop.to.y);
      // Impact circle at target
      g.fillStyle(0xffff00, 0.6);
      g.fillCircle(hop.to.x, hop.to.y, 10);
    }

    // Fade out after 300ms
    this.scene.tweens.add({
      targets: g,
      alpha: 0,
      duration: 300,
      ease: 'Quad.easeOut',
      onComplete: () => g.destroy(),
    });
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

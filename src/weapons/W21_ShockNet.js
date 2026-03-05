/**
 * W21 ShockNet — DRG Voltaic Fence style
 *
 * Places 2 electrified nodes near the player with a lightning arc between them.
 * Enemies near the arc take electric damage repeatedly for 2 seconds.
 *
 * Levels:
 *   L1: 4000ms interval, 50 dmg/arc
 *   L2: 3500ms interval, 65 dmg/arc
 *   L3: 3000ms interval, 85 dmg/arc
 *   L4: 2400ms interval, 110 dmg/arc
 *   L5: 1800ms interval, 140 dmg/arc
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { killEnemy } from '../utils/CombatUtils.js';

const INTERVALS = [4000, 3500, 3000, 2400, 1800];
const DAMAGES   = [50, 65, 85, 110, 140];

export class W21_ShockNet extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._nodes = [];
    this._nodeTimers = [];
  }

  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 4000;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    // Clear old nodes
    this._clearNodes();

    const dmg = DAMAGES[this.level - 1] ?? 50;

    // Place 2 nodes at fixed distance (190px) on a random axis through the player.
    // This guarantees a consistent ~380px arc with the midpoint near the player.
    const arcAngle = Math.random() * Math.PI; // random orientation 0-180°
    const ARM = 190;
    const node1 = this._placeNode(
      player.x + Math.cos(arcAngle) * ARM,
      player.y + Math.sin(arcAngle) * ARM,
    );
    const node2 = this._placeNode(
      player.x - Math.cos(arcAngle) * ARM,
      player.y - Math.sin(arcAngle) * ARM,
    );
    this._nodes = [node1, node2];

    const arcDuration = 2000;
    const tickInterval = 200;
    let elapsed = 0;

    // Arc tick: draw lightning and deal damage every 200ms for 2000ms
    const arcTimer = this.scene.time.addEvent({
      delay: tickInterval,
      repeat: (arcDuration / tickInterval) - 1,
      callback: () => {
        if (!this.scene || !node1.scene || !node2.scene) return;

        this._drawArc(node1.x, node1.y, node2.x, node2.y);

        // Damage enemies near midpoint
        const mx = (node1.x + node2.x) / 2;
        const my = (node1.y + node2.y) / 2;
        const dist = Math.hypot(node2.x - node1.x, node2.y - node1.y);
        const hitRadius = Math.max(60, dist / 2);

        const enemies = this.getEnemiesInRadius(mx, my, hitRadius);
        for (const e of enemies) {
          let hp = (e.getData('hp') || 0) - dmg;
          e.setData('hp', hp);
          e.setTint(0xffff00);
          this.scene.time.delayedCall(80, () => { if (e.active) e.clearTint(); });
          if (hp <= 0 && e.active) {
            this.scene.time.delayedCall(0, () => { if (e.active) killEnemy(this.scene, e); });
          }
        }

        elapsed += tickInterval;
        if (elapsed >= arcDuration) {
          this._clearNodes();
        }
      },
    });

    this._nodeTimers.push(arcTimer);

    // Auto-clear after 2200ms safety net
    this.scene.time.delayedCall(arcDuration + 200, () => this._clearNodes());
  }

  _placeNode(x, y) {
    const node = this.scene.add.circle(x, y, 8, 0xffff00).setDepth(16);
    // Glow ring
    const glow = this.scene.add.circle(x, y, 14, 0xffff00, 0.3).setDepth(15);
    node._glow = glow;
    return node;
  }

  _drawArc(x1, y1, x2, y2) {
    const g = this.scene.add.graphics().setDepth(16);
    // Jittered lightning line
    const steps = 6;
    const pts = [{ x: x1, y: y1 }];
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      pts.push({
        x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * 30,
        y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * 30,
      });
    }
    pts.push({ x: x2, y: y2 });

    g.lineStyle(3, 0xffff00, 1.0);
    for (let i = 0; i < pts.length - 1; i++) {
      g.lineBetween(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
    }
    g.lineStyle(8, 0xffff44, 0.25);
    g.lineBetween(x1, y1, x2, y2);

    this.scene.tweens.add({
      targets: g,
      alpha: 0,
      duration: 150,
      onComplete: () => { if (g && g.scene) g.destroy(); },
    });
  }

  _clearNodes() {
    for (const node of this._nodes) {
      if (node && node.scene) {
        if (node._glow && node._glow.scene) node._glow.destroy();
        node.destroy();
      }
    }
    this._nodes = [];
    for (const t of this._nodeTimers) {
      if (t) t.remove();
    }
    this._nodeTimers = [];
  }

  onDestroy() {
    this._clearNodes();
  }
}

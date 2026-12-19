/**
 * CrystalOrbiters.js — PA02 passive CC ability.
 *
 * Crystal shards orbit the player ship and damage any enemy on contact.
 * Orbiting bodies: contact damage with 400ms hit cooldown per orbiter per enemy.
 * Single-pass collision: for each orbiter, for each enemy — no damageEnemiesInRadius.
 */

import { PassiveCCBase } from './PassiveCCBase.js';
import { PASSIVE_CC_ABILITIES } from '../config/passiveCCAbilities.js';

const CONFIGS = PASSIVE_CC_ABILITIES.find(a => a.id === 'PA02').levels;
const ORBIT_SPEED_BASE = 1.8; // radians per second
const BODY_RADIUS = 14;       // collision radius for distance check
const BODY_DRAW_R = 10;       // visual radius

export class CrystalOrbiters extends PassiveCCBase {
  constructor(scene, manager) {
    super(scene, manager);
    this._orbitAngle = 0;
    this._cfg = null;
    this._bodyPositions = [];
  }

  onLevelChanged(level) {
    this._cfg = CONFIGS[level - 1];
  }

  update(time, delta) {
    if (!this._cfg) return;
    const player = this.scene.player;
    if (!player?.active) return;
    const dt = delta / 1000;
    const spinSpeed = this._cfg.spinSpeed || ORBIT_SPEED_BASE;
    this._orbitAngle += spinSpeed * dt;

    const count = this._cfg.orbCount;
    const radius = this._cfg.orbitRadius;
    const dmg = this._cfg.damage;

    // Compute body positions
    this._bodyPositions = [];
    for (let i = 0; i < count; i++) {
      const angleOffset = (i * Math.PI * 2) / count;
      const angle = this._orbitAngle + angleOffset;
      this._bodyPositions.push({
        x: player.x + Math.cos(angle) * radius,
        y: player.y + Math.sin(angle) * radius,
      });
    }

    // Collision check — single pass: per orbiter, per enemy
    const enemies = this.scene.enemies?.getChildren?.() || [];
    for (let bi = 0; bi < this._bodyPositions.length; bi++) {
      const body = this._bodyPositions[bi];
      for (const e of enemies) {
        if (!e.active) continue;
        const dx = e.x - body.x;
        const dy = e.y - body.y;
        if (Math.sqrt(dx * dx + dy * dy) > BODY_RADIUS + 20) continue; // 20 = enemy approx radius

        // Hit cooldown per orbiter index
        const hitKey = `_orbHit${bi}`;
        const lastHit = e.getData(hitKey) || 0;
        if (time - lastHit < 400) continue;
        e.setData(hitKey, time);

        const attackId = this.beginAttack('crystal-orbiter');
        const result = this.resolveDamage(e, {
          source: 'crystal-orbiter-contact', attackId, finalDamage: dmg,
          allowLifeSteal: false,
        });
        if (!result.killed) {
          this._flashEnemy(e);
        }
      }
    }
  }

  _flashEnemy(enemy) {
    if (!enemy.active) return;
    const existing = enemy.getData('_ccFlashTimer');
    if (existing) existing.remove();
    enemy.setTint(0xaaddff); // cyan-tinted flash for crystal
    const t = this.scene.time.delayedCall(80, () => {
      if (enemy.active) enemy.clearTint();
      enemy.setData('_ccFlashTimer', null);
    });
    enemy.setData('_ccFlashTimer', t);
  }

  drawEffects(graphics, time) {
    if (!this._bodyPositions?.length) return;
    const pulse = 0.7 + 0.3 * Math.sin(time * 0.005);
    for (const pos of this._bodyPositions) {
      // Outer glow
      graphics.fillStyle(0x88ddff, 0.25 * pulse);
      graphics.fillCircle(pos.x, pos.y, BODY_DRAW_R + 4);
      // Core crystal body
      graphics.fillStyle(0xaaddff, 0.9 * pulse);
      graphics.fillCircle(pos.x, pos.y, BODY_DRAW_R);
      // White highlight
      graphics.fillStyle(0xffffff, 0.6);
      graphics.fillCircle(pos.x - 3, pos.y - 3, 4);
    }
  }
}

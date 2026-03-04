/**
 * W24 ShieldSatellites — Survivor.io Guardian style
 *
 * 3 shield panels orbit the player, intercepting enemy bullets on contact.
 * Each panel absorbs a limited number of bullets before disappearing.
 * Destroyed panels respawn after 5 seconds.
 *
 * Levels:
 *   L1: 3 panels, 2 bullet HP each, 5s respawn
 *   L2: 3 panels, 2 bullet HP each, 4.5s respawn
 *   L3: 3 panels, 3 bullet HP each, 4s respawn
 *   L4: 3 panels, 3 bullet HP each, 3.5s respawn
 *   L5: 3 panels, 5 bullet HP each, 3s respawn
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const PANEL_COUNT   = 3;
const ORBIT_RADIUS  = 90;
const ORBIT_SPEED   = 1.0; // rad/s
const PANEL_BULLET_HP = [2, 2, 3, 3, 5];
const RESPAWN_DELAYS  = [5000, 4500, 4000, 3500, 3000];
const INTERCEPT_DIST  = 18; // px — bullet must be within this distance of panel center

export class W24_ShieldSatellites extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._panels     = []; // { gfx, hp, active }
    this._orbitAngle = 0;
  }

  getBaseInterval() {
    return 99999; // update() drives behavior
  }

  onCreate() {
    this._buildPanels();
  }

  onLevelChanged() {
    // Update panel HP caps for current level (don't rebuild)
    const maxHp = PANEL_BULLET_HP[this.level - 1] ?? 2;
    for (const p of this._panels) {
      if (p.hp > maxHp) p.hp = maxHp;
    }
  }

  _buildPanels() {
    this._destroyPanels();
    const maxHp = PANEL_BULLET_HP[this.level - 1] ?? 2;
    for (let i = 0; i < PANEL_COUNT; i++) {
      const gfx = this.scene.add.rectangle(0, 0, 8, 44, 0x88aaff).setDepth(20);
      this._panels.push({ gfx, hp: maxHp, active: true });
    }
  }

  update(time, delta) {
    if (!this.active) return;

    const player = this.scene.player;
    if (!player?.active) {
      for (const p of this._panels) {
        if (p.gfx?.scene) p.gfx.setVisible(false);
      }
      return;
    }

    const dt = delta / 1000;
    this._orbitAngle += ORBIT_SPEED * dt;

    for (let i = 0; i < this._panels.length; i++) {
      const panel = this._panels[i];
      if (!panel.gfx?.scene) continue;

      const angleI = this._orbitAngle + (i / PANEL_COUNT) * Math.PI * 2;
      const px = player.x + Math.cos(angleI) * ORBIT_RADIUS;
      const py = player.y + Math.sin(angleI) * ORBIT_RADIUS;

      panel.gfx.setPosition(px, py);
      panel.gfx.setRotation(angleI);
      panel.gfx.setVisible(panel.active);

      if (!panel.active) continue;

      // Check enemy bullets for interception
      const enemyBullets = this.scene.enemyBullets?.getChildren?.() ?? [];
      for (const b of enemyBullets) {
        if (!b.active) continue;
        const dist = Math.hypot(b.x - px, b.y - py);
        if (dist < INTERCEPT_DIST) {
          // Intercept!
          this._interceptBullet(b, panel, i);
          break; // one bullet per panel per frame
        }
      }
    }
  }

  _interceptBullet(bullet, panel, panelIndex) {
    // Visual flash at impact
    const flash = this.scene.add.circle(bullet.x, bullet.y, 16, 0x88aaff, 0.8).setDepth(22);
    this.scene.tweens.add({
      targets: flash,
      alpha: 0,
      scaleX: 2,
      scaleY: 2,
      duration: 200,
      onComplete: () => { if (flash?.scene) flash.destroy(); },
    });

    // Destroy the enemy bullet
    bullet.setActive(false).setVisible(false);
    if (bullet.body) bullet.body.enable = false;

    // Reduce panel HP
    panel.hp -= 1;
    if (panel.hp <= 0) {
      this._destroyPanel(panel, panelIndex);
    }
  }

  _destroyPanel(panel, panelIndex) {
    panel.active = false;
    if (panel.gfx?.scene) {
      panel.gfx.setVisible(false);
    }

    // Respawn after delay
    const respawnDelay = RESPAWN_DELAYS[this.level - 1] ?? 5000;
    this.scene.time.delayedCall(respawnDelay, () => {
      if (!this.active || !this.scene) return;
      const maxHp = PANEL_BULLET_HP[this.level - 1] ?? 2;
      panel.hp     = maxHp;
      panel.active = true;
      if (panel.gfx?.scene) panel.gfx.setVisible(true);
    });
  }

  _destroyPanels() {
    for (const p of this._panels) {
      if (p.gfx?.scene) p.gfx.destroy();
    }
    this._panels = [];
  }

  onDestroy() {
    this._destroyPanels();
  }
}

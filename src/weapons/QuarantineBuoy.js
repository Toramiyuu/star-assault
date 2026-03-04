/**
 * QuarantineBuoy.js - C08 Control weapon (active button: place buoy)
 *
 * Active button places a buoy at player position. Enemies entering 40px
 * of buoy get stuck (velocity=0, wobble) for 2s. Buoy grows per absorbed.
 * When 3 enemies are simultaneously stuck, buoy transforms to an impassable
 * wall for 12s.
 *
 * Level 1: Stick radius 40px, wall at 3 simultaneously, 1 buoy max
 * Level 2: Stick radius 60px, wall at 4, max 2 buoys
 * Level 3: PANDEMIC PROTOCOL — wall expiry infects 120px area for 5s;
 *           10+ infected = PANDEMIC pulse 50 dmg AoE 200px
 *
 * Synergy with K05 (Ripcord): wall zones count as echo-boost zones
 * for Ripcord detonation (check buoyWall flag on the wall body).
 */
import { ControlWeaponBase } from './ControlWeaponBase.js';
import { killEnemy } from '../utils/CombatUtils.js';

const BUOY_COLOR = 0xFFCC00;       // yellow
const WALL_COLOR = 0x888888;       // gray
const STICK_DURATION = 2000;       // ms stuck per enemy
const WALL_DURATION = 12000;       // ms wall lasts
const WALL_WIDTH = 120;
const WALL_HEIGHT = 40;
const INFECT_RADIUS = 120;         // L3 pandemic zone radius
const INFECT_DURATION = 5000;      // ms infection lasts
const PANDEMIC_THRESHOLD = 10;     // infected count to trigger pulse
const PANDEMIC_RADIUS = 200;       // pulse radius
const PANDEMIC_DAMAGE = 50;

export class QuarantineBuoy extends ControlWeaponBase {
  constructor(scene) {
    super(scene);
    // Each buoy: { x, y, gfx, rotAngle, stuckCount, stuckEnemies: Map<enemy, releaseTime>, isWall, wallGfx, wallTimer, infectedArea }
    this._buoys = [];
    this._infectedEnemies = new Map(); // enemy -> infect start time
    this._infectGraphics = [];
    this._totalInfected = 0;
    this._pandemicTriggered = false;
  }

  onActivate() {
    // Nothing to auto-spawn — active button only
  }

  onDeactivate() {
    this._clearAll();
  }

  onLevelUp(n) {
    // Level-up doesn't reset existing buoys
  }

  /**
   * Called when player presses the active action button.
   * Places a buoy at player's current position.
   */
  triggerActive() {
    if (!this.active) return;
    const player = this.scene.player;
    if (!player?.active) return;

    const maxBuoys = this.level >= 2 ? 2 : 1;
    // Remove oldest buoy if at max
    if (this._buoys.length >= maxBuoys) {
      const oldest = this._buoys.shift();
      this._destroyBuoy(oldest);
    }

    this._placeBuoy(player.x, player.y);
  }

  _stickRadius() {
    return this.level >= 2 ? 60 : 40;
  }

  _wallThreshold() {
    return this.level >= 2 ? 4 : 3;
  }

  _placeBuoy(x, y) {
    const gfx = this.scene.add.graphics().setDepth(17);
    const buoy = {
      x,
      y,
      gfx,
      rotAngle: 0,
      stuckCount: 0,
      baseRadius: 18,
      stuckEnemies: new Map(), // enemy -> { releaseTime, wobbleDir }
      isWall: false,
      wallGfx: null,
      wallTimer: null,
      infectedArea: false,
      placed: true,
    };
    this._buoys.push(buoy);
    this._drawBuoy(buoy);
  }

  _drawBuoy(buoy) {
    if (!buoy.gfx?.scene) return;
    const { x, y, rotAngle, baseRadius, stuckCount } = buoy;
    // Visual radius grows with stuck count
    const r = baseRadius + stuckCount * 4;
    const g = buoy.gfx;
    g.clear();

    // Hexagon body (6-sided polygon)
    g.fillStyle(BUOY_COLOR, 0.85);
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i - Math.PI / 6;
      pts.push({ x: x + Math.cos(angle) * r, y: y + Math.sin(angle) * r });
    }
    g.fillPoints(pts, true);

    // Rotating caution stripes (2 diagonal lines)
    g.lineStyle(3, 0xFF4400, 0.9);
    const stripAngle = rotAngle;
    const sa = Math.cos(stripAngle) * r * 0.6;
    const sb = Math.sin(stripAngle) * r * 0.6;
    g.lineBetween(x - sa, y - sb, x + sa, y + sb);
    const stripAngle2 = rotAngle + Math.PI / 2;
    const sc = Math.cos(stripAngle2) * r * 0.6;
    const sd = Math.sin(stripAngle2) * r * 0.6;
    g.lineBetween(x - sc, y - sd, x + sc, y + sd);

    // Border ring
    g.lineStyle(2, 0xFF8800, 0.7);
    g.strokePoints(pts, true);
  }

  _drawWall(buoy) {
    if (buoy.wallGfx?.scene) buoy.wallGfx.destroy();
    buoy.wallGfx = this.scene.add.graphics().setDepth(17);
    const g = buoy.wallGfx;
    g.fillStyle(WALL_COLOR, 0.9);
    g.fillRect(buoy.x - WALL_WIDTH / 2, buoy.y - WALL_HEIGHT / 2, WALL_WIDTH, WALL_HEIGHT);
    g.lineStyle(2, 0xAAAAAA, 1.0);
    g.strokeRect(buoy.x - WALL_WIDTH / 2, buoy.y - WALL_HEIGHT / 2, WALL_WIDTH, WALL_HEIGHT);
  }

  _transformToWall(buoy) {
    buoy.isWall = true;
    if (buoy.gfx?.scene) { buoy.gfx.destroy(); buoy.gfx = null; }

    // Release all stuck enemies
    for (const [enemy] of buoy.stuckEnemies) {
      if (enemy?.active) {
        enemy.setData('quarantined', false);
        if (enemy?.active) enemy.clearTint();
      }
    }
    buoy.stuckEnemies.clear();

    this._drawWall(buoy);
    buoy.wallTimer = this.scene.time.delayedCall(WALL_DURATION, () => {
      this._wallExpire(buoy);
    });
  }

  _wallExpire(buoy) {
    const wx = buoy.x;
    const wy = buoy.y;

    // L3: PANDEMIC PROTOCOL — infect area
    if (this.level >= 3) {
      this._activateInfection(wx, wy);
    }

    const idx = this._buoys.indexOf(buoy);
    if (idx >= 0) this._buoys.splice(idx, 1);
    this._destroyBuoy(buoy);
  }

  _activateInfection(cx, cy) {
    // Draw infection zone
    const infectGfx = this.scene.add.graphics().setDepth(14);
    infectGfx.fillStyle(0x00FF88, 0.15);
    infectGfx.fillCircle(cx, cy, INFECT_RADIUS);
    infectGfx.lineStyle(2, 0x00FF88, 0.4);
    infectGfx.strokeCircle(cx, cy, INFECT_RADIUS);
    this._infectGraphics.push(infectGfx);

    this._totalInfected = 0;
    this._pandemicTriggered = false;

    // Infection expires after INFECT_DURATION
    this.scene.time.delayedCall(INFECT_DURATION, () => {
      if (infectGfx.scene) infectGfx.destroy();
      const gfxIdx = this._infectGraphics.indexOf(infectGfx);
      if (gfxIdx >= 0) this._infectGraphics.splice(gfxIdx, 1);

      // Clean up infected flags
      for (const [enemy] of this._infectedEnemies) {
        if (enemy?.active) enemy.setData('infected', false);
      }
      this._infectedEnemies.clear();
    });

    // Store zone info for update check
    this._activeInfectionZone = { cx, cy, start: this.scene.time.now };
  }

  _destroyBuoy(buoy) {
    if (buoy.gfx?.scene) buoy.gfx.destroy();
    if (buoy.wallGfx?.scene) buoy.wallGfx.destroy();
    if (buoy.wallTimer) buoy.wallTimer.remove(false);
    for (const [enemy] of buoy.stuckEnemies) {
      if (enemy?.active) {
        enemy.setData('quarantined', false);
        enemy.setData('quarantineWobble', null);
        if (enemy?.active) enemy.clearTint();
      }
    }
    buoy.stuckEnemies.clear();
  }

  _triggerPandemic(cx, cy) {
    if (this._pandemicTriggered) return;
    this._pandemicTriggered = true;

    // AoE 200px 50 dmg
    const enemies = this.scene.enemies ? this.scene.enemies.getChildren() : [];
    for (const e of enemies) {
      if (!e.active) continue;
      const dist = Math.hypot(e.x - cx, e.y - cy);
      if (dist <= PANDEMIC_RADIUS) {
        let hp = e.getData('hp') - PANDEMIC_DAMAGE;
        e.setData('hp', hp);
        if (hp <= 0) killEnemy(this.scene, e);
      }
    }

    // Show "PANDEMIC!" text
    if (this.scene.floatingText?.show) {
      this.scene.floatingText.show(cx, cy, 'PANDEMIC!', { color: '#00FF88', size: 36, duration: 2000 });
    } else if (this.scene.floatingTextManager?.showText) {
      this.scene.floatingTextManager.showText(cx, cy, 'PANDEMIC!', 0x00FF88, 36, 2000);
    }

    // Pulse ring
    const ring = this.scene.add.graphics().setDepth(19);
    this.scene.tweens.add({
      targets: { r: 0, alpha: 0.8 },
      r: PANDEMIC_RADIUS,
      alpha: 0,
      duration: 600,
      ease: 'Quad.easeOut',
      onUpdate: (tween, target) => {
        if (!ring.scene) return;
        ring.clear();
        ring.lineStyle(4, 0x00FF88, target.alpha);
        ring.strokeCircle(cx, cy, target.r);
      },
      onComplete: () => { if (ring.scene) ring.destroy(); },
    });
  }

  onUpdate(delta) {
    const dt = delta / 1000;
    const now = this.scene.time.now;
    const stickR = this._stickRadius();
    const wallThresh = this._wallThreshold();

    for (const buoy of this._buoys) {
      if (buoy.isWall) {
        // Wall blocks enemies — push enemies out of wall bounds
        const enemies = this.scene.enemies ? this.scene.enemies.getChildren() : [];
        for (const e of enemies) {
          if (!e.active || e.getData('overrideAlly')) continue;
          const ex = e.x;
          const ey = e.y;
          // Check rectangle intersection
          const wx1 = buoy.x - WALL_WIDTH / 2;
          const wx2 = buoy.x + WALL_WIDTH / 2;
          const wy1 = buoy.y - WALL_HEIGHT / 2;
          const wy2 = buoy.y + WALL_HEIGHT / 2;
          if (ex > wx1 && ex < wx2 && ey > wy1 && ey < wy2) {
            // Push enemy out (find shortest exit direction)
            const distLeft = ex - wx1;
            const distRight = wx2 - ex;
            const distTop = ey - wy1;
            const distBottom = wy2 - ey;
            const minH = Math.min(distLeft, distRight);
            const minV = Math.min(distTop, distBottom);
            if (minH < minV) {
              // Push horizontally
              if (distLeft < distRight) e.x = wx1 - 2;
              else e.x = wx2 + 2;
              if (e.body) e.body.velocity.x = 0;
            } else {
              // Push vertically
              if (distTop < distBottom) e.y = wy1 - 2;
              else e.y = wy2 + 2;
              if (e.body) e.body.velocity.y = 0;
            }
          }
        }
        continue;
      }

      // Buoy mode — rotate caution stripes
      buoy.rotAngle += 30 * (Math.PI / 180) * dt; // 30 deg/s

      const enemies = this.scene.enemies ? this.scene.enemies.getChildren() : [];
      let simultaneouslyStuck = 0;

      // Release expired stuck enemies
      for (const [enemy, stuckData] of [...buoy.stuckEnemies]) {
        if (!enemy?.active) {
          buoy.stuckEnemies.delete(enemy);
          continue;
        }
        if (now >= stuckData.releaseTime) {
          enemy.setData('quarantined', false);
          if (enemy?.active) enemy.clearTint();
          buoy.stuckEnemies.delete(enemy);
        } else {
          simultaneouslyStuck++;
          // Wobble stuck enemy (small random nudges)
          if (enemy.body) {
            const wobble = 10;
            const wx = (Math.random() - 0.5) * wobble;
            const wy = (Math.random() - 0.5) * wobble;
            enemy.body.velocity.x = wx;
            enemy.body.velocity.y = wy;
          }
        }
      }

      // Check new enemies entering stick radius
      for (const e of enemies) {
        if (!e.active || buoy.stuckEnemies.has(e) || e.getData('quarantined')) continue;
        const dist = Math.hypot(e.x - buoy.x, e.y - buoy.y);
        if (dist <= stickR) {
          e.setData('quarantined', true);
          e.clearTint();
          e.setTint(0xFF8800); // orange: visually marks quarantined enemies
          buoy.stuckEnemies.set(e, { releaseTime: now + STICK_DURATION });
          buoy.stuckCount++;
          simultaneouslyStuck++;
        }
      }

      // Check wall threshold
      if (simultaneouslyStuck >= wallThresh) {
        this._transformToWall(buoy);
      } else {
        this._drawBuoy(buoy);
      }
    }

    // L3: Pandemic infection zone — tag enemies passing through
    if (this.level >= 3 && this._activeInfectionZone) {
      const zone = this._activeInfectionZone;
      const elapsed = now - zone.start;
      if (elapsed < INFECT_DURATION) {
        const enemies = this.scene.enemies ? this.scene.enemies.getChildren() : [];
        for (const e of enemies) {
          if (!e.active || this._infectedEnemies.has(e)) continue;
          const dist = Math.hypot(e.x - zone.cx, e.y - zone.cy);
          if (dist <= INFECT_RADIUS) {
            e.setData('infected', true);
            this._infectedEnemies.set(e, now);
            this._totalInfected++;
            if (this._totalInfected >= PANDEMIC_THRESHOLD && !this._pandemicTriggered) {
              this._triggerPandemic(zone.cx, zone.cy);
            }
          }
        }

        // Apply 15 DPS to infected enemies
        for (const [enemy, infectStart] of [...this._infectedEnemies]) {
          if (!enemy?.active) {
            this._infectedEnemies.delete(enemy);
            continue;
          }
          const infectElapsed = now - infectStart;
          if (infectElapsed > INFECT_DURATION) {
            enemy.setData('infected', false);
            this._infectedEnemies.delete(enemy);
          } else {
            // 15 DPS = 15 * dt damage per frame
            const infectDmg = 15 * dt;
            let hp = enemy.getData('hp') - infectDmg;
            enemy.setData('hp', hp);
            if (hp <= 0) {
              killEnemy(this.scene, enemy);
              this._infectedEnemies.delete(enemy);
            }
          }
        }
      } else {
        this._activeInfectionZone = null;
      }
    }
  }

  _clearAll() {
    for (const buoy of this._buoys) {
      this._destroyBuoy(buoy);
    }
    this._buoys = [];
    for (const gfx of this._infectGraphics) {
      if (gfx.scene) gfx.destroy();
    }
    this._infectGraphics = [];
    this._infectedEnemies.clear();
    this._activeInfectionZone = null;
  }
}

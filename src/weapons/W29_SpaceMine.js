/**
 * W29 SpaceMine — Survivor.io Modular Mine style
 *
 * Deploys proximity mines at the player's current position.
 * Mines arm after 1s, then detonate when an enemy comes within 50px.
 * Maximum active mines: 3-5 depending on level (removes oldest at cap).
 *
 * Levels:
 *   L1: 3000ms interval, 3 mines max, 35 dmg, 150px blast
 *   L2: 2700ms interval, 3 mines max, 46 dmg, 155px blast
 *   L3: 2400ms interval, 4 mines max, 58 dmg, 160px blast
 *   L4: 2000ms interval, 4 mines max, 74 dmg, 165px blast
 *   L5: 1600ms interval, 5 mines max, 95 dmg, 175px blast
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { killEnemy } from '../utils/CombatUtils.js';

const INTERVALS   = [3000, 2700, 2400, 2000, 1600];
const MAX_MINES   = [3, 3, 4, 4, 5];
const DAMAGES     = [35, 46, 58, 74, 95];
const BLAST_RADII = [150, 155, 160, 165, 175];

const ARM_DELAY    = 1000;  // ms before mine becomes active
const CHECK_DELAY  = 200;   // ms between proximity checks
const TRIGGER_DIST = 50;    // px — enemy must be within this to trigger
const MINE_LIFETIME = 8000; // ms if not triggered

export class W29_SpaceMine extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._mines = []; // { gfx, core, armed, x, y, timer, checkTimer }
  }

  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 3000;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const maxMines = MAX_MINES[this.level - 1] ?? 3;
    const dmg      = DAMAGES[this.level - 1] ?? 35;
    const blast    = BLAST_RADII[this.level - 1] ?? 150;

    // Remove oldest mine if at cap
    if (this._mines.length >= maxMines) {
      this._removeMine(this._mines[0]);
    }

    this._deployMine(player.x, player.y, dmg, blast);
  }

  _deployMine(x, y, dmg, blast) {
    // Mine visual — dark red circle, flashes when armed
    const gfx  = this.scene.add.circle(x, y, 14, 0xff3300, 0.9).setDepth(16);
    const core = this.scene.add.circle(x, y, 5, 0xff8800, 0).setDepth(17);
    const mine = { gfx, core, armed: false, x, y, timer: null, checkTimer: null, exploded: false };
    this._mines.push(mine);

    // Arm after 1s
    const armTimer = this.scene.time.delayedCall(ARM_DELAY, () => {
      if (!mine.armed && !mine.exploded) {
        mine.armed = true;
        if (core?.scene) {
          core.setAlpha(1);
          // Pulse core to signal armed
          this.scene.tweens.add({
            targets: core,
            alpha: 0.2,
            yoyo: true,
            repeat: -1,
            duration: 400,
          });
        }
      }
    });

    // Proximity check when armed
    mine.checkTimer = this.scene.time.addEvent({
      delay: CHECK_DELAY,
      repeat: Math.floor(MINE_LIFETIME / CHECK_DELAY) - 1,
      callback: () => {
        if (mine.exploded || !mine.armed) return;
        const enemies = this.getEnemiesInRadius(mine.x, mine.y, TRIGGER_DIST);
        if (enemies.length > 0) {
          this._detonateMine(mine, dmg, blast);
        }
      },
    });

    // Lifetime expiry
    mine.timer = this.scene.time.delayedCall(MINE_LIFETIME, () => {
      if (!mine.exploded) this._removeMine(mine);
    });
  }

  _detonateMine(mine, dmg, blast) {
    if (mine.exploded) return;
    mine.exploded = true;
    if (mine.checkTimer) mine.checkTimer.remove();
    if (mine.timer) mine.timer.remove();

    // Explosion visual
    const boom = this.scene.add.circle(mine.x, mine.y, blast * 0.3, 0xff3300, 0.9).setDepth(20);
    const ring  = this.scene.add.circle(mine.x, mine.y, blast * 0.15, 0xff8800, 0.7).setDepth(21);
    this.scene.tweens.add({
      targets: [boom, ring],
      scaleX: 3.5,
      scaleY: 3.5,
      alpha: 0,
      duration: 450,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (boom?.scene) boom.destroy();
        if (ring?.scene) ring.destroy();
      },
    });

    // Damage enemies in blast radius
    const enemies = this.getEnemiesInRadius(mine.x, mine.y, blast);
    for (const e of enemies) {
      let hp = (e.getData('hp') || 0) - dmg;
      e.setData('hp', hp);
      e.setTint(0xff3300);
      this.scene.time.delayedCall(100, () => { if (e.active) e.clearTint(); });
      if (hp <= 0 && e.active) {
        this.scene.time.delayedCall(0, () => { if (e.active) killEnemy(this.scene, e); });
      }
    }

    // Destroy mine graphics
    if (mine.gfx?.scene)  mine.gfx.destroy();
    if (mine.core?.scene) mine.core.destroy();
    const idx = this._mines.indexOf(mine);
    if (idx !== -1) this._mines.splice(idx, 1);
  }

  _removeMine(mine) {
    mine.exploded = true;
    if (mine.checkTimer) mine.checkTimer.remove();
    if (mine.timer) mine.timer.remove();
    if (mine.gfx?.scene) {
      this.scene.tweens.add({
        targets: [mine.gfx, mine.core],
        alpha: 0,
        duration: 200,
        onComplete: () => {
          if (mine.gfx?.scene)  mine.gfx.destroy();
          if (mine.core?.scene) mine.core.destroy();
        },
      });
    }
    const idx = this._mines.indexOf(mine);
    if (idx !== -1) this._mines.splice(idx, 1);
  }

  onDestroy() {
    for (const mine of [...this._mines]) {
      if (mine.checkTimer) mine.checkTimer.remove();
      if (mine.timer) mine.timer.remove();
      if (mine.gfx?.scene)  mine.gfx.destroy();
      if (mine.core?.scene) mine.core.destroy();
    }
    this._mines = [];
  }
}

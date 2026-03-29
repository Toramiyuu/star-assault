/**
 * BlackHole.js — Late-game gravitational pull hazard.
 *
 * Lifecycle: WARNING (5s) -> ACTIVE (12s) -> COMPLETE
 *
 * Pulls all entities within 2000px toward center with distance-scaled force.
 * Instant death at 80px center for player and enemies.
 * Boss resists with reduced damage (10% maxHP/s instead of instant kill).
 *
 * Only spawns after minute 15 (gated by HazardManager PACING config).
 *
 * Phase 31 — System 7d from phase-c-prompt.md.
 */

import { GAME } from '../../config/constants.js';
import { HAZARDS } from '../../config/constants.js';
import { killEnemy } from '../../utils/CombatUtils.js';
import { DebugLogger } from '../DebugLogger.js';

// ── State machine phases ─────────────────────────────────────────────────────
const PHASE_WARNING  = 'WARNING';
const PHASE_ACTIVE   = 'ACTIVE';
const PHASE_COMPLETE = 'COMPLETE';

// ── Death radius — instant kill for player and enemies ──────────────────────
const DEATH_RADIUS = 80;

// ── Performance: max enemies processed for gravity pull ─────────────────────
const MAX_PULL_ENEMIES = 100;

// ── Accretion disk visual rotation speed (radians/second) ───────────────────
const DISK_ANGULAR_VELOCITY = 2; // rad/s

// ── Pull velocity cap to prevent teleporting ────────────────────────────────
const MAX_PULL_VELOCITY_ADD = 600; // px/s max addition per frame

export class BlackHole {
  /**
   * @param {Phaser.Scene} scene — the GameScene instance
   * @param {Function} random — seeded random function
   */
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.type = 'black_hole';

    // State machine
    this._phase = PHASE_WARNING;
    this._elapsed = 0;

    // Spawn position — random within camera viewport (world space)
    const cam = scene.cameras.main;
    const wv = cam.worldView;
    this._centerX = wv.x + 200 + random() * (wv.width - 400);
    this._centerY = wv.y + 200 + random() * (wv.height - 400);

    // Visual elements
    this._warningText = null;
    this._warningDot = null;
    this._warningRings = [];
    this._bhSprite = null;
    this._bhAnimSprite = null;  // Animated spritesheet sprite (behind Graphics disk)
    this._diskGfx = null;
    this._diskAngle = 0;

    // Stats for logging
    this._enemiesKilled = 0;
    this._playerKilled = false;
    this._xpConsumed = 0;

    // Start warning phase
    this._createWarning();
  }

  // ── WARNING PHASE — 5s with growing dark circle and pulsing rings ──────────

  _createWarning() {
    const scene = this.scene;

    // "BLACK HOLE FORMING" text centered on screen (viewport-fixed)
    this._warningText = scene.add.text(GAME.WIDTH / 2, GAME.HEIGHT / 2 - 60, 'BLACK HOLE FORMING', {
      fontFamily: 'Arial',
      fontSize: '36px',
      color: '#aa44ff',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(200);

    // Small dark circle at spawn position that grows over warning duration
    this._warningDot = scene.add.graphics().setDepth(12);
    this._warningDot.fillStyle(0x110022, 0.9);
    this._warningDot.fillCircle(0, 0, 16);
    this._warningDot.setPosition(this._centerX, this._centerY);
    this._warningDotScale = 0.5;

    // 3 expanding pulsing rings around the center
    for (let i = 0; i < 3; i++) {
      const ring = scene.add.graphics().setDepth(11);
      ring.setPosition(this._centerX, this._centerY);
      this._warningRings.push({
        gfx: ring,
        radius: 20 + i * 15,
        baseAlpha: 0.5 - i * 0.12,
        phase: i * (Math.PI * 2 / 3), // stagger ring pulses
      });
    }
  }

  /**
   * Update warning phase visuals — growing dot, pulsing rings, camera shake.
   * @param {number} delta — ms since last frame
   */
  _updateWarning(delta) {
    const t = this._elapsed / HAZARDS.BLACK_HOLE.WARNING_DURATION; // 0-1 progress

    // Grow dark circle from 16px (scale 0.5) to 48px (scale 3.0)
    if (this._warningDot) {
      this._warningDotScale = 0.5 + t * 2.5;
      this._warningDot.setScale(this._warningDotScale);
    }

    // Pulse expanding rings
    for (const ring of this._warningRings) {
      ring.gfx.clear();
      const expandR = ring.radius + t * 40;
      const alpha = ring.baseAlpha * (0.5 + 0.5 * Math.sin(this._elapsed * 0.005 + ring.phase));
      ring.gfx.lineStyle(2, 0x8844ff, alpha);
      ring.gfx.strokeCircle(0, 0, expandR);
    }

    // Pulse warning text
    if (this._warningText) {
      const pulse = 0.7 + 0.3 * Math.sin(this._elapsed * 0.006);
      this._warningText.setAlpha(pulse);
    }

    // Camera shake buildup in last 2 seconds of warning
    if (this._elapsed > 3000 && this._elapsed <= 4000) {
      this.scene.cameraFX?.shake(100, 0.002);
    } else if (this._elapsed > 4000) {
      this.scene.cameraFX?.shake(200, 0.005);
    }
  }

  // ── ACTIVE PHASE — gravitational pull + visual accretion disk ──────────────

  _startActive() {
    const scene = this.scene;

    // Clean up warning visuals
    this._destroyWarningVisuals();

    // Create animated black hole sprite BEHIND the Graphics accretion disk (depth 10)
    // if the Ludo animated spritesheet is available
    const useAnim = scene.anims.exists('anim_black_hole');
    if (useAnim) {
      this._bhAnimSprite = scene.add.sprite(this._centerX, this._centerY, 'ludo_black_hole_anim', 0)
        .setDepth(10)  // behind the accretion disk (11) and static sprite (12)
        .setScale(0.5);
      this._bhAnimSprite.play('anim_black_hole');

      // Scale animated sprite up over first 2 seconds, matching visual radius
      scene.tweens.add({
        targets: this._bhAnimSprite,
        scaleX: 1.5,
        scaleY: 1.5,
        duration: 2000,
        ease: 'Sine.easeOut',
      });
    }

    // Create main black hole sprite at center position (static fallback / overlay)
    this._bhSprite = scene.add.image(this._centerX, this._centerY, 'hazard_blackhole')
      .setDepth(12)
      .setScale(0.5); // starts small, scales up

    // If animated sprite exists, make static sprite semi-transparent overlay
    if (useAnim) {
      this._bhSprite.setAlpha(0.4);
    }

    // Scale up over first 2 seconds
    scene.tweens.add({
      targets: this._bhSprite,
      scaleX: 1.5,
      scaleY: 1.5,
      duration: 2000,
      ease: 'Sine.easeOut',
    });

    // SFX: ambient black hole loop for duration of active phase
    if (scene.sound?.get('black_hole_ambient')) {
      scene.sound.play('black_hole_ambient', { volume: 0.3, loop: true });
    }

    // Accretion disk — Graphics ring rotating each frame
    this._diskGfx = scene.add.graphics()
      .setPosition(this._centerX, this._centerY)
      .setDepth(11);
  }

  /**
   * Draw rotating accretion disk segments around the black hole.
   * @param {number} delta — ms since last frame
   */
  _updateDisk(delta) {
    const gfx = this._diskGfx;
    if (!gfx) return;
    gfx.clear();

    this._diskAngle += DISK_ANGULAR_VELOCITY * (delta / 1000);

    const segCount = 16;
    const radius = 72; // accretion ring radius

    for (let i = 0; i < segCount; i++) {
      const segAngle = this._diskAngle + (i / segCount) * Math.PI * 2;
      const nextAngle = this._diskAngle + ((i + 1) / segCount) * Math.PI * 2;

      // Alternate purple and blue segments for visual variety
      const color = i % 2 === 0 ? 0x8844ff : 0x4488ff;
      const alpha = 0.4 + 0.2 * Math.sin(segAngle * 3);

      gfx.lineStyle(3, color, alpha);
      gfx.beginPath();
      gfx.arc(0, 0, radius, segAngle, nextAngle, false);
      gfx.strokePath();
    }

    // Inner darker ring
    gfx.lineStyle(2, 0x220044, 0.6);
    gfx.strokeCircle(0, 0, 36);
  }

  /**
   * Apply gravitational pull to all entities within radius.
   * Called every frame during ACTIVE phase.
   *
   * @param {number} delta — ms since last frame
   */
  _applyGravity(delta) {
    const scene = this.scene;
    const cx = this._centerX;
    const cy = this._centerY;
    const radius = HAZARDS.BLACK_HOLE.RADIUS;
    const pullBase = HAZARDS.BLACK_HOLE.PULL_STRENGTH_BASE;
    const pullMax = HAZARDS.BLACK_HOLE.PULL_STRENGTH_MAX;
    const dt = delta / 1000; // seconds

    // ── Player pull + death check ──
    if (scene.player?.active) {
      const pdx = cx - scene.player.x;
      const pdy = cy - scene.player.y;
      const pDist = Math.sqrt(pdx * pdx + pdy * pdy);

      if (pDist < radius && pDist > 1) {
        // Normalize direction
        const dirX = pdx / pDist;
        const dirY = pdy / pDist;

        // Lerp pull strength: stronger near center
        const t = 1 - (pDist / radius);
        const strength = pullBase + (pullMax - pullBase) * t;
        const addVx = dirX * strength * dt;
        const addVy = dirY * strength * dt;

        // Cap addition to prevent teleporting
        const addMag = Math.sqrt(addVx * addVx + addVy * addVy);
        const cappedDt = addMag > MAX_PULL_VELOCITY_ADD * dt
          ? (MAX_PULL_VELOCITY_ADD * dt) / addMag
          : 1;

        if (scene.player.body) {
          scene.player.body.velocity.x += addVx * cappedDt;
          scene.player.body.velocity.y += addVy * cappedDt;
        }

        // Instant death at center
        if (pDist < DEATH_RADIUS) {
          scene.damagePlayer(9999, 'black_hole');
          this._playerKilled = true;
        }
      }
    }

    // ── Enemy pull + death ──
    const enemies = scene.enemies?.getChildren();
    if (enemies) {
      // Performance guard: if too many enemies, only process nearest MAX_PULL_ENEMIES
      let processEnemies = enemies.filter(e => e.active);

      if (processEnemies.length > 500) {
        // Sort by distance and take closest 100
        processEnemies.sort((a, b) => {
          const da = (a.x - cx) * (a.x - cx) + (a.y - cy) * (a.y - cy);
          const db = (b.x - cx) * (b.x - cx) + (b.y - cy) * (b.y - cy);
          return da - db;
        });
        processEnemies = processEnemies.slice(0, MAX_PULL_ENEMIES);
        DebugLogger.instance?.log('PERF',
          `HAZARD_PERF_WARN: black_hole processing ${MAX_PULL_ENEMIES}/${enemies.length} enemies (capped)`
        );
      }

      for (const enemy of processEnemies) {
        const edx = cx - enemy.x;
        const edy = cy - enemy.y;
        const eDist = Math.sqrt(edx * edx + edy * edy);

        if (eDist >= radius || eDist < 1) continue;

        const dirX = edx / eDist;
        const dirY = edy / eDist;
        const t = 1 - (eDist / radius);
        const strength = pullBase + (pullMax - pullBase) * t;

        if (enemy.body) {
          enemy.body.velocity.x += dirX * strength * dt;
          enemy.body.velocity.y += dirY * strength * dt;
        }

        // Instant death at center
        if (eDist < DEATH_RADIUS) {
          killEnemy(scene, enemy);
          this._enemiesKilled++;
        }
      }
    }

    // ── Boss damage — 10% maxHP per second at center (not instant kill) ──
    const boss = scene.boss?.aaxBoss;
    if (boss?.sprite?.active) {
      const bdx = cx - boss.sprite.x;
      const bdy = cy - boss.sprite.y;
      const bDist = Math.sqrt(bdx * bdx + bdy * bdy);

      if (bDist < radius && bDist > 1) {
        // Pull boss toward center
        const dirX = bdx / bDist;
        const dirY = bdy / bDist;
        const t = 1 - (bDist / radius);
        const strength = (pullBase + (pullMax - pullBase) * t) * 0.3; // bosses resist more

        if (boss.sprite.body) {
          boss.sprite.body.velocity.x += dirX * strength * dt;
          boss.sprite.body.velocity.y += dirY * strength * dt;
        }

        // Damage boss at center (10% maxHP per second, scaled by delta)
        if (bDist < DEATH_RADIUS && boss.maxHP) {
          const dmg = Math.ceil(boss.maxHP * 0.10 * dt);
          boss.hp -= dmg;
          boss.hp = Math.max(1, boss.hp); // never kill boss outright
        }
      }
    }

    // ── Player bullets — slight pull (20% of entity pull strength) ──
    const bullets = scene.playerBullets?.getChildren();
    if (bullets) {
      for (const bullet of bullets) {
        if (!bullet.active) continue;
        const bdx = cx - bullet.x;
        const bdy = cy - bullet.y;
        const bDist = Math.sqrt(bdx * bdx + bdy * bdy);

        if (bDist >= radius || bDist < 1) continue;

        const dirX = bdx / bDist;
        const dirY = bdy / bDist;
        const t = 1 - (bDist / radius);
        const strength = (pullBase + (pullMax - pullBase) * t) * 0.2;

        if (bullet.body) {
          bullet.body.velocity.x += dirX * strength * dt;
          bullet.body.velocity.y += dirY * strength * dt;
        }
      }
    }

    // ── XP orbs — pull toward center, destroy within 200px ──
    const orbs = scene.xpManager?.orbs;
    if (orbs) {
      for (let i = orbs.length - 1; i >= 0; i--) {
        const orb = orbs[i];
        if (!orb?.active) continue;
        const odx = cx - orb.x;
        const ody = cy - orb.y;
        const oDist = Math.sqrt(odx * odx + ody * ody);

        if (oDist >= radius || oDist < 1) continue;

        const dirX = odx / oDist;
        const dirY = ody / oDist;
        const t = 1 - (oDist / radius);
        const strength = pullBase + (pullMax - pullBase) * t;

        orb.x += dirX * strength * dt;
        orb.y += dirY * strength * dt;

        // Consume orbs within 200px of center
        if (oDist < 200) {
          orb.destroy();
          orbs.splice(i, 1);
          this._xpConsumed++;
        }
      }
    }

    // ── Asteroid debris — pull toward center ──
    const debris = scene.asteroidDebris;
    if (debris) {
      for (const d of debris) {
        if (!d?.active) continue;
        const ddx = cx - d.x;
        const ddy = cy - d.y;
        const dDist = Math.sqrt(ddx * ddx + ddy * ddy);

        if (dDist >= radius || dDist < 1) continue;

        const dirX = ddx / dDist;
        const dirY = ddy / dDist;
        const t = 1 - (dDist / radius);
        const strength = pullBase + (pullMax - pullBase) * t;

        d.x += dirX * strength * dt;
        d.y += dirY * strength * dt;
      }
    }
  }

  // ── COMPLETION — collapse animation ────────────────────────────────────────

  _startCollapse() {
    const scene = this.scene;

    // Scale down black hole sprites to 0 over 1 second
    if (this._bhSprite && this._bhSprite.active) {
      scene.tweens.add({
        targets: this._bhSprite,
        scaleX: 0,
        scaleY: 0,
        duration: 1000,
        ease: 'Power2',
        onComplete: () => {
          if (this._bhSprite) {
            this._bhSprite.destroy();
            this._bhSprite = null;
          }
        },
      });
    }

    // Collapse animated sprite in sync
    if (this._bhAnimSprite && this._bhAnimSprite.active) {
      scene.tweens.add({
        targets: this._bhAnimSprite,
        scaleX: 0,
        scaleY: 0,
        duration: 1000,
        ease: 'Power2',
        onComplete: () => {
          if (this._bhAnimSprite) {
            this._bhAnimSprite.destroy();
            this._bhAnimSprite = null;
          }
        },
      });
    }

    // Fade accretion disk
    if (this._diskGfx) {
      scene.tweens.add({
        targets: this._diskGfx,
        alpha: 0,
        duration: 800,
        onComplete: () => {
          if (this._diskGfx) {
            this._diskGfx.destroy();
            this._diskGfx = null;
          }
        },
      });
    }

    // Stop black hole ambient SFX loop
    const bhAmbient = scene.sound?.get('black_hole_ambient');
    if (bhAmbient) bhAmbient.stop();

    // White flash + camera shake for shockwave feel
    scene.cameras.main.flash(200, 255, 255, 255, true);
    scene.cameraFX?.shake(300, 0.02);

    this._logCompletion();
  }

  // ── COMPLETION LOGGING ─────────────────────────────────────────────────────

  _logCompletion() {
    DebugLogger.instance?.log('GAME',
      `HAZARD_COMPLETE: black_hole — duration: ${HAZARDS.BLACK_HOLE.DURATION}ms, ` +
      `enemies_killed: ${this._enemiesKilled}, player_killed: ${this._playerKilled}, ` +
      `xp_consumed: ${this._xpConsumed}`
    );
  }

  // ── UPDATE (called by HazardManager each frame) ────────────────────────────

  /**
   * Drive the state machine: WARNING -> ACTIVE -> COMPLETE.
   * @param {number} time — Phaser scene time
   * @param {number} delta — ms since last frame
   */
  update(time, delta) {
    if (this._phase === PHASE_COMPLETE) return;

    this._elapsed += delta;

    if (this._phase === PHASE_WARNING) {
      this._updateWarning(delta);

      // Transition to ACTIVE after warning duration
      if (this._elapsed >= HAZARDS.BLACK_HOLE.WARNING_DURATION) {
        this._phase = PHASE_ACTIVE;
        this._elapsed = 0;
        this._startActive();
      }
    } else if (this._phase === PHASE_ACTIVE) {
      // Apply gravity every frame
      this._applyGravity(delta);

      // Rotate accretion disk
      this._updateDisk(delta);

      // Complete after active duration
      if (this._elapsed >= HAZARDS.BLACK_HOLE.DURATION) {
        this._phase = PHASE_COMPLETE;
        this._startCollapse();
      }
    }
  }

  // ── COMPLETION CHECK ───────────────────────────────────────────────────────

  /**
   * Returns true when the black hole has fully collapsed.
   * @returns {boolean}
   */
  isComplete() {
    return this._phase === PHASE_COMPLETE;
  }

  // ── CLEANUP ────────────────────────────────────────────────────────────────

  _destroyWarningVisuals() {
    if (this._warningText) { this._warningText.destroy(); this._warningText = null; }
    if (this._warningDot) { this._warningDot.destroy(); this._warningDot = null; }
    for (const ring of this._warningRings) {
      if (ring.gfx) ring.gfx.destroy();
    }
    this._warningRings = [];
  }

  /**
   * Full cleanup — removes all sprites, graphics, and state.
   */
  destroy() {
    this._destroyWarningVisuals();

    // Stop ambient SFX loop on early cleanup
    const bhAmbient = this.scene?.sound?.get('black_hole_ambient');
    if (bhAmbient) bhAmbient.stop();

    if (this._bhAnimSprite) { this._bhAnimSprite.destroy(); this._bhAnimSprite = null; }
    if (this._bhSprite) { this._bhSprite.destroy(); this._bhSprite = null; }
    if (this._diskGfx) { this._diskGfx.destroy(); this._diskGfx = null; }

    this._phase = PHASE_COMPLETE;
  }
}

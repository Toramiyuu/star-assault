import { GAME, ENEMIES } from "../config/constants.js";

const ENEMY_BULLET_SCALE = 0.15;

// ────────────────────────────────────────────────────────────────────────────
// AreaBoss — craftpix-animated area bosses for wave 4 (boss_01) and wave 8 (boss_02)
//
// Animation pattern: manual setTexture per frame (same as AAXBoss._updateAnimation).
// No Phaser animation API — craftpix ships individual PNGs, not spritesheets.
//
// Phase 12 redesign:
//   Boss_01 (800 HP): 3-phase choreographed fight
//     Phase 1: 6-second rhythm cycle (800ms strafe telegraph → strafe pass → jaw cannon)
//     Orbital Phase: 4 cyan drones orbit at 220px, gate HP at 600 until destroyed
//     Phase 2: Accelerated cycle (600ms telegraph, + swoop), boss tinted red
//
//   Boss_02 (1500 HP): 3-phase rhythm cycle
//     Phase 1: 9s cycle (1200ms charge beam telegraph + 3-shot spread)
//     Phase 2: + Missile Salvo (6 homing) + 4 fixed satellite turrets blocking paths
//     Phase 3: + Bombardment Ring every 7s; boss tinted dark red
// ────────────────────────────────────────────────────────────────────────────

export class AreaBoss {
  constructor(scene, type) {
    this.scene = scene;
    this.type = type; // 'boss_01', 'boss_02', or 'boss_03'
    this._isDead = false;
    this._atHpFloor = false;
    this.cutsceneActive = false;

    // Animation state
    this.animTimer = 0;
    this.animFrame = 0;
    this._animSet = 'flight'; // 'flight' | 'atk1' | 'atk2' | 'atk3' | 'death'

    // Legacy attack timing (boss_02 and boss_01 jaw cannon)
    this._lastWingBarrage = -9999;
    this._lastJawCannon = -9999;
    this._lastLaserGrid = -9999;
    this._lastMissile = -9999;
    this._lastBomb = -9999;

    // Swoop / dive state
    this._swoopState = 'idle'; // 'idle' | 'diving' | 'returning'
    this._lastSwoop = -9999;

    // Wing barrage sweep
    this._sweepDir = 1;

    // HP phase
    this._phase = 1;

    const cfg = this._getConfig();
    this.maxHP = cfg.maxHP;
    this.hp = cfg.maxHP;
    this._hpFloor = cfg.hpFloor;
    // Phase 12: hpFloorOverflowNeeded removed for boss_01 (orbital mechanic replaces it)
    // boss_02 still uses the overflow-based floor for Phase 1 (compatibility)
    this._hpFloorOverflowNeeded = cfg.hpFloorOverflowNeeded ?? 0;
    this._cfg = cfg;

    // ── Boss 01 Phase 12 fields ──────────────────────────────────────────────
    if (type === 'boss_01') {
      this._rhythmTimer = 0;
      this._strafeFired = false;
      this._jawFired = false;
      this._telegraphGfx = null;
      this._orbitalAngleOffset = 0;
      this._orbitals = [];
      this._orbitalGroup = null;
      this._orbitalTimers = [];
      this._looseGfx = [];
      this._orbitalsActive = false;
    }

    // ── Boss 02 Phase 12 fields ──────────────────────────────────────────────
    if (type === 'boss_02') {
      this._b02RhythmTimer = 0;
      this._b02ChargeFired = false;
      this._b02MissileFired = false;
      this._b02BombFired = false;
      this._b02SatelliteTimers = [];
      this._b02Satellites = [];
      this._b02SatelliteGroup = null;
      this._b02SatellitesActive = false;
      this._b02TelegraphGfx = null;
      this._looseGfx = this._looseGfx || [];
    }

    // ── Boss 03 Phase 12 fields ──────────────────────────────────────────────
    if (type === 'boss_03') {
      this._b03RhythmTimer = 0;
      this._b03FanFired = false;
      this._b03SwoopFired = false;
      this._b03ExtraFired = false;
      this._looseGfx = [];
    }

    // Sprite — starts above screen
    const prefix = type === 'boss_01' ? 'boss01' : (type === 'boss_03' ? 'boss03' : 'boss02');
    this._prefix = prefix;
    this.sprite = scene.add.image(GAME.WIDTH / 2, -220, `${prefix}_flight_0`);
    this.sprite.setDepth(10);

    // Scale to ~300px tall
    const scale = 300 / Math.max(this.sprite.width, this.sprite.height);
    this.sprite.setScale(scale);

    // Physics body for overlap detection — disabled during entry to prevent off-screen instakill
    scene.physics.add.existing(this.sprite);
    this.sprite.body.setImmovable(true);
    this.sprite.body.setSize(
      this.sprite.width * 0.65,
      this.sprite.height * 0.65,
    );
    this.sprite.body.enable = false; // invulnerable during entry tween

    // HUD — show boss HP bar immediately (phases: boss_01=3 now, boss_02=3)
    const phases = cfg.totalPhases ?? (type === 'boss_01' ? 3 : 3);
    scene.hud?.showBossHP?.(this.hp, this.maxHP, phases);

    // Enter from off-screen top
    scene.tweens.add({
      targets: this.sprite,
      y: cfg.homeY,
      duration: 1200,
      ease: 'Power2',
      onComplete: () => {
        if (!this._isDead) {
          this.sprite.body.reset(this.sprite.x, this.sprite.y);
          this.sprite.body.enable = true; // now hittable
          this._startAttackCycle();
        }
      },
    });
  }

  // ── Config ──────────────────────────────────────────────────────────────────

  _getConfig() {
    if (this.type === 'boss_01') {
      return {
        maxHP: 800,
        // Phase 12: HP floor at orbitalPhaseHP level (held while orbitals alive)
        hpFloor: 600,            // initial floor = orbital spawn threshold
        orbitalPhaseHP: 600,     // HP level where orbitals spawn (75% = 200 below max)
        phase2HP: 600,           // Phase 2 starts after orbitals cleared
        phase2MaxHP: 600,        // HP pool for Phase 2 (boss refills to this)
        totalPhases: 3,          // 3 segments for HUD
        homeY: 280,
        framePrefix: 'boss01',
      };
    } else if (this.type === 'boss_02') {
      return {
        maxHP: 1500,
        hpFloor: 1000,           // initial floor at Phase 1→2 gate
        hpFloorOverflowNeeded: 8000, // keep for boss_02 compatibility
        homeY: 260,
        phase2HP: 1000,          // 33% gate: Phase 1→2 at 1000 HP
        phase2MaxHP: 1000,       // HP pool for Phase 2
        phase3HP: 500,           // 33% gate: Phase 2→3 at 500 HP
        phase3MaxHP: 500,        // HP pool for Phase 3
        orbitalPhaseHP: 1000,    // satellite turrets spawn at Phase 1→2 transition
        totalPhases: 3,
        framePrefix: 'boss02',
      };
    } else {
      // boss_03 — Dreadnought (wave 12), 3-phase claw boss
      return {
        maxHP: 2000,
        hpFloor: 0,
        homeY: 270,
        phase2HP: 1334,          // ~2/3 of 2000
        phase2MaxHP: 1334,
        phase3HP: 667,           // ~1/3 of 2000
        phase3MaxHP: 667,
        totalPhases: 3,
        framePrefix: 'boss03',
      };
    }
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  takeDamage(amount) {
    if (this._isDead) return;
    if (this.cutsceneActive) return; // no damage during cutscenes

    // ── Boss_01: orbital HP floor ────────────────────────────────────────────
    if (this.type === 'boss_01' && this._orbitalsActive) {
      // HP floor held while orbitals alive — absorb damage silently
      return;
    }

    // ── Boss_02 legacy floor/overflow system ─────────────────────────────────
    if (this.type === 'boss_02' && this._atHpFloor) {
      this._floorOverflow = (this._floorOverflow || 0) + amount;
      if (this._floorOverflow >= this._hpFloorOverflowNeeded) {
        this._atHpFloor = false;
        this._hpFloor = 0;
        return;
      }
      return;
    }

    const newHP = Math.max(this._hpFloor, this.hp - amount);
    if (newHP <= this._hpFloor && this._hpFloor > 0 && this.type === 'boss_02') {
      this._atHpFloor = true;
      this._floorOverflow = 0;
    }

    this.hp = newHP;
    const phases = this._cfg.totalPhases ?? 3;
    this.scene.hud?.showBossHP?.(this.hp, this.maxHP, phases);

    // Hit flash — restore phase tint after flash
    this.sprite.setTint(0xff4444);
    this.scene.time.delayedCall(80, () => {
      if (!this.sprite?.active) return;
      if (this._phase >= 2 && this.type === 'boss_01') {
        this.sprite.setTint(0xff8888);
      } else if (this._phase >= 3 && this.type === 'boss_02') {
        this.sprite.setTint(0xff4444);
      } else if (this._phase >= 3 && this.type === 'boss_03') {
        this.sprite.setTint(0xff2200);
      } else {
        this.sprite.clearTint();
      }
    });

    this._checkPhaseTransition();

    if (this.hp <= 0 && !this._atHpFloor) {
      this._die();
    }
  }

  update(time, delta) {
    if (this._isDead || !this.sprite?.active) return;

    this._updateAnimation(delta);

    if (this.type === 'boss_01') {
      this._updateBoss01(time, delta);
    } else if (this.type === 'boss_02') {
      this._updateBoss02(time, delta);
    } else {
      this._updateBoss03(time, delta);
    }
  }

  // ── Animation ───────────────────────────────────────────────────────────────

  _updateAnimation(delta) {
    if (!this.sprite?.active) return;
    this.animTimer += delta;
    if (this.animTimer > 100) { // 10fps
      this.animTimer = 0;
      this.animFrame = (this.animFrame + 1) % 10;
      this.sprite.setTexture(`${this._prefix}_${this._animSet}_${this.animFrame}`);
    }
  }

  _playAnim(set) {
    if (this._animSet !== set) {
      this._animSet = set;
      this.animFrame = 0;
      this.animTimer = 0;
      if (this.sprite?.active) {
        this.sprite.setTexture(`${this._prefix}_${set}_0`);
      }
    }
  }

  // ── Boss 01: Phase 12 rhythm cycle ──────────────────────────────────────────

  _updateBoss01(time, delta) {
    if (this.cutsceneActive) return;

    // Orbital phase: just update orbitals + fire jaw cannon, no strafe
    if (this._orbitalsActive) {
      this._updateOrbitals(delta);
      if (time - this._lastJawCannon > 3000) {
        this._lastJawCannon = time;
        this._fireJawCannon();
      }
      return;
    }

    // 6-second rhythm cycle
    this._rhythmTimer += delta;
    const t = this._rhythmTimer;

    if (this._phase === 1) {
      // t < 800: telegraph strafe band
      if (t < 800) {
        this._drawStrafeTelegraph();
        this._strafeFired = false;
      }
      // t >= 800: fire strafe pass
      if (t >= 800 && !this._strafeFired) {
        this._strafeFired = true;
        this._clearTelegraph();
        this._fireStrafePass();
      }
      // t >= 2500: jaw cannon
      if (t >= 2500 && !this._jawFired) {
        this._jawFired = true;
        this._fireJawCannon();
      }
      // cycle reset at 6000ms
      if (t >= 6000) {
        this._rhythmTimer = 0;
        this._strafeFired = false;
        this._jawFired = false;
      }
    } else {
      // Phase 2: tighter cycle, adds swoop
      if (t < 600) {
        this._drawStrafeTelegraph();
        this._strafeFired = false;
      }
      if (t >= 600 && !this._strafeFired) {
        this._strafeFired = true;
        this._clearTelegraph();
        this._fireStrafePass();
      }
      if (t >= 1800 && !this._jawFired) {
        this._jawFired = true;
        this._fireJawCannon();
      }
      if (t >= 3500 && !this._b02BombFired) {
        this._b02BombFired = true;
        if (this._swoopState === 'idle') this._startSwoop();
      }
      if (t >= 6000) {
        this._rhythmTimer = 0;
        this._strafeFired = false;
        this._jawFired = false;
        this._b02BombFired = false;
      }
    }
  }

  _drawStrafeTelegraph() {
    if (!this._telegraphGfx) {
      this._telegraphGfx = this.scene.add.graphics().setDepth(8).setScrollFactor(0);
      this._looseGfx.push(this._telegraphGfx);
    }
    this._telegraphGfx.clear();
    this._telegraphGfx.fillStyle(0xff2200, 0.22);
    this._telegraphGfx.fillRect(0, this.sprite.y - 80, GAME.WIDTH, 160);
    this._telegraphGfx.lineStyle(2, 0xff4400, 0.7);
    this._telegraphGfx.lineBetween(0, this.sprite.y - 80, GAME.WIDTH, this.sprite.y - 80);
    this._telegraphGfx.lineBetween(0, this.sprite.y + 80, GAME.WIDTH, this.sprite.y + 80);
  }

  _clearTelegraph() {
    this._telegraphGfx?.clear();
  }

  _fireStrafePass() {
    if (!this.sprite?.active) return;
    const speed = this._phase === 1 ? 500 : 900;
    const startX = this.sprite.x < GAME.WIDTH / 2 ? GAME.WIDTH + 100 : -100;
    const duration = (GAME.WIDTH + 200) / speed * 1000;

    this._playAnim('atk1');

    // Strafe bullet fire event during pass
    const fireInterval = this.scene.time.addEvent({
      delay: 200,
      callback: () => {
        if (!this._isDead && this.sprite?.active) {
          this._spawnAimedBullet(this.sprite.x, this.sprite.y + 60);
        }
      },
      repeat: Math.floor(duration / 200),
    });
    this._orbitalTimers.push(fireInterval);

    this.scene.tweens.add({
      targets: this.sprite,
      x: startX,
      duration,
      ease: 'Linear',
      onComplete: () => {
        if (!this._isDead) {
          // Return to center
          this.sprite.x = GAME.WIDTH / 2;
          this._playAnim('flight');
        }
      },
    });
  }

  _spawnOrbitals(count = 4) {
    this._orbitalGroup = this.scene.physics.add.group();
    this.scene.orbitalGroup = this._orbitalGroup;

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const ox = this.sprite.x + Math.cos(angle) * 220;
      const oy = this.sprite.y + Math.sin(angle) * 220;

      // Use boss texture as orbital, tint cyan
      const orbSprite = this.scene.physics.add.image(ox, oy, 'boss01_flight_0');
      orbSprite.setTint(0x00ffff);
      orbSprite.setScale(0.12);
      orbSprite.setDepth(9);
      if (orbSprite.body) {
        orbSprite.body.setSize(orbSprite.width * 0.6, orbSprite.height * 0.6);
      }
      this._orbitalGroup.add(orbSprite);
      this._orbitals.push({ sprite: orbSprite, angle, hp: 120, dead: false, _fireTimer: 0 });
    }

    // Wire player bullet overlap
    this.scene.physics.add.overlap(
      this.scene.playerBullets,
      this._orbitalGroup,
      (bullet, orbSprite) => this._onOrbitalHit(bullet, orbSprite)
    );
    // Also weapon bullets if available
    if (this.scene.weaponManager?.weaponBullets) {
      this.scene.physics.add.overlap(
        this.scene.weaponManager.weaponBullets,
        this._orbitalGroup,
        (bullet, orbSprite) => this._onOrbitalHit(bullet, orbSprite)
      );
    }

    this._orbitalsActive = true;
    // HP floor held while orbitals alive
    this._atHpFloor = true;
    this._hpFloor = this.hp;
  }

  _updateOrbitals(delta) {
    this._orbitalAngleOffset += delta * 0.001 * 0.8; // 0.8 rad/s

    const bx = this.sprite.x;
    const by = this.sprite.y;

    for (const orb of this._orbitals) {
      if (orb.dead) continue;
      const a = orb.angle + this._orbitalAngleOffset;
      orb.sprite.x = bx + Math.cos(a) * 220;
      orb.sprite.y = by + Math.sin(a) * 220;
      orb.sprite.rotation += delta * 0.003;

      orb._fireTimer += delta;
      if (orb._fireTimer > 2000) {
        orb._fireTimer = 0;
        this._spawnAimedBullet(orb.sprite.x, orb.sprite.y);
      }
    }
  }

  _onOrbitalHit(bullet, orbSprite) {
    if (!bullet.active) return;
    const orb = this._orbitals.find(o => o.sprite === orbSprite);
    if (!orb || orb.dead) return;

    const dmg = bullet.getData('damage') || 10;
    orb.hp -= dmg;
    bullet.setActive(false).setVisible(false);
    if (bullet.body) bullet.body.enable = false;

    if (orb.hp <= 0) {
      this._destroyOrbital(orb);
    }
  }

  _destroyOrbital(orb) {
    orb.dead = true;
    this.scene.explosions?.play?.(orb.sprite.x, orb.sprite.y, 'cp_enem_expl', 8, 0.15);
    orb.sprite.destroy();

    const alive = this._orbitals.filter(o => !o.dead);
    if (alive.length === 0) {
      this._liftOrbitalFloor();
    }
  }

  _liftOrbitalFloor() {
    this._atHpFloor = false;
    this._hpFloor = 0;
    this._orbitalsActive = false;

    this.scene.cameras.main.flash(200, 255, 255, 0);
    this.scene.showFloatingText?.(GAME.WIDTH / 2, 600, 'SHIELDS DOWN!', '#ffcc00');

    // Trigger Phase 2 transition
    this._triggerPhaseTransition(2, this._cfg.phase2MaxHP, {
      portrait: 'boss01_flight_0',
      name: 'INTERCEPTOR',
      lines: ["No matter. I don't need them."],
      spawnOrbitals: false,
    });
  }

  _triggerPhaseTransition(newPhase, newPhaseMaxHP, dialogueConfig) {
    if (this.cutsceneActive) return;
    this.cutsceneActive = true;
    this.scene.cutscenePlaying = true;

    // Clear all enemy bullets
    this.scene.enemyBullets?.getChildren?.().forEach(b => {
      b.setActive(false).setVisible(false);
      if (b.body) b.body.enable = false;
    });

    // White flash
    const flash = this.scene.add.rectangle(
      GAME.WIDTH / 2, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, 0xffffff, 0.7
    ).setDepth(200).setScrollFactor(0);
    this.scene.tweens.add({
      targets: flash, alpha: 0, duration: 400,
      onComplete: () => flash.destroy(),
    });
    this.scene.cameras.main.shake(400, 0.015);

    // Build onDismiss
    const onDismiss = dialogueConfig.onDismiss ?? (() => {
      if (newPhaseMaxHP) {
        this.maxHP = newPhaseMaxHP;
        this.hp = this.maxHP;
      }
      if (dialogueConfig.spawnOrbitals) {
        this._spawnOrbitals(4);
      } else {
        this._phase = newPhase;
        if (newPhase === 2 && this.type === 'boss_01') {
          this.sprite?.setTint(0xff8888);
        }
      }
      this.cutsceneActive = false;
      this.scene.cutscenePlaying = false;
      this._rhythmTimer = 0;
      this._strafeFired = false;
      this._jawFired = false;
      this.scene.hud?.showBossHP?.(this.hp, this.maxHP, this._cfg.totalPhases ?? 3);
    });

    this.scene.time.delayedCall(600, () => {
      this.scene.dialogueOverlay?.show({ ...dialogueConfig, onDismiss });
    });
  }

  // ── Boss 01: existing attacks (preserved) ────────────────────────────────────

  _fireJawCannon() {
    if (!this.sprite?.active) return;
    const angles = [-45, -22.5, 0, 22.5, 45];
    const speed = ENEMIES.BULLET_SPEED;
    angles.forEach(deg => {
      const rad = (90 + deg) * (Math.PI / 180);
      const vx = Math.cos(rad) * Math.abs(speed);
      const vy = Math.sin(rad) * Math.abs(speed);
      this._spawnEnemyBullet(this.sprite.x, this.sprite.y + 80, vx, vy);
    });
  }

  _startSwoop() {
    if (!this.sprite?.active || this._swoopState !== 'idle') return;
    this._swoopState = 'diving';
    const homeY = this._cfg.homeY;

    this.scene.tweens.add({
      targets: this.sprite,
      y: 1100,
      duration: 1000,
      ease: 'Power2',
      onComplete: () => {
        if (this._isDead) { this._swoopState = 'idle'; return; }
        this._fireSwoopSpray();
        this.scene.time.delayedCall(300, () => {
          if (this._isDead) { this._swoopState = 'idle'; return; }
          this._swoopState = 'returning';
          this.scene.tweens.add({
            targets: this.sprite,
            y: homeY,
            duration: 1500,
            ease: 'Power2',
            onComplete: () => {
              this._swoopState = 'idle';
            },
          });
        });
      },
    });
  }

  _fireSwoopSpray() {
    if (!this.sprite?.active) return;
    const speed = ENEMIES.BULLET_SPEED;
    for (let i = 0; i < 8; i++) {
      const fraction = i / 7;
      const angle = -180 + fraction * 180;
      const rad = angle * (Math.PI / 180);
      const vx = Math.cos(rad) * Math.abs(speed);
      const vy = Math.sin(rad) * Math.abs(speed);
      this._spawnEnemyBullet(this.sprite.x, this.sprite.y, vx, vy);
    }
  }

  // ── Boss 02: Phase 12 rhythm cycle ──────────────────────────────────────────

  _updateBoss02(time, delta) {
    if (this.cutsceneActive) return;

    this._b02RhythmTimer += delta;
    const t = this._b02RhythmTimer;

    this._updateSatellites(delta);

    if (this._phase === 1) {
      // Phase 1: 9s cycle, Charge Beam x2
      if (t < 1200) {
        this._drawChargeTelegraph();
        this._b02ChargeFired = false;
      }
      if (t >= 1200 && !this._b02ChargeFired) {
        this._b02ChargeFired = true;
        this._b02TelegraphGfx?.clear();
        this._fireChargeBeam();
      }
      if (t >= 4500 && !this._b02MissileFired) {
        this._b02MissileFired = true;
        this._fireChargeBeam();
      }
      if (t >= 9000) {
        this._b02RhythmTimer = 0;
        this._b02ChargeFired = false;
        this._b02MissileFired = false;
        this._b02BombFired = false;
      }
    } else if (this._phase === 2) {
      // Phase 2: 9s cycle + Missile Salvo
      if (t < 1200) {
        this._drawChargeTelegraph();
        this._b02ChargeFired = false;
      }
      if (t >= 1200 && !this._b02ChargeFired) {
        this._b02ChargeFired = true;
        this._b02TelegraphGfx?.clear();
        this._fireChargeBeam();
      }
      if (t >= 3000 && !this._b02MissileFired) {
        this._b02MissileFired = true;
        this._fireMissileSalvo();
      }
      if (t >= 9000) {
        this._b02RhythmTimer = 0;
        this._b02ChargeFired = false;
        this._b02MissileFired = false;
        this._b02BombFired = false;
      }
    } else {
      // Phase 3: 9s cycle + Missile Salvo + Bombardment
      if (t < 1200) {
        this._drawChargeTelegraph();
        this._b02ChargeFired = false;
      }
      if (t >= 1200 && !this._b02ChargeFired) {
        this._b02ChargeFired = true;
        this._b02TelegraphGfx?.clear();
        this._fireChargeBeam();
      }
      if (t >= 3000 && !this._b02MissileFired) {
        this._b02MissileFired = true;
        this._fireMissileSalvo();
      }
      if (t >= 6000 && !this._b02BombFired) {
        this._b02BombFired = true;
        this._startBombardmentDive();
      }
      if (t >= 9000) {
        this._b02RhythmTimer = 0;
        this._b02ChargeFired = false;
        this._b02MissileFired = false;
        this._b02BombFired = false;
      }
    }
  }

  _drawChargeTelegraph() {
    if (!this._b02TelegraphGfx) {
      this._b02TelegraphGfx = this.scene.add.graphics().setDepth(8).setScrollFactor(0);
      this._looseGfx = this._looseGfx || [];
      this._looseGfx.push(this._b02TelegraphGfx);
    }
    this._b02TelegraphGfx.clear();
    const player = this.scene.player;
    const px = player?.active ? player.x : GAME.WIDTH / 2;
    const cols = [px - 60, px, px + 60];
    cols.forEach(cx => {
      this._b02TelegraphGfx.fillStyle(0x0088ff, 0.20);
      this._b02TelegraphGfx.fillRect(cx - 25, 0, 50, GAME.HEIGHT);
      this._b02TelegraphGfx.lineStyle(2, 0x44aaff, 0.65);
      this._b02TelegraphGfx.lineBetween(cx - 25, 0, cx - 25, GAME.HEIGHT);
      this._b02TelegraphGfx.lineBetween(cx + 25, 0, cx + 25, GAME.HEIGHT);
    });
  }

  _fireChargeBeam() {
    if (!this.sprite?.active) return;
    this._playAnim('atk1');
    // 3 aimed shots with 150ms gaps (snapshot player position at first shot)
    const player = this.scene.player;
    const snapX = player?.active ? player.x : GAME.WIDTH / 2;
    const snapY = player?.active ? player.y : GAME.HEIGHT / 2;
    for (let i = 0; i < 3; i++) {
      this.scene.time.delayedCall(i * 150, () => {
        if (this._isDead || !this.sprite?.active) return;
        const angle = Math.atan2(snapY - this.sprite.y, snapX - this.sprite.x);
        const speed = Math.abs(ENEMIES.BULLET_SPEED);
        this._spawnEnemyBullet(
          this.sprite.x, this.sprite.y + 60,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed
        );
      });
    }
    this.scene.time.delayedCall(450, () => {
      if (!this._isDead) this._playAnim('flight');
    });
    this._b02TelegraphGfx?.clear();
  }

  _spawnSatelliteTurrets() {
    this._b02SatelliteGroup = this.scene.physics.add.group();
    this.scene.orbitalGroup = this._b02SatelliteGroup;

    const homeY = this._cfg.homeY;
    const cx = GAME.WIDTH / 2;
    const offsets = [
      { x: 0, y: -300 },
      { x: 280, y: 0 },
      { x: 0, y: 300 },
      { x: -280, y: 0 },
    ];

    offsets.forEach(off => {
      const fx = cx + off.x;
      const fy = homeY + off.y;
      const sat = this.scene.physics.add.image(fx, fy, 'boss02_flight_0');
      sat.setTint(0x888888);
      sat.setScale(0.12);
      sat.setDepth(9);
      if (sat.body) {
        sat.body.setSize(sat.width * 0.7, sat.height * 0.7);
        sat.body.immovable = true;
      }
      this._b02SatelliteGroup.add(sat);
      this._b02Satellites.push({ sprite: sat, hp: 200, dead: false, _fireTimer: 0, fixedX: fx, fixedY: fy });
    });

    // Wire player bullet overlap
    this.scene.physics.add.overlap(
      this.scene.playerBullets,
      this._b02SatelliteGroup,
      (bullet, satSprite) => this._onSatelliteHit(bullet, satSprite)
    );
    if (this.scene.weaponManager?.weaponBullets) {
      this.scene.physics.add.overlap(
        this.scene.weaponManager.weaponBullets,
        this._b02SatelliteGroup,
        (bullet, satSprite) => this._onSatelliteHit(bullet, satSprite)
      );
    }

    this._b02SatellitesActive = true;
  }

  _updateSatellites(delta) {
    if (!this._b02SatellitesActive) return;
    for (const sat of this._b02Satellites) {
      if (sat.dead) continue;
      // Pin to fixed position — satellites never move
      sat.sprite.x = sat.fixedX;
      sat.sprite.y = sat.fixedY;

      sat._fireTimer += delta;
      if (sat._fireTimer > 3000) {
        sat._fireTimer = 0;
        // 5-bullet wide arc downward
        const spread = Math.PI / 3; // 60 degrees
        for (let i = 0; i < 5; i++) {
          const frac = i / 4;
          const angle = (Math.PI / 2 - spread / 2) + frac * spread; // centered on down
          const speed = Math.abs(ENEMIES.BULLET_SPEED) * 0.85;
          this._spawnEnemyBullet(
            sat.sprite.x, sat.sprite.y + 30,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed
          );
        }
      }
    }
  }

  _onSatelliteHit(bullet, satSprite) {
    if (!bullet.active) return;
    const sat = this._b02Satellites.find(s => s.sprite === satSprite);
    if (!sat || sat.dead) return;

    const dmg = bullet.getData('damage') || 10;
    sat.hp -= dmg;
    bullet.setActive(false).setVisible(false);
    if (bullet.body) bullet.body.enable = false;

    if (sat.hp <= 0) {
      sat.dead = true;
      this.scene.explosions?.play?.(sat.sprite.x, sat.sprite.y, 'cp_enem_expl', 8, 0.12);
      sat.sprite.destroy();

      const alive = this._b02Satellites.filter(s => !s.dead);
      if (alive.length === 0) {
        this._b02SatellitesActive = false;
        this.scene.showFloatingText?.(GAME.WIDTH / 2, 600, 'TURRETS DESTROYED!', '#ffcc00');
      }
    }
  }

  // ── Boss 03: Dreadnought rhythm cycle ────────────────────────────────────────

  _updateBoss03(time, delta) {
    if (this.cutsceneActive) return;

    this._b03RhythmTimer += delta;
    const t = this._b03RhythmTimer;
    // Cycle tightens each phase: 6s → 5s → 4s
    const cycleLen = this._phase === 1 ? 6000 : this._phase === 2 ? 5000 : 4000;

    // All phases: fan spread downward at t=800
    if (!this._b03FanFired && t >= 800) {
      this._b03FanFired = true;
      this._fireClawFan();
    }

    // Phase 2+: claw swipe dive at t=2500
    if (this._phase >= 2 && !this._b03SwoopFired && t >= 2500) {
      this._b03SwoopFired = true;
      if (this._swoopState === 'idle') this._startSwoop();
    }

    // Phase 3: extra jaw cannon burst at t=3500
    if (this._phase >= 3 && !this._b03ExtraFired && t >= 3500) {
      this._b03ExtraFired = true;
      this._fireJawCannon();
    }

    if (t >= cycleLen) {
      this._b03RhythmTimer = 0;
      this._b03FanFired = false;
      this._b03SwoopFired = false;
      this._b03ExtraFired = false;
    }
  }

  _fireClawFan() {
    if (!this.sprite?.active) return;
    this._playAnim('atk1');
    // 7-bullet arc downward (90-degree spread)
    const count = 7;
    const spread = Math.PI / 2;
    const speed = Math.abs(ENEMIES.BULLET_SPEED);
    for (let i = 0; i < count; i++) {
      const frac = i / (count - 1);
      const angle = (Math.PI / 2 - spread / 2) + frac * spread;
      this._spawnEnemyBullet(
        this.sprite.x, this.sprite.y + 60,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
      );
    }
    this.scene.time.delayedCall(500, () => {
      if (!this._isDead) this._playAnim('flight');
    });
  }

  // ── Boss 02: existing attacks (preserved) ────────────────────────────────────

  _fireLaserGrid() {
    if (!this.sprite?.active) return;
    this._playAnim('atk1');
    for (let i = 0; i < 3; i++) {
      this.scene.time.delayedCall(i * 300, () => {
        if (this._isDead || !this.sprite?.active) return;
        this._spawnAimedBullet(this.sprite.x, this.sprite.y + 60);
      });
    }
    this.scene.time.delayedCall(900, () => {
      if (!this._isDead) this._playAnim('flight');
    });
  }

  _fireMissileSalvo() {
    if (!this.sprite?.active) return;
    this._playAnim('atk2');
    const speed = Math.abs(ENEMIES.BULLET_SPEED) * 0.7;
    for (let i = 0; i < 6; i++) {
      const fraction = i / 5;
      const angle = 60 + fraction * 60;
      const rad = angle * (Math.PI / 180);
      const vx = (Math.cos(rad) - 0.5) * speed;
      const vy = Math.sin(rad) * speed;
      this._spawnHomingMissile(this.sprite.x, this.sprite.y + 60, vx, vy);
    }
    this.scene.time.delayedCall(600, () => {
      if (!this._isDead) this._playAnim('flight');
    });
  }

  _spawnHomingMissile(x, y, vx, vy) {
    const b = this.scene.enemyBullets.get(x, y);
    if (!b) return;
    b.setActive(true).setVisible(true).setScale(ENEMY_BULLET_SCALE * 1.2);
    b.setTintFill(0xFF6600);
    b.body.enable = true;
    b.setVelocity(vx, vy);
    b.body.setSize(b.width * 0.5, b.height * 0.5);

    b.setData('lifetime', 0);
    b.setData('isHoming', true);

    const scene = this.scene;
    const maxTurnRate = (45 * Math.PI / 180);

    b.update = function (time, delta) {
      const life = (this.getData('lifetime') || 0) + (delta || 16);
      this.setData('lifetime', life);
      if (life > 4000) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
        return;
      }
      if (!scene.player?.active) return;
      let cvx = this.body.velocity.x;
      let cvy = this.body.velocity.y;
      const spd = Math.hypot(cvx, cvy) || 1;
      const dx = scene.player.x - this.x;
      const dy = scene.player.y - this.y;
      const desiredAngle = Math.atan2(dy, dx);
      const currentAngle = Math.atan2(cvy, cvx);
      let diff = desiredAngle - currentAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const maxTurn = maxTurnRate * ((delta || 16) / 1000);
      const turn = Math.max(-maxTurn, Math.min(maxTurn, diff));
      const newAngle = currentAngle + turn;
      this.body.setVelocity(Math.cos(newAngle) * spd, Math.sin(newAngle) * spd);
      if (this.y > GAME.HEIGHT + 60 || this.y < -60 || this.x < -60 || this.x > GAME.WIDTH + 60) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
      }
    };
  }

  _startBombardmentDive() {
    if (!this.sprite?.active || this._swoopState !== 'idle') return;
    this._swoopState = 'diving';
    const homeY = this._cfg.homeY;
    const centerY = GAME.HEIGHT * 0.5;

    this._playAnim('atk3');
    this.scene.tweens.add({
      targets: this.sprite,
      y: centerY,
      duration: 800,
      ease: 'Power2',
      onComplete: () => {
        if (this._isDead) { this._swoopState = 'idle'; return; }
        this._fireBombardmentRing();
        this.scene.time.delayedCall(300, () => {
          if (this._isDead) { this._swoopState = 'idle'; return; }
          this._swoopState = 'returning';
          this._playAnim('flight');
          this.scene.tweens.add({
            targets: this.sprite,
            y: homeY,
            duration: 1200,
            ease: 'Power2',
            onComplete: () => { this._swoopState = 'idle'; },
          });
        });
      },
    });
  }

  _fireBombardmentRing() {
    if (!this.sprite?.active) return;
    const speed = 250;
    const count = 12;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      this._spawnEnemyBullet(this.sprite.x, this.sprite.y, vx, vy);
    }
    this.scene.cameras.main.shake(200, 0.01);
  }

  // ── Phase transitions ───────────────────────────────────────────────────────

  _checkPhaseTransition() {
    const cfg = this._cfg;

    if (this.type === 'boss_01') {
      // Phase 1 → Orbital interlude: when HP drops to orbitalPhaseHP threshold
      if (this._phase === 1 && !this._orbitalsActive && !this.cutsceneActive
          && this.hp <= cfg.orbitalPhaseHP) {
        this._triggerPhaseTransition(1, null, {
          portrait: 'boss01_flight_0',
          name: 'INTERCEPTOR',
          lines: ["Shields up. You'll regret that."],
          spawnOrbitals: true,
        });
      }
    } else if (this.type === 'boss_03') {
      // boss_03 phase transitions
      if (this._phase === 1 && cfg.phase2HP && this.hp <= cfg.phase2HP && !this.cutsceneActive) {
        this._phase = 2;
        this._triggerPhaseTransition(2, cfg.phase2MaxHP, {
          portrait: 'boss03_flight_0',
          name: 'DREADNOUGHT',
          lines: ["You dare challenge me? I'll tear you apart!"],
          onDismiss: () => {
            this.maxHP = cfg.phase2MaxHP;
            this.hp = this.maxHP;
            this.cutsceneActive = false;
            this.scene.cutscenePlaying = false;
            this._b03RhythmTimer = 0;
            this._b03FanFired = false;
            this._b03SwoopFired = false;
            this.scene.hud?.showBossHP?.(this.hp, this.maxHP, 3);
          },
        });
      }
      if (this._phase === 2 && cfg.phase3HP && this.hp <= cfg.phase3HP && !this.cutsceneActive) {
        this._phase = 3;
        this._triggerPhaseTransition(3, cfg.phase3MaxHP, {
          portrait: 'boss03_flight_0',
          name: 'DREADNOUGHT',
          lines: ["Impossible... MAXIMUM POWER!"],
          onDismiss: () => {
            this.maxHP = cfg.phase3MaxHP;
            this.hp = this.maxHP;
            this.sprite?.setTint(0xff2200);
            this.cutsceneActive = false;
            this.scene.cutscenePlaying = false;
            this._b03RhythmTimer = 0;
            this._b03FanFired = false;
            this._b03SwoopFired = false;
            this._b03ExtraFired = false;
            this.scene.hud?.showBossHP?.(this.hp, this.maxHP, 3);
          },
        });
      }
    } else {
      // boss_02 phase transitions with DialogueOverlay
      if (this._phase === 1 && cfg.phase2HP && this.hp <= cfg.phase2HP && !this.cutsceneActive) {
        this._phase = 2;
        this._triggerPhaseTransition(2, cfg.phase2MaxHP, {
          portrait: 'boss02_flight_0',
          name: 'GUNSHIP',
          lines: ["Cute. Let me show you what this ship can really do."],
          onDismiss: () => {
            this.maxHP = cfg.phase2MaxHP;
            this.hp = this.maxHP;
            this._spawnSatelliteTurrets();
            this.cutsceneActive = false;
            this.scene.cutscenePlaying = false;
            this.scene.hud?.showBossHP?.(this.hp, this.maxHP, 3);
          },
        });
      }
      if (this._phase === 2 && cfg.phase3HP && this.hp <= cfg.phase3HP && !this.cutsceneActive) {
        this._phase = 3;
        this._triggerPhaseTransition(3, cfg.phase3MaxHP, {
          portrait: 'boss02_flight_0',
          name: 'GUNSHIP',
          lines: ["Target locked. Initiating full bombardment sequence."],
          onDismiss: () => {
            this.maxHP = cfg.phase3MaxHP;
            this.hp = this.maxHP;
            this.sprite?.setTint(0xff4444);
            this.cutsceneActive = false;
            this.scene.cutscenePlaying = false;
            this.scene.hud?.showBossHP?.(this.hp, this.maxHP, 3);
          },
        });
      }
    }
  }

  // ── Death ───────────────────────────────────────────────────────────────────

  _die() {
    if (this._isDead) return;
    this._isDead = true;
    this.cutsceneActive = false;
    this.scene.cutscenePlaying = false;

    // Cleanup loose graphics
    this._looseGfx?.forEach(g => g?.destroy());

    // Boss_01 orbital cleanup
    this._orbitalTimers?.forEach(t => t?.destroy?.() ?? t?.remove?.());
    this._orbitals?.forEach(orb => { if (!orb.dead) orb.sprite?.destroy(); });
    this._orbitalGroup?.destroy();

    // Boss_02 satellite cleanup
    this._b02SatelliteTimers?.forEach(t => t?.destroy?.() ?? t?.remove?.());
    this._b02Satellites?.forEach(s => { if (!s.dead) s.sprite?.destroy(); });
    this._b02SatelliteGroup?.destroy();

    // Death voice
    this.scene.voice?.fireChatter?.('boss_death');

    // Play death animation
    this._playAnim('death');

    // Score for boss kill
    const pts = this.scene.scoreManager?.addBossKill?.(this.scene.waveManager?.currentWave);
    if (pts) {
      this.scene.score = this.scene.scoreManager.score;
      this.scene.showFloatingText?.(
        this.sprite.x,
        this.sprite.y - 80,
        `+${pts}`,
        '#ffcc00',
      );
    }

    // Explosion + camera shake
    this.scene.explosions?.play?.(this.sprite.x, this.sprite.y, 'cp_enem_expl', 8, 0.25);
    this.scene.cameras.main.shake(500, 0.02);
    this.scene.audio?.playBossExplosion?.();

    // Hide HUD HP bar
    this.scene.hud?.hideBossHP?.();

    // Additional explosion flashes
    for (let i = 0; i < 3; i++) {
      this.scene.time.delayedCall(i * 250, () => {
        if (!this.sprite?.active) return;
        const ox = (Math.random() - 0.5) * 100;
        const oy = (Math.random() - 0.5) * 100;
        this.scene.explosions?.play?.(
          this.sprite.x + ox,
          this.sprite.y + oy,
          'cp_enem_expl',
          8,
          0.15,
        );
      });
    }

    // Destroy sprite after death animation plays out, then resume waves
    this.scene.time.delayedCall(1500, () => {
      if (this.sprite?.active) {
        this.sprite.destroy();
      }
      this.scene.waveManager?.onBossDefeated?.();
    });
  }

  // ── Bullet helpers ──────────────────────────────────────────────────────────

  _spawnAimedBullet(x, y) {
    const player = this.scene.player;
    if (!player?.active) return;
    const angle = Math.atan2(player.y - y, player.x - x);
    const speed = Math.abs(ENEMIES.BULLET_SPEED);
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    this._spawnEnemyBullet(x, y, vx, vy);
  }

  _spawnEnemyBullet(x, y, vx, vy) {
    const b = this.scene.enemyBullets.get(x, y);
    if (!b) return;
    b.setActive(true).setVisible(true);
    // Use boss-specific shot sprites (boss01_shot_1-8, boss02_shot_1-8, boss03_shot_1-8)
    const shotFrame = 1 + Math.floor(Math.random() * 8);
    const shotKey = `${this._prefix}_shot_${shotFrame}`;
    if (this.scene.textures.exists(shotKey)) {
      b.setTexture(shotKey).clearTint().setScale(0.12);
    } else {
      b.setScale(ENEMY_BULLET_SCALE).setTintFill(0xFFAA00);
    }
    b.body.enable = true;
    b.setVelocity(vx, vy);
    b.body.setSize(b.width * 0.5, b.height * 0.5);
    b.update = function () {
      if (
        this.y > GAME.HEIGHT + 60 ||
        this.y < -60 ||
        this.x < -60 ||
        this.x > GAME.WIDTH + 60
      ) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
      }
    };
  }

  _startAttackCycle() {
    this.scene.time.delayedCall(800, () => {
      if (!this._isDead) {
        const now = this.scene.time.now;
        this._lastJawCannon = now - 2500;
        this._lastLaserGrid = now - 2000;
        this._lastMissile = now - 4000;
        this._lastBomb = now - 6000;
        this._lastSwoop = now - 5000;
        // Rhythm timers start at 0 — boss will begin attack cycle within first 800ms
        this._rhythmTimer = 0;
        this._b02RhythmTimer = 0;
        this._b03RhythmTimer = 0;
      }
    });
  }
}

// Boss coordinates are camera.worldView-relative (Phase 22).
// GAME import removed — all positioning uses camera.worldView read fresh each frame.
import { applyEnemyBulletGlow } from '../utils/CombatUtils.js';
import { CameraFXManager } from '../systems/CameraFXManager.js';
import { awardBossKill } from '../systems/CombatResolver.js';
import { getRunStream } from '../systems/RunRngService.js';

const ENEMY_BULLET_SCALE = 0.15;
const BOSS_BULLET_SPEED = 420; // Boss bullets faster than regular enemies (280)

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
  constructor(scene, type, hpOverride = null) {
    this.scene = scene;
    this.random = getRunStream(scene, `boss/area/${type}/gameplay`);
    this.cosmeticRandom = getRunStream(scene, `boss/area/${type}/cosmetic`);
    this.type = type; // 'boss_01', 'boss_02', or 'boss_03'
    this._isDead = false;
    this._atHpFloor = false;
    this.cutsceneActive = false;
    this._entering = true; // invulnerable during entry tween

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
    // hpOverride (from waves.js bossHP) wins over the hardcoded config-table maxHP.
    // This makes waves.js the single source of truth for boss HP balance.
    // Phase gates (phase2HP, phase3HP, orbitalPhaseHP) are defined as absolute HP values
    // against the table's maxHP — we scale them proportionally so phase transitions still
    // fire at the same relative HP fractions (~60%/25%, ~66%/33%, etc.).
    if (hpOverride != null && hpOverride > 0 && hpOverride !== cfg.maxHP) {
      const scale = hpOverride / cfg.maxHP;
      if (cfg.phase2HP != null) cfg.phase2HP = Math.round(cfg.phase2HP * scale);
      if (cfg.phase3HP != null) cfg.phase3HP = Math.round(cfg.phase3HP * scale);
      if (cfg.orbitalPhaseHP != null) cfg.orbitalPhaseHP = Math.round(cfg.orbitalPhaseHP * scale);
      if (cfg.hpFloor != null) cfg.hpFloor = Math.round(cfg.hpFloor * scale);
      cfg.maxHP = hpOverride;
    }
    this.maxHP = cfg.maxHP;
    this.hp = cfg.maxHP;
    this._hpFloor = cfg.hpFloor;
    // Phase 12: hpFloorOverflowNeeded removed for boss_01 (orbital mechanic replaces it)
    // boss_02 still uses the overflow-based floor for Phase 1 (compatibility)
    this._hpFloorOverflowNeeded = cfg.hpFloorOverflowNeeded ?? 0;
    this._cfg = cfg;

    // homeYOffset: distance from camera top to boss home position.
    // Computed each frame as wv.y + homeYOffset — NOT cached at spawn time.
    this.homeYOffset = cfg.homeY;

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
      this._b01BurstFired = false;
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

    // Sprite — starts above the camera viewport in world space
    const prefix = type === 'boss_01' ? 'boss01' : (type === 'boss_03' ? 'boss03' : 'boss02');
    this._prefix = prefix;
    const wv = scene.cameras.main.worldView;
    this.sprite = scene.add.image(wv.x + wv.width / 2, wv.y - 220, `${prefix}_flight_0`);
    this.sprite.setDepth(10);

    // Scale to target height — Jose (boss_02) is bigger
    const targetH = type === 'boss_02' ? 400 : 300;
    const scale = targetH / Math.max(this.sprite.width, this.sprite.height);
    this.sprite.setScale(scale);

    // Physics body for overlap detection — disabled during entry to prevent off-screen instakill
    scene.physics.add.existing(this.sprite);
    this.sprite.body.setImmovable(true);
    this.sprite.body.setSize(
      this.sprite.width * 0.65,
      this.sprite.height * 0.65,
    );
    this.sprite.body.enable = false; // invulnerable during entry tween

    // Tag sprite so nothing else destroys it accidentally
    this.sprite.setData('isBoss', true);
    this.sprite.setData('bossRef', this);

    // Trap accidental destroy — override destroy to log stack trace AND
    // cancel any in-flight tweens targeting the sprite BEFORE destruction so
    // Phaser's tween engine doesn't fire onUpdate/onComplete against a dead
    // target on the next tick (code-quality audit F3).
    const origDestroy = this.sprite.destroy.bind(this.sprite);
    const bossRef = this;
    this.sprite.destroy = function (...args) {
      try {
        bossRef.scene?.tweens?.killTweensOf(this);
        bossRef._strafeTween?.stop?.();
        bossRef._weaveTween?.stop?.();
      } catch (_e) { /* tween system may already be torn down */ }

      if (!bossRef._isDead) {
        console.error(`[AreaBoss] SPRITE DESTROYED WHILE ALIVE! HP: ${bossRef.hp}/${bossRef.maxHP} phase: ${bossRef._phase}`);
        console.trace('[AreaBoss] destroy() call stack');
      }
      origDestroy(...args);
    };

    // Trap accidental deactivation — override setActive to log stack trace
    const origSetActive = this.sprite.setActive.bind(this.sprite);
    this.sprite.setActive = function (value) {
      if (!value && !bossRef._isDead) {
        console.error(`[AreaBoss] setActive(false) CALLED WHILE ALIVE! HP: ${bossRef.hp}/${bossRef.maxHP} phase: ${bossRef._phase}`);
        console.trace('[AreaBoss] setActive(false) call stack');
      }
      return origSetActive(value);
    };

    // Trap accidental visibility loss — override setVisible to log stack trace
    const origSetVisible = this.sprite.setVisible.bind(this.sprite);
    this.sprite.setVisible = function (value) {
      if (!value && !bossRef._isDead) {
        console.error(`[AreaBoss] setVisible(false) CALLED WHILE ALIVE! HP: ${bossRef.hp}/${bossRef.maxHP} phase: ${bossRef._phase}`);
        console.trace('[AreaBoss] setVisible(false) call stack');
      }
      return origSetVisible(value);
    };

    // HUD — show boss HP bar with boss display name
    const BOSS_NAMES = {
      boss_01: 'FiGGY-KUN',
      boss_02: 'JOSE',
      boss_03: 'ALEX',
    };
    this._bossDisplayName = BOSS_NAMES[type] || 'BOSS';
    scene.hud?.showBossHP?.(this.hp, this.maxHP, 1, this._bossDisplayName);

    console.log(`[AreaBoss] Spawning ${type} | HP: ${this.maxHP} | homeY: ${cfg.homeY} | sprite depth: ${this.sprite.depth}`);

    // Enter from off-screen top
    // Entry taunts per boss type
    const ENTRY_TAUNTS = {
      boss_01: { name: 'INTERCEPTOR', taunt: 'You picked the wrong sector, pilot.' },
      boss_02: { name: 'GUNSHIP', taunt: 'Weapons armed. You have ten seconds.' },
      boss_03: { name: 'DREADNOUGHT', taunt: 'I am the end of your journey.' },
    };

    // Entry: tween boss to upper-center for cutscene, snap player below
    // Positions are relative to camera viewport (read fresh from worldView)
    const entryWv = scene.cameras.main.worldView;
    const bossCutsceneY = entryWv.y + entryWv.height / 2 - 200; // boss in upper half
    const playerCutsceneY = entryWv.y + entryWv.height / 2 + 100; // player below boss

    // During boss entry, only strip player shields — never damage HP
    scene.bossEntryShieldOnly = true;

    scene.tweens.add({
      targets: this.sprite,
      y: bossCutsceneY,
      duration: 1200,
      ease: 'Power2',
      onStart: () => {
        // Smoothly move player to center-bottom for cinematic framing
        if (scene.player?.active) {
          this._savedPlayerY = scene.player.y;
          const startWv = scene.cameras.main.worldView;
          scene.tweens.add({
            targets: scene.player,
            x: startWv.x + startWv.width / 2,
            y: playerCutsceneY,
            duration: 1000,
            ease: 'Sine.easeOut',
          });
        }
      },
      onComplete: () => {
        this._entering = false; // entry complete, now damageable
        console.log(`[AreaBoss] ${type} entry tween complete | pos: (${this.sprite?.x}, ${this.sprite?.y}) | visible: ${this.sprite?.visible} | active: ${this.sprite?.active}`);
        if (!this._isDead) {
          // 3s pause so player can see the boss before overlay appears
          const startFight = () => {
            // After cutscene, tween boss to attack position + restore player
            const attackWv = scene.cameras.main.worldView;
            const homeY = attackWv.y + this.homeYOffset;
            scene.tweens.add({
              targets: this.sprite,
              y: homeY,
              duration: 800,
              ease: 'Power2',
              onComplete: () => {
                this.sprite.body.reset(this.sprite.x, this.sprite.y);
                this.sprite.body.enable = true; // now hittable
                scene.bossEntryShieldOnly = false; // fight started, normal damage resumes
                this._startAttackCycle();

                // Log initial boss phase for RunStatLogger
                scene.statLogger?.logBossPhase(type, 1);

                // Set up initial taunts
                scene.narrative?.onBossPhaseChange(type, 1);

                // Show entry taunt after landing (use boss sprite position)
                const t = ENTRY_TAUNTS[type];
                if (t) {
                  scene.showFloatingText?.(this.sprite.x, this.sprite.y - 80, t.taunt, '#ff4444');
                }
              },
            });
          };

          // 3s delay so player sees the boss before cutscene overlay
          scene.time.delayedCall(3000, () => {
            if (scene.narrative) {
              scene.narrative.onBossIntro(type, startFight);
            } else {
              startFight();
            }
          });
        }
      },
    });
  }

  // ── Config ──────────────────────────────────────────────────────────────────

  _getConfig() {
    if (this.type === 'boss_01') {
      return {
        maxHP: 1500,
        hpFloor: 0,              // no HP floor — continuous damage
        phase2HP: 900,           // 60% → Phase 2 (attacks speed up, tint red)
        phase2MaxHP: null,       // no HP refill on phase change
        phase3HP: 375,           // 25% → Phase 3 ENRAGE (relentless, tracking lasers)
        phase3MaxHP: null,       // no HP refill
        totalPhases: 3,          // 3 segments for HUD
        homeY: 280,
        framePrefix: 'boss01',
      };
    } else if (this.type === 'boss_02') {
      return {
        maxHP: 3000,
        hpFloor: 0,
        hpFloorOverflowNeeded: 0,
        homeY: 260,
        phase2HP: 2000,          // ~66% gate: Phase 1→2
        phase2MaxHP: null,       // no HP refill
        phase3HP: 1000,          // ~33% gate: Phase 2→3
        phase3MaxHP: null,       // no HP refill
        orbitalPhaseHP: 1300,    // satellite turrets spawn at Phase 1→2 transition
        totalPhases: 3,
        framePrefix: 'boss02',
      };
    } else {
      // boss_03 — Dreadnought (wave 12), 3-phase claw boss
      return {
        maxHP: 3500,
        hpFloor: 0,
        homeY: 270,
        phase2HP: 2300,          // ~65%
        phase2MaxHP: null,       // no HP refill
        phase3HP: 1100,          // ~30%
        phase3MaxHP: null,       // no HP refill
        totalPhases: 3,
        framePrefix: 'boss03',
      };
    }
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  takeDamage(amount) {
    if (this._isDead) { console.log(`[AreaBoss] takeDamage ignored — already dead`); return; }
    if (this._entering) return; // invulnerable during entry tween
    if (this.cutsceneActive) return; // no damage during cutscenes
    // Debug: log every hit so we can trace the 1-hit kill
    console.log(`[AreaBoss] HIT: ${amount} dmg | HP: ${this.hp}→${this.hp - amount} / ${this.maxHP} | phase=${this._phase} | sprite visible=${this.sprite?.visible} active=${this.sprite?.active}`);

    // Boss_01 orbital invulnerability removed — boss always takes damage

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
    if (this.hp % 100 < amount || this.hp <= 100) {
      console.log(`[AreaBoss] HP: ${this.hp}/${this.maxHP} (took ${amount} dmg) phase=${this._phase} dead=${this._isDead}`);
    }
    this.scene.audio?.playBossHit?.();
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
      console.error(`[AreaBoss] HP reached 0! Calling _die(). Last dmg: ${amount} | phase=${this._phase}`);
      console.trace('[AreaBoss] _die call stack');
      this._die();
    }
  }

  update(time, delta) {
    if (this._isDead) return;
    // CRITICAL: If sprite exists but was deactivated while boss is alive, force-recover it
    if (this.sprite && !this.sprite.active && !this._isDead) {
      console.error(`[AreaBoss] SPRITE DEACTIVATED WHILE ALIVE! Recovering... HP: ${this.hp}/${this.maxHP} phase=${this._phase}`);
      console.trace('[AreaBoss] deactivation recovery');
      this.sprite.setActive(true).setVisible(true).setAlpha(1).setDepth(10);
      if (this.sprite.body) this.sprite.body.enable = true;
    }
    if (!this.sprite?.active) return;

    // Debug watchdog: detect boss going invisible
    this._debugTimer = (this._debugTimer || 0) + delta;
    if (this._debugTimer > 2000) {
      this._debugTimer = 0;
      const s = this.sprite;
      const tex = s.texture?.key || 'NONE';
      const vis = s.visible;
      const alpha = s.alpha;
      const depth = s.depth;
      if (!vis || alpha < 0.1) {
        console.warn(`[AreaBoss] VISIBILITY ISSUE: visible=${vis} alpha=${alpha} texture=${tex} depth=${depth} pos=(${s.x|0},${s.y|0}) phase=${this._phase} cutscene=${this.cutsceneActive} entering=${this._entering}`);
        // Auto-recover: force boss visible if it's still alive
        s.setVisible(true).setAlpha(1).setDepth(10);
        console.warn(`[AreaBoss] AUTO-RECOVERED visibility`);
      }
      // Also recover if cutsceneActive stuck true for too long (>10s)
      if (this.cutsceneActive) {
        this._cutsceneStuckTimer = (this._cutsceneStuckTimer || 0) + 2000;
        if (this._cutsceneStuckTimer > 10000) {
          console.error(`[AreaBoss] cutsceneActive STUCK for ${this._cutsceneStuckTimer}ms — force-clearing`);
          this.cutsceneActive = false;
          this.scene.cutscenePlaying = false;
          this._cutsceneStuckTimer = 0;
          this._restartWeave();
        }
      } else {
        this._cutsceneStuckTimer = 0;
      }
    }

    this._updateAnimation(delta);
    this._updateIdleCycle(delta);

    // Narrative: periodic taunts during boss fight (~every 12s)
    this._tauntTimer = (this._tauntTimer || 0) + delta;
    if (this._tauntTimer >= 12000 && !this.cutsceneActive) {
      this._tauntTimer = 0;
      this.scene.narrative?.triggerTaunt();
    }

    // Player contact damage (boss sprite is NOT in scene.enemies group)
    this._checkPlayerContact();

    if (this.type === 'boss_01') {
      this._updateBoss01(time, delta);
    } else if (this.type === 'boss_02') {
      this._updateBoss02(time, delta);
    } else {
      this._updateBoss03(time, delta);
    }

    // X-clamp: keep boss within visible camera viewport (except during active strafe tween)
    if (!this._strafeTween && this.sprite?.active) {
      const clampWv = this.scene.cameras.main.worldView;
      const margin = 80;
      this.sprite.x = Phaser.Math.Clamp(this.sprite.x, clampWv.x + margin, clampWv.x + clampWv.width - margin);
    }

    // Y-clamp: recover boss if stuck off-screen (except during entry or swoop)
    if (!this._entering && this._swoopState === 'idle' && this.sprite?.active && !this._recoveringPosition) {
      const recovWv = this.scene.cameras.main.worldView;
      if (this.sprite.y < recovWv.y - 300 || this.sprite.y > recovWv.y + recovWv.height + 300) {
        this._recoveringPosition = true;
        const homeY = recovWv.y + this.homeYOffset;
        this.scene.tweens.add({
          targets: this.sprite,
          x: recovWv.x + recovWv.width / 2,
          y: homeY,
          duration: 600,
          ease: 'Sine.easeOut',
          onComplete: () => { this._recoveringPosition = false; },
        });
      }
    }
  }

  // ── Animation ───────────────────────────────────────────────────────────────

  _updateAnimation(delta) {
    if (!this.sprite?.active) return;
    this.animTimer += delta;
    if (this.animTimer > 100) { // 10fps
      this.animTimer = 0;
      this.animFrame = (this.animFrame + 1) % 10;
      const key = `${this._prefix}_${this._animSet}_${this.animFrame}`;
      if (this.scene.textures.exists(key)) {
        this.sprite.setTexture(key);
      } else {
        // Texture missing — fall back to flight_0 so boss doesn't vanish
        const fallback = `${this._prefix}_flight_0`;
        if (this.scene.textures.exists(fallback)) {
          this.sprite.setTexture(fallback);
        }
        if (!this._warnedMissingTex) {
          this._warnedMissingTex = {};
        }
        if (!this._warnedMissingTex[key]) {
          this._warnedMissingTex[key] = true;
          console.warn(`[AreaBoss] Missing texture: "${key}" — falling back to flight_0`);
        }
      }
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

  // ── Idle animation — plays between attack gaps (boss_01/boss_02 only) ───────

  _updateIdleCycle(delta) {
    // Only boss_01 and boss_02 have idle sprites
    if (this.type === 'boss_03') return;
    if (this.cutsceneActive) return;

    // Play idle when in 'flight' anim set (i.e. not attacking or dying)
    if (this._animSet === 'flight') {
      // Switch to idle1 instead of flight for visual variety
      this._idleTimer = (this._idleTimer || 0) + delta;
      if (this._idleTimer > 100) { // 10fps
        this._idleTimer = 0;
        this._idleFrame = ((this._idleFrame || 0) + 1) % 10;
        const idleKey = `${this._prefix}_idle1_${this._idleFrame}`;
        if (this.scene.textures.exists(idleKey)) {
          this.sprite.setTexture(idleKey);
        }
      }
    } else {
      // Reset idle state when attacking
      this._idleTimer = 0;
      this._idleFrame = 0;
    }
  }

  // ── Boss 01: Phase 12 rhythm cycle ──────────────────────────────────────────

  _updateBoss01(time, delta) {
    if (this.cutsceneActive) return;

    this._rhythmTimer += delta;
    // Independent timers for overlapping attacks
    this._b01LaserSweepTimer = (this._b01LaserSweepTimer || 0) + delta;
    this._b01CurtainTimer = (this._b01CurtainTimer || 0) + delta;
    this._b01MissileTimer = (this._b01MissileTimer || 0) + delta;
    const t = this._rhythmTimer;

    if (this._phase === 1) {
      // Phase 1: 4s core cycle + independent overlapping attacks
      if (t < 500) {
        this._drawStrafeTelegraph();
        this._strafeFired = false;
      }
      if (t >= 500 && !this._strafeFired) {
        this._strafeFired = true;
        this._clearTelegraph();
        this._fireStrafePass();
      }
      if (t >= 1800 && !this._jawFired) {
        this._jawFired = true;
        this._fireJawCannon();
      }
      if (t >= 2800 && !this._b01BurstFired) {
        this._b01BurstFired = true;
        this._fireAimedBurst(4);
      }
      if (t >= 4000) {
        this._rhythmTimer = 0;
        this._strafeFired = false;
        this._jawFired = false;
        this._b01BurstFired = false;
      }

      // Independent: laser sweep every 7s
      if (this._b01LaserSweepTimer > 7000) {
        this._b01LaserSweepTimer = 0;
        this._b01LaserSweepDir = (this._b01LaserSweepDir || 1) * -1;
        this._fireLaserSweep(this._b01LaserSweepDir);
      }

      // Independent: bullet curtain every 8s
      if (this._b01CurtainTimer > 8000) {
        this._b01CurtainTimer = 0;
        this._fireBulletCurtain(2);
      }
    } else if (this._phase === 2) {
      // Phase 2: 3s relentless cycle + independent attacks
      if (t < 350) {
        this._drawStrafeTelegraph();
        this._strafeFired = false;
      }
      if (t >= 350 && !this._strafeFired) {
        this._strafeFired = true;
        this._clearTelegraph();
        this._fireStrafePass();
      }
      if (t >= 1000 && !this._jawFired) {
        this._jawFired = true;
        this._fireJawCannon();
        this.scene.time.delayedCall(350, () => {
          if (!this._isDead) this._fireJawCannon();
        });
      }
      if (t >= 1800 && !this._b02BombFired) {
        this._b02BombFired = true;
        if (this._swoopState === 'idle') this._startSwoop();
      }
      if (t >= 2400 && !this._b01BurstFired) {
        this._b01BurstFired = true;
        this._fireAimedBurst(5);
      }
      if (t >= 3000) {
        this._rhythmTimer = 0;
        this._strafeFired = false;
        this._jawFired = false;
        this._b02BombFired = false;
        this._b01BurstFired = false;
      }

      // Independent: laser sweep every 5s
      if (this._b01LaserSweepTimer > 5000) {
        this._b01LaserSweepTimer = 0;
        this._b01LaserSweepDir = (this._b01LaserSweepDir || 1) * -1;
        this._fireLaserSweep(this._b01LaserSweepDir);
      }

      // Independent: missile salvo every 6s
      if (this._b01MissileTimer > 6000) {
        this._b01MissileTimer = 0;
        this._fireHomingSalvo(5);
      }

      // Independent: bullet curtain every 5.5s
      if (this._b01CurtainTimer > 5500) {
        this._b01CurtainTimer = 0;
        this._fireBulletCurtain(3);
      }
    } else {
      // Phase 3 ENRAGE: 2.5s ultra-fast cycle + tracking laser + everything overlapping
      if (t < 300) {
        this._drawStrafeTelegraph();
        this._strafeFired = false;
      }
      if (t >= 300 && !this._strafeFired) {
        this._strafeFired = true;
        this._clearTelegraph();
        this._fireStrafePass();
      }
      if (t >= 800 && !this._jawFired) {
        this._jawFired = true;
        this._fireJawCannon();
        // Triple jaw cannon burst
        this.scene.time.delayedCall(250, () => { if (!this._isDead) this._fireJawCannon(); });
        this.scene.time.delayedCall(500, () => { if (!this._isDead) this._fireJawCannon(); });
      }
      if (t >= 1500 && !this._b01BurstFired) {
        this._b01BurstFired = true;
        this._fireAimedBurst(6);
      }
      if (t >= 2000 && !this._b02BombFired) {
        this._b02BombFired = true;
        if (this._swoopState === 'idle') this._startSwoop();
      }
      if (t >= 2500) {
        this._rhythmTimer = 0;
        this._strafeFired = false;
        this._jawFired = false;
        this._b01BurstFired = false;
        this._b02BombFired = false;
      }

      // Independent: laser sweep every 3.5s (alternating sides)
      if (this._b01LaserSweepTimer > 3500) {
        this._b01LaserSweepTimer = 0;
        this._b01LaserSweepDir = (this._b01LaserSweepDir || 1) * -1;
        this._fireLaserSweep(this._b01LaserSweepDir);
      }

      // Independent: tracking laser every 5s
      this._b01TrackTimer = (this._b01TrackTimer || 0) + delta;
      if (this._b01TrackTimer > 5000) {
        this._b01TrackTimer = 0;
        this._fireTrackingLaser();
      }

      // Independent: desperation ram every 6s (spin charge at player)
      this._b01RamTimer = (this._b01RamTimer || 0) + delta;
      if (this._b01RamTimer > 6000) {
        this._b01RamTimer = 0;
        this._fireDesperationRam();
      }

      // Independent: reflect shield every 8s (2s duration)
      this._b01ReflectTimer = (this._b01ReflectTimer || 0) + delta;
      if (this._b01ReflectTimer > 8000) {
        this._b01ReflectTimer = 0;
        this._activateReflectShield();
      }

      // Independent: missile salvo every 4.5s (7 missiles)
      if (this._b01MissileTimer > 4500) {
        this._b01MissileTimer = 0;
        this._fireHomingSalvo(7);
      }

      // Independent: bullet curtain every 5s (3 rows)
      if (this._b01CurtainTimer > 5000) {
        this._b01CurtainTimer = 0;
        this._fireBulletCurtain(3);
      }
    }
  }

  _drawStrafeTelegraph() {
    if (!this._telegraphGfx) {
      // World-space graphics — scroll with camera, covers viewport width
      this._telegraphGfx = this.scene.add.graphics().setDepth(8);
      this._looseGfx.push(this._telegraphGfx);
    }
    this._telegraphGfx.clear();
    const twv = this.scene.cameras.main.worldView;
    this._telegraphGfx.fillStyle(0xff2200, 0.22);
    this._telegraphGfx.fillRect(twv.x, this.sprite.y - 80, twv.width, 160);
    this._telegraphGfx.lineStyle(2, 0xff4400, 0.7);
    this._telegraphGfx.lineBetween(twv.x, this.sprite.y - 80, twv.x + twv.width, this.sprite.y - 80);
    this._telegraphGfx.lineBetween(twv.x, this.sprite.y + 80, twv.x + twv.width, this.sprite.y + 80);
  }

  _clearTelegraph() {
    this._telegraphGfx?.clear();
  }

  _fireStrafePass() {
    if (!this.sprite?.active) return;
    this.scene.audio?.playBossStrafe?.();
    // Pause weave during strafe
    this._weaveTween?.pause();
    const speed = this._phase === 1 ? 600 : 1000;

    // Cross-screen strafe: fly from current side to the opposite side within viewport
    const swv = this.scene.cameras.main.worldView;
    const margin = 120;
    const centerX = swv.x + swv.width / 2;
    const targetX = this.sprite.x < centerX
      ? swv.x + swv.width - margin   // on left → fly to right
      : swv.x + margin;              // on right → fly to left
    const dist = Math.abs(targetX - this.sprite.x);
    const duration = (dist / speed) * 1000;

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

    this._strafeTween = this.scene.tweens.add({
      targets: this.sprite,
      x: targetX,
      duration,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        this._strafeTween = null;
        if (!this._isDead) {
          this._playAnim('flight');
          this._restartWeave();
        }
      },
    });
  }

  /** Restart the lateral weave tween centred on the boss's current position */
  _restartWeave() {
    if (this._weaveTween) {
      this._weaveTween.stop();
      this._weaveTween = null;
    }
    const wwv = this.scene.cameras.main.worldView;
    const margin = 250;
    const centerX = wwv.x + wwv.width / 2;
    const toX = this.sprite.x < centerX ? wwv.x + wwv.width - margin : wwv.x + margin;
    this._weaveTween = this.scene.tweens.add({
      targets: this.sprite,
      x: { from: this.sprite.x, to: toX },
      duration: 3500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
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
    this.scene.explosions?.play?.(orb.sprite.x, orb.sprite.y, `${this._prefix}_expl`, 8, 0.15, 1);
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
    this.scene.showFloatingText?.(this.sprite.x, this.sprite.y + 60, 'SHIELDS DOWN!', '#ffcc00');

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
    console.log(`[AreaBoss] Phase transition → ${newPhase} | HP: ${this.hp}/${this.maxHP} | sprite visible: ${this.sprite?.visible} | sprite active: ${this.sprite?.active}`);
    this.cutsceneActive = true;
    this.scene.cutscenePlaying = true;

    // Log boss phase transition for RunStatLogger
    this.scene.statLogger?.logBossPhase(this.type, newPhase);

    // Kill any active strafe/weave tweens so the boss doesn't drift off-screen
    if (this._strafeTween) {
      this._strafeTween.stop();
      this._strafeTween = null;
    }
    if (this._weaveTween) {
      this._weaveTween.stop();
      this._weaveTween = null;
    }
    // Cancel any active strafe bullet timers
    if (this._orbitalTimers?.length) {
      this._orbitalTimers.forEach(t => t?.destroy?.() ?? t?.remove?.());
      this._orbitalTimers = [];
    }
    // Reset swoop state if mid-dive
    this._swoopState = 'idle';
    // Smooth tween back to center (instead of instant snap)
    if (this.sprite?.active) {
      const ptWv = this.scene.cameras.main.worldView;
      this.scene.tweens.add({
        targets: this.sprite,
        x: ptWv.x + ptWv.width / 2,
        y: ptWv.y + this.homeYOffset,
        duration: 500,
        ease: 'Sine.easeOut',
      });
    }

    // Clear all enemy bullets
    this.scene.enemyBullets?.getChildren?.().forEach(b => {
      b.setActive(false).setVisible(false);
      if (b.body) b.body.enable = false;
    });

    // White flash — screen-space overlay using setScrollFactor(0)
    const cam = this.scene.cameras.main;
    const flash = this.scene.add.rectangle(
      cam.width / 2, cam.height / 2, cam.width, cam.height, 0xffffff, 0.7
    ).setDepth(200).setScrollFactor(0);
    this.scene.tweens.add({
      targets: flash, alpha: 0, duration: 400,
      onComplete: () => flash.destroy(),
    });
    this.scene.cameras.main.shake(400, 0.015);
    this.scene.audio?.playBossPhaseTransition?.();

    // Build onDismiss
    const onDismiss = dialogueConfig.onDismiss ?? (() => {
      if (newPhaseMaxHP) {
        this.maxHP = newPhaseMaxHP;
        this.hp = this.maxHP;
      }
      this._phase = newPhase;
      if (newPhase === 2 && this.type === 'boss_01') {
        this.sprite?.setTint(0xff8888);
      }
      this.cutsceneActive = false;
      this.scene.cutscenePlaying = false;
      this._rhythmTimer = 0;
      this._strafeFired = false;
      this._jawFired = false;
      this._restartWeave();
      this.scene.hud?.showBossHP?.(this.hp, this.maxHP, this._cfg.totalPhases ?? 3);
    });

    this.scene.time.delayedCall(600, () => {
      this.scene.dialogueOverlay?.show({ ...dialogueConfig, onDismiss });
    });
  }

  // ── Boss 01: existing attacks (preserved) ────────────────────────────────────

  _fireJawCannon() {
    if (!this.sprite?.active) return;
    this.scene.audio?.playBossJawCannon?.();
    // 8-bullet spread fan (wider, denser)
    const count = 8;
    const spreadDeg = 100; // total arc in degrees
    for (let i = 0; i < count; i++) {
      const frac = i / (count - 1);
      const deg = -spreadDeg / 2 + frac * spreadDeg;
      const rad = (90 + deg) * (Math.PI / 180);
      const vx = Math.cos(rad) * BOSS_BULLET_SPEED;
      const vy = Math.sin(rad) * BOSS_BULLET_SPEED;
      this._spawnEnemyBullet(this.sprite.x, this.sprite.y + 80, vx, vy);
    }
  }

  /** Rapid-fire aimed burst — fires `count` aimed shots with 120ms gaps */
  _fireAimedBurst(count) {
    if (!this.sprite?.active) return;
    this._playAnim('atk2');
    for (let i = 0; i < count; i++) {
      this.scene.time.delayedCall(i * 120, () => {
        if (this._isDead || !this.sprite?.active) return;
        this._spawnAimedBullet(this.sprite.x, this.sprite.y + 60);
      });
    }
    this.scene.time.delayedCall(count * 120 + 200, () => {
      if (!this._isDead) this._playAnim('flight');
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
    const speed = BOSS_BULLET_SPEED;
    for (let i = 0; i < 12; i++) {
      const fraction = i / 11;
      const angle = -180 + fraction * 180;
      const rad = angle * (Math.PI / 180);
      const vx = Math.cos(rad) * Math.abs(speed);
      const vy = Math.sin(rad) * Math.abs(speed);
      this._spawnEnemyBullet(this.sprite.x, this.sprite.y, vx, vy);
    }
  }

  // ── New attack types (all bosses) ───────────────────────────────────────────

  /** Laser Sweep — a beam drawn with Graphics that sweeps horizontally across the screen.
   *  Uses boss01_laser sprites as origin flash. Damages player on contact.  */
  _fireLaserSweep(direction = 1) {
    if (!this.sprite?.active) return;
    this.scene.audio?.playBossLaser?.();
    this._playAnim('atk1');

    const lswv = this.scene.cameras.main.worldView;
    const startX = direction > 0 ? lswv.x - 40 : lswv.x + lswv.width + 40;
    const endX = direction > 0 ? lswv.x + lswv.width + 40 : lswv.x - 40;
    const beamY = this.sprite.y + 60;
    const beamWidth = 18;

    // Laser sprite flash at boss mouth
    const laserKey = `${this._prefix}_laser_0`;
    if (this.scene.textures.exists(laserKey)) {
      const ls = this.scene.add.image(this.sprite.x, beamY, laserKey)
        .setScale(0.15).setDepth(16).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.8);
      let lsFrame = 0;
      const lsTimer = this.scene.time.addEvent({
        delay: 60, repeat: 9,
        callback: () => {
          lsFrame++;
          if (lsFrame >= 10 || !ls.active) { ls.destroy(); lsTimer.destroy(); return; }
          ls.setTexture(`${this._prefix}_laser_${lsFrame}`);
          ls.setPosition(this.sprite.x, this.sprite.y + 60);
        },
      });
    }

    // Telegraph: thin red line across viewport for 400ms (world-space)
    const telegraph = this.scene.add.graphics().setDepth(14);
    telegraph.lineStyle(2, 0xff2200, 0.6);
    telegraph.lineBetween(lswv.x, beamY - 30, lswv.x + lswv.width, beamY - 30);
    telegraph.lineBetween(lswv.x, beamY + 30, lswv.x + lswv.width, beamY + 30);
    telegraph.fillStyle(0xff2200, 0.12);
    telegraph.fillRect(lswv.x, beamY - 30, lswv.width, 60);

    this.scene.time.delayedCall(400, () => {
      telegraph.destroy();
      if (this._isDead) return;

      // Active sweep beam
      const beam = { x: startX, graphics: null };
      beam.graphics = this.scene.add.graphics().setDepth(15);

      const sweepDuration = 1200;
      const sweepTween = this.scene.tweens.add({
        targets: beam,
        x: endX,
        duration: sweepDuration,
        ease: 'Sine.easeInOut',
        onUpdate: () => {
          beam.graphics.clear();
          const bx = beam.x;
          const by = this.sprite?.active ? this.sprite.y + 60 : beamY;

          // Draw from boss to beam tip
          const bossWv = this.scene.cameras.main.worldView;
          const bossX = this.sprite?.active ? this.sprite.x : bossWv.x + bossWv.width / 2;

          // Outer glow
          beam.graphics.lineStyle(28, 0xff4400, 0.15);
          beam.graphics.beginPath(); beam.graphics.moveTo(bossX, by); beam.graphics.lineTo(bx, by); beam.graphics.strokePath();
          // Medium glow
          beam.graphics.lineStyle(16, 0xff2200, 0.35);
          beam.graphics.beginPath(); beam.graphics.moveTo(bossX, by); beam.graphics.lineTo(bx, by); beam.graphics.strokePath();
          // Core
          beam.graphics.lineStyle(6, 0xffcc00, 0.9);
          beam.graphics.beginPath(); beam.graphics.moveTo(bossX, by); beam.graphics.lineTo(bx, by); beam.graphics.strokePath();

          // Damage check — hit player if within beam rect
          const player = this.scene.player;
          if (player?.active && !this.scene.godMode && !this.scene.isInvulnerable) {
            const minBX = Math.min(bossX, bx);
            const maxBX = Math.max(bossX, bx);
            if (player.x >= minBX - 20 && player.x <= maxBX + 20 &&
                Math.abs(player.y - by) < 35) {
              this.scene.damagePlayer(20, 'bossLaserSweep');
            }
          }
        },
        onComplete: () => {
          this.scene.tweens.add({
            targets: beam.graphics, alpha: 0, duration: 150,
            onComplete: () => beam.graphics.destroy(),
          });
          this._playAnim('flight');
        },
      });
    });
  }

  /** Missile Salvo — fires N homing missiles in a spread fan */
  _fireHomingSalvo(count = 5) {
    if (!this.sprite?.active) return;
    this.scene.audio?.playBossMissileSalvo?.();
    this._playAnim('atk2');
    const speed = BOSS_BULLET_SPEED * 0.65;
    for (let i = 0; i < count; i++) {
      this.scene.time.delayedCall(i * 120, () => {
        if (this._isDead || !this.sprite?.active) return;
        const spreadAngle = -30 + (60 / (count - 1)) * i;
        const rad = (90 + spreadAngle) * (Math.PI / 180);
        const vx = Math.cos(rad) * speed;
        const vy = Math.sin(rad) * speed;
        this._spawnHomingMissile(this.sprite.x, this.sprite.y + 60, vx, vy);
      });
    }
    this.scene.time.delayedCall(count * 120 + 300, () => {
      if (!this._isDead) this._playAnim('flight');
    });
  }

  /** Bullet Curtain — a dense wall of bullets scrolling down with 1-2 safe gaps */
  _fireBulletCurtain(rows = 2) {
    if (!this.sprite?.active) return;
    this.scene.audio?.playBossBombardment?.();
    const columns = 10;
    const bcWv = this.scene.cameras.main.worldView;
    const colWidth = bcWv.width / columns;
    const speed = 260;

    for (let row = 0; row < rows; row++) {
      // 1-2 random safe columns per row
      const safeCol1 = Math.floor(this.random() * columns);
      const safeCol2 = (safeCol1 + 3 + Math.floor(this.random() * 4)) % columns;

      this.scene.time.delayedCall(row * 600, () => {
        if (this._isDead || !this.sprite?.active) return;
        // Read camera fresh — it may have moved since fire
        const curtainWv = this.scene.cameras.main.worldView;
        const cw = curtainWv.width / columns;
        for (let col = 0; col < columns; col++) {
          if (col === safeCol1 || col === safeCol2) continue;
          const bx = curtainWv.x + cw * 0.5 + col * cw;
          const by = this.sprite.y + 80;
          this._spawnEnemyBullet(bx, by, 0, speed);
        }
      });
    }
  }

  /** Tracking Laser — beam locks onto player position, tracks for 2s, then fires.
   *  Phase 3 exclusive mechanic for boss_01. */
  _fireTrackingLaser() {
    if (!this.sprite?.active) return;
    this.scene.audio?.playBossLaser?.();
    this._playAnim('atk1');

    const scene = this.scene;
    const g = scene.add.graphics().setDepth(15);
    const state = { timer: 0, phase: 'tracking', targetX: 0, targetY: 0 };

    // Telegraph: red reticle on player
    const reticle = scene.add.graphics().setDepth(14);

    const trackDuration = 1500; // track player for 1.5s
    const fireDuration = 300;   // beam fires for 0.3s
    const fadeTime = 200;

    const update = (_, dt) => {
      const d = dt || 16;
      state.timer += d;
      const tlWv = this.scene.cameras.main.worldView;
      const bx = this.sprite?.active ? this.sprite.x : tlWv.x + tlWv.width / 2;
      const by = this.sprite?.active ? this.sprite.y + 60 : tlWv.y + 300;
      const player = scene.player;

      if (state.phase === 'tracking') {
        // Track player position
        if (player?.active) {
          state.targetX = player.x;
          state.targetY = player.y;
        }

        // Draw tracking telegraph line (thin, flickering)
        reticle.clear();
        const flicker = Math.sin(state.timer * 0.02) > 0 ? 0.5 : 0.2;
        reticle.lineStyle(2, 0xff0000, flicker);
        reticle.beginPath(); reticle.moveTo(bx, by); reticle.lineTo(state.targetX, state.targetY); reticle.strokePath();
        // Reticle circle on target
        reticle.lineStyle(2, 0xff0000, flicker + 0.2);
        reticle.strokeCircle(state.targetX, state.targetY, 25);

        if (state.timer >= trackDuration) {
          state.timer = 0;
          state.phase = 'firing';
          reticle.clear();
          // Lock final target
          scene.cameras.main.shake(100, 0.005);
        }
      } else if (state.phase === 'firing') {
        // Fire thick beam at locked position
        g.clear();
        const alpha = 1 - (state.timer / fireDuration) * 0.3;

        g.lineStyle(30, 0xff4400, alpha * 0.2);
        g.beginPath(); g.moveTo(bx, by); g.lineTo(state.targetX, state.targetY); g.strokePath();
        g.lineStyle(16, 0xff2200, alpha * 0.5);
        g.beginPath(); g.moveTo(bx, by); g.lineTo(state.targetX, state.targetY); g.strokePath();
        g.lineStyle(6, 0xffcc00, alpha);
        g.beginPath(); g.moveTo(bx, by); g.lineTo(state.targetX, state.targetY); g.strokePath();

        // Damage: check if player is near the beam line
        if (player?.active && !scene.godMode && !scene.isInvulnerable) {
          const dx = state.targetX - bx;
          const dy = state.targetY - by;
          const len = Math.sqrt(dx * dx + dy * dy) || 1;
          // Project player onto beam line
          const px = player.x - bx;
          const py = player.y - by;
          const proj = (px * dx + py * dy) / (len * len);
          if (proj >= 0 && proj <= 1) {
            const nearX = bx + dx * proj;
            const nearY = by + dy * proj;
            const dist = Math.sqrt((player.x - nearX) ** 2 + (player.y - nearY) ** 2);
            if (dist < 30) {
              scene.damagePlayer(25, 'bossTrackingLaser');
            }
          }
        }

        if (state.timer >= fireDuration) {
          state.timer = 0;
          state.phase = 'fading';
        }
      } else {
        // Fade out
        g.alpha = 1 - state.timer / fadeTime;
        if (state.timer >= fadeTime) {
          g.destroy();
          reticle.destroy();
          scene.events.off('update', update);
          this._playAnim('flight');
        }
      }
    };

    scene.events.on('update', update);
  }

  /** Cross-screen diagonal bullet streams from both sides */
  _fireDiagonalStreams() {
    if (!this.sprite?.active) return;
    this.scene.audio?.playBossJawCannon?.();
    const speed = 350;
    const count = 6;
    for (let i = 0; i < count; i++) {
      this.scene.time.delayedCall(i * 150, () => {
        if (this._isDead || !this.sprite?.active) return;
        // Left stream — goes down-right (from viewport left edge)
        const dsWv = this.scene.cameras.main.worldView;
        this._spawnEnemyBullet(dsWv.x + 80, this.sprite.y + i * 30, speed * 0.5, speed);
        // Right stream — goes down-left (from viewport right edge)
        this._spawnEnemyBullet(dsWv.x + dsWv.width - 80, this.sprite.y + i * 30, -speed * 0.5, speed);
      });
    }
  }

  // ── Player contact damage (boss not in scene.enemies group) ────────────────
  _checkPlayerContact() {
    if (!this.sprite?.active || this.cutsceneActive || this._entering) return;
    const player = this.scene.player;
    if (!player?.active || this.scene.godMode || this.scene.isInvulnerable) return;
    const dx = Math.abs(player.x - this.sprite.x);
    const dy = Math.abs(player.y - this.sprite.y);
    const hw = this.sprite.displayWidth * 0.35;
    const hh = this.sprite.displayHeight * 0.35;
    if (dx < hw + 20 && dy < hh + 20) {
      // More damage during ram/swoop
      const dmg = this._swoopState === 'diving' ? 30 : 15;
      this.scene.damagePlayer(dmg, 'bossContact');
    }
  }

  // ── Desperation Ram (Phase 3) — fast charge at player with spin ───────────
  _fireDesperationRam() {
    if (!this.sprite?.active || this._swoopState !== 'idle') return;
    this._swoopState = 'diving';
    this.scene.audio?.playBossStrafe?.();

    const player = this.scene.player;
    const drWv = this.scene.cameras.main.worldView;
    const targetX = player?.active ? player.x : drWv.x + drWv.width / 2;
    const targetY = player?.active ? player.y : drWv.y + drWv.height * 0.7;
    const homeY = drWv.y + this.homeYOffset;

    // Telegraph: boss flashes red + shake for 500ms
    const origX = this.sprite.x;
    const origY = this.sprite.y;
    let telegraphTimer = 0;
    const telegraphDur = 500;

    const telegraphUpdate = (_, dt) => {
      telegraphTimer += (dt || 16);
      if (!this.sprite?.active) { this.scene.events.off('update', telegraphUpdate); return; }
      const sx = (this.cosmeticRandom() - 0.5) * 10;
      const sy = (this.cosmeticRandom() - 0.5) * 10;
      this.sprite.setPosition(origX + sx, origY + sy);
      this.sprite.setTint(Math.floor(telegraphTimer / 60) % 2 === 0 ? 0xff0000 : 0xffffff);
      if (telegraphTimer >= telegraphDur) {
        this.scene.events.off('update', telegraphUpdate);
        this.sprite.clearTint();
        if (this._phase >= 3) this.sprite.setTint(0xff2200);
        this._executeRam(targetX, targetY, homeY);
      }
    };
    this.scene.events.on('update', telegraphUpdate);
  }

  _executeRam(targetX, targetY, homeY) {
    if (this._isDead || !this.sprite?.active) { this._swoopState = 'idle'; return; }
    this._playAnim('atk1');

    // Spin during ram
    const spinTween = this.scene.tweens.add({
      targets: this.sprite, angle: 720, duration: 600, ease: 'Linear',
      onComplete: () => { if (this.sprite?.active) this.sprite.setAngle(0); },
    });

    // Fast charge at player position
    this.scene.tweens.add({
      targets: this.sprite, x: targetX, y: targetY,
      duration: 500, ease: 'Power3',
      onComplete: () => {
        if (this._isDead) { this._swoopState = 'idle'; return; }
        // Shockwave burst on arrival
        this.scene.cameras.main.shake(200, 0.015);
        this._fireSwoopSpray();
        // Return to home
        this.scene.time.delayedCall(200, () => {
          if (this._isDead) { this._swoopState = 'idle'; return; }
          this._swoopState = 'returning';
          this._playAnim('flight');
          const retWv = this.scene.cameras.main.worldView;
          this.scene.tweens.add({
            targets: this.sprite, y: retWv.y + this.homeYOffset, x: retWv.x + retWv.width / 2,
            duration: 1000, ease: 'Power2',
            onComplete: () => { this._swoopState = 'idle'; this._restartWeave(); },
          });
        });
      },
    });
  }

  // ── Reflect Shield (Phase 3) — reflects player bullets for 2s ─────────────
  _activateReflectShield() {
    if (!this.sprite?.active || this._reflectActive) return;
    this._reflectActive = true;
    this.scene.audio?.playBossPhaseTransition?.();

    // Visual: cyan shield bubble
    const shield = this.scene.add.graphics().setDepth(11);
    const drawShield = () => {
      shield.clear();
      if (!this.sprite?.active) return;
      const r = this.sprite.displayWidth * 0.55;
      shield.lineStyle(4, 0x00ffff, 0.7);
      shield.strokeCircle(this.sprite.x, this.sprite.y, r);
      shield.fillStyle(0x00ffff, 0.12);
      shield.fillCircle(this.sprite.x, this.sprite.y, r);
    };
    drawShield();

    // "REFLECT!" text
    const txt = this.scene.add.text(this.sprite.x, this.sprite.y - 120, 'REFLECT!', {
      fontFamily: 'monospace', fontSize: '36px', color: '#00ffff',
      stroke: '#000', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(20);
    this.scene.tweens.add({ targets: txt, alpha: 0, y: txt.y - 40, duration: 1200, onComplete: () => txt.destroy() });

    // Override: reflect player bullets that hit boss
    const reflectRadius = this.sprite.displayWidth * 0.55;
    const reflectUpdate = () => {
      if (!this._reflectActive || !this.sprite?.active) return;
      drawShield();
      const bx = this.sprite.x, by = this.sprite.y;

      // Check player bullets
      const pools = [this.scene.playerBullets];
      if (this.scene.weaponManager?.weaponBullets) pools.push(this.scene.weaponManager.weaponBullets);
      for (const pool of pools) {
        pool.getChildren().forEach(b => {
          if (!b.active) return;
          const dist = Math.sqrt((b.x - bx) ** 2 + (b.y - by) ** 2);
          if (dist < reflectRadius) {
            // Reflect: reverse velocity, make it an enemy bullet visually
            b.body.velocity.y *= -1;
            b.body.velocity.x = (this.random() - 0.5) * 300;
            b.setTint(0xff4400);
            b.setData('damage', 15);
            b.setData('reflected', true);
            // Move to enemy bullets pool after brief delay
            this.scene.time.delayedCall(50, () => {
              if (!b.active) return;
              const eb = this.scene.enemyBullets.get(b.x, b.y);
              if (eb) {
                eb.setActive(true).setVisible(true).setScale(b.scale).setTint(0xff4400);
                applyEnemyBulletGlow(eb);
                eb.body.enable = true;
                eb.setData('damage', 15);
                eb.setVelocity(b.body.velocity.x, Math.abs(b.body.velocity.y));
                eb.body.setSize(eb.width * 0.5, eb.height * 0.5);
                eb.update = function () {
                  const bwv = scene.cameras.main.worldView;
                  if (this.y > bwv.y + bwv.height + 300 || this.y < bwv.y - 300 || this.x < bwv.x - 300 || this.x > bwv.x + bwv.width + 300) {
                    this.setActive(false).setVisible(false); this.body.enable = false;
                  }
                };
              }
              b.setActive(false).setVisible(false);
              if (b.body) b.body.enable = false;
            });
          }
        });
      }
    };

    this.scene.events.on('update', reflectUpdate);

    // End after 2s
    this.scene.time.delayedCall(2000, () => {
      this._reflectActive = false;
      this.scene.events.off('update', reflectUpdate);
      shield.destroy();
    });
  }

  // ── Boss 02: Phase 12 rhythm cycle ──────────────────────────────────────────

  _updateBoss02(time, delta) {
    if (this.cutsceneActive) return;

    this._b02RhythmTimer += delta;
    this._b02LaserSweepTimer = (this._b02LaserSweepTimer || 0) + delta;
    this._b02CurtainTimer = (this._b02CurtainTimer || 0) + delta;
    this._b02DiagonalTimer = (this._b02DiagonalTimer || 0) + delta;
    const t = this._b02RhythmTimer;

    this._updateSatellites(delta);

    if (this._phase === 1) {
      // Phase 1: 3s cycle — charge beam → missiles → aimed burst (aggressive)
      if (t < 600) {
        this._drawChargeTelegraph();
        this._b02ChargeFired = false;
      }
      if (t >= 600 && !this._b02ChargeFired) {
        this._b02ChargeFired = true;
        this._b02TelegraphGfx?.clear();
        this._fireChargeBeam();
      }
      if (t >= 1400 && !this._b02MissileFired) {
        this._b02MissileFired = true;
        this._fireHomingSalvo(6);
      }
      if (t >= 2200 && !this._b02BombFired) {
        this._b02BombFired = true;
        this._fireAimedBurst(5);
      }
      if (t >= 3000) {
        this._b02RhythmTimer = 0;
        this._b02ChargeFired = false;
        this._b02MissileFired = false;
        this._b02BombFired = false;
      }

      // Independent: laser sweep every 5s
      if (this._b02LaserSweepTimer > 5000) {
        this._b02LaserSweepTimer = 0;
        this._b02LaserSweepDir = (this._b02LaserSweepDir || 1) * -1;
        this._fireLaserSweep(this._b02LaserSweepDir);
      }
    } else if (this._phase === 2) {
      // Phase 2: 4.5s cycle + missile salvo + diagonal streams
      if (t < 700) {
        this._drawChargeTelegraph();
        this._b02ChargeFired = false;
      }
      if (t >= 700 && !this._b02ChargeFired) {
        this._b02ChargeFired = true;
        this._b02TelegraphGfx?.clear();
        this._fireChargeBeam();
      }
      if (t >= 1800 && !this._b02MissileFired) {
        this._b02MissileFired = true;
        this._fireMissileSalvo();
      }
      if (t >= 3000 && !this._b02BombFired) {
        this._b02BombFired = true;
        this._fireAimedBurst(5);
      }
      if (t >= 4500) {
        this._b02RhythmTimer = 0;
        this._b02ChargeFired = false;
        this._b02MissileFired = false;
        this._b02BombFired = false;
      }

      // Independent: laser sweep every 6s
      if (this._b02LaserSweepTimer > 6000) {
        this._b02LaserSweepTimer = 0;
        this._b02LaserSweepDir = (this._b02LaserSweepDir || 1) * -1;
        this._fireLaserSweep(this._b02LaserSweepDir);
      }

      // Independent: diagonal streams every 7s
      if (this._b02DiagonalTimer > 7000) {
        this._b02DiagonalTimer = 0;
        this._fireDiagonalStreams();
      }
    } else {
      // Phase 3: 3.5s relentless cycle + everything overlapping
      if (t < 500) {
        this._drawChargeTelegraph();
        this._b02ChargeFired = false;
      }
      if (t >= 500 && !this._b02ChargeFired) {
        this._b02ChargeFired = true;
        this._b02TelegraphGfx?.clear();
        this._fireChargeBeam();
      }
      if (t >= 1200 && !this._b02MissileFired) {
        this._b02MissileFired = true;
        this._fireMissileSalvo();
      }
      if (t >= 2200 && !this._b02BombFired) {
        this._b02BombFired = true;
        this._startBombardmentDive();
      }
      if (t >= 3500) {
        this._b02RhythmTimer = 0;
        this._b02ChargeFired = false;
        this._b02MissileFired = false;
        this._b02BombFired = false;
      }

      // Independent: laser sweep every 4.5s
      if (this._b02LaserSweepTimer > 4500) {
        this._b02LaserSweepTimer = 0;
        this._b02LaserSweepDir = (this._b02LaserSweepDir || 1) * -1;
        this._fireLaserSweep(this._b02LaserSweepDir);
      }

      // Independent: bullet curtain every 5s
      if (this._b02CurtainTimer > 5000) {
        this._b02CurtainTimer = 0;
        this._fireBulletCurtain(3);
      }

      // Independent: diagonal streams every 4s
      if (this._b02DiagonalTimer > 4000) {
        this._b02DiagonalTimer = 0;
        this._fireDiagonalStreams();
      }
    }
  }

  _drawChargeTelegraph() {
    if (!this._b02TelegraphGfx) {
      // World-space telegraph — tracks player position in world coordinates
      this._b02TelegraphGfx = this.scene.add.graphics().setDepth(8);
      this._looseGfx = this._looseGfx || [];
      this._looseGfx.push(this._b02TelegraphGfx);
    }
    this._b02TelegraphGfx.clear();
    const player = this.scene.player;
    const ctWv = this.scene.cameras.main.worldView;
    const px = player?.active ? player.x : ctWv.x + ctWv.width / 2;
    const cols = [px - 60, px, px + 60];
    cols.forEach(cx => {
      this._b02TelegraphGfx.fillStyle(0x0088ff, 0.20);
      this._b02TelegraphGfx.fillRect(cx - 25, ctWv.y, 50, ctWv.height);
      this._b02TelegraphGfx.lineStyle(2, 0x44aaff, 0.65);
      this._b02TelegraphGfx.lineBetween(cx - 25, ctWv.y, cx - 25, ctWv.y + ctWv.height);
      this._b02TelegraphGfx.lineBetween(cx + 25, ctWv.y, cx + 25, ctWv.y + ctWv.height);
    });
  }

  _fireChargeBeam() {
    if (!this.sprite?.active) return;
    this._playAnim('atk1');
    // 3 aimed shots with 150ms gaps (snapshot player position at first shot)
    const player = this.scene.player;
    const cbWv = this.scene.cameras.main.worldView;
    const snapX = player?.active ? player.x : cbWv.x + cbWv.width / 2;
    const snapY = player?.active ? player.y : cbWv.y + cbWv.height / 2;
    for (let i = 0; i < 3; i++) {
      this.scene.time.delayedCall(i * 150, () => {
        if (this._isDead || !this.sprite?.active) return;
        const angle = Math.atan2(snapY - this.sprite.y, snapX - this.sprite.x);
        const speed = BOSS_BULLET_SPEED;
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

    // Satellite positions relative to boss sprite position (world space)
    const cx = this.sprite.x;
    const offsets = [
      { x: 0, y: -300 },
      { x: 280, y: 0 },
      { x: 0, y: 300 },
      { x: -280, y: 0 },
    ];

    const satBossY = this.sprite.y;
    offsets.forEach(off => {
      const fx = cx + off.x;
      const fy = satBossY + off.y;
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
          const speed = BOSS_BULLET_SPEED * 0.85;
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
      this.scene.explosions?.play?.(sat.sprite.x, sat.sprite.y, `${this._prefix}_expl`, 8, 0.12, 1);
      sat.sprite.destroy();

      const alive = this._b02Satellites.filter(s => !s.dead);
      if (alive.length === 0) {
        this._b02SatellitesActive = false;
        this.scene.showFloatingText?.(this.sprite.x, this.sprite.y + 60, 'TURRETS DESTROYED!', '#ffcc00');
      }
    }
  }

  // ── Boss 03: Dreadnought rhythm cycle ────────────────────────────────────────

  _updateBoss03(time, delta) {
    if (this.cutsceneActive) return;

    this._b03RhythmTimer += delta;
    this._b03LaserTimer = (this._b03LaserTimer || 0) + delta;
    this._b03MissileTimer = (this._b03MissileTimer || 0) + delta;
    this._b03CurtainTimer = (this._b03CurtainTimer || 0) + delta;
    const t = this._b03RhythmTimer;
    // Cycle tightens each phase: 5s → 4s → 3s
    const cycleLen = this._phase === 1 ? 5000 : this._phase === 2 ? 4000 : 3000;

    // All phases: fan spread at t=600
    if (!this._b03FanFired && t >= 600) {
      this._b03FanFired = true;
      this._fireClawFan();
    }

    // All phases: aimed burst at t=1800
    if (!this._b03ExtraFired && t >= 1800) {
      this._b03ExtraFired = true;
      this._fireAimedBurst(this._phase >= 3 ? 6 : 4);
    }

    // Phase 2+: claw swipe dive at t=2800
    if (this._phase >= 2 && !this._b03SwoopFired && t >= 2800) {
      this._b03SwoopFired = true;
      if (this._swoopState === 'idle') this._startSwoop();
    }

    if (t >= cycleLen) {
      this._b03RhythmTimer = 0;
      this._b03FanFired = false;
      this._b03SwoopFired = false;
      this._b03ExtraFired = false;
    }

    // Independent: laser sweep every 6s (phase 2+), 4s (phase 3)
    const laserInterval = this._phase >= 3 ? 4000 : 6000;
    if (this._phase >= 2 && this._b03LaserTimer > laserInterval) {
      this._b03LaserTimer = 0;
      this._b03LaserDir = (this._b03LaserDir || 1) * -1;
      this._fireLaserSweep(this._b03LaserDir);
    }

    // Independent: homing missiles every 7s (phase 1), 5s (phase 2), 4s (phase 3)
    const missileInterval = this._phase === 1 ? 7000 : this._phase === 2 ? 5000 : 4000;
    const missileCount = this._phase === 1 ? 3 : this._phase === 2 ? 5 : 7;
    if (this._b03MissileTimer > missileInterval) {
      this._b03MissileTimer = 0;
      this._fireHomingSalvo(missileCount);
    }

    // Independent: bullet curtain every 6s (phase 3 only)
    if (this._phase >= 3 && this._b03CurtainTimer > 6000) {
      this._b03CurtainTimer = 0;
      this._fireBulletCurtain(3);
    }
  }

  _fireClawFan() {
    if (!this.sprite?.active) return;
    this.scene.audio?.playBossJawCannon?.();
    this._playAnim('atk1');
    // 7-bullet arc downward (90-degree spread)
    const count = 7;
    const spread = Math.PI / 2;
    const speed = BOSS_BULLET_SPEED;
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
    this.scene.audio?.playBossLaser?.();
    this._playAnim('atk1');

    // Laser sprite overlay at firing origin
    const laserKey = `${this._prefix}_laser_0`;
    if (this.scene.textures.exists(laserKey)) {
      const ls = this.scene.add.image(this.sprite.x, this.sprite.y + 60, laserKey)
        .setScale(0.15).setDepth(16).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.8);
      let lsFrame = 0;
      const lsTimer = this.scene.time.addEvent({
        delay: 60, repeat: 9,
        callback: () => {
          lsFrame++;
          if (lsFrame >= 10 || !ls.active) { ls.destroy(); lsTimer.destroy(); return; }
          ls.setTexture(`${this._prefix}_laser_${lsFrame}`);
        },
      });
    }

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
    this.scene.audio?.playBossMissileSalvo?.();
    this._playAnim('atk2');
    const speed = BOSS_BULLET_SPEED * 0.7;
    for (let i = 0; i < 8; i++) {
      const fraction = i / 7;
      const angle = 50 + fraction * 80;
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
    b.setActive(true).setVisible(true);

    // Use boss-specific missile sprites (0-indexed, 10 frames)
    const missileKey = `${this._prefix}_missile_0`;
    if (this.scene.textures.exists(missileKey)) {
      b.setTexture(missileKey).clearTint().setScale(0.12);
    } else {
      b.setScale(ENEMY_BULLET_SCALE * 1.2).setTintFill(0xFF6600);
    }
    applyEnemyBulletGlow(b);

    b.body.enable = true;
    b.setData('damage', 30);
    b.setVelocity(vx, vy);
    b.body.setSize(b.width * 0.5, b.height * 0.5);

    b.setData('lifetime', 0);
    b.setData('isHoming', true);
    b.setData('missileAnimTimer', 0);
    b.setData('missileAnimFrame', 0);

    const scene = this.scene;
    const prefix = this._prefix;
    const maxTurnRate = (90 * Math.PI / 180); // doubled from 45 — harder to dodge

    b.update = function (time, delta) {
      const dt = delta || 16;
      const life = (this.getData('lifetime') || 0) + dt;
      this.setData('lifetime', life);
      if (life > 4000) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
        return;
      }

      // Animate missile sprite (10fps)
      const animT = (this.getData('missileAnimTimer') || 0) + dt;
      if (animT > 100) {
        this.setData('missileAnimTimer', 0);
        const f = ((this.getData('missileAnimFrame') || 0) + 1) % 10;
        this.setData('missileAnimFrame', f);
        const key = `${prefix}_missile_${f}`;
        if (scene.textures.exists(key)) this.setTexture(key);
      } else {
        this.setData('missileAnimTimer', animT);
      }

      // Rotate sprite to face movement direction
      const cvx = this.body.velocity.x;
      const cvy = this.body.velocity.y;
      this.rotation = Math.atan2(cvy, cvx) + Math.PI / 2;

      if (!scene.player?.active) return;
      const spd = Math.hypot(cvx, cvy) || 1;
      const dx = scene.player.x - this.x;
      const dy = scene.player.y - this.y;
      const desiredAngle = Math.atan2(dy, dx);
      const currentAngle = Math.atan2(cvy, cvx);
      let diff = desiredAngle - currentAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const maxTurn = maxTurnRate * (dt / 1000);
      const turn = Math.max(-maxTurn, Math.min(maxTurn, diff));
      const newAngle = currentAngle + turn;
      this.body.setVelocity(Math.cos(newAngle) * spd, Math.sin(newAngle) * spd);
      const mwv = scene.cameras.main.worldView;
      if (this.y > mwv.y + mwv.height + 300 || this.y < mwv.y - 300 || this.x < mwv.x - 300 || this.x > mwv.x + mwv.width + 300) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
      }
    };
  }

  _startBombardmentDive() {
    if (!this.sprite?.active || this._swoopState !== 'idle') return;
    this._swoopState = 'diving';
    const bdWv = this.scene.cameras.main.worldView;
    const homeY = bdWv.y + this.homeYOffset;
    const centerY = bdWv.y + bdWv.height * 0.5;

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
    this.scene.audio?.playBossBombardment?.();
    const speed = 320;
    const count = 16;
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
      if (this._phase === 1 && cfg.phase2HP && this.hp <= cfg.phase2HP && !this.cutsceneActive) {
        this._phase = 2;
        this._triggerPhaseTransition(2, null, {
          portrait: 'boss01_flight_0',
          name: 'INTERCEPTOR',
          lines: ["You'll regret that."],
          onDismiss: () => {
            this.sprite?.setTint(0xff8888);
            this.cutsceneActive = false;
            this.scene.cutscenePlaying = false;
            this._rhythmTimer = 0;
            this._strafeFired = false;
            this._jawFired = false;
            this._restartWeave();
            this.scene.hud?.showBossHP?.(this.hp, this.maxHP, cfg.totalPhases ?? 3);
          },
        });
      }
      if (this._phase === 2 && cfg.phase3HP && this.hp <= cfg.phase3HP && !this.cutsceneActive) {
        this._phase = 3;
        this._triggerPhaseTransition(3, null, {
          portrait: 'boss01_flight_0',
          name: 'INTERCEPTOR',
          lines: ["ENOUGH! You die NOW!"],
          onDismiss: () => {
            this.sprite?.setTint(0xff2200);
            this.cutsceneActive = false;
            this.scene.cutscenePlaying = false;
            this._rhythmTimer = 0;
            this._strafeFired = false;
            this._jawFired = false;
            this._b01BurstFired = false;
            this._b02BombFired = false;
            // Faster weave for enrage
            if (this._weaveTween) { this._weaveTween.stop(); this._weaveTween = null; }
            const enrageWv = this.scene.cameras.main.worldView;
            const enrageCX = enrageWv.x + enrageWv.width / 2;
            this._weaveTween = this.scene.tweens.add({
              targets: this.sprite,
              x: { from: this.sprite.x, to: this.sprite.x < enrageCX ? enrageWv.x + enrageWv.width - 150 : enrageWv.x + 150 },
              duration: 2200, // faster side-to-side (was 3500)
              yoyo: true,
              repeat: -1,
              ease: 'Sine.easeInOut',
            });
            this.scene.cameras.main.shake(500, 0.02);
            this.scene.hud?.showBossHP?.(this.hp, this.maxHP, cfg.totalPhases ?? 3);
          },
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
            if (cfg.phase2MaxHP) {
              this.maxHP = cfg.phase2MaxHP;
              this.hp = this.maxHP;
            }
            this.cutsceneActive = false;
            this.scene.cutscenePlaying = false;
            this._b03RhythmTimer = 0;
            this._b03FanFired = false;
            this._b03SwoopFired = false;
            this._restartWeave();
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
            if (cfg.phase3MaxHP) {
              this.maxHP = cfg.phase3MaxHP;
              this.hp = this.maxHP;
            }
            this.sprite?.setTint(0xff2200);
            this.cutsceneActive = false;
            this.scene.cutscenePlaying = false;
            this._b03RhythmTimer = 0;
            this._b03FanFired = false;
            this._b03SwoopFired = false;
            this._b03ExtraFired = false;
            this._restartWeave();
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
            if (cfg.phase2MaxHP) {
              this.maxHP = cfg.phase2MaxHP;
              this.hp = this.maxHP;
            }
            this._spawnSatelliteTurrets();
            this.cutsceneActive = false;
            this.scene.cutscenePlaying = false;
            this._restartWeave();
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
            if (cfg.phase3MaxHP) {
              this.maxHP = cfg.phase3MaxHP;
              this.hp = this.maxHP;
            }
            this.sprite?.setTint(0xff4444);
            this.cutsceneActive = false;
            this.scene.cutscenePlaying = false;
            this._restartWeave();
            this.scene.hud?.showBossHP?.(this.hp, this.maxHP, 3);
          },
        });
      }
    }
  }

  // ── Death ───────────────────────────────────────────────────────────────────

  _die() {
    if (this._isDead) return;
    console.log(`[AreaBoss] _die() called | type: ${this.type} | HP: ${this.hp} | sprite visible: ${this.sprite?.visible} | sprite active: ${this.sprite?.active}`);
    this._isDead = true;
    this.cutsceneActive = false;
    this.scene.cutscenePlaying = false;

    // Phase 29: dissolve arena immediately on death — collapses during death animation
    this.scene.bossArena?.dissolve();

    // Kill weave tween
    this._weaveTween?.stop();
    this._weaveTween = null;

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

    // Pre-explosion distortion: rapid scale oscillation + tint warping
    // Simulates the boss being torn apart before the explosion
    if (this.sprite?.active) {
      const baseScaleX = this.sprite.scaleX;
      const baseScaleY = this.sprite.scaleY;
      // Rapid horizontal/vertical scale jitter over 600ms
      this.scene.tweens.add({
        targets: this.sprite,
        scaleX: { from: baseScaleX * 1.2, to: baseScaleX * 0.7 },
        scaleY: { from: baseScaleY * 0.8, to: baseScaleY * 1.3 },
        duration: 80,
        yoyo: true,
        repeat: 3, // 4 oscillations over ~640ms
        ease: 'Sine.easeInOut',
        onComplete: () => {
          // Snap back to base scale for the explosion
          if (this.sprite?.active) {
            this.sprite.setScale(baseScaleX, baseScaleY);
          }
        },
      });
      // Colour tint cycling during distortion (white → red → white)
      this.scene.tweens.addCounter({
        from: 0, to: 1,
        duration: 600,
        onUpdate: (tween) => {
          if (!this.sprite?.active) return;
          const v = tween.getValue();
          const r = Math.floor(255);
          const g = Math.floor(255 * (1 - v * 0.7));
          const b = Math.floor(255 * (1 - v * 0.9));
          this.sprite.setTint(Phaser.Display.Color.GetColor(r, g, b));
        },
      });
    }

    // Score for boss kill
    const pts = awardBossKill(this.scene, this, this.type || 'area-boss');
    if (pts) {
      this.scene.showFloatingText?.(
        this.sprite.x,
        this.sprite.y - 80,
        `+${pts}`,
        '#ffcc00',
      );
    }

    // Phase 38: Guaranteed blackbox drop from boss kill (BBOX-01)
    this.scene.blackboxManager?.spawnBlackbox(this.sprite.x, this.sprite.y);

    // Phase 24: bloom flash + shockwave ring on boss death
    this.scene.cameraFX?.triggerBloom();
    this.scene.cameraFX?.triggerShockwave(this.sprite.x, this.sprite.y);

    // Phase 26: centralized boss death FX — dramatic shake, white flash, hitStop (FEEL-01/02/03)
    this.scene.cameraFX?.shake(
      CameraFXManager.SHAKE.BOSS_DEATH.duration,
      CameraFXManager.SHAKE.BOSS_DEATH.intensity,
    );
    const bf = CameraFXManager.FLASH.BOSS_DEATH;
    this.scene.cameraFX?.flash(bf.duration, bf.r, bf.g, bf.b);
    this.scene.cameraFX?.hitStop(CameraFXManager.HITSTOP.BOSS_KILL);

    // Explosion — use boss-specific explosion sprites (1-indexed, 8 frames)
    this.scene.explosions?.play?.(this.sprite.x, this.sprite.y, `${this._prefix}_expl`, 8, 0.25, 1);
    this.scene.audio?.playBossDeathExplosion?.();

    // Hide HUD HP bar
    this.scene.hud?.hideBossHP?.();

    // Additional explosion flashes
    for (let i = 0; i < 3; i++) {
      this.scene.time.delayedCall(i * 250, () => {
        if (!this.sprite?.active) return;
        const ox = (this.cosmeticRandom() - 0.5) * 100;
        const oy = (this.cosmeticRandom() - 0.5) * 100;
        this.scene.explosions?.play?.(
          this.sprite.x + ox,
          this.sprite.y + oy,
          `${this._prefix}_expl`,
          8,
          0.15,
          1,
        );
      });
    }

    // Destroy sprite after death animation plays out, then show defeat dialogue, then resume waves
    this.scene.time.delayedCall(1500, () => {
      if (this.sprite?.active) {
        this.sprite.destroy();
      }

      const resumeAfterDefeat = () => {
        // Clean up BossManager state so it knows the area boss is gone
        const bm = this.scene.boss;
        if (bm) {
          bm._activeAreaBoss = null;
          bm.active = false;
          this.scene.areaBoss = null;
        }
        // Restore camera zoom and log boss defeat via BossManager
        this.scene.bossManager?._zoomRestore?.();
        this.scene.bossManager?._logBossDefeat?.(this.type);
        this.scene.bossManager?._cleanupWarning?.();
        this.scene.waveManager?.onBossDefeated?.();
      };

      // Narrative defeat dialogue (FiGGY-Kun / Jose)
      if (this.scene.narrative) {
        this.scene.narrative.onBossDefeat(this.type, resumeAfterDefeat);
      } else {
        resumeAfterDefeat();
      }
    });
  }

  // ── Bullet helpers ──────────────────────────────────────────────────────────

  _spawnAimedBullet(x, y) {
    const player = this.scene.player;
    if (!player?.active) return;
    const angle = Math.atan2(player.y - y, player.x - x);
    const speed = BOSS_BULLET_SPEED;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    this._spawnEnemyBullet(x, y, vx, vy);
  }

  _spawnEnemyBullet(x, y, vx, vy) {
    const b = this.scene.enemyBullets.get(x, y);
    if (!b) return;
    b.setActive(true).setVisible(true);
    // Ludo animated boss bullet
    const useLudoLaser = this.scene.textures.exists('vfx_boss_laser');
    if (useLudoLaser) {
      b.setTexture('vfx_boss_laser', 0).clearTint().setScale(0.10);
      b.setBlendMode(Phaser.BlendModes.ADD);
      b._ludoBullet = true;
      b._bulletFrame = 0;
    } else {
      // Use boss-specific shot sprites fallback (boss01_shot_1-8, boss02_shot_1-8, boss03_shot_1-8)
      const shotFrame = 1 + Math.floor(this.cosmeticRandom() * 8);
      const shotKey = `${this._prefix}_shot_${shotFrame}`;
      if (this.scene.textures.exists(shotKey)) {
        b.setTexture(shotKey).clearTint().setScale(0.18);
      } else {
        b.setScale(ENEMY_BULLET_SCALE).setTintFill(0xFFAA00);
      }
    }
    applyEnemyBulletGlow(b);
    b.body.enable = true;
    b.setData('damage', 25);
    b.setVelocity(vx, vy);
    // Rotate sprite to face travel direction (sprites drawn pointing up)
    b.setRotation(Math.atan2(vy, vx) + Math.PI / 2);
    b.body.setSize(b.width * 0.5, b.height * 0.5);
    const scene = this.scene;
    b.update = function (_, delta) {
      // Cleanup bullets that leave camera viewport + 300px padding
      const bClnWv = scene.cameras.main.worldView;
      if (
        this.y > bClnWv.y + bClnWv.height + 300 ||
        this.y < bClnWv.y - 300 ||
        this.x < bClnWv.x - 300 ||
        this.x > bClnWv.x + bClnWv.width + 300
      ) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
        return;
      }
      // Ludo frame animation
      if (this._ludoBullet) {
        this._bulletAnimTimer = (this._bulletAnimTimer || 0) + (delta || 16);
        if (this._bulletAnimTimer >= 70) {
          this._bulletAnimTimer -= 70;
          this._bulletFrame = (this._bulletFrame + 1) % 36;
          this.setFrame(this._bulletFrame);
        }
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

        // Lateral weave — boss drifts side to side within camera viewport
        if (!this._weaveTween) {
          const acWv = this.scene.cameras.main.worldView;
          this._weaveTween = this.scene.tweens.add({
            targets: this.sprite,
            x: { from: acWv.x + 250, to: acWv.x + acWv.width - 250 },
            duration: 3500,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut',
          });
        }
      }
    });
  }
}

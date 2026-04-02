// FiggyKunBoss coordinates are camera.worldView-relative (Phase 22).
// GAME import removed — all positioning uses camera.worldView read fresh each frame.
import { applyEnemyBulletGlow } from '../utils/CombatUtils.js';

const BOSS_BULLET_SPEED = 450;
const ENEMY_BULLET_SCALE = 0.15;

// ────────────────────────────────────────────────────────────────────────────
// FiGGY-KUN — Boss 1 (Wave 4)
//
// Dark Souls-inspired 3-phase fight with clear telegraphs, punish windows,
// and escalating combination attacks.
//
// Phase 1 "I Read The Manual" (1400–900 HP):
//   3 attacks (Spread Shot, Strafe Run, Aimed Burst) with 1.8s recovery.
//   70% damage reduction while attacking — must deal damage in recovery windows.
//   Counter-attack retaliation on burst damage.
//
// Phase 2 "Competitive Mode" (900–400 HP):
//   Combo attacks, shorter recovery. Adds Missile Volley (homing, destructible)
//   and Panic Spray (radial burst). 8s rhythm cycle.
//
// Phase 3 "Anxiety Mode" (400–0 HP):
//   2 shield drones must be destroyed first (boss immune while alive).
//   Continuous attacks, erratic teleport movement. Drone kills = stagger windows.
// ────────────────────────────────────────────────────────────────────────────

export class FiggyKunBoss {
  constructor(scene) {
    this.scene = scene;
    this.type = 'boss_01';
    this._isDead = false;
    this._entering = true;
    this.cutsceneActive = false;

    // Animation
    this.animTimer = 0;
    this.animFrame = 0;
    this._animSet = 'flight';
    this._prefix = 'boss01';
    this._frameCount = { flight: 8, atk1: 8, atk2: 8, atk3: 8, atk4: 8, idle1: 8, idle2: 8, death: 8 };

    // HP / phases
    this.maxHP = 1400;
    this.hp = 1400;
    this._phase = 1;
    this._totalPhases = 3;

    // Damage resistance: 0 = full damage, 0.7 = 70% reduction
    this._damageReduction = 0;
    // Counter-attack: burst damage tracking
    this._burstDamageAccum = 0;
    this._burstDamageTimer = 0;
    this._counterCooldown = 0;

    // Phase 1 attack state
    this._attackState = 'idle'; // 'idle' | 'telegraph' | 'attacking' | 'recovery'
    this._attackTimer = 0;
    this._recoveryDuration = 1800;
    this._nextAttack = 'spread'; // 'spread' | 'strafe' | 'aimed_burst'
    this._p1AttackCycle = ['spread', 'strafe', 'aimed_burst'];
    this._p1AttackIndex = 0;
    this._staggerBonus = 0; // extra recovery ms from stagger
    this._recoveryDamageAccum = 0;

    // Phase 2 rhythm cycle
    this._rhythmTimer = 0;
    this._p2Step = 0; // tracks which attack in the combo fired
    this._p2MissileNext = true; // alternates missile vs panic spray

    // Phase 3 drone state
    this._drones = [];
    this._droneGroup = null;
    this._dronesActive = false;
    this._bossImmune = false;
    this._p3AttackTimer = 0;
    this._p3SpreadTimer = 0;
    this._p3PanicTimer = 0;
    this._p3TeleportTimer = 0;
    this._staggerTimer = 0; // >0 means boss is staggered (punish window)

    // Movement
    this._weaveInterval = null;
    this._swoopState = 'idle';
    // _homeY is a getter — always viewport-relative so boss stays on screen
    // regardless of where in the world the player triggered the fight.

    // Telegraph graphics
    this._telegraphGfx = null;
    this._looseGfx = [];
    this._looseTimers = []; // stores setInterval IDs from _repeatEvent for cleanup
    this._activeTweens = []; // update-loop-driven tween queue (replaces setInterval tweens)

    // ── Create sprite above camera viewport in world space ─────────────────
    const wv = scene.cameras.main.worldView;
    this.sprite = scene.physics.add.image(wv.x + wv.width / 2, wv.y - 220, 'boss01_flight_0');
    this.sprite.setScale(0.45).setDepth(12);
    this.sprite.setActive(true).setVisible(true);
    this.sprite.body.enable = false;
    this.sprite.body.immovable = true;
    this.sprite.body.setSize(this.sprite.width * 0.85, this.sprite.height * 0.85);
    this.sprite.setData('isBoss', true);
    this.sprite.setData('bossRef', this);

    // NOTE: Do NOT add to scene.enemies — enemy update logic corrupts boss x/y.
    // BossManager wires direct collision overlaps for bullet hits.

    // ── Entry sequence ───────────────────────────────────────────────────────
    // 1) Boss music + HP bar appear immediately
    // 2) Ship flies down from top to combat position
    // 3) Cutscene plays as overlay (player taps through)
    // 4) Fight begins
    scene.audio?.setMusicPhase?.('boss');
    scene.hud?.showBossHP?.(this.hp, this.maxHP, this._totalPhases, 'FiGGY-KUN');

    // Fly in from y=-220 to _homeY over 1.2s
    this._manualTween(this.sprite, { y: this._homeY }, 1200, 'easeOut', () => {
      console.log('[FiggyKun] Entry tween complete, playing cutscene...');
      // Ship has landed — play cutscene as overlay
      this._playCutscene('intro', () => {
        // Cutscene dismissed — start the fight
        this._entering = false;
        this.sprite.body.enable = true;
        console.log(`[FiggyKun] Fight started! body.enable=${this.sprite.body.enable} _entering=${this._entering}`);
        this._startPhase1();
      });
    });
  }

  // ── Viewport-relative home position ────────────────────────────────────
  /** Upper-third of the current camera viewport — always correct even deep in the world. */
  get _homeY() {
    return this.scene.cameras.main.worldView.y + 200;
  }

  // ── Timer/Tween helpers (bypass broken Phaser 4 RC6 timers) ────────────

  _delay(ms, fn) {
    return this.scene.time.delayedCall(ms, () => {
      if (this._isDead) return;
      fn();
    });
  }

  _manualTween(target, props, duration, ease, onComplete) {
    if (!target) { onComplete?.(); return; }
    // Cancel any existing tweens on the same target+properties to prevent conflicts
    for (let i = this._activeTweens.length - 1; i >= 0; i--) {
      const existing = this._activeTweens[i];
      if (existing.target === target) {
        const overlap = Object.keys(props).some(k => k in existing.props);
        if (overlap) {
          this._activeTweens.splice(i, 1);
        }
      }
    }
    const startVals = {};
    for (const key of Object.keys(props)) {
      startVals[key] = target[key];
    }
    const tween = { target, props, startVals, duration, ease, onComplete, elapsed: 0 };
    this._activeTweens.push(tween);
    return tween;
  }

  _cancelTweensOf(target) {
    for (let i = this._activeTweens.length - 1; i >= 0; i--) {
      if (this._activeTweens[i].target === target) {
        this._activeTweens.splice(i, 1);
      }
    }
  }

  _updateTweens(delta) {
    for (let i = this._activeTweens.length - 1; i >= 0; i--) {
      const tw = this._activeTweens[i];
      if (this._isDead && !this._allowDeathTweens) {
        this._activeTweens.splice(i, 1);
        continue;
      }
      tw.elapsed += delta;
      let t = Math.min(tw.elapsed / tw.duration, 1);
      if (tw.ease === 'easeOut') t = t * (2 - t);
      else if (tw.ease === 'easeInOut') t = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
      for (const key of Object.keys(tw.props)) {
        tw.target[key] = tw.startVals[key] + (tw.props[key] - tw.startVals[key]) * t;
      }
      if (tw.elapsed >= tw.duration) {
        for (const key of Object.keys(tw.props)) {
          tw.target[key] = tw.props[key];
        }
        this._activeTweens.splice(i, 1);
        tw.onComplete?.();
      }
    }
  }

  _repeatEvent(delayMs, count, fn) {
    let fired = 0;
    const iv = setInterval(() => {
      if (this._isDead) { clearInterval(iv); return; }
      fn();
      fired++;
      if (fired >= count) clearInterval(iv);
    }, delayMs);
    this._looseTimers.push(iv);
    return iv;
  }

  // ── Cutscene helper ──────────────────────────────────────────────────────

  _playCutscene(type, callback) {
    this.cutsceneActive = true;
    this.scene.cutscenePlaying = true;

    if (this.scene.narrative) {
      this.scene.narrative.onBossIntro(this.type, () => {
        this.cutsceneActive = false;
        this.scene.cutscenePlaying = false;
        callback?.();
      });
    } else {
      this._delay(1000, () => {
        this.cutsceneActive = false;
        this.scene.cutscenePlaying = false;
        callback?.();
      });
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  UPDATE LOOP
  // ══════════════════════════════════════════════════════════════════════════

  update(time, delta) {
    if (this._isDead) return;

    // Always process tweens (entry fly-in, phase transitions, etc.)
    this._updateTweens(delta);
    this._updateWeave(delta);

    if (this._entering) {
      this._enteringTimer = (this._enteringTimer || 0) + delta;
      if (this._enteringTimer > 15000) {
        console.error('[FiggyKun] _entering STUCK for 15s — force-clearing');
        this._entering = false;
        this.cutsceneActive = false;
        this.scene.cutscenePlaying = false;
        if (this.sprite?.body) this.sprite.body.enable = true;
        this._startPhase1();
      }
      return;
    }
    if (this.cutsceneActive) return;

    // Sprite visibility watchdog
    if (this.sprite && !this.sprite.active) {
      console.warn('[FiggyKun] SPRITE DEACTIVATED WHILE ALIVE — reactivating');
      this.sprite.setActive(true).setVisible(true);
    }

    // Body enable watchdog — physics overlap won't fire if body is off
    if (this.sprite?.body && !this.sprite.body.enable) {
      console.warn('[FiggyKun] body.enable was false during fight — re-enabling');
      this.sprite.body.enable = true;
    }

    // Distance-based bullet hit fallback — catches bullets that pass through
    // the physics body due to texture swaps or body sync issues
    this._checkBulletProximity();

    this._updateAnimation(delta);

    if (this._phase === 1) this._updatePhase1(time, delta);
    else if (this._phase === 2) this._updatePhase2(time, delta);
    else if (this._phase === 3) this._updatePhase3(time, delta);
  }

  _checkBulletProximity() {
    if (!this.sprite?.active) return;
    // Don't consume bullets when immune — let them pass through to hit drones
    if (this._bossImmune) return;
    const bx = this.sprite.x;
    const by = this.sprite.y;
    const hitRadius = this.sprite.displayWidth * 0.4;
    const pools = [this.scene.playerBullets, this.scene.weaponManager?.weaponBullets];
    for (const pool of pools) {
      if (!pool) continue;
      const children = pool.getChildren();
      for (let i = children.length - 1; i >= 0; i--) {
        const b = children[i];
        if (!b.active) continue;
        // Skip bullets that already hit this boss (prevent multi-frame damage)
        if (b.getData('_hitBoss')) continue;
        const dx = b.x - bx;
        const dy = b.y - by;
        if (dx * dx + dy * dy < hitRadius * hitRadius) {
          b.setData('_hitBoss', true);
          const dmg = b.getData('damage') || this.scene.playerDamage || 10;
          this.takeDamage(dmg);
          if (this.scene.floatingText) {
            this.scene.floatingText.spawnHit(bx, by - 20, dmg);
          }
          const pierce = b.getData('pierce') || 0;
          const pierceCount = b.getData('pierceCount') || 0;
          if (pierceCount < pierce) {
            b.setData('pierceCount', pierceCount + 1);
            // _hitBoss stays true — piercing bullets pass through but only damage boss once
          } else {
            b.setActive(false).setVisible(false);
            if (b.body) b.body.enable = false;
          }
        }
      }
    }
  }

  // ── Animation (manual texture swap, CraftPix PNGs) ─────────────────────

  _updateAnimation(delta) {
    this.animTimer += delta;
    if (this.animTimer < 100) return;
    this.animTimer -= 100;
    const maxFrames = this._frameCount[this._animSet] || 8;
    this.animFrame = (this.animFrame + 1) % maxFrames;
    const key = `${this._prefix}_${this._animSet}_${this.animFrame}`;
    if (this.scene.textures.exists(key)) {
      this.sprite.setTexture(key);
    }
  }

  _playAnim(set) {
    if (this._animSet === set) return;
    this._animSet = set;
    this.animFrame = 0;
    this.animTimer = 0;
    const key = `${this._prefix}_${set}_0`;
    if (this.scene.textures.exists(key)) {
      this.sprite.setTexture(key);
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  PHASE 1: "I Read The Manual" (1400→900 HP)
  //  5 attack types, random selection, occasional chains, short recovery.
  // ══════════════════════════════════════════════════════════════════════════

  _startPhase1() {
    this._phase = 1;
    this._attackState = 'idle';
    this._attackTimer = 500;
    this._damageReduction = 0;
    this._p1AttacksBeforeRecovery = 0; // chains 2 attacks sometimes
    this._p1LastAttack = '';

    // Gentle lateral weave — tight range so boss doesn't ping-pong
    this._startWeave(4000);
  }

  _pickP1Attack() {
    // 5 attack types, weighted random, avoid immediate repeats
    const attacks = ['spread', 'strafe', 'aimed_burst', 'dive_bomb', 'spiral'];
    const weights = [3, 2, 3, 2, 2]; // spread and aimed_burst more common
    let filtered = attacks.filter(a => a !== this._p1LastAttack);
    let filteredW = weights.filter((_, i) => attacks[i] !== this._p1LastAttack);
    const totalW = filteredW.reduce((a, b) => a + b, 0);
    let r = Math.random() * totalW;
    for (let i = 0; i < filtered.length; i++) {
      r -= filteredW[i];
      if (r <= 0) return filtered[i];
    }
    return filtered[filtered.length - 1];
  }

  _updatePhase1(time, delta) {
    this._attackTimer += delta;

    // Tick counter-attack cooldown
    if (this._counterCooldown > 0) this._counterCooldown -= delta;
    if (this._burstDamageTimer > 0) {
      this._burstDamageTimer -= delta;
      if (this._burstDamageTimer <= 0) this._burstDamageAccum = 0;
    }

    if (this._attackState === 'idle') {
      this._damageReduction = 0;
      // 400ms gap between attacks
      if (this._attackTimer >= 400) {
        this._attackState = 'telegraph';
        this._attackTimer = 0;
        this._damageReduction = 0.7;

        const attack = this._pickP1Attack();
        this._p1LastAttack = attack;
        this._telegraphType = attack;

        if (attack === 'spread') this._telegraphSpreadShot();
        else if (attack === 'strafe') this._telegraphStrafe();
        else if (attack === 'aimed_burst') this._telegraphAimedBurst();
        else if (attack === 'dive_bomb') this._telegraphDiveBomb();
        else if (attack === 'spiral') this._telegraphSpiral();
      }
    } else if (this._attackState === 'telegraph') {
      if (this._telegraphType === 'spread') this._drawSpreadTelegraph();
      else if (this._telegraphType === 'strafe') this._drawStrafeTelegraph();
      else if (this._telegraphType === 'aimed_burst') this._drawAimedBurstTelegraph();
      else if (this._telegraphType === 'dive_bomb') this._drawDiveBombTelegraph();
    } else if (this._attackState === 'recovery') {
      this._damageReduction = 0;
      this._recoveryDamageAccum = this._recoveryDamageAccum || 0;
      const recoveryLen = this._recoveryDuration + this._staggerBonus;
      if (this._attackTimer >= recoveryLen) {
        this._attackState = 'idle';
        this._attackTimer = 0;
        this._staggerBonus = 0;
        this._recoveryDamageAccum = 0;
        this._playAnim('flight');
      }
    }
  }

  // ── Phase 1 Attacks ────────────────────────────────────────────────────

  _maybeChainOrRecover(baseRecovery) {
    this._p1AttacksBeforeRecovery++;
    // 40% chance to chain a second attack instead of recovering
    if (this._p1AttacksBeforeRecovery < 2 && Math.random() < 0.4) {
      // Short gap then attack again — no recovery window!
      this._attackState = 'idle';
      this._attackTimer = 200; // almost immediate next attack
      this._damageReduction = 0.3; // brief vulnerability gap
    } else {
      this._p1AttacksBeforeRecovery = 0;
      this._enterRecovery(baseRecovery);
    }
  }

  _telegraphSpreadShot() {
    this._playAnim('idle1');
    this._drawSpreadTelegraph();

    this._delay(900, () => {
      if (this._isDead || this.cutsceneActive) return;
      this._clearTelegraph();
      // 9 bullets, wide 120° arc
      this._fireSpreadShot(9, 120);
      // Follow-up: homing missile pair + second spread
      this._delay(300, () => {
        if (this._isDead || this.cutsceneActive) return;
        this._spawnHomingMissile(this.sprite.x - 40, this.sprite.y + 60);
        this._spawnHomingMissile(this.sprite.x + 40, this.sprite.y + 60);
      });
      this._delay(500, () => {
        if (this._isDead || this.cutsceneActive) return;
        this._fireSpreadShot(8, 110);
        this._maybeChainOrRecover(1300);
      });
    });
  }

  _telegraphStrafe() {
    this._drawStrafeTelegraph();

    this._delay(700, () => {
      if (this._isDead || this.cutsceneActive) return;
      this._clearTelegraph();
      this._executeStrafeRun();
    });
  }

  _telegraphAimedBurst() {
    this._playAnim('atk3');
    this._drawAimedBurstTelegraph();

    this._delay(800, () => {
      if (this._isDead || this.cutsceneActive) return;
      this._clearTelegraph();
      this._executeAimedBurst();
    });
  }

  _telegraphDiveBomb() {
    this._playAnim('atk2');
    this._drawDiveBombTelegraph();

    this._delay(800, () => {
      if (this._isDead || this.cutsceneActive) return;
      this._clearTelegraph();
      this._executeDiveBomb();
    });
  }

  _telegraphSpiral() {
    this._playAnim('atk4');
    // No telegraph needed — spiral is a visual spectacle
    this._delay(600, () => {
      if (this._isDead || this.cutsceneActive) return;
      this._executeSpiralBurst();
    });
  }

  _executeStrafeRun() {
    this._attackState = 'attacking';
    this._damageReduction = 0.7;
    this._playAnim('atk1');
    this.scene.audio?.playBossStrafe?.();

    this._stopWeave();

    const swv = this.scene.cameras.main.worldView;
    const margin = 80;
    const sCenterX = swv.x + swv.width / 2;
    const targetX = this.sprite.x < sCenterX
      ? swv.x + swv.width - margin
      : swv.x + margin;
    const dist = Math.abs(targetX - this.sprite.x);
    const speed = 700; // faster strafe
    const duration = (dist / speed) * 1000;

    // Fire aimed bullets every 180ms + scatter bullets downward
    const fireCount = Math.floor(duration / 180);
    let fireIdx = 0;
    this._repeatEvent(180, fireCount, () => {
      if (this._isDead || !this.sprite?.active) return;
      fireIdx++;
      this._spawnAimedBullet(this.sprite.x, this.sprite.y + 60);
      // Every 3rd shot, also drop a straight-down bullet
      if (fireIdx % 3 === 0) {
        this._spawnBullet(this.sprite.x, this.sprite.y + 60, 0, BOSS_BULLET_SPEED * 0.7);
      }
    });

    this._manualTween(this.sprite, { x: targetX }, duration, 'linear', () => {
      this._restartWeave();
      this._maybeChainOrRecover(1500);
    });
  }

  _executeAimedBurst() {
    this._attackState = 'attacking';
    this._damageReduction = 0.7;
    this._playAnim('atk2');
    this.scene.audio?.playBossJawCannon?.();

    // 5 rapid aimed shots with slight angular spread, 200ms apart
    let shotsFired = 0;
    this._repeatEvent(200, 5, () => {
      if (this._isDead || !this.sprite?.active) return;
      shotsFired++;
      const player = this.scene.player;
      if (player?.active) {
        const angle = Math.atan2(player.y - this.sprite.y - 60, player.x - this.sprite.x);
        // Add slight spread: ±8° from aimed direction
        const spreadRad = (Math.random() - 0.5) * 16 * (Math.PI / 180);
        const finalAngle = angle + spreadRad;
        this._spawnBullet(
          this.sprite.x, this.sprite.y + 60,
          Math.cos(finalAngle) * BOSS_BULLET_SPEED,
          Math.sin(finalAngle) * BOSS_BULLET_SPEED,
        );
      }
      this.scene.cameras.main.shake(60, 0.004);
      if (shotsFired >= 5) {
        this._delay(200, () => {
          if (!this._isDead) this._maybeChainOrRecover(1500);
        });
      }
    });
  }

  _executeDiveBomb() {
    this._attackState = 'attacking';
    this._damageReduction = 0.7;
    this._playAnim('atk1');
    this.scene.audio?.playBossStrafe?.();

    this._stopWeave();

    // Dive toward the player's current X position, going to bottom of viewport
    const player = this.scene.player;
    const dbWv = this.scene.cameras.main.worldView;
    const targetX = player?.active ? player.x : dbWv.x + dbWv.width / 2;
    const targetY = dbWv.y + dbWv.height - 100; // near bottom of camera viewport

    // Fire a ring of bullets at the bottom of the dive
    this._manualTween(this.sprite, { x: targetX, y: targetY }, 800, 'easeIn', () => {
      if (this._isDead) return;
      // Dense ring burst at dive point + homing missiles
      const ringCount = 16;
      for (let i = 0; i < ringCount; i++) {
        const angle = (i / ringCount) * Math.PI * 2;
        this._spawnBullet(
          this.sprite.x, this.sprite.y,
          Math.cos(angle) * BOSS_BULLET_SPEED * 0.75,
          Math.sin(angle) * BOSS_BULLET_SPEED * 0.75,
        );
      }
      // 2 homing missiles from impact point
      this._spawnHomingMissile(this.sprite.x - 30, this.sprite.y);
      this._spawnHomingMissile(this.sprite.x + 30, this.sprite.y);
      this.scene.cameras.main.shake(300, 0.015);

      // Return to home position
      this._delay(200, () => {
        if (this._isDead) return;
        this._manualTween(this.sprite, { y: this._homeY }, 600, 'easeOut', () => {
          this._restartWeave();
          this._maybeChainOrRecover(1200);
        });
      });
    });
  }

  _executeSpiralBurst() {
    this._attackState = 'attacking';
    this._damageReduction = 0.7;
    this._playAnim('atk4');
    this.scene.audio?.playBossBombardment?.();

    // Downward-biased spiral: 3 arms, 2 rotations, only fires in lower hemisphere
    const totalShots = 30;
    const rotations = 2;
    let fired = 0;
    this._repeatEvent(70, totalShots, () => {
      if (this._isDead || !this.sprite?.active) return;
      fired++;
      const t = fired / totalShots;
      const baseAngle = t * rotations * Math.PI * 2;
      // 3-arm spiral, all biased downward
      for (let arm = 0; arm < 3; arm++) {
        const angle = baseAngle + arm * (Math.PI * 2 / 3);
        // Bias toward downward: remap angle so bullets go toward player area
        const vy = Math.sin(angle);
        const biasedVy = Math.abs(vy) * 0.5 + 0.5; // always has downward component
        this._spawnBullet(
          this.sprite.x, this.sprite.y,
          Math.cos(angle) * BOSS_BULLET_SPEED * 0.6,
          biasedVy * BOSS_BULLET_SPEED * 0.6,
        );
      }
      this.sprite.angle = (t * rotations * 360) % 360;

      if (fired >= totalShots) {
        this.sprite.angle = 0;
        this.scene.cameras.main.shake(150, 0.008);
        // Fire 2 homing missiles at the end of spiral
        for (let i = 0; i < 2; i++) {
          this._delay(i * 200, () => {
            if (!this._isDead && this.sprite?.active) {
              this._spawnHomingMissile(this.sprite.x + (i === 0 ? -40 : 40), this.sprite.y + 60);
            }
          });
        }
        this._delay(500, () => {
          if (!this._isDead) this._maybeChainOrRecover(1300);
        });
      }
    });
  }

  _drawAimedBurstTelegraph() {
    const gfx = this._ensureTelegraphGfx();
    const player = this.scene.player;
    if (!player?.active || !this.sprite?.active) return;

    gfx.lineStyle(2, 0xff2200, 0.5);
    gfx.lineBetween(this.sprite.x, this.sprite.y + 60, player.x, player.y);
    gfx.lineStyle(2, 0xff4400, 0.6);
    gfx.strokeCircle(player.x, player.y, 50);
    gfx.strokeCircle(player.x, player.y, 20);
  }

  _drawDiveBombTelegraph() {
    const gfx = this._ensureTelegraphGfx();
    const player = this.scene.player;
    if (!player?.active || !this.sprite?.active) return;

    // Vertical danger column — world-space, full viewport height
    const cx = player.x;
    const dtWv = this.scene.cameras.main.worldView;
    gfx.fillStyle(0xff2200, 0.15);
    gfx.fillRect(cx - 80, dtWv.y, 160, dtWv.height);
    gfx.lineStyle(2, 0xff4400, 0.5);
    gfx.lineBetween(cx - 80, dtWv.y, cx - 80, dtWv.y + dtWv.height);
    gfx.lineBetween(cx + 80, dtWv.y, cx + 80, dtWv.y + dtWv.height);
    // Impact circle at player's Y
    gfx.lineStyle(3, 0xff0000, 0.6);
    gfx.strokeCircle(cx, player.y, 60);
  }

  _enterRecovery(duration) {
    this._attackState = 'recovery';
    this._attackTimer = 0;
    this._recoveryDuration = duration;
    this._damageReduction = 0; // fully vulnerable during recovery
    this._staggerBonus = 0;
    this._recoveryDamageAccum = 0;
    this._playAnim('idle1');
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  PHASE 2: "Competitive Mode" (900→400 HP)
  // ══════════════════════════════════════════════════════════════════════════

  _startPhase2() {
    this._phase = 2;
    this._rhythmTimer = 0;
    this._p2Step = 0;
    this._p2MissileNext = true;
    this._damageReduction = 0;

    // Faster weave with wider range
    this._restartWeave(2500);
  }

  _updatePhase2(time, delta) {
    // Tick counter-attack cooldown
    if (this._counterCooldown > 0) this._counterCooldown -= delta;
    if (this._burstDamageTimer > 0) {
      this._burstDamageTimer -= delta;
      if (this._burstDamageTimer <= 0) this._burstDamageAccum = 0;
    }

    // Stagger check (from Phase 3 carryover — not used in P2 normally)
    if (this._staggerTimer > 0) {
      this._staggerTimer -= delta;
      return;
    }

    this._rhythmTimer += delta;
    const t = this._rhythmTimer;

    // 7s rhythm cycle:
    // 0-1s:     Spread Shot (telegraph + fire) — 50% resist
    // 2-3.5s:   Missile Volley OR Panic Spray — 50% resist
    // 3.5-5.5s: Strafe Run — 50% resist
    // 5.5-7s:   Recovery (punish window) — 0% resist

    if (t < 1000 && this._p2Step === 0) {
      this._damageReduction = 0.5;
      this._drawSpreadTelegraph();
    }
    if (t >= 1000 && this._p2Step === 0) {
      this._p2Step = 1;
      this._clearTelegraph();
      this._fireSpreadShot(10, 120);
      // Follow-up volley 350ms later
      this._delay(350, () => {
        if (!this._isDead) this._fireSpreadShot(8, 100);
      });
    }
    if (t >= 2000 && this._p2Step === 1) {
      this._p2Step = 2;
      if (this._p2MissileNext) {
        this._fireMissileVolley();
      } else {
        this._firePanicSpray();
      }
      this._p2MissileNext = !this._p2MissileNext;
    }
    if (t >= 3500 && this._p2Step === 2) {
      this._p2Step = 3;
      this._stopWeave();
      this._executeQuickStrafe();
    }
    if (t >= 5500 && this._p2Step === 3) {
      this._p2Step = 4;
      this._damageReduction = 0; // recovery = fully vulnerable
      this._playAnim('idle1');
    }
    if (t >= 7000) {
      this._rhythmTimer = 0;
      this._p2Step = 0;
      this._playAnim('flight');
      this._restartWeave(2500);
    }
  }

  _executeQuickStrafe() {
    this._playAnim('atk2');
    this.scene.audio?.playBossStrafe?.();

    const qsWv = this.scene.cameras.main.worldView;
    const margin = 80;
    const qsCenterX = qsWv.x + qsWv.width / 2;
    const targetX = this.sprite.x < qsCenterX
      ? qsWv.x + qsWv.width - margin
      : qsWv.x + margin;
    const dist = Math.abs(targetX - this.sprite.x);
    const duration = (dist / 1000) * 1000; // very fast strafe in P2

    // Drop aimed + scatter bullets every 150ms
    const fireCount = Math.floor(duration / 150);
    let fIdx = 0;
    this._repeatEvent(150, fireCount, () => {
      if (!this._isDead && this.sprite?.active) {
        fIdx++;
        this._spawnAimedBullet(this.sprite.x, this.sprite.y + 60);
        // Every other shot, add a downward scatter
        if (fIdx % 2 === 0) {
          const spread = (Math.random() - 0.5) * 200;
          this._spawnBullet(this.sprite.x + spread, this.sprite.y + 60, spread * 0.3, BOSS_BULLET_SPEED * 0.6);
        }
      }
    });

    this._manualTween(this.sprite, { x: targetX }, duration, 'linear', () => {
      this._restartWeave();
    });
  }

  // ── Phase 2 Attacks ────────────────────────────────────────────────────

  _fireMissileVolley() {
    if (!this.sprite?.active) return;
    this._playAnim('atk3');
    this.scene.audio?.playBossMissileSalvo?.();

    // Show 3 red circles where missiles will track
    this._drawMissileTelegraph();

    this._delay(800, () => {
      if (this._isDead) return;
      this._clearTelegraph();
      // 3 slow homing missiles (destructible)
      for (let i = 0; i < 3; i++) {
        const offsetX = (i - 1) * 60;
        this._spawnHomingMissile(
          this.sprite.x + offsetX,
          this.sprite.y + 60,
        );
      }
      this._delay(400, () => {
        if (!this._isDead) this._playAnim('flight');
      });
    });
  }

  _firePanicSpray() {
    if (!this.sprite?.active) return;
    this._playAnim('atk4');
    this.scene.audio?.playBossBombardment?.();

    // Quick spin telegraph
    this._manualTween(this.sprite, { angle: 360 }, 400, 'linear', () => {
      if (this._isDead) return;
      this.sprite.angle = 0;
      // 20 bullets biased downward toward player area
      const count = 20;
      for (let i = 0; i < count; i++) {
        // Spread across lower 240° (not firing uselessly upward)
        const frac = i / (count - 1);
        const angle = (30 + frac * 300) * (Math.PI / 180); // 30° to 330° (mostly downward)
        const speed = BOSS_BULLET_SPEED * 0.8;
        this._spawnBullet(
          this.sprite.x, this.sprite.y,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
        );
      }
      // Plus 3 homing missiles
      for (let i = 0; i < 3; i++) {
        this._delay(i * 150, () => {
          if (!this._isDead && this.sprite?.active) {
            this._spawnHomingMissile(this.sprite.x + (i - 1) * 50, this.sprite.y + 60);
          }
        });
      }
      this.scene.cameras.main.shake(200, 0.012);
      this._delay(400, () => {
        if (!this._isDead) this._playAnim('flight');
      });
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  PHASE 3: "Anxiety Mode" (200→0 HP, drones must die first)
  // ══════════════════════════════════════════════════════════════════════════

  _startPhase3() {
    this._phase = 3;
    this._bossImmune = true;
    this._p3AttackTimer = 0;
    this._p3SpreadTimer = 0;
    this._p3PanicTimer = 0;
    this._p3TeleportTimer = 0;
    this._staggerTimer = 0;

    // Spawn 2 shield drones
    this._spawnDrones();

    // Erratic movement — no weave, teleport instead
    this._stopWeave();
  }

  _updatePhase3(time, delta) {
    // Update drone orbits
    this._updateDrones(delta);

    // If staggered, boss does nothing (punish window)
    if (this._staggerTimer > 0) {
      this._staggerTimer -= delta;
      if (this._staggerTimer <= 0) {
        this._staggerTimer = 0;
        this._playAnim('flight');
        // After both drones dead, slow down to P2 speed
        if (!this._dronesActive) {
          this._bossImmune = false;
        }
      }
      return;
    }

    // Teleport every 4s
    this._p3TeleportTimer += delta;
    if (this._p3TeleportTimer >= 4000) {
      this._p3TeleportTimer = 0;
      this._teleportToRandom();
    }

    // Rapid spread every 3s
    this._p3SpreadTimer += delta;
    if (this._p3SpreadTimer >= 3000) {
      this._p3SpreadTimer = 0;
      this._fireSpreadShot(7, 120);
    }

    // Panic spray every 6s
    this._p3PanicTimer += delta;
    if (this._p3PanicTimer >= 6000) {
      this._p3PanicTimer = 0;
      this._firePanicSpray();
    }
  }

  _teleportToRandom() {
    if (!this.sprite?.active || this._isDead) return;
    const tpWv = this.scene.cameras.main.worldView;
    const newX = tpWv.x + 150 + Math.random() * (tpWv.width - 300);
    const newY = tpWv.y + 180 + Math.random() * 200;

    // Fade out
    this._manualTween(this.sprite, { alpha: 0 }, 250, 'linear', () => {
      if (this._isDead) return;
      this.sprite.x = newX;
      this.sprite.y = newY;
      // Fade in
      this._manualTween(this.sprite, { alpha: 1 }, 250, 'linear');
    });
  }

  // ── Shield Drones ──────────────────────────────────────────────────────

  _spawnDrones() {
    this._droneGroup = this.scene.physics.add.group();
    this._drones = [];

    for (let i = 0; i < 2; i++) {
      const angle = i * Math.PI; // opposite sides
      const orbitRadius = 200;
      const dx = Math.cos(angle) * orbitRadius;
      const dy = Math.sin(angle) * orbitRadius;

      const drone = this.scene.physics.add.image(
        this.sprite.x + dx,
        this.sprite.y + dy,
        'boss01_shot_0',
      );
      drone.setScale(0.40).setDepth(13).setTint(0x00ffff);
      drone.body.setSize(drone.width * 0.7, drone.height * 0.7);
      drone.body.immovable = true;
      this._droneGroup.add(drone);

      // Graphics-drawn glow ring around each drone for visibility
      const glow = this.scene.add.graphics().setDepth(12);
      glow.lineStyle(3, 0x00ffff, 0.6);
      glow.strokeCircle(0, 0, 45);
      glow.lineStyle(1, 0x00ffff, 0.25);
      glow.strokeCircle(0, 0, 60);

      // HP bar above each drone
      const hpBarBg = this.scene.add.rectangle(0, 0, 60, 8, 0x333333, 0.8).setDepth(14);
      const hpBarFill = this.scene.add.rectangle(0, 0, 60, 8, 0x00ffff, 0.9).setDepth(14).setOrigin(0, 0.5);

      this._drones.push({
        sprite: drone,
        hp: 60,
        maxHP: 60,
        dead: false,
        angle: angle,
        orbitRadius,
        _fireTimer: 0,
        glow,
        hpBarBg,
        hpBarFill,
      });
    }

    // Drone orbit angle accumulator
    this._droneOrbitAngle = 0;

    // Wire bullet → drone collisions (store refs for cleanup)
    this._droneColliders = [];
    this._droneColliders.push(this.scene.physics.add.overlap(
      this.scene.playerBullets,
      this._droneGroup,
      (bullet, droneSprite) => this._onDroneHit(bullet, droneSprite),
    ));
    if (this.scene.weaponManager?.weaponBullets) {
      this._droneColliders.push(this.scene.physics.add.overlap(
        this.scene.weaponManager.weaponBullets,
        this._droneGroup,
        (bullet, droneSprite) => this._onDroneHit(bullet, droneSprite),
      ));
    }

    this._dronesActive = true;

    // Big, clear announcement
    this.scene.showFloatingText?.(this.sprite.x, this.sprite.y - 60, 'DESTROY THE DRONES!', '#00ffff');
    this._delay(1200, () => {
      this.scene.showFloatingText?.(this.sprite.x, this.sprite.y + 10, 'Boss is immune while drones live', '#ffcc00');
    });
  }

  _updateDrones(delta) {
    if (!this._dronesActive) return;

    // Safety timeout: if immune for 30s, force-clear (drones may be unkillable)
    this._immuneTimer = (this._immuneTimer || 0) + delta;
    if (this._immuneTimer > 30000 && this._bossImmune) {
      console.error('[FiggyKun] _bossImmune STUCK for 30s — force-clearing');
      this._bossImmune = false;
      this._dronesActive = false;
      this._drones.forEach(d => {
        if (!d.dead) d.sprite?.destroy();
        d.glow?.destroy();
        d.hpBarBg?.destroy();
        d.hpBarFill?.destroy();
      });
      this.scene.showFloatingText?.(this.sprite.x, this.sprite.y + 60, 'SHIELDS DOWN!', '#ffcc00');
      return;
    }

    this._droneOrbitAngle += delta * 0.002; // orbit speed

    for (const drone of this._drones) {
      if (drone.dead) continue;

      // Orbit around boss
      const x = this.sprite.x + Math.cos(this._droneOrbitAngle + drone.angle) * drone.orbitRadius;
      const y = this.sprite.y + Math.sin(this._droneOrbitAngle + drone.angle) * drone.orbitRadius;
      drone.sprite.x = x;
      drone.sprite.y = y;
      drone.sprite.angle += delta * 0.2; // spin

      // Move glow ring + HP bar with drone
      if (drone.glow) {
        drone.glow.x = x;
        drone.glow.y = y;
      }
      if (drone.hpBarBg) {
        drone.hpBarBg.x = x;
        drone.hpBarBg.y = y - 50;
      }
      if (drone.hpBarFill) {
        const pct = Math.max(0, drone.hp / drone.maxHP);
        drone.hpBarFill.x = x - 30;
        drone.hpBarFill.y = y - 50;
        drone.hpBarFill.setDisplaySize(60 * pct, 8);
      }

      // Distance-based bullet hit check (fallback for broken physics overlap)
      const hitR = 40;
      const droneId = `_hitDrone${drone.angle}`;
      const pools = [this.scene.playerBullets, this.scene.weaponManager?.weaponBullets];
      for (const pool of pools) {
        if (!pool) continue;
        const children = pool.getChildren();
        for (let i = children.length - 1; i >= 0; i--) {
          const b = children[i];
          if (!b.active || b.getData(droneId)) continue;
          const ddx = b.x - x, ddy = b.y - y;
          if (ddx * ddx + ddy * ddy < hitR * hitR) {
            b.setData(droneId, true);
            this._onDroneHit(b, drone.sprite);
          }
        }
      }

      // Each drone fires aimed shot every 2.5s
      drone._fireTimer += delta;
      if (drone._fireTimer >= 2500) {
        drone._fireTimer = 0;
        this._spawnAimedBullet(drone.sprite.x, drone.sprite.y);
      }
    }
  }

  _onDroneHit(bullet, droneSprite) {
    if (!bullet.active) return;
    const drone = this._drones.find(d => d.sprite === droneSprite);
    if (!drone || drone.dead) return;

    const dmg = bullet.getData('damage') || 10;
    drone.hp -= dmg;
    bullet.setActive(false).setVisible(false);
    if (bullet.body) bullet.body.enable = false;

    // Hit flash
    drone.sprite.setTint(0xffffff);
    this._delay(60, () => {
      if (!drone.dead && drone.sprite?.active) drone.sprite.setTint(0x00ffff);
    });

    if (drone.hp <= 0) {
      drone.dead = true;
      this.scene.explosions?.play?.(drone.sprite.x, drone.sprite.y, 'boss01_expl', 8, 0.12, 1);
      drone.sprite.destroy();
      drone.glow?.destroy();
      drone.hpBarBg?.destroy();
      drone.hpBarFill?.destroy();

      const alive = this._drones.filter(d => !d.dead);

      // Stagger boss on each drone kill
      this._staggerTimer = 2000;
      this._playAnim('idle2');
      this.scene.showFloatingText?.(this.sprite.x, this.sprite.y - 60, 'STAGGERED!', '#ffff00');
      this.scene.cameras.main.shake(200, 0.01);

      if (alive.length === 0) {
        this._dronesActive = false;
        this._bossImmune = false;
        this._staggerTimer = 4000; // big stagger when both dead
        this.scene.showFloatingText?.(this.sprite.x, this.sprite.y + 60, 'SHIELDS DOWN!', '#ffcc00');
      }
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  PHASE TRANSITIONS
  // ══════════════════════════════════════════════════════════════════════════

  _checkPhaseTransition() {
    if (this._phase === 1 && this.hp <= 900 && !this.cutsceneActive) {
      this._triggerTransition(2, () => this._startPhase2());
    }
    if (this._phase === 2 && this.hp <= 400 && !this.cutsceneActive) {
      this._triggerTransition(3, () => this._startPhase3());
    }
  }

  _triggerTransition(newPhase, callback) {
    this.cutsceneActive = true;
    this.scene.cutscenePlaying = true;

    // Stop all current activity and clear conflicting tweens
    this._stopWeave();
    this._activeTweens = [];
    this._clearTelegraph();

    // Center boss within camera viewport
    if (this.sprite?.active) {
      const ptWv = this.scene.cameras.main.worldView;
      this.sprite.x = ptWv.x + ptWv.width / 2;
      this.sprite.y = this._homeY;
    }

    // Clear enemy bullets
    this.scene.enemyBullets?.getChildren?.().forEach(b => {
      b.setActive(false).setVisible(false);
      if (b.body) b.body.enable = false;
    });

    // White flash — screen-space overlay using setScrollFactor(0)
    const cam = this.scene.cameras.main;
    const flash = this.scene.add.rectangle(
      cam.width / 2, cam.height / 2, cam.width, cam.height, 0xffffff, 0.7,
    ).setDepth(200).setScrollFactor(0);
    this._manualTween(flash, { alpha: 0 }, 400, 'linear', () => flash.destroy());
    this.scene.cameras.main.shake(400, 0.015);
    this.scene.audio?.playBossPhaseTransition?.();

    // Get dialogue from story config
    const dialogueLines = this._getPhaseDialogue(newPhase);

    const onDismiss = () => {
      this.cutsceneActive = false;
      this.scene.cutscenePlaying = false;

      // Tint boss based on phase
      if (newPhase === 2) this.sprite?.setTint(0xff8888);
      if (newPhase === 3) this.sprite?.setTint(0xff4444);

      this.scene.hud?.showBossHP?.(this.hp, this.maxHP, this._totalPhases);
      callback?.();
    };

    // Show dialogue overlay
    this._delay(600, () => {
      if (this.scene.dialogueOverlay) {
        this.scene.dialogueOverlay.show({
          portrait: 'boss01_flight_0',
          name: 'FiGGY-KUN',
          lines: dialogueLines,
          onDismiss,
        });
      } else {
        // No dialogue overlay — just continue after 2s
        this._delay(2000, onDismiss);
      }
    });
  }

  _getPhaseDialogue(phase) {
    if (phase === 2) {
      return [
        'OKAY. New approach. Competitive mode. Engaging competitive mode.',
        "You want the high score? You're going to have to earn it.",
        'I have been MANAGING THIS COMMUNITY for four years and I have FEELINGS about it.',
      ];
    }
    if (phase === 3) {
      return [
        "That's IT. I'm deploying the emergency defense drones.",
        'Alex gave me these for exactly this situation.',
        'You have to destroy the drones before you can hurt me. Good luck!',
      ];
    }
    return ["..."];
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  DAMAGE
  // ══════════════════════════════════════════════════════════════════════════

  takeDamage(amount) {
    if (this._isDead) { console.log('[FiggyKun] takeDamage rejected: dead'); return; }
    if (this._entering) { console.log('[FiggyKun] takeDamage rejected: entering'); return; }
    if (this.cutsceneActive) { console.log('[FiggyKun] takeDamage rejected: cutscene'); return; }

    // Phase 3 drone immunity — show "BLOCKED" text
    if (this._bossImmune) {
      this.scene.showFloatingText?.(
        this.sprite.x + (Math.random() - 0.5) * 60,
        this.sprite.y - 40,
        'BLOCKED',
        '#00ffff',
      );
      return;
    }

    // Apply damage reduction (70% while attacking, 0% during recovery/idle)
    const effectiveDmg = Math.max(1, Math.round(amount * (1 - this._damageReduction)));
    this.hp = Math.max(0, this.hp - effectiveDmg);

    // Show reduced damage indicator when resisting
    if (this._damageReduction > 0 && this.scene.floatingText) {
      this.scene.floatingText.spawnHit(
        this.sprite.x + (Math.random() - 0.5) * 40,
        this.sprite.y - 30,
        effectiveDmg,
      );
    }

    console.log(`[FiggyKun] HIT: ${effectiveDmg} dmg (raw ${amount}, ${Math.round(this._damageReduction * 100)}% resist) | HP: ${this.hp}/${this.maxHP} | phase=${this._phase}`);

    // Hit flash
    this.sprite?.setTintFill(0xffffff);
    this._delay(80, () => {
      if (this._isDead) return;
      if (this._phase === 2) this.sprite?.setTint(0xff8888);
      else if (this._phase === 3) this.sprite?.setTint(0xff4444);
      else this.sprite?.clearTint();
    });

    // ── Counter-attack: retaliate when taking burst damage ──────────────
    this._burstDamageAccum += effectiveDmg;
    this._burstDamageTimer = 1000; // reset 1s window
    if (this._burstDamageAccum >= 80 && this._counterCooldown <= 0 && !this._isDead) {
      this._burstDamageAccum = 0;
      this._counterCooldown = 2500; // 2.5s cooldown between counter-attacks
      // Quick retaliation shot
      if (this.sprite?.active) {
        this._spawnAimedBullet(this.sprite.x, this.sprite.y + 60);
        this.scene.showFloatingText?.(this.sprite.x, this.sprite.y - 60, 'COUNTER!', '#ff6600');
      }
    }

    // Stagger mechanic (Phase 1): 120+ damage during recovery = bonus stagger
    if (this._phase === 1 && this._attackState === 'recovery') {
      this._recoveryDamageAccum = (this._recoveryDamageAccum || 0) + effectiveDmg;
      if (this._recoveryDamageAccum >= 120 && this._staggerBonus === 0) {
        this._staggerBonus = 800;
        this.sprite?.setTintFill(0xffffff);
        this.scene.showFloatingText?.(this.sprite.x, this.sprite.y - 60, 'STAGGERED!', '#ffff00');
        this._delay(150, () => {
          if (!this._isDead && this._phase === 1) this.sprite?.clearTint();
        });
      }
    }

    // HUD update
    this.scene.hud?.showBossHP?.(this.hp, this.maxHP, this._totalPhases);

    // Phase transitions
    this._checkPhaseTransition();

    // Death
    if (this.hp <= 0) this._die();
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  SHARED ATTACK METHODS
  // ══════════════════════════════════════════════════════════════════════════

  _fireSpreadShot(count, spreadDeg) {
    if (!this.sprite?.active || this._isDead) return;
    this._playAnim('atk1');
    this.scene.audio?.playBossJawCannon?.();

    for (let i = 0; i < count; i++) {
      const frac = i / (count - 1);
      const deg = -spreadDeg / 2 + frac * spreadDeg;
      const rad = (90 + deg) * (Math.PI / 180);
      const vx = Math.cos(rad) * BOSS_BULLET_SPEED;
      const vy = Math.sin(rad) * BOSS_BULLET_SPEED;
      this._spawnBullet(this.sprite.x, this.sprite.y + 80, vx, vy);
    }

    this._delay(500, () => {
      if (!this._isDead && this._animSet !== 'idle1' && this._animSet !== 'idle2') {
        this._playAnim('flight');
      }
    });
  }

  _spawnHomingMissile(x, y) {
    const b = this.scene.enemyBullets.get(x, y);
    if (!b) return;
    b.setActive(true).setVisible(true);

    // Use missile sprites if available
    const missileKey = 'boss01_missile_0';
    if (this.scene.textures.exists(missileKey)) {
      b.setTexture(missileKey).clearTint().setScale(0.12);
    } else {
      b.setScale(ENEMY_BULLET_SCALE * 1.5).setTintFill(0xff6600);
    }
    applyEnemyBulletGlow(b);

    b.body.enable = true;
    b.setData('damage', 20);
    b.setData('isDestructible', true);
    b.setData('missileHP', 20);

    // Launch upward first, then home
    const launchAngle = Math.PI / 2 + (Math.random() - 0.5) * 0.5;
    const speed = BOSS_BULLET_SPEED * 0.6;
    b.setVelocity(
      Math.cos(launchAngle) * speed * 0.3,
      Math.sin(launchAngle) * speed,
    );
    b.body.setSize(b.width * 0.5, b.height * 0.5);

    b.setData('lifetime', 0);
    b.setData('missileAnimTimer', 0);
    b.setData('missileAnimFrame', 0);

    const scene = this.scene;
    const maxTurnRate = 40 * Math.PI / 180;

    b.update = function (time, delta) {
      const dt = delta || 16;
      const life = (this.getData('lifetime') || 0) + dt;
      this.setData('lifetime', life);
      const hmWv = scene.cameras.main.worldView;
      if (life > 5000 || this.y > hmWv.y + hmWv.height + 300 || this.y < hmWv.y - 300 || this.x < hmWv.x - 300 || this.x > hmWv.x + hmWv.width + 300) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
        return;
      }

      // Animate missile sprite
      const animT = (this.getData('missileAnimTimer') || 0) + dt;
      if (animT > 100) {
        this.setData('missileAnimTimer', 0);
        const f = ((this.getData('missileAnimFrame') || 0) + 1) % 10;
        this.setData('missileAnimFrame', f);
        const key = `boss01_missile_${f}`;
        if (scene.textures.exists(key)) this.setTexture(key);
      } else {
        this.setData('missileAnimTimer', animT);
      }

      // Rotate to face movement
      const cvx = this.body.velocity.x;
      const cvy = this.body.velocity.y;
      this.rotation = Math.atan2(cvy, cvx) + Math.PI / 2;

      // Home toward player after 500ms
      if (life < 500 || !scene.player?.active) return;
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
    };
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  TELEGRAPH DRAWING
  // ══════════════════════════════════════════════════════════════════════════

  _ensureTelegraphGfx() {
    if (!this._telegraphGfx) {
      // World-space graphics — draws using world coordinates alongside boss sprite
      this._telegraphGfx = this.scene.add.graphics().setDepth(8);
      this._looseGfx.push(this._telegraphGfx);
    }
    this._telegraphGfx.clear();
    return this._telegraphGfx;
  }

  _clearTelegraph() {
    this._telegraphGfx?.clear();
  }

  _drawSpreadTelegraph() {
    const gfx = this._ensureTelegraphGfx();
    if (!this.sprite?.active) return;

    const cx = this.sprite.x;
    const cy = this.sprite.y + 80;
    const count = this._phase >= 2 ? 7 : 5;
    const spreadDeg = this._phase >= 2 ? 100 : 90;

    gfx.lineStyle(2, 0xff2200, 0.5);
    for (let i = 0; i < count; i++) {
      const frac = i / (count - 1);
      const deg = -spreadDeg / 2 + frac * spreadDeg;
      const rad = (90 + deg) * (Math.PI / 180);
      const len = 400;
      gfx.lineBetween(cx, cy, cx + Math.cos(rad) * len, cy + Math.sin(rad) * len);
    }
  }

  _drawStrafeTelegraph() {
    const gfx = this._ensureTelegraphGfx();
    if (!this.sprite?.active) return;

    // World-space telegraph — covers full viewport width
    const stWv = this.scene.cameras.main.worldView;
    gfx.fillStyle(0xff2200, 0.18);
    gfx.fillRect(stWv.x, this.sprite.y - 80, stWv.width, 160);
    gfx.lineStyle(2, 0xff4400, 0.6);
    gfx.lineBetween(stWv.x, this.sprite.y - 80, stWv.x + stWv.width, this.sprite.y - 80);
    gfx.lineBetween(stWv.x, this.sprite.y + 80, stWv.x + stWv.width, this.sprite.y + 80);
  }

  _drawMissileTelegraph() {
    const gfx = this._ensureTelegraphGfx();
    const player = this.scene.player;
    if (!player?.active) return;

    gfx.lineStyle(2, 0xff4400, 0.5);
    for (let i = -1; i <= 1; i++) {
      const cx = player.x + i * 80;
      const cy = player.y;
      gfx.strokeCircle(cx, cy, 40);
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  MOVEMENT
  // ══════════════════════════════════════════════════════════════════════════

  _startWeave(duration) {
    this._stopWeave();
    this._weaveDuration = duration || 3500;
    // Tight weave range — boss stays near center, not ping-ponging across screen
    // Phase 1: ±150px from center. Phase 2+: ±200px from center.
    const halfRange = this._phase >= 2 ? 200 : 150;
    const wvCenter = this.scene.cameras.main.worldView;
    const wxCenter = wvCenter.x + wvCenter.width / 2;
    this._weaveMinX = wxCenter - halfRange;
    this._weaveMaxX = wxCenter + halfRange;
    const curX = this.sprite?.x ?? wxCenter;
    const goRight = curX < (this._weaveMinX + this._weaveMaxX) / 2;

    // First half: tween from current position to one end, then start sine weave
    const firstTarget = goRight ? this._weaveMaxX : this._weaveMinX;
    const firstDist = Math.abs(firstTarget - curX);
    const fullRange = this._weaveMaxX - this._weaveMinX;
    const firstDuration = (firstDist / fullRange) * (this._weaveDuration / 2);

    this._weaveActive = false;
    this._manualTween(this.sprite, { x: firstTarget }, Math.max(firstDuration, 100), 'easeInOut', () => {
      if (this._isDead) return;
      this._weaveActive = true;
      this._weaveElapsed = 0;
      this._weaveGoRight = goRight;
    });
  }

  _updateWeave(delta) {
    if (!this._weaveActive || !this.sprite?.active) return;
    this._weaveElapsed += delta;
    const halfDur = this._weaveDuration / 2;
    const phase = (this._weaveElapsed / halfDur) * Math.PI;
    const centerX = (this._weaveMinX + this._weaveMaxX) / 2;
    const amplitude = (this._weaveMaxX - this._weaveMinX) / 2;
    const offset = this._weaveGoRight ? -1 : 1;
    this.sprite.x = centerX + offset * amplitude * Math.cos(phase);
  }

  _stopWeave() {
    this._weaveActive = false;
    // Cancel any pending weave-start tween targeting sprite.x (but not other sprite tweens like y, alpha, angle)
    for (let i = this._activeTweens.length - 1; i >= 0; i--) {
      const tw = this._activeTweens[i];
      if (tw.target === this.sprite && 'x' in tw.props && !('y' in tw.props)) {
        this._activeTweens.splice(i, 1);
      }
    }
  }

  _restartWeave(duration) {
    this._stopWeave();
    this._startWeave(duration || this._weaveDuration || 3500);
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  BULLET HELPERS
  // ══════════════════════════════════════════════════════════════════════════

  _spawnAimedBullet(x, y) {
    const player = this.scene.player;
    if (!player?.active) return;
    const angle = Math.atan2(player.y - y, player.x - x);
    const speed = BOSS_BULLET_SPEED;
    this._spawnBullet(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed);
  }

  _spawnBullet(x, y, vx, vy) {
    const b = this.scene.enemyBullets.get(x, y);
    if (!b) return;
    b.setActive(true).setVisible(true);

    // Use Ludo animated bullet or CraftPix shot sprites
    const useLudo = this.scene.textures.exists('vfx_boss_laser');
    if (useLudo) {
      b.setTexture('vfx_boss_laser', 0).clearTint().setScale(0.10);
      b.setBlendMode(Phaser.BlendModes.ADD);
      b._ludoBullet = true;
      b._bulletFrame = 0;
    } else {
      const shotFrame = Math.floor(Math.random() * 8);
      const shotKey = `boss01_shot_${shotFrame}`;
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
    b.setRotation(Math.atan2(vy, vx) + Math.PI / 2);
    b.body.setSize(b.width * 0.5, b.height * 0.5);

    const scene = this.scene;
    b.update = function (_, delta) {
      // Cleanup bullets that leave camera viewport + 300px padding
      const bClnWv = scene.cameras.main.worldView;
      if (this.y > bClnWv.y + bClnWv.height + 300 || this.y < bClnWv.y - 300 || this.x < bClnWv.x - 300 || this.x > bClnWv.x + bClnWv.width + 300) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
        return;
      }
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

  // ══════════════════════════════════════════════════════════════════════════
  //  DEATH
  // ══════════════════════════════════════════════════════════════════════════

  _die() {
    if (this._isDead) return;
    console.log(`[FiggyKun] _die() | HP: ${this.hp}`);
    this._isDead = true;
    this.cutsceneActive = false;
    this.scene.cutscenePlaying = false;

    // Phase 29: dissolve arena immediately on death — collapses during death animation
    this.scene.bossArena?.dissolve();

    // Disable body immediately to stop all physics overlaps from firing
    if (this.sprite?.body) this.sprite.body.enable = false;

    // Kill all tracked timers/intervals and active tweens
    this._stopWeave();
    this._activeTweens = [];
    this._looseTimers.forEach(id => {
      clearTimeout(id);
      clearInterval(id);
    });
    this._looseTimers = [];
    this._looseGfx.forEach(g => g?.destroy());

    // Remove drone colliders before destroying the group (prevents PhysicsGroup2 crash)
    this._droneColliders?.forEach(c => c?.destroy());
    this._droneColliders = [];
    this._dronesActive = false;
    this._bossImmune = false;
    // Kill any surviving drones + their visual attachments
    this._drones?.forEach(d => {
      if (!d.dead) d.sprite?.destroy();
      d.glow?.destroy();
      d.hpBarBg?.destroy();
      d.hpBarFill?.destroy();
    });
    this._droneGroup?.destroy();
    this._droneGroup = null;

    // Voice + music
    this.scene.voice?.fireChatter?.('boss_death');

    // Death animation
    this._playAnim('death');

    // Score
    const pts = this.scene.scoreManager?.addBossKill?.(this.scene.waveManager?.currentWave);
    if (pts) {
      this.scene.score = this.scene.scoreManager.score;
      this.scene.showFloatingText?.(this.sprite.x, this.sprite.y - 80, `+${pts}`, '#ffcc00');
    }

    // Phase 24: bloom flash + shockwave ring on FiggyKun boss death
    this.scene.cameraFX?.triggerBloom();
    this.scene.cameraFX?.triggerShockwave(this.sprite.x, this.sprite.y);

    // Explosion chain
    this.scene.explosions?.play?.(this.sprite.x, this.sprite.y, 'boss01_expl', 8, 0.25, 1);
    this.scene.cameras.main.shake(500, 0.02);
    this.scene.audio?.playBossDeathExplosion?.();
    this.scene.hud?.hideBossHP?.();

    // Allow death tweens/timers to run despite _isDead
    this._allowDeathTweens = true;

    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        if (!this.sprite?.active) return;
        const ox = (Math.random() - 0.5) * 100;
        const oy = (Math.random() - 0.5) * 100;
        this.scene.explosions?.play?.(this.sprite.x + ox, this.sprite.y + oy, 'boss01_expl', 8, 0.15, 1);
      }, i * 250);
    }

    // Destroy sprite → defeat dialogue → resume waves
    setTimeout(() => {
      if (this.sprite?.active) {
        this.sprite.destroy();
      }

      const resumeAfterDefeat = () => {
        const bm = this.scene.boss;
        if (bm) {
          bm._activeAreaBoss = null;
          bm.active = false;
          this.scene.areaBoss = null;
        }
        // Restore camera zoom and log boss defeat via BossManager
        this.scene.bossManager?._zoomRestore?.();
        this.scene.bossManager?._logBossDefeat?.('boss_01');
        this.scene.bossManager?._cleanupWarning?.();
        this.scene.waveManager?.onBossDefeated?.();
      };

      if (this.scene.narrative) {
        this.scene.narrative.onBossDefeat(this.type, resumeAfterDefeat);
      } else {
        resumeAfterDefeat();
      }
    }, 1500);
  }
}

import { GAME } from '../config/constants.js';
import { DebugLogger } from './DebugLogger.js';
import { PauseReason } from './PauseManager.js';
import {
  SHIP_LEVELS,
  EVOLUTION_TRIGGERS,
  EVOLUTION_MESSAGES,
} from '../config/shipEvolution.js';

/**
 * ShipEvolutionManager — Nanobot-based ship evolution system.
 *
 * Flow:
 *   1. WaveManager._enterClear() calls checkEvolution(waveNum)
 *   2. Animated nanobot swarm spawns on screen — "A wild swarm of nanobots appeared!"
 *   3. Player flies into nanobots → game pauses, evolution overlay opens
 *   4. Nanobot particles swarm over ship during transformation animation
 *   5. After transformation, weapon selection cards appear on the SAME overlay
 *   6. Player picks weapon → overlay dismisses, game resumes
 */

const NANOBOT_COLLECT_DIST = 80;
const NANOBOT_DEPTH = 15;
const NANOBOT_ZONE_RADIUS = 500; // containment zone radius — player can't leave until collected
export const SHIP_EVOLUTION_UI_DELAYS = Object.freeze({
  OVERLAY_REVEAL: 400,
  COLLECT_EMITTER_CLEANUP: 800,
  WEAPON_CONTINUATION: 500,
  PLAYER_EMITTER_CLEANUP: 1000,
});

export class ShipEvolutionManager {
  constructor(scene) {
    this.scene = scene;
    this._destroyed = false;
    this._lifecycleGeneration = 1;
    this._uiContinuations = new Set();
    this._uiRafs = new Set();
    this.currentLevel = 1;
    this._evolving = false;
    this._onEvolutionComplete = null;

    // Nanobot swarm sprite (in-game, before collection)
    this._nanobotSprite = null;
    this._nanobotText = null;
    this._nanobotGlow = null;
    this._pendingTargetLevel = 0;

    // Containment zone — keeps player near nanobots until collected
    this._zoneActive = false;
    this._zoneCenter = { x: 0, y: 0 };
    this._zoneRing = null; // Graphics ring visual

    // DOM overlay container (created lazily)
    this._overlay = null;
  }

  /** Current ship config from SHIP_LEVELS */
  getConfig() {
    return SHIP_LEVELS[this.currentLevel - 1];
  }

  /** Max weapon slots allowed at current ship level */
  getWeaponSlots() {
    return this.getConfig().weaponSlots;
  }

  /** Max weapon upgrade level allowed at current ship level */
  getWeaponMaxLevel() {
    return this.getConfig().weaponMaxLevel;
  }

  /**
   * Called by WaveManager._doEvolutionOrAdvance() after a wave completes.
   * Returns true if evolution is triggered.
   * @param {number} waveNum - The wave that just completed.
   * @param {Function|null} onComplete - Called after evolution + weapon selection finish.
   */
  checkEvolution(waveNum, onComplete = null) {
    const targetLevel = EVOLUTION_TRIGGERS[waveNum];
    if (!targetLevel || targetLevel <= this.currentLevel) return false;
    if (this._evolving) return false;

    this._evolving = true;
    this._onEvolutionComplete = onComplete;
    this._pendingTargetLevel = targetLevel;
    this._spawnNanobots();
    return true;
  }

  /**
   * Called every frame from GameScene.update().
   * Checks if player has flown into the nanobot swarm.
   * Enforces containment zone — player can't fly away from nanobots.
   */
  update() {
    if (!this._nanobotSprite || !this._nanobotSprite.active) return;
    const player = this.scene.player;
    if (!player || !player.active) return;

    // Collection check
    const dist = Phaser.Math.Distance.Between(
      player.x, player.y,
      this._nanobotSprite.x, this._nanobotSprite.y,
    );
    if (dist < NANOBOT_COLLECT_DIST) {
      this._collectNanobots();
      return;
    }

    // Containment zone — push player back if they try to leave
    if (this._zoneActive) {
      const zDist = Phaser.Math.Distance.Between(
        player.x, player.y,
        this._zoneCenter.x, this._zoneCenter.y,
      );
      if (zDist > NANOBOT_ZONE_RADIUS) {
        // Push player back inside
        const angle = Math.atan2(
          player.y - this._zoneCenter.y,
          player.x - this._zoneCenter.x,
        );
        player.x = this._zoneCenter.x + Math.cos(angle) * (NANOBOT_ZONE_RADIUS - 10);
        player.y = this._zoneCenter.y + Math.sin(angle) * (NANOBOT_ZONE_RADIUS - 10);
        if (player.body) {
          player.body.reset(player.x, player.y);
        }
      }

      // Update zone ring position (stays at center)
      if (this._zoneRing) {
        this._zoneRing.clear();
        this._zoneRing.lineStyle(3, 0x00ccff, 0.25);
        this._zoneRing.strokeCircle(this._zoneCenter.x, this._zoneCenter.y, NANOBOT_ZONE_RADIUS);
      }
    }
  }

  // ── Nanobot Swarm (in-game collectible) ──────────────────────────────────

  _spawnNanobots() {
    const scene = this.scene;

    // Wait until all enemies are dead before spawning nanobots
    const aliveCount = scene.enemies?.getChildren().filter(e => e.active).length || 0;
    if (aliveCount > 0) {
      // Poll every 200ms until enemies are cleared
      scene.time.delayedCall(200, () => this._spawnNanobots());
      return;
    }

    // Create nanobot animation if needed — guard against texture load failure
    const nanobotTexLoaded = scene.textures.exists('nanobot_swarm') &&
      scene.textures.get('nanobot_swarm').key !== '__MISSING' &&
      scene.textures.get('nanobot_swarm').frameTotal > 2; // >2 means real spritesheet, not placeholder

    if (nanobotTexLoaded && !scene.anims.exists('nanobot_pulse')) {
      const tex = scene.textures.get('nanobot_swarm');
      const frameCount = tex.frameTotal - 1; // minus __BASE
      scene.anims.create({
        key: 'nanobot_pulse',
        frames: scene.anims.generateFrameNumbers('nanobot_swarm', {
          start: 0, end: Math.max(frameCount - 1, 0),
        }),
        frameRate: 14,
        repeat: -1,
      });
    }

    // ── Cinematic nanobot entrance ──────────────────────────────────────────
    // 1. Slow the game to near-pause so the moment feels dramatic
    // 2. Nanobot flies in from above and stops 250px above the player
    // 3. Text appears, then game resumes — player flies up to collect

    const player = scene.player;
    const playerX = player?.x || scene.cameras.main.worldView.centerX;
    const playerY = player?.y || scene.cameras.main.worldView.centerY;

    // Nanobot hovers 250px above where the player currently is
    const hoverX = playerX;
    const hoverY = playerY - 250;

    // Start 600px above the hover point (off-screen)
    const startX = hoverX;
    const startY = hoverY - 600;

    // Step 1: Slow the game down — dramatic pause
    scene.time.timeScale = 0.1;
    if (scene.physics?.world) scene.physics.world.timeScale = 10; // inverse for arcade

    // Clear any remaining enemies/bullets in the area
    scene.enemies?.getChildren().forEach(e => {
      if (e.active) { e.setActive(false).setVisible(false); }
    });
    scene.enemyBullets?.getChildren().forEach(b => {
      if (b.active) { b.setActive(false).setVisible(false); }
    });

    // Stop player movement
    if (player?.body) {
      player.body.setVelocity(0, 0);
    }

    // Step 2: Create nanobot sprite (world-space) — fallback to graphics circle if texture missing
    let spr;
    if (nanobotTexLoaded) {
      spr = scene.add.sprite(startX, startY, 'nanobot_swarm', 0)
        .setDisplaySize(120, 120)
        .setDepth(NANOBOT_DEPTH)
        .setScrollFactor(1)
        .play('nanobot_pulse');
    } else {
      // Fallback: cyan pulsing circle so the swarm sequence still plays
      const fallbackGfx = scene.add.graphics().setDepth(NANOBOT_DEPTH).setScrollFactor(1);
      fallbackGfx.fillStyle(0x00ccff, 0.9);
      fallbackGfx.fillCircle(0, 0, 40);
      fallbackGfx.setPosition(startX, startY);
      // Wrap in a container so tween targets work the same way as a sprite
      spr = scene.add.container(startX, startY, [fallbackGfx]);
      spr.setDepth(NANOBOT_DEPTH).setScrollFactor(1);
      // Pulse via tween since no animation
      scene.tweens.add({
        targets: fallbackGfx,
        alpha: 0.4,
        duration: 400, yoyo: true, repeat: -1,
      });
    }
    this._nanobotSprite = spr;

    // Glow behind nanobot at hover position
    const glow = scene.add.graphics().setDepth(NANOBOT_DEPTH - 1).setAlpha(0).setScrollFactor(1);
    glow.fillStyle(0x00ccff, 0.15);
    glow.fillCircle(0, 0, 80);
    glow.setPosition(hoverX, hoverY);
    this._nanobotGlow = glow;

    // Step 3: Fly nanobot down to hover position (uses real time, ignoring timeScale)
    // We use scene.tweens which respects timeScale, so use a longer duration to compensate
    scene.tweens.add({
      targets: spr,
      x: hoverX,
      y: hoverY,
      duration: 800,  // fast in real-time since timeScale is 0.1
      ease: 'Sine.easeOut',
      useFrames: false,
      onComplete: () => {
        // Gentle hover bob
        scene.tweens.add({
          targets: spr,
          y: hoverY - 15,
          duration: 1500,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });

        // Fade in glow
        scene.tweens.add({
          targets: glow, alpha: 1, duration: 400,
          onComplete: () => {
            scene.tweens.add({
              targets: glow,
              alpha: { from: 0.3, to: 0.8 },
              duration: 800, yoyo: true, repeat: -1,
            });
          },
        });

        // Step 4: Show announcement text, then resume game speed
        const txt = scene.add.text(hoverX, hoverY - 100,
          'A wild swarm of nanobots appeared!', {
            fontFamily: 'Arial Black, Arial',
            fontSize: '32px',
            color: '#00EEFF',
            fontStyle: 'bold',
            stroke: '#000000',
            strokeThickness: 4,
            align: 'center',
            wordWrap: { width: GAME.WIDTH - 80 },
          })
          .setOrigin(0.5)
          .setDepth(NANOBOT_DEPTH + 1)
          .setScrollFactor(1)
          .setAlpha(0);
        this._nanobotText = txt;

        // Fade in text
        scene.tweens.add({
          targets: txt, alpha: 1, duration: 300,
          onComplete: () => {
            // Hold text for 1.5s, then fade out + resume game speed
            scene.tweens.add({
              targets: txt, alpha: 0, delay: 1500, duration: 500,
              onComplete: () => {
                // Step 5: Resume normal game speed — player can now fly to collect
                scene.time.timeScale = 1;
                if (scene.physics?.world) scene.physics.world.timeScale = 1;

                // Activate containment zone — player stays near nanobot
                this._zoneCenter.x = hoverX;
                this._zoneCenter.y = playerY; // center on player's Y so they have room to fly up
                this._zoneActive = true;

                this._zoneRing = scene.add.graphics()
                  .setDepth(NANOBOT_DEPTH - 2)
                  .setScrollFactor(1);
                this._zoneRing.lineStyle(3, 0x00ccff, 0.25);
                this._zoneRing.strokeCircle(hoverX, playerY, NANOBOT_ZONE_RADIUS);
              },
            });
          },
        });
      },
    });
  }

  _collectNanobots() {
    const scene = this.scene;

    // Release containment zone
    this._zoneActive = false;
    if (this._zoneRing) {
      this._zoneRing.destroy();
      this._zoneRing = null;
    }

    // Remove nanobot sprite + effects
    if (this._nanobotSprite) {
      // Burst particle effect at collection point
      const nx = this._nanobotSprite.x;
      const ny = this._nanobotSprite.y;

      scene.tweens.killTweensOf(this._nanobotSprite);
      this._nanobotSprite.destroy();
      this._nanobotSprite = null;

      if (this._nanobotGlow) {
        scene.tweens.killTweensOf(this._nanobotGlow);
        this._nanobotGlow.destroy();
        this._nanobotGlow = null;
      }
      if (this._nanobotText) {
        scene.tweens.killTweensOf(this._nanobotText);
        this._nanobotText.destroy();
        this._nanobotText = null;
      }

      // Collection burst
      this._spawnCollectBurst(nx, ny);
    }

    // Pause gameplay and show evolution overlay
    this._evolutionPauseToken = scene.pauseManager?.acquire(PauseReason.MODAL) ?? null;
    if (!this._evolutionPauseToken) {
      this._evolving = false;
      return;
    }

    // Short delay for the burst effect to be visible
    this._overlayRevealTimer = this._setUiTimeout(() => {
      this._overlayRevealTimer = null;
      if (!this._evolving || !scene || scene.sys?.isDestroyed?.()) return;
      this._showEvolutionOverlay(this._pendingTargetLevel);
    }, SHIP_EVOLUTION_UI_DELAYS.OVERLAY_REVEAL);
  }

  _spawnCollectBurst(x, y) {
    const scene = this.scene;
    // Quick flash
    scene.cameras?.main?.flash(200, 0, 200, 255, false);

    // Particle burst using nanobot frames
    const key = scene.textures.exists('nanobot_swarm') ? 'nanobot_swarm' : 'cp_crystal_1';
    const emitter = scene.add.particles(x, y, key, {
      frame: 0,
      speed: { min: 80, max: 250 },
      scale: { start: 0.04, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [0x00ccff, 0x00eeff, 0x88ddff],
      lifespan: { min: 300, max: 700 },
      quantity: 20,
      emitting: false,
      blendMode: Phaser.BlendModes.ADD,
    });
    emitter.setDepth(NANOBOT_DEPTH + 2);
    emitter.explode(20);
    this._setUiTimeout(() => {
      if (emitter?.scene) emitter.destroy();
    }, SHIP_EVOLUTION_UI_DELAYS.COLLECT_EMITTER_CLEANUP);
  }

  // ── Evolution Overlay (DOM-based) ────────────────────────────────────────

  _showEvolutionOverlay(targetLevel) {
    const scene = this.scene;
    const fromConfig = SHIP_LEVELS[this.currentLevel - 1];
    const toConfig = SHIP_LEVELS[targetLevel - 1];
    const msg = EVOLUTION_MESSAGES[targetLevel];

    // Build DOM overlay
    const overlay = document.createElement('div');
    overlay.id = 'ship-evolution-overlay';
    overlay.innerHTML = `
      <div class="evo-backdrop"></div>
      <div class="evo-panel">
        <div class="evo-header">
          <img src="assets/craftpix-981156-space-shooter-game-kit/Space-shooter-game-gui/PNG/Upgrade/Header.png"
               class="evo-header-bg" alt="">
          <div class="evo-title">${msg.title}</div>
        </div>
        <div class="evo-window">
          <img src="assets/craftpix-981156-space-shooter-game-kit/Space-shooter-game-gui/PNG/Ship_Shop/Window.png"
               class="evo-window-bg" alt="">
          <div class="evo-content">
            <div class="evo-nanobot-msg">${msg.nanobotText}</div>
            <div class="evo-subtitle">${msg.subtitle}</div>
            <div class="evo-ship-frame">
              <div class="evo-ship-container" id="evo-ship-container">
                <canvas id="evo-ship-canvas" width="600" height="600"></canvas>
                <canvas id="evo-nanobot-canvas" width="600" height="600"></canvas>
              </div>
            </div>
            <div class="evo-detail">${msg.detail}</div>
            <div class="evo-ship-name">${toConfig.label}</div>
            <div class="evo-slots">
              ${this._renderSlotDots(fromConfig.weaponSlots, toConfig.weaponSlots)}
            </div>
          </div>
        </div>
        <button class="evo-upgrade-btn" id="evo-upgrade-btn">
          <img src="assets/craftpix-981156-space-shooter-game-kit/Space-shooter-game-gui/PNG/Buttons/BTNs/Upgrade_BTN.png"
               class="evo-btn-icon" alt="">
          <span>TRANSFORM</span>
        </button>
      </div>
    `;

    document.body.appendChild(overlay);
    this._overlay = overlay;

    // Draw current ship on canvas
    this._drawShipOnCanvas(fromConfig.textureKey, fromConfig.scale);

    // Start nanobot overlay animation on the second canvas
    this._startNanobotOverlay();

    // Animate panel entrance
    this._scheduleOverlayEntrance(overlay);

    // Play reveal SFX
    scene.audio?.playShipEvolve?.();

    // Wire upgrade button
    const btn = document.getElementById('evo-upgrade-btn');
    btn.addEventListener('click', () => {
      btn.disabled = true;
      btn.classList.add('evo-btn-pressed');
      this._playTransition(fromConfig, toConfig, targetLevel);
    }, { once: true });  }

  _renderSlotDots(fromSlots, toSlots) {
    let html = '<div class="evo-slot-row">';
    // Only show slots up to toSlots — don't reveal future weapon slots
    for (let i = 1; i <= toSlots; i++) {
      const filled = i <= fromSlots;
      const isNew = i > fromSlots && i <= toSlots;
      const cls = filled ? 'evo-dot filled' : isNew ? 'evo-dot new' : 'evo-dot empty';
      html += `<div class="${cls}"><span>W${i}</span></div>`;
    }
    html += '</div>';
    return html;
  }

  _drawShipOnCanvas(textureKey, _scale) {
    const canvas = document.getElementById('evo-ship-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const tex = this.scene.textures.get(textureKey);
    if (!tex || tex.key === '__MISSING') return;

    const source = tex.getSourceImage();
    const fitScale = Math.min(
      (canvas.width * 0.7) / source.width,
      (canvas.height * 0.7) / source.height
    );
    const displayW = source.width * fitScale;
    const displayH = source.height * fitScale;
    const x = (canvas.width - displayW) / 2;
    const y = (canvas.height - displayH) / 2;
    ctx.drawImage(source, x, y, displayW, displayH);

    // Remove white/near-white background pixels (some CraftPix PNGs have white BG)
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;
    const THRESH = 200;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > THRESH && d[i + 1] > THRESH && d[i + 2] > THRESH) {
        d[i + 3] = 0; // make transparent
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  /** Animate tiny nanobots swarming on the overlay canvas */
  _startNanobotOverlay() {
    const canvas = document.getElementById('evo-nanobot-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    // Create a pool of small nanobot particles
    const bots = [];
    for (let i = 0; i < 30; i++) {
      bots.push({
        x: W / 2 + (Math.random() - 0.5) * W * 0.8,
        y: H / 2 + (Math.random() - 0.5) * H * 0.8,
        vx: (Math.random() - 0.5) * 3,
        vy: (Math.random() - 0.5) * 3,
        size: 3 + Math.random() * 5,
        alpha: 0.4 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
      });
    }

    this._nanobotAnimId = null;
    const animate = () => {
      ctx.clearRect(0, 0, W, H);
      const t = Date.now() * 0.002;

      for (const b of bots) {
        // Orbit towards centre
        const dx = W / 2 - b.x;
        const dy = H / 2 - b.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        b.vx += (dx / dist) * 0.15 + Math.sin(t + b.phase) * 0.3;
        b.vy += (dy / dist) * 0.15 + Math.cos(t + b.phase) * 0.3;
        b.vx *= 0.96;
        b.vy *= 0.96;
        b.x += b.vx;
        b.y += b.vy;

        // Keep in bounds
        if (b.x < 0 || b.x > W) b.vx *= -1;
        if (b.y < 0 || b.y > H) b.vy *= -1;

        ctx.beginPath();
        ctx.arc(b.x, b.y, b.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(0, 200, 255, ${b.alpha * (0.5 + 0.5 * Math.sin(t * 2 + b.phase))})`;
        ctx.fill();

        // Glow
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.size * 2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(0, 150, 255, ${b.alpha * 0.15})`;
        ctx.fill();
      }

      this._nanobotAnimId = requestAnimationFrame(animate);
    };
    this._nanobotAnimId = requestAnimationFrame(animate);
  }

  _stopNanobotOverlay() {
    if (this._nanobotAnimId) {
      cancelAnimationFrame(this._nanobotAnimId);
      this._nanobotAnimId = null;
    }
  }

  _playTransition(fromConfig, toConfig, targetLevel) {
    if (this._destroyed) return;
    const scene = this.scene;
    this.scene.audio?.playShipTransform?.();
    const fromLevel = this.currentLevel;
    this._transitionContext = { fromLevel, toLevel: targetLevel };
    const transitionKey = this._getTransitionKey(fromLevel, targetLevel);
    const canvas = document.getElementById('evo-ship-canvas');
    const btn = document.getElementById('evo-upgrade-btn');
    if (btn) btn.style.visibility = 'hidden';

    const texExists = transitionKey ? scene.textures.exists(transitionKey) : false;
    DebugLogger.instance?.log('GAME', `[Evolution] _playTransition from=${fromLevel} to=${targetLevel} key=${transitionKey} texExists=${texExists} canvas=${!!canvas}`);
    if (!canvas || !transitionKey || !texExists) {
      DebugLogger.instance?.log('WARN', `[Evolution] Transition texture MISSING — skipping animation key=${transitionKey}`);
      this._setUiTimeout(() => {
        if (!this.scene || this.scene.sys?.isDestroyed?.()) return;
        this._completeEvolution(targetLevel, fromLevel);
      }, 900);
      return;
    }

    // Compute actual frame count from the spritesheet grid
    const source = scene.textures.get(transitionKey).getSourceImage();
    const grid = this._getTransitionGrid(transitionKey, source.width, source.height);
    const totalFrames = grid.cols * grid.rows;
    const durationMs = Math.max(1800, totalFrames * 30); // ~30ms per frame, min 1.8s
    const start = performance.now();

    const step = (now) => {
      if (this._destroyed || !this.scene || this.scene.sys?.isDestroyed?.()) return;
      const t = Math.min((now - start) / durationMs, 1);
      const frameIndex = Math.min(totalFrames - 1, Math.floor(t * totalFrames));
      this._drawTransitionFrame(transitionKey, frameIndex);
      if (t < 1) {
        this._transitionAnimId = requestAnimationFrame(step);
      } else {
        this._transitionAnimId = null;
        this._completeEvolution(targetLevel, fromLevel);
      }
    };
    this._transitionAnimId = requestAnimationFrame(step);
  }

  _completeEvolution(targetLevel, fromLevel = Math.max(1, targetLevel - 1)) {
    if (this._destroyed) return;
    const toConfig = SHIP_LEVELS[targetLevel - 1];
    const prevConfig = SHIP_LEVELS[fromLevel - 1] ?? null;
    this.currentLevel = targetLevel;

    // Update player sprite
    const scene = this.scene;
    if (scene.player?.active) {
      scene.player.setTexture(toConfig.textureKey);
      scene.player.setScale(toConfig.scale);
      scene.player.body.setSize(
        scene.player.width * 0.6,
        scene.player.height * 0.7,
      );
      if (scene.exhaust) {
        scene.exhaust.setScale(toConfig.scale * 0.8);
      }
    }

    // Full HP + Shield restore on evolution (nanobots repair the ship)
    scene.hp = scene.playerMaxHP || 100;
    scene.playerShieldCurrent = scene.playerShield || 50;
    // Reset shield recharge state so bars show full immediately
    scene.shieldDamageCooldown = 0;
    scene.shieldRecharging = false;

    // Transform sound already playing from _playTransition — no extra SFX here

    // Draw the new ship on canvas immediately (no flash)
    const canvas = document.getElementById('evo-ship-canvas');
    if (canvas) {
      this._drawShipOnCanvas(toConfig.textureKey, toConfig.scale);
    }

    // Stop nanobot overlay animation
    this._stopNanobotOverlay();
    const nanobotCanvas = document.getElementById('evo-nanobot-canvas');
    if (nanobotCanvas) {
      const nCtx = nanobotCanvas.getContext('2d');
      nCtx.clearRect(0, 0, nanobotCanvas.width, nanobotCanvas.height);
    }

    // Check if new weapon slots opened — if so, move directly into weapon selection
    if (prevConfig && toConfig.weaponSlots > prevConfig.weaponSlots) {
      const btn = document.getElementById('evo-upgrade-btn');
      if (btn) {
        btn.innerHTML = '<span>CHOOSE WEAPON</span>';
        btn.classList.add('evo-btn-complete');
        btn.disabled = true;
      }
      this._setUiTimeout(() => this._dismissOverlayAndShowWeapons(), 450);
    } else {
      // No new weapon slot — just dismiss
      const btn = document.getElementById('evo-upgrade-btn');
      if (btn) {
        btn.innerHTML = '<span>TAP TO CONTINUE</span>';
        btn.classList.add('evo-btn-complete');
        btn.disabled = false;
        btn.addEventListener('click', () => {
          this._dismissOverlay();
        }, { once: true });
      }

      // Auto-dismiss after 3s
      this._autoDismissTimer = this._setUiTimeout(() => this._dismissOverlay(), 3000);
    }
  }

  /** Dismiss overlay and immediately show weapon selection cards */
  _dismissOverlayAndShowWeapons() {
    if (this._destroyed) return;
    this._clearUiTimeout(this._autoDismissTimer);
    this._autoDismissTimer = null;
    // Dismiss the DOM overlay
    if (this._overlay) {
      this._overlay.classList.remove('evo-visible');
      this._overlay.classList.add('evo-dismissing');
      this._setUiTimeout(() => {
        this._overlay?.remove();
        this._overlay = null;
      }, 400);
    }

    this._stopNanobotOverlay();

    // IMPORTANT: Keep _evolving = true until weapon selection completes.
    // This prevents WaveManager from advancing to the next wave too early.
    // We set _evolving = false AFTER onCardSelected fires.

    const scene = this.scene;
    // Resume physics/time briefly so Phaser can process the weapon card UI
    scene.controlsLocked = true;

    // NanoByte particle burst around player
    this._spawnPlayerBurst();

    const fromLevel = this._transitionContext?.fromLevel ?? Math.max(1, this.currentLevel - 1);
    const previousConfig = SHIP_LEVELS[fromLevel - 1];
    const nextConfig = SHIP_LEVELS[this._pendingTargetLevel - 1];
    const grantsNewSlot = (nextConfig?.weaponSlots ?? previousConfig?.weaponSlots ?? 0) >
      (previousConfig?.weaponSlots ?? 0);

    // Trigger weapon selection after DOM overlay has faded only when a new slot opens.
    // Weapon-cap-only evolutions still matter, but they should not also grant a free
    // immediate weapon draft on top of the stronger cap.
    this._setUiTimeout(() => {
      if (!scene || scene.sys?.isDestroyed?.()) return;
      if (!grantsNewSlot) {
        scene.controlsLocked = false;
        this._evolving = false;
        this._releaseEvolutionPause();
        const cb = this._onEvolutionComplete;
        this._onEvolutionComplete = null;
        cb?.();
        return;
      }

      // Hook into onCardSelected to mark evolution complete and advance wave
      const origOnCardSelected = scene.upgradeManager?.onCardSelected?.bind(scene.upgradeManager);
      if (scene.upgradeManager) {
        scene.upgradeManager.onCardSelected = () => {
          // Restore original method
          scene.upgradeManager.onCardSelected = origOnCardSelected;
          // Call original
          origOnCardSelected?.();
          // Mark evolution complete and fire wave-advance callback
          scene.controlsLocked = false;
          this._evolving = false;
          const cb = this._onEvolutionComplete;
          this._onEvolutionComplete = null;
          cb?.();
        };
      }

      scene.upgradeManager?.triggerWeaponOnlySelection?.();
      this._releaseEvolutionPause();

      // Safety: if no weapon cards available, don't soft-lock
      if (!scene.upgradeManager?.cardUI?.active) {
        scene.controlsLocked = false;
        this._evolving = false;
        const cb = this._onEvolutionComplete;
        this._onEvolutionComplete = null;
        cb?.();
      }
    }, SHIP_EVOLUTION_UI_DELAYS.WEAPON_CONTINUATION);
  }

  _dismissOverlay() {
    if (this._destroyed) return;
    this._clearUiTimeout(this._autoDismissTimer);
    this._autoDismissTimer = null;

    if (this._overlay) {
      this._overlay.classList.remove('evo-visible');
      this._overlay.classList.add('evo-dismissing');
      this._setUiTimeout(() => {
        this._overlay?.remove();
        this._overlay = null;
      }, 400);
    }

    this._stopNanobotOverlay();
    this._evolving = false;

    // Resume gameplay
    const scene = this.scene;
    this._releaseEvolutionPause();

    // NanoByte particle burst around player
    this._spawnPlayerBurst();

    // Notify WaveManager that evolution is fully complete → advance to next wave
    const cb = this._onEvolutionComplete;
    this._onEvolutionComplete = null;
    cb?.();
  }

  _spawnPlayerBurst() {
    if (this._destroyed) return;
    const scene = this.scene;
    if (!scene.player?.active) return;

    const px = scene.player.x;
    const py = scene.player.y;
    const particleKey = scene.textures.exists('cp_crystal_1') ? 'cp_crystal_1' : 'cp_player_exh_0';
    const emitter = scene.add.particles(px, py, particleKey, {
      speed: { min: 60, max: 180 },
      scale: { start: 0.03, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint: [0x00ffff, 0x44aaff, 0xffffff],
      lifespan: { min: 400, max: 800 },
      quantity: 30,
      emitting: false,
      blendMode: Phaser.BlendModes.ADD,
    });
    emitter.setDepth(12);
    emitter.explode(30);
    this._setUiTimeout(() => {
      if (emitter?.scene) emitter.destroy();
    }, SHIP_EVOLUTION_UI_DELAYS.PLAYER_EMITTER_CLEANUP);
  }

  _setUiTimeout(callback, delay) {
    if (this._destroyed) return null;
    const generation = this._lifecycleGeneration;
    let handle = null;
    const wrapped = () => {
      this._uiContinuations.delete(handle);
      if (this._destroyed || generation !== this._lifecycleGeneration) return;
      callback();
    };
    handle = this.scene?.resources?.timeout?.(wrapped, delay, 'ui') ?? setTimeout(wrapped, delay);
    if (handle != null) this._uiContinuations.add(handle);
    return handle;
  }

  _scheduleOverlayEntrance(overlay) {
    this._overlayEntranceRaf = this._setUiRaf(() => {
      this._overlayEntranceRaf = null;
      if (this._overlay !== overlay) return;
      overlay.classList.add('evo-visible');
    });
    return this._overlayEntranceRaf;
  }

  _setUiRaf(callback) {
    if (this._destroyed) return null;
    const generation = this._lifecycleGeneration;
    let handle = null;
    const wrapped = (time) => {
      this._uiRafs.delete(handle);
      if (this._destroyed || generation !== this._lifecycleGeneration) return;
      callback(time);
    };
    handle = this.scene?.resources?.raf?.(wrapped, 'ui') ?? null;
    if (!handle) {
      const id = requestAnimationFrame(wrapped);
      handle = { nativeRafId: id };
    }
    this._uiRafs.add(handle);
    return handle;
  }

  _clearUiRaf(handle) {
    if (!handle) return;
    this._uiRafs.delete(handle);
    if (this.scene?.resources?.cancel?.(handle)) return;
    cancelAnimationFrame(handle.nativeRafId ?? handle);
  }

  _clearUiTimeout(handle) {
    if (!handle) return;
    this._uiContinuations.delete(handle);
    if (!this.scene?.resources?.cancel?.(handle)) clearTimeout(handle);
  }

  _releaseEvolutionPause() {
    this._evolutionPauseToken?.release?.();
    this._evolutionPauseToken = null;
  }

  _getTransitionKey(fromLevel, toLevel) {
    return `ship_trans_${fromLevel}_${toLevel}`;
  }

  _drawTransitionFrame(textureKey, frameIndex) {
    const canvas = document.getElementById('evo-ship-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const tex = this.scene.textures.get(textureKey);
    if (!tex || tex.key === '__MISSING') return;

    const source = tex.getSourceImage();
    const { cols, rows } = this._getTransitionGrid(textureKey, source.width, source.height);
    const frameWidth = Math.floor(source.width / cols);
    const frameHeight = Math.floor(source.height / rows);
    const maxFrames = cols * rows;
    const clampedFrame = Math.min(frameIndex, maxFrames - 1);
    const sx = (clampedFrame % cols) * frameWidth;
    const sy = Math.floor(clampedFrame / cols) * frameHeight;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const fitScale = Math.min(
      (canvas.width * 0.82) / frameWidth,
      (canvas.height * 0.82) / frameHeight,
    );
    const displayW = frameWidth * fitScale;
    const displayH = frameHeight * fitScale;
    const x = (canvas.width - displayW) / 2;
    const y = (canvas.height - displayH) / 2;
    ctx.drawImage(source, sx, sy, frameWidth, frameHeight, x, y, displayW, displayH);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;
    const thresh = 200;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > thresh && d[i + 1] > thresh && d[i + 2] > thresh) d[i + 3] = 0;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  _getTransitionGrid(textureKey, width, height) {
    const known = {
      ship_trans_1_2: { cols: 6, rows: 6 },  // 3420×3840 → 570×640
      ship_trans_2_3: { cols: 6, rows: 6 },  // 3840×3840 → 640×640
      ship_trans_3_4: { cols: 6, rows: 6 },  // 3840×3048 → 640×508
      ship_trans_4_5: { cols: 6, rows: 6 },  // 3840×3744 → 640×624
      ship_trans_5_6: { cols: 6, rows: 6 },  // 2976×5184 → 496×864
    };
    if (known[textureKey]) return known[textureKey];

    let best = { cols: 6, rows: 6, score: Number.POSITIVE_INFINITY };
    for (let cols = 4; cols <= 16; cols++) {
      if (width % cols !== 0) continue;
      for (let rows = 4; rows <= 16; rows++) {
        if (height % rows !== 0) continue;
        const frameWidth = width / cols;
        const frameHeight = height / rows;
        if (frameWidth < 180 || frameWidth > 700 || frameHeight < 180 || frameHeight > 700) continue;
        const frameDelta = Math.abs(frameWidth - frameHeight);
        const gridDelta = Math.abs((cols * rows) - 96);
        const score = frameDelta + gridDelta * 0.8;
        if (score < best.score) best = { cols, rows, score };
      }
    }
    return { cols: best.cols, rows: best.rows };
  }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._lifecycleGeneration++;
    this._evolving = false;
    for (const handle of [...this._uiContinuations]) this._clearUiTimeout(handle);
    this._uiContinuations.clear();
    for (const handle of [...this._uiRafs]) this._clearUiRaf(handle);
    this._uiRafs.clear();
    this._overlayEntranceRaf = null;
    this._overlayRevealTimer = null;
    this._autoDismissTimer = null;
    this._releaseEvolutionPause();
    this._stopNanobotOverlay();
    if (this._transitionAnimId) {
      cancelAnimationFrame(this._transitionAnimId);
      this._transitionAnimId = null;
    }
    this._zoneActive = false;
    if (this._zoneRing) {
      this._zoneRing.destroy();
      this._zoneRing = null;
    }
    if (this._nanobotSprite) {
      this._nanobotSprite.destroy();
      this._nanobotSprite = null;
    }
    if (this._nanobotGlow) {
      this._nanobotGlow.destroy();
      this._nanobotGlow = null;
    }
    if (this._nanobotText) {
      this._nanobotText.destroy();
      this._nanobotText = null;
    }
    if (this._overlay) {
      this._overlay.remove();
      this._overlay = null;
    }
  }
}

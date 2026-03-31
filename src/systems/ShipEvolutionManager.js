import { GAME } from '../config/constants.js';
import {
  SHIP_LEVELS,
  SHIP_TRANSITIONS,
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

export class ShipEvolutionManager {
  constructor(scene) {
    this.scene = scene;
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
    scene.upgradePaused = true;
    scene.physics.pause();

    // Short delay for the burst effect to be visible
    scene.time.delayedCall(400, () => {
      this._showEvolutionOverlay(this._pendingTargetLevel);
    });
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
    scene.time.delayedCall(800, () => emitter.destroy());
  }

  // ── Evolution Overlay (DOM-based) ────────────────────────────────────────

  _showEvolutionOverlay(targetLevel) {
    const scene = this.scene;
    const fromConfig = SHIP_LEVELS[this.currentLevel - 1];
    const toConfig = SHIP_LEVELS[targetLevel - 1];
    const msg = EVOLUTION_MESSAGES[targetLevel];
    const transition = SHIP_TRANSITIONS.find(
      t => t.from === this.currentLevel && t.to === targetLevel
    );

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
    requestAnimationFrame(() => {
      overlay.classList.add('evo-visible');
    });

    // Play reveal SFX
    scene.audio?.playShipEvolve?.();

    // Wire upgrade button
    const btn = document.getElementById('evo-upgrade-btn');
    btn.addEventListener('click', () => {
      btn.disabled = true;
      btn.classList.add('evo-btn-pressed');
      this._playTransition(transition, fromConfig, toConfig, targetLevel);
    }, { once: true });
  }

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

  _playTransition(transition, fromConfig, toConfig, targetLevel) {
    // Play the 5s whirring transform sound for the full animation duration
    this.scene.audio?.playShipTransform?.();

    const canvas = document.getElementById('evo-ship-canvas');
    if (!canvas || !transition) {
      this._completeEvolution(targetLevel);
      return;
    }

    const ctx = canvas.getContext('2d');
    const sheetTex = this.scene.textures.get(transition.sheetKey);
    if (!sheetTex || sheetTex.key === '__MISSING') {
      this._completeEvolution(targetLevel);
      return;
    }

    const source = sheetTex.getSourceImage();
    const { cols, rows, frameW, frameH } = transition;
    const totalFrames = cols * rows;

    const fitW = (canvas.width * 0.85) / frameW;
    const fitH = (canvas.height * 0.85) / frameH;
    const fixedScale = Math.min(fitW, fitH);

    let frame = 0;
    const frameDelay = 5000 / totalFrames;
    let lastFrameTime = 0;

    const tick = (now) => {
      if (!lastFrameTime) lastFrameTime = now;
      if (now - lastFrameTime < frameDelay) {
        requestAnimationFrame(tick);
        return;
      }
      lastFrameTime = now;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const col = frame % cols;
      const row = Math.floor(frame / cols);
      const sx = col * frameW;
      const sy = row * frameH;

      const displayW = frameW * fixedScale;
      const displayH = frameH * fixedScale;
      const dx = (canvas.width - displayW) / 2;
      const dy = (canvas.height - displayH) / 2;

      ctx.drawImage(source, sx, sy, frameW, frameH, dx, dy, displayW, displayH);

      frame++;
      if (frame >= totalFrames) {
        setTimeout(() => this._completeEvolution(targetLevel), 500);
      } else {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  }

  _completeEvolution(targetLevel) {
    const toConfig = SHIP_LEVELS[targetLevel - 1];
    this.currentLevel = targetLevel;

    // Update player sprite
    const scene = this.scene;
    if (scene.player?.active) {
      scene.player.setTexture(toConfig.textureKey);
      const oldScale = scene.player.scale;
      scene.player.setScale(oldScale);
      scene.tweens?.add({
        targets: scene.player,
        scale: toConfig.scale,
        duration: 400,
        ease: 'Back.easeOut',
      });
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

    // Check if new weapon slots opened — if so, show weapon selection on same screen
    const prevConfig = this.currentLevel > 1 ? SHIP_LEVELS[this.currentLevel - 2] : null;
    if (prevConfig && toConfig.weaponSlots > prevConfig.weaponSlots) {
      // Update button to indicate weapon selection is next
      const btn = document.getElementById('evo-upgrade-btn');
      if (btn) {
        btn.innerHTML = '<span>CHOOSE WEAPON</span>';
        btn.classList.add('evo-btn-complete');
        btn.disabled = false;
        btn.addEventListener('click', () => {
          this._dismissOverlayAndShowWeapons();
        }, { once: true });
      }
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
      this._autoDismissTimer = setTimeout(() => this._dismissOverlay(), 3000);
    }
  }

  /** Dismiss overlay and immediately show weapon selection cards */
  _dismissOverlayAndShowWeapons() {
    // Dismiss the DOM overlay
    if (this._overlay) {
      this._overlay.classList.remove('evo-visible');
      this._overlay.classList.add('evo-dismissing');
      setTimeout(() => {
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
    scene.upgradePaused = false;
    scene.physics.resume();
    scene.time.paused = false;

    // NanoByte particle burst around player
    this._spawnPlayerBurst();

    // Trigger weapon selection after DOM overlay has faded
    scene.time.delayedCall(500, () => {
      // Hook into onCardSelected to mark evolution complete and advance wave
      const origOnCardSelected = scene.upgradeManager?.onCardSelected?.bind(scene.upgradeManager);
      if (scene.upgradeManager) {
        scene.upgradeManager.onCardSelected = () => {
          // Restore original method
          scene.upgradeManager.onCardSelected = origOnCardSelected;
          // Call original
          origOnCardSelected?.();
          // Mark evolution complete and fire wave-advance callback
          this._evolving = false;
          const cb = this._onEvolutionComplete;
          this._onEvolutionComplete = null;
          cb?.();
        };
      }

      scene.upgradeManager?.triggerWeaponOnlySelection?.();

      // Safety: if no weapon cards available, don't soft-lock
      if (!scene.upgradeManager?.cardUI?.active) {
        this._evolving = false;
        const cb = this._onEvolutionComplete;
        this._onEvolutionComplete = null;
        cb?.();
      }
    });
  }

  _dismissOverlay() {
    clearTimeout(this._autoDismissTimer);

    if (this._overlay) {
      this._overlay.classList.remove('evo-visible');
      this._overlay.classList.add('evo-dismissing');
      setTimeout(() => {
        this._overlay?.remove();
        this._overlay = null;
      }, 400);
    }

    this._stopNanobotOverlay();
    this._evolving = false;

    // Resume gameplay
    const scene = this.scene;
    scene.upgradePaused = false;
    scene.physics.resume();

    // NanoByte particle burst around player
    this._spawnPlayerBurst();

    // Notify WaveManager that evolution is fully complete → advance to next wave
    const cb = this._onEvolutionComplete;
    this._onEvolutionComplete = null;
    cb?.();
  }

  _spawnPlayerBurst() {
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
    scene.time.delayedCall(1000, () => emitter.destroy());
  }

  destroy() {
    this._stopNanobotOverlay();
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

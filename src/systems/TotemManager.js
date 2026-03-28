import { WORLD, TOTEM } from '../config/constants.js';
import { WaveState } from './WaveManager.js';

// ── Totem state machine ─────────────────────────────────────────────────────
// READY       -> player enters range -> ACTIVATING
// ACTIVATING  -> timer complete      -> GRANTING
// ACTIVATING  -> player leaves range -> READY (cancellation)
// GRANTING    -> reward applied      -> DORMANT
// DORMANT     -> (terminal)
export const TotemState = {
  READY: 'READY',
  ACTIVATING: 'ACTIVATING',
  GRANTING: 'GRANTING',
  DORMANT: 'DORMANT',
};

export class TotemManager {
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.totems = [];
    this.activeTotemIndex = -1;   // only one totem can activate at a time
    this.spawnSurgeActive = false;

    // World-space graphics — depth 5: above background, below player
    this.gfx = scene.add.graphics();
    this.gfx.setDepth(5);
    this.gfx.setScrollFactor(1); // world-space (moves with camera)

    // Progress bar graphics — depth 15: above enemies, below HUD
    this.progressGfx = scene.add.graphics();
    this.progressGfx.setDepth(15);
    this.progressGfx.setScrollFactor(1); // world-space alongside the totem
  }

  // ── Initialization ──────────────────────────────────────────────────────
  init() {
    this._placeTotems();
  }

  // ── Per-frame update ────────────────────────────────────────────────────
  update(time, delta) {
    this._checkProximity(delta);
    this._drawVisuals(time);
  }

  // ── Placement ───────────────────────────────────────────────────────────

  /**
   * Generate 8-12 totems via seeded random + rejection sampling.
   * Each totem must be at least MIN_SPACING px from all others and
   * MARGIN px from world edges.
   */
  _placeTotems() {
    const count = TOTEM.COUNT_MIN +
      Math.floor(this.random() * (TOTEM.COUNT_MAX - TOTEM.COUNT_MIN + 1));

    for (let i = 0; i < count; i++) {
      let x, y;
      let placed = false;

      for (let attempt = 0; attempt < TOTEM.PLACEMENT_ATTEMPTS; attempt++) {
        x = TOTEM.MARGIN + this.random() * (WORLD.WIDTH - 2 * TOTEM.MARGIN);
        y = TOTEM.MARGIN + this.random() * (WORLD.HEIGHT - 2 * TOTEM.MARGIN);

        if (!this._tooCloseToExisting(x, y)) {
          placed = true;
          break;
        }
      }

      // If all attempts exhausted, use last sampled position anyway
      // (better than skipping — 19200x10800 is large enough that overlap is unlikely)
      this.totems.push({
        x, y,
        state: TotemState.READY,
        activationProgress: 0,
        pulsePhase: this.random() * Math.PI * 2, // stagger pulse animations
        rewardType: null,
      });
    }
  }

  /** Check if (x, y) is too close to any already-placed totem. */
  _tooCloseToExisting(x, y) {
    for (let i = 0; i < this.totems.length; i++) {
      const t = this.totems[i];
      if (Math.hypot(t.x - x, t.y - y) < TOTEM.MIN_SPACING) return true;
    }
    return false;
  }

  // ── Proximity & State Machine ───────────────────────────────────────────

  _checkProximity(delta) {
    const player = this.scene.player;
    if (!player?.active || this.scene.isGameOver) return;

    // Only allow activation during active wave states — prevents
    // spawn surge during boss fights, wave clear pauses, or idle
    const ws = this.scene.waveManager?.state;
    if (ws !== WaveState.ACTIVE && ws !== WaveState.ESCALATE) {
      if (this.activeTotemIndex >= 0) this._cancelActivation();
      return;
    }

    for (let i = 0; i < this.totems.length; i++) {
      const totem = this.totems[i];
      if (totem.state !== TotemState.READY && totem.state !== TotemState.ACTIVATING) continue;

      const dist = Math.hypot(player.x - totem.x, player.y - totem.y);

      if (dist <= TOTEM.ACTIVATION_RANGE) {
        // Player is within range
        if (totem.state === TotemState.READY && this.activeTotemIndex < 0) {
          // Start activation — only if no other totem is already activating
          totem.state = TotemState.ACTIVATING;
          this.activeTotemIndex = i;
          this._onActivationStart(i);
        }

        if (totem.state === TotemState.ACTIVATING && this.activeTotemIndex === i) {
          // Continue accumulating progress
          totem.activationProgress += delta;
          if (totem.activationProgress >= TOTEM.ACTIVATION_TIME_MS) {
            this._completeActivation(i);
          }
        }
      } else if (totem.state === TotemState.ACTIVATING && this.activeTotemIndex === i) {
        // Player left range — cancel activation, reset progress
        this._cancelActivation();
      }
    }
  }

  /** Cancel the currently-activating totem: reset to READY, clear progress. */
  _cancelActivation() {
    if (this.activeTotemIndex < 0) return;

    const totem = this.totems[this.activeTotemIndex];
    totem.state = TotemState.READY;
    totem.activationProgress = 0;
    this.activeTotemIndex = -1;
    this._onActivationEnd();
  }

  /** Activation timer complete — transition through GRANTING to DORMANT. */
  _completeActivation(index) {
    const totem = this.totems[index];
    totem.state = TotemState.GRANTING;
    this.activeTotemIndex = -1;
    this._onActivationEnd();

    // Grant reward then transition to DORMANT after a brief flash
    this._grantReward(index);
  }

  // ── Placeholder hooks for Plan 02 wiring ────────────────────────────────

  /** Called when a totem starts activating — will trigger spawn surge. */
  _onActivationStart(_index) {
    // Plan 02: start spawn surge via WaveManager multiplier
  }

  /** Called when activation ends (complete or cancelled) — will stop spawn surge. */
  _onActivationEnd() {
    // Plan 02: stop spawn surge, reset WaveManager multiplier
  }

  /** Grant the totem's reward. Placeholder — transitions to DORMANT after 500ms. */
  _grantReward(index) {
    const totem = this.totems[index];

    // Plan 02+03: actual reward selection and application
    // For now, just transition to DORMANT after a brief GRANTING flash
    this.scene.time.delayedCall(500, () => {
      totem.state = TotemState.DORMANT;
    });
  }

  // ── Visuals ─────────────────────────────────────────────────────────────

  /** Clear and redraw all totem visuals each frame. */
  _drawVisuals(time) {
    this.gfx.clear();
    this.progressGfx.clear();

    for (let i = 0; i < this.totems.length; i++) {
      const totem = this.totems[i];
      this._drawTotem(totem, time);
    }
  }

  /** Render a single totem based on its current state. */
  _drawTotem(totem, time) {
    const { x, y, state, pulsePhase } = totem;

    if (state === TotemState.DORMANT) {
      // Grey, no animation — visually signals "already used"
      this.gfx.fillStyle(TOTEM.DORMANT_COLOR, 0.4);
      this.gfx.fillCircle(x, y, 20);
      this.gfx.fillStyle(0x666666, 0.3);
      this.gfx.fillCircle(x, y, 12);
      return;
    }

    if (state === TotemState.GRANTING) {
      // Bright flash — larger glow, high alpha (brief state before dormant)
      this.gfx.fillStyle(0xffffff, 0.3);
      this.gfx.fillCircle(x, y, TOTEM.OUTER_GLOW_RADIUS * 1.5);
      this.gfx.fillStyle(0xffffff, 0.5);
      this.gfx.fillCircle(x, y, TOTEM.MID_GLOW_RADIUS);
      this.gfx.fillStyle(0xffffff, 0.9);
      this.gfx.fillCircle(x, y, TOTEM.CORE_RADIUS);
      return;
    }

    // READY or ACTIVATING — pulsing concentric circles
    const pulse = 0.5 + 0.5 * Math.sin(time * 0.003 + pulsePhase);
    const color = state === TotemState.ACTIVATING ? TOTEM.ACTIVATING_COLOR : TOTEM.READY_COLOR;

    // Outer glow ring (visible from distance)
    this.gfx.fillStyle(color, 0.08 * pulse);
    this.gfx.fillCircle(x, y, TOTEM.OUTER_GLOW_RADIUS);

    // Mid glow
    this.gfx.fillStyle(color, 0.15 * pulse);
    this.gfx.fillCircle(x, y, TOTEM.MID_GLOW_RADIUS);

    // Core
    this.gfx.fillStyle(color, 0.6 + 0.3 * pulse);
    this.gfx.fillCircle(x, y, TOTEM.CORE_RADIUS);

    // Center bright dot
    this.gfx.fillStyle(0xffffff, 0.7);
    this.gfx.fillCircle(x, y, TOTEM.CENTER_RADIUS);

    // Progress bar during ACTIVATING state
    if (state === TotemState.ACTIVATING) {
      const barX = x - TOTEM.PROGRESS_BAR_WIDTH / 2;
      const barY = y + TOTEM.PROGRESS_BAR_OFFSET_Y;
      const progress = totem.activationProgress / TOTEM.ACTIVATION_TIME_MS;

      // Background
      this.progressGfx.fillStyle(0x000000, 0.5);
      this.progressGfx.fillRect(barX, barY, TOTEM.PROGRESS_BAR_WIDTH, TOTEM.PROGRESS_BAR_HEIGHT);

      // Fill proportional to activation progress
      this.progressGfx.fillStyle(TOTEM.ACTIVATING_COLOR, 0.9);
      this.progressGfx.fillRect(barX, barY,
        TOTEM.PROGRESS_BAR_WIDTH * Math.min(progress, 1), TOTEM.PROGRESS_BAR_HEIGHT);
    }
  }

  // ── Cleanup ─────────────────────────────────────────────────────────────

  destroy() {
    if (this.gfx) {
      this.gfx.destroy();
      this.gfx = null;
    }
    if (this.progressGfx) {
      this.progressGfx.destroy();
      this.progressGfx = null;
    }
    this.totems = [];
    this.activeTotemIndex = -1;
  }
}

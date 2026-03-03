/**
 * Counterbattery.js - K08 Kill Weapon
 *
 * Passive weapon: every 3s scans scene.enemyBullets, selects the 3-7 nearest
 * bullets to the player, destroys them, and fires homing counter-shots toward
 * random enemies at 120% of the intercepted bullet's original speed.
 *
 * Counter-shots: tinted 0xFF8800 (orange), from playerBullets pool, homing
 * (per-frame velocity steering, max 45 deg/s), self-destruct after 4s.
 * Enemies hit receive 'returned' data flag (cleared after 3s).
 *
 * Level 2: cycle 2.5s, intercept 5-9 bullets
 * Level 3: Saturation Fire — if a volley kills 3+ enemies within 1.5s,
 *          immediately fire another volley.
 */
import { KillWeaponBase } from './KillWeaponBase.js';

const HOMING_TURN_RATE = Math.PI * (45 / 180); // 45 deg/s in radians/s
const COUNTER_SPEED_MULT = 1.2;
const BULLET_LIFETIME = 4000; // ms
const RETURNED_DURATION = 3000; // ms

export class Counterbattery extends KillWeaponBase {
  constructor(scene) {
    super(scene);

    this._cycleTimer = null;

    // Saturation Fire tracking (L3)
    this._saturationKillCount = 0;
    this._saturationWindow = null;
    this._saturationUsed = false; // prevent double-volley from a single trigger
  }

  onActivate() {
    this._startCycleTimer();

    // Wire kill event for Saturation Fire (L3)
    this._onEnemyKilledBound = (enemy) => this._onEnemyKilled(enemy);
    this.scene.events.on('enemyKilled', this._onEnemyKilledBound);
  }

  onDeactivate() {
    if (this._cycleTimer) { this._cycleTimer.remove(); this._cycleTimer = null; }
    if (this._saturationWindow) { this._saturationWindow.remove(); this._saturationWindow = null; }
    if (this._onEnemyKilledBound) {
      this.scene.events.off('enemyKilled', this._onEnemyKilledBound);
      this._onEnemyKilledBound = null;
    }
  }

  onLevelUp(n) {
    // Restart cycle timer with updated interval
    this._startCycleTimer();
  }

  onUpdate(delta) {
    // Per-frame homing is handled by each bullet's update() override (self-contained)
    // No per-frame logic needed at the weapon level
  }

  // ---- Internal helpers ----

  _startCycleTimer() {
    if (this._cycleTimer) { this._cycleTimer.remove(); this._cycleTimer = null; }

    const interval = this.level >= 2 ? 2500 : 3000;
    this._cycleTimer = this.scene.time.addEvent({
      delay: interval,
      loop: true,
      callback: () => this._fireVolley(),
    });
  }

  _fireVolley() {
    const scene = this.scene;
    const player = scene.player;
    if (!player?.active) return;

    const px = player.x;
    const py = player.y;

    // Collect active enemy bullets, sort by distance to player
    const bullets = scene.enemyBullets.getChildren().filter(b => b.active);
    bullets.sort((a, b) => {
      const da = Math.hypot(a.x - px, a.y - py);
      const db = Math.hypot(b.x - px, b.y - py);
      return da - db;
    });

    // How many to intercept this volley
    const [minIntercept, maxIntercept] = this.level >= 2 ? [5, 9] : [3, 7];
    const count = minIntercept + Math.floor(Math.random() * (maxIntercept - minIntercept + 1));
    const toIntercept = bullets.slice(0, count);

    // Reset saturation fire tracking for this volley
    this._saturationKillCount = 0;
    this._saturationUsed = false;

    toIntercept.forEach((b) => {
      const bx = b.x;
      const by = b.y;
      const bvx = b.body?.velocity?.x ?? 0;
      const bvy = b.body?.velocity?.y ?? 0;
      const bSpeed = Math.hypot(bvx, bvy);
      const counterSpeed = Math.max(200, bSpeed * COUNTER_SPEED_MULT);

      // Destroy the enemy bullet
      b.setActive(false).setVisible(false);
      if (b.body) b.body.enable = false;

      // Spawn counter-shot toward a random enemy
      this._spawnCounterShot(bx, by, counterSpeed);
    });

    // Visual flash at player position + INTERCEPT count label
    if (toIntercept.length > 0) {
      const g = scene.add.graphics().setDepth(30);
      g.fillStyle(0xFF8800, 0.65);
      g.fillCircle(px, py, 28);
      scene.tweens.add({
        targets: g, alpha: 0, duration: 220, ease: 'Quad.easeOut',
        onComplete: () => g.destroy(),
      });

      const interceptTxt = scene.add.text(px, py - 46, `INTERCEPT ×${toIntercept.length}`, {
        fontFamily: 'Arial', fontSize: '16px', fontStyle: 'bold',
        color: '#FFAA44', stroke: '#000000', strokeThickness: 2,
      }).setOrigin(0.5).setDepth(30);
      scene.tweens.add({
        targets: interceptTxt, y: py - 100, alpha: 0, duration: 600,
        onComplete: () => { if (interceptTxt.scene) interceptTxt.destroy(); },
      });

      // Start saturation kill window (L3)
      if (this.level >= 3) {
        this._startSaturationWindow();
      }
    }
  }

  _spawnCounterShot(fromX, fromY, speed) {
    const scene = this.scene;

    // Pick a random active enemy as initial target
    const enemies = scene.enemies.getChildren().filter(e => e.active);
    const target = enemies.length > 0
      ? enemies[Math.floor(Math.random() * enemies.length)]
      : null;

    // Initial velocity toward target (or straight up if no enemies)
    let vx = 0;
    let vy = -speed;
    if (target) {
      const angle = Math.atan2(target.y - fromY, target.x - fromX);
      vx = Math.cos(angle) * speed;
      vy = Math.sin(angle) * speed;
    }

    const b = scene.playerBullets?.get(fromX, fromY);
    if (!b) return;

    b.setActive(true).setVisible(true);
    b.setScale(0.09);
    b.body.enable = true;
    b.setVelocity(vx, vy);
    b.setRotation(Math.atan2(vy, vx) + Math.PI / 2);
    b.setTint(0xFF8800);
    b.body.setSize(b.width * 0.4, b.height * 0.6);

    const damage = (scene.playerDamage || 10);
    b.setData('damage', damage);
    b.setData('isCrit', false);
    b.setData('pierce', 0);
    b.setData('pierceCount', 0);
    b.setData('isCountershot', true);

    // Self-destruct timer
    const selfDestructTimer = scene.time.delayedCall(BULLET_LIFETIME, () => {
      if (b.active) {
        b.setActive(false).setVisible(false);
        if (b.body) b.body.enable = false;
      }
    });

    // Homing update override — per-frame velocity steering toward closest enemy
    const turnRatePerFrame = HOMING_TURN_RATE; // rad/s (will be scaled by delta)
    b.update = function () {
      // Boundary cleanup
      if (this.y < -50 || this.y > 2000 || this.x < -50 || this.x > 1200) {
        this.setActive(false).setVisible(false);
        if (this.body) this.body.enable = false;
        if (selfDestructTimer && !selfDestructTimer.removed) selfDestructTimer.remove();
        return;
      }
      if (!this.body || !this.active) return;

      // Find closest enemy
      let closest = null;
      let minDist = Infinity;
      const bvxCur = this.body.velocity.x;
      const bvyCur = this.body.velocity.y;
      const bSpeedCur = Math.sqrt(bvxCur * bvxCur + bvyCur * bvyCur);

      const es = scene.enemies?.getChildren?.() ?? [];
      es.forEach((e) => {
        if (!e.active) return;
        const d = Math.hypot(e.x - this.x, e.y - this.y);
        if (d < minDist) { minDist = d; closest = e; }
      });

      if (!closest || bSpeedCur < 1) return;

      // Desired angle to target
      const desiredAngle = Math.atan2(closest.y - this.y, closest.x - this.x);

      // Current angle
      let curAngle = Math.atan2(bvyCur, bvxCur);

      // Delta angle (shortest path)
      let dAngle = desiredAngle - curAngle;
      while (dAngle > Math.PI) dAngle -= 2 * Math.PI;
      while (dAngle < -Math.PI) dAngle += 2 * Math.PI;

      // Clamp turn (assume ~60fps = 16ms per frame)
      const maxTurn = turnRatePerFrame * (1 / 60);
      dAngle = Math.max(-maxTurn, Math.min(maxTurn, dAngle));

      const newAngle = curAngle + dAngle;
      this.body.velocity.x = Math.cos(newAngle) * bSpeedCur;
      this.body.velocity.y = Math.sin(newAngle) * bSpeedCur;
      this.setRotation(newAngle + Math.PI / 2);
    };
  }

  // ---- Saturation Fire (L3) ----

  _startSaturationWindow() {
    if (this._saturationWindow) {
      this._saturationWindow.remove();
    }
    this._saturationKillCount = 0;
    this._saturationUsed = false;

    this._saturationWindow = this.scene.time.delayedCall(1500, () => {
      this._saturationWindow = null;
      this._saturationKillCount = 0;
    });
  }

  _onEnemyKilled() {
    if (this.level < 3) return;
    if (!this._saturationWindow || this._saturationUsed) return;

    this._saturationKillCount++;
    if (this._saturationKillCount >= 3) {
      this._saturationUsed = true; // one extra volley only
      // Immediately fire another volley
      this.scene.time.delayedCall(100, () => this._fireVolley());
    }
  }

  _applyReturnedStatus(enemy) {
    if (!enemy?.active) return;
    enemy.setData('returned', true);
    this.scene.time.delayedCall(RETURNED_DURATION, () => {
      if (enemy.active) enemy.setData('returned', false);
    });
  }
}

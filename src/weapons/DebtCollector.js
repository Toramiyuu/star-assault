/**
 * DebtCollector.js - K01 Kill Weapon
 *
 * Fires "debt invoice" projectile orbs that attach to enemies and stack debt.
 * When ANY other weapon damages a debt-stacked enemy, all stacks are collected
 * as burst damage: 15 dmg × stacks.
 *
 * Level 1: Fire 1 debt invoice at nearest enemy every 3s.
 * Level 2: Fire at 3 nearest enemies simultaneously; collection radius 100px.
 * Level 3: BANKRUPTCY — when debt × 15 > 300% of enemy maxHP, instant AoE burst.
 *
 * Uses scene.events to listen for 'weaponHit' and emits 'debtCollected'.
 */
import { KillWeaponBase } from './KillWeaponBase.js';
import { killEnemy } from '../utils/CombatUtils.js';

const DEBT_DMG_PER_STACK = 15;
const INVOICE_SPEED = 80;           // px/s
const INVOICE_RADIUS = 8;           // visual radius of orb
const INVOICE_GLOW_RADIUS = 14;     // glow halo radius
const INVOICE_GLOW_ALPHA = 0.4;
const FIRE_INTERVAL = 3000;         // ms between volleys
const BANKRUPTCY_THRESHOLD = 3.0;  // stacks × dmg > threshold × maxHP
const BANKRUPTCY_RADIUS = 150;      // AoE radius on bankruptcy trigger
const BANKRUPTCY_DMG = 60;          // damage per enemy in bankruptcy AoE
const COLLECTION_RADIUS_L2 = 100;  // L2: collect from nearby enemies on hit

export class DebtCollector extends KillWeaponBase {
  constructor(scene) {
    super(scene);
    // Live invoice objects: { gfx, enemy, alive }
    this._invoices = [];
    this._fireTimer = null;
  }

  onActivate() {
    this._startTimer();
    this._bindHitListener();
  }

  onDeactivate() {
    if (this._fireTimer) {
      this._fireTimer.remove(false);
      this._fireTimer = null;
    }
    this.scene.events.off('weaponHit', this._onWeaponHit, this);
    this._destroyAllInvoices();
  }

  onLevelUp(n) {
    // Timer is already running; level changes adjust behavior in fire() and _onWeaponHit()
    // If activating for the first time via setLevel before activate(), do nothing yet
  }

  onUpdate(delta) {
    this._updateInvoices(delta);
  }

  // ---- Private: Timer ----

  _startTimer() {
    if (this._fireTimer) this._fireTimer.remove(false);
    this._fireTimer = this.scene.time.addEvent({
      delay: FIRE_INTERVAL,
      callback: this._fireVolley,
      callbackScope: this,
      loop: true,
    });
  }

  // ---- Private: Firing ----

  _fireVolley() {
    const targets = this._getNearestEnemies(this.level >= 2 ? 3 : 1);
    for (const enemy of targets) {
      this._fireInvoiceAt(enemy);
      // C01+K01 synergy: tidalLocked enemies accumulate debt 2x faster
      if (enemy.getData('tidalLocked')) {
        this._fireInvoiceAt(enemy); // second invoice — doubles debt stacking rate
      }
    }
  }

  _getNearestEnemies(count) {
    const player = this.scene.player;
    if (!player?.active) return [];

    const enemies = this.scene.enemies?.getChildren?.() || [];
    const active = enemies.filter(e => e.active);

    // Sort by distance to player
    active.sort((a, b) => {
      const da = Math.hypot(a.x - player.x, a.y - player.y);
      const db = Math.hypot(b.x - player.x, b.y - player.y);
      return da - db;
    });

    return active.slice(0, count);
  }

  _fireInvoiceAt(enemy) {
    const player = this.scene.player;
    if (!player?.active || !enemy?.active) return;

    // Create graphics orb at player position
    const gfx = this.scene.add.graphics();
    gfx.setDepth(18);
    this._drawInvoiceOrb(gfx, player.x, player.y);

    const invoice = { gfx, enemy, alive: true, x: player.x, y: player.y };
    this._invoices.push(invoice);
  }

  _drawInvoiceOrb(gfx, x, y) {
    gfx.clear();
    const r = INVOICE_RADIUS; // 8px
    // Red glow halo — clearly a projectile, NOT an XP orb
    gfx.fillStyle(0xFF0000, 0.28);
    gfx.fillCircle(x, y, r + 9);
    // Red diamond body (two triangles = rhombus)
    gfx.fillStyle(0xCC1111, 1.0);
    gfx.fillTriangle(x, y - r, x + r, y, x - r, y);   // top half
    gfx.fillTriangle(x - r, y, x + r, y, x, y + r);   // bottom half
    // Bright crimson core
    gfx.fillStyle(0xFF5555, 1.0);
    gfx.fillCircle(x, y, 3);
  }

  // ---- Private: Update (move invoices toward targets) ----

  _updateInvoices(delta) {
    const dt = delta / 1000;
    const toRemove = [];

    for (const invoice of this._invoices) {
      if (!invoice.alive) { toRemove.push(invoice); continue; }
      if (!invoice.enemy?.active) { this._destroyInvoice(invoice); toRemove.push(invoice); continue; }

      const ex = invoice.enemy.x;
      const ey = invoice.enemy.y;
      const dx = ex - invoice.x;
      const dy = ey - invoice.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < 10) {
        // Arrived — attach debt stack to enemy
        const current = invoice.enemy.getData('debtStacks') || 0;
        invoice.enemy.setData('debtStacks', current + 1);

        // Track maxHP for bankruptcy check (capture first time)
        if (!invoice.enemy.getData('debtMaxHP')) {
          const hp = invoice.enemy.getData('hp') || 10;
          invoice.enemy.setData('debtMaxHP', hp);
        }

        // Show small orange pip on enemy to indicate debt
        this._showDebtPip(invoice.enemy, current + 1);

        this._destroyInvoice(invoice);
        toRemove.push(invoice);
      } else {
        // Move toward enemy
        const nx = dx / dist;
        const ny = dy / dist;
        invoice.x += nx * INVOICE_SPEED * dt;
        invoice.y += ny * INVOICE_SPEED * dt;
        this._drawInvoiceOrb(invoice.gfx, invoice.x, invoice.y);
      }
    }

    // Purge dead invoices
    for (const inv of toRemove) {
      const idx = this._invoices.indexOf(inv);
      if (idx !== -1) this._invoices.splice(idx, 1);
    }
  }

  // ---- Private: Debt Pip Visual ----

  _showDebtPip(enemy, stackCount) {
    // Show a small orange number above the enemy to indicate stack count
    if (!enemy?.active) return;

    // Remove old pip if any
    const oldPip = enemy.getData('debtPip');
    if (oldPip && oldPip.scene) oldPip.destroy();

    const pip = this.scene.add.text(enemy.x, enemy.y - 36, `DEBT ×${stackCount}`, {
      fontFamily: 'Arial',
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#FF2222',
      stroke: '#000000',
      strokeThickness: 2,
    }).setOrigin(0.5).setDepth(20);

    enemy.setData('debtPip', pip);

    // Pip persists until the enemy is hit and debt is collected.
    // (Removed auto-fade so players can see the charge is still active.)
  }

  // ---- Private: weaponHit event listener ----

  _bindHitListener() {
    this.scene.events.on('weaponHit', this._onWeaponHit, this);
  }

  _onWeaponHit({ enemy } = {}) {
    if (!enemy?.active) return;
    const stacks = enemy.getData('debtStacks') || 0;
    if (stacks <= 0) return;

    const level = this.level;

    // L3: BANKRUPTCY check — stacks × dmg > 300% of enemy maxHP → AoE burst
    if (level >= 3) {
      const maxHP = enemy.getData('debtMaxHP') || 10;
      const totalDebt = stacks * DEBT_DMG_PER_STACK;
      if (totalDebt > BANKRUPTCY_THRESHOLD * maxHP) {
        this._triggerBankruptcy(enemy);
        return;
      }
    }

    // Standard collection: burst damage to the hit enemy
    const damage = stacks * DEBT_DMG_PER_STACK;
    this._dealDamage(enemy, damage);
    enemy.setData('debtStacks', 0);

    // Remove pip
    const pip = enemy.getData('debtPip');
    if (pip && pip.scene) pip.destroy();
    enemy.setData('debtPip', null);

    // "DEBT BURST!" visual so player knows the charge fired
    if (enemy.active) {
      const burst = this.scene.add.text(enemy.x, enemy.y - 52, `DEBT BURST! +${damage}`, {
        fontFamily: 'Arial', fontSize: '17px', fontStyle: 'bold',
        color: '#FF4444', stroke: '#000000', strokeThickness: 2,
      }).setOrigin(0.5).setDepth(25);
      this.scene.tweens.add({
        targets: burst, y: enemy.y - 110, alpha: 0, duration: 700,
        onComplete: () => { if (burst.scene) burst.destroy(); },
      });
    }

    // L2+: Also collect from enemies within 100px
    if (level >= 2) {
      this._collectNearby(enemy);
    }

    this.scene.events.emit('debtCollected', { enemy, damage });
  }

  _collectNearby(sourceEnemy) {
    const enemies = this.scene.enemies?.getChildren?.() || [];
    for (const e of enemies) {
      if (!e.active || e === sourceEnemy) continue;
      const dx = e.x - sourceEnemy.x;
      const dy = e.y - sourceEnemy.y;
      if (Math.sqrt(dx * dx + dy * dy) > COLLECTION_RADIUS_L2) continue;

      const stacks = e.getData('debtStacks') || 0;
      if (stacks <= 0) continue;

      const dmg = stacks * DEBT_DMG_PER_STACK;
      this._dealDamage(e, dmg);
      e.setData('debtStacks', 0);

      const pip = e.getData('debtPip');
      if (pip && pip.scene) pip.destroy();
      e.setData('debtPip', null);

      this.scene.events.emit('debtCollected', { enemy: e, damage: dmg });
    }
  }

  _triggerBankruptcy(epicenter) {
    // Clear stacks on epicenter first
    epicenter.setData('debtStacks', 0);
    const pip = epicenter.getData('debtPip');
    if (pip && pip.scene) pip.destroy();
    epicenter.setData('debtPip', null);

    // Visual: expanding white ring
    const ring = this.scene.add.graphics();
    ring.setDepth(25);
    ring.lineStyle(4, 0xFFFF00, 1.0);
    ring.strokeCircle(epicenter.x, epicenter.y, 10);

    this.scene.tweens.add({
      targets: ring,
      alpha: 0,
      duration: 600,
      onUpdate: (tween) => {
        if (!ring.scene) return;
        const progress = tween.progress;
        const r = 10 + (BANKRUPTCY_RADIUS - 10) * progress;
        ring.clear();
        ring.lineStyle(4, 0xFFFF00, 1.0 - progress);
        ring.strokeCircle(epicenter.x, epicenter.y, r);
      },
      onComplete: () => { if (ring.scene) ring.destroy(); },
    });

    // Flash BANKRUPTCY! text
    const txt = this.scene.add.text(epicenter.x, epicenter.y - 50, 'BANKRUPTCY!', {
      fontFamily: 'Arial',
      fontSize: '28px',
      color: '#FF6600',
      stroke: '#000000',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(30);

    this.scene.tweens.add({
      targets: txt,
      y: epicenter.y - 120,
      alpha: 0,
      duration: 1000,
      onComplete: () => { if (txt.scene) txt.destroy(); },
    });

    // AoE damage to all enemies within BANKRUPTCY_RADIUS
    const enemies = this.scene.enemies?.getChildren?.() || [];
    for (const e of enemies) {
      if (!e.active) continue;
      const dx = e.x - epicenter.x;
      const dy = e.y - epicenter.y;
      if (Math.sqrt(dx * dx + dy * dy) > BANKRUPTCY_RADIUS) continue;
      this._dealDamage(e, BANKRUPTCY_DMG);
    }

    this.scene.events.emit('debtCollected', { enemy: epicenter, damage: BANKRUPTCY_DMG });
  }

  // ---- Private: damage helper ----

  _dealDamage(enemy, damage) {
    if (!enemy?.active) return;
    const currentHP = enemy.getData('hp') || 0;
    const newHP = currentHP - damage;

    if (newHP <= 0) {
      killEnemy(this.scene, enemy);
    } else {
      enemy.setData('hp', newHP);
      // Show floating text for burst damage
      if (this.scene.showFloatingText) {
        this.scene.showFloatingText(enemy.x, enemy.y - 20, `${damage}`, '#FF8800');
      }
    }
  }

  // ---- Private: cleanup ----

  _destroyInvoice(invoice) {
    invoice.alive = false;
    if (invoice.gfx && invoice.gfx.scene) invoice.gfx.destroy();
  }

  _destroyAllInvoices() {
    for (const inv of this._invoices) {
      if (inv.gfx && inv.gfx.scene) inv.gfx.destroy();
    }
    this._invoices = [];
  }
}

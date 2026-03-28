/**
 * FloatingTextManager — Mega Bonk-style damage numbers.
 *
 * Every hit shows a number. Size and color scale with damage amount:
 *   1-10:   small white        (fodder chip damage)
 *   11-25:  medium yellow      (solid hits)
 *   26-50:  large orange       (heavy hits)
 *   51-100: xl red-orange      (devastating)
 *   100+:   xxl deep red       (nuke territory)
 *
 * Crits: gold with punch animation + "CRIT" prefix
 * Kills: same color tier but brief scale pop
 * Elite kills: gold text, larger
 *
 * Numbers scatter randomly (±30px) to avoid overlap.
 * Pool of 50 pre-allocated Text objects. Silent discard when full.
 */

const POOL_SIZE = 120;

// Damage → visual tier mapping
function getTier(damage) {
  const d = Math.abs(damage);
  if (d >= 100) return { fontSize: 52, color: '#ff2244', stroke: '#440000' };
  if (d >= 51)  return { fontSize: 46, color: '#ff5522', stroke: '#441100' };
  if (d >= 26)  return { fontSize: 40, color: '#ffaa33', stroke: '#442200' };
  if (d >= 11)  return { fontSize: 34, color: '#ffee44', stroke: '#333300' };
  return              { fontSize: 28, color: '#ffffff', stroke: '#222222' };
}

/**
 * Format large damage values into compact K/M notation.
 */
function formatDamage(value) {
  const abs = Math.abs(value);
  if (abs >= 1000000) return `${(abs / 1000000).toFixed(1)}M`;
  if (abs >= 10000) return `${Math.round(abs / 1000)}K`;
  if (abs >= 1000) return `${(abs / 1000).toFixed(1)}K`;
  return `${Math.round(abs)}`;
}

export class FloatingTextManager {
  constructor(scene) {
    this._scene = scene;
    this._pool = [];

    const baseStyle = {
      fontFamily: 'Arial Black, Arial',
      fontSize: '24px',
      color: '#ffffff',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    };

    for (let i = 0; i < POOL_SIZE; i++) {
      const text = scene.add
        .text(0, 0, '', baseStyle)
        .setOrigin(0.5)
        .setDepth(200)
        .setActive(false)
        .setVisible(false);

      this._pool.push({ text, inUse: false });
    }
  }

  /**
   * Get a free slot from the pool.
   * @returns {{ text: Phaser.GameObjects.Text, inUse: boolean } | null}
   */
  _getSlot() {
    const slot = this._pool.find(s => !s.inUse);
    if (!slot) return null;
    slot.inUse = true;
    return slot;
  }

  /**
   * Core animation: float up + fade out with random scatter and horizontal drift.
   * FEEL-04: 600ms rise, 40px vertical, gentle x drift for organic movement.
   */
  _animate(slot, x, y, { rise = 50, duration = 400, delay = 0, punch = false, punchScale = 1.8 } = {}) {
    const t = slot.text;
    // Random horizontal scatter to avoid stacking
    const scatter = (Math.random() - 0.5) * 60;
    t.setPosition(x + scatter, y);
    t.setAlpha(1);
    t.setActive(true).setVisible(true);

    const doRise = () => {
      // Slight random horizontal drift during rise for organic feel
      const xDrift = Phaser.Math.Between(-10, 10);
      this._scene.tweens.add({
        targets: t,
        x: t.x + xDrift,
        y: t.y - rise,
        alpha: 0,
        duration,
        ease: 'Quad.easeOut',
        onComplete: () => {
          t.setActive(false).setVisible(false);
          slot.inUse = false;
        },
      });
    };

    if (punch) {
      // Punch: scale up briefly then shrink, then rise+fade
      const origScaleX = t.scaleX;
      const origScaleY = t.scaleY;
      t.setScale(origScaleX * punchScale, origScaleY * punchScale);
      this._scene.tweens.add({
        targets: t,
        scaleX: origScaleX,
        scaleY: origScaleY,
        duration: 100,
        ease: 'Back.easeOut',
        onComplete: doRise,
      });
    } else {
      if (delay > 0) {
        this._scene.time.delayedCall(delay, doRise);
      } else {
        doRise();
      }
    }
  }

  /**
   * Spawn a floating damage number for kills, crits, and elite kills.
   * @param {number} x
   * @param {number} y
   * @param {number|string} value - Raw damage number
   * @param {'kill'|'crit'|'elite'} type
   * @param {number} [rapidHits=0] - Unused (kept for backward compat)
   */
  spawn(x, y, value, type, rapidHits = 0) {
    const slot = this._getSlot();
    if (!slot) return;
    const t = slot.text;

    const numVal = typeof value === 'number' ? value : parseInt(value) || 0;
    const tier = getTier(numVal);
    const raw = typeof value === 'number' ? formatDamage(value) : value;

    if (type === 'crit') {
      // Crits: gold, much larger, punch animation — must feel impactful
      t.setText(`CRIT ${raw}!`);
      t.setFontSize(Math.max(tier.fontSize + 14, 36));
      t.setColor('#ffdd00');
      t.setStroke('#664400', 5);
      t.setScale(1);
      this._animate(slot, x, y, { rise: 80, duration: 600, punch: true, punchScale: 2.0 });
    } else if (type === 'elite') {
      // Elite kills: gold, big pop
      t.setText(raw);
      t.setFontSize(Math.max(tier.fontSize + 6, 28));
      t.setColor('#ffd700');
      t.setStroke('#553300', 4);
      t.setScale(1);
      this._animate(slot, x, y, { rise: 70, duration: 550, punch: true, punchScale: 1.5 });
    } else {
      // Regular kill: tier color but with a brief scale pop
      t.setText(raw);
      t.setFontSize(tier.fontSize + 4);
      t.setColor(tier.color);
      t.setStroke(tier.stroke, 3);
      t.setScale(1);
      // FEEL-04: 600ms consistent fade across all damage number types
      this._animate(slot, x, y, { rise: 55, duration: 600, punch: true, punchScale: 1.3 });
    }
  }

  /**
   * Spawn a hit number for non-kill, non-crit hits.
   * Mega Bonk style: every hit visible, sized by damage.
   *
   * @param {number} x
   * @param {number} y
   * @param {number} damage
   */
  spawnHit(x, y, damage) {
    const slot = this._getSlot();
    if (!slot) return;
    const t = slot.text;

    const tier = getTier(damage);
    t.setText(formatDamage(damage));
    t.setFontSize(tier.fontSize);
    t.setColor(tier.color);
    t.setStroke(tier.stroke, 3);
    t.setScale(1);
    t.setAlpha(1);

    // FEEL-04: 40px rise over 600ms with fade and x drift
    this._animate(slot, x, y, { rise: 40, duration: 600 });
  }

  /**
   * Spawn a staggered damage number for AOE hits.
   * The 35ms per-index delay prevents all AOE numbers from overlapping
   * when 5+ enemies are hit simultaneously (FEEL-04 spec).
   *
   * @param {number} x
   * @param {number} y
   * @param {number} damage
   * @param {number} staggerIndex - 0-based index within the AOE burst (0, 1, 2, ...)
   */
  spawnHitStaggered(x, y, damage, staggerIndex) {
    if (staggerIndex <= 0) {
      // First hit — no delay
      this.spawnHit(x, y, damage);
      return;
    }
    // Stagger subsequent hits by 35ms each to spread them visually
    this._scene.time.delayedCall(staggerIndex * 35, () => {
      this.spawnHit(x, y, damage);
    });
  }

  /**
   * Reset all pool slots — call from GameScene shutdown.
   */
  reset() {
    for (const slot of this._pool) {
      slot.inUse = false;
      slot.text.setActive(false).setVisible(false);
    }
  }
}

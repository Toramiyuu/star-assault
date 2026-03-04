/**
 * FloatingTextManager — pool of 16 pre-allocated Text objects for damage numbers.
 *
 * Spawn rules (strict):
 *   - Enemy killed (any): always spawn (white/yellow/gold depending on type)
 *   - Enemy survived + isCrit=true: spawn yellow crit number
 *   - Enemy survived + isCrit=false: spawn soft green hit number (spawnHit)
 *
 * Pool silently discards calls when all 16 slots are in use.
 * Expanded from 8 to 16 slots to handle 40-weapon auto-fire density.
 */
export class FloatingTextManager {
  constructor(scene) {
    this._scene = scene;
    this._pool = [];

    const baseStyle = {
      fontFamily: 'Arial Black, Arial',
      fontSize: '32px',
      color: '#ffffff',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 3,
    };

    for (let i = 0; i < 16; i++) {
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
   * Spawn a floating damage number.
   * @param {number} x - World x position (enemy center)
   * @param {number} y - World y position (enemy center)
   * @param {string} value - Formatted string, e.g. "-42"
   * @param {'kill'|'crit'|'elite'} type
   * @param {number} [rapidHits=0] - Sustained rapid-fire hit count (0-8+); scales size+redness
   */
  spawn(x, y, value, type, rapidHits = 0) {
    // Find first free slot
    const slot = this._pool.find(s => !s.inUse);
    if (!slot) return; // Pool full — silent discard

    slot.inUse = true;

    const t = slot.text;

    // Configure appearance by type
    let color, scale;
    if (type === 'crit') {
      color = '#ffff00';
      scale = 1.5;
    } else if (type === 'elite') {
      color = '#ffd700';
      scale = 1.25;
    } else {
      // 'kill'
      color = '#ffffff';
      scale = 1.0;
    }

    // Rapid-fire scaling — only for non-crit, non-elite hits (sustained fire feedback)
    const rh = Math.min(rapidHits, 8);
    if (rh > 0 && type !== 'crit' && type !== 'elite') {
      // Scale grows by +0.1 per hit, max +0.8 (scale 1.8 at 8 hits)
      scale += rh * 0.1;
      // Color lerps from white toward deep red-orange as hits accumulate
      const greenBlue = Math.floor(255 - (rh / 8) * 200);
      color = `#ff${greenBlue.toString(16).padStart(2, '0')}${Math.max(0, greenBlue - 50).toString(16).padStart(2, '0')}`;
    }

    t.setText(value);
    t.setColor(color);
    t.setScale(scale);
    t.setPosition(x, y - 20);
    t.setAlpha(1);
    t.setActive(true).setVisible(true);

    const riseFade = () => {
      this._scene.tweens.add({
        targets: t,
        y: t.y - 80,
        alpha: 0,
        scaleX: 0.7,
        scaleY: 0.7,
        duration: 600,
        ease: 'Linear',
        onComplete: () => {
          t.setActive(false).setVisible(false);
          slot.inUse = false;
        },
      });
    };

    if (type === 'crit') {
      // Punch: scale from 1.5 down to 1.0 over 80ms, then start rise+fade
      this._scene.tweens.add({
        targets: t,
        scaleX: 1.0,
        scaleY: 1.0,
        duration: 80,
        ease: 'Quad.easeOut',
        onComplete: riseFade,
      });
    } else {
      riseFade();
    }
  }

  /**
   * Spawn a reduced-opacity hit number for non-kill, non-crit hits.
   * Called for every weapon hit where the enemy survives and the hit is not a crit.
   * Smaller and softer than kill/crit numbers to avoid overwhelming the screen
   * during 40-weapon auto-fire.
   *
   * @param {number} x - World x position
   * @param {number} y - World y position
   * @param {number} damage - Raw damage value
   */
  spawnHit(x, y, damage) {
    const slot = this._pool.find(s => !s.inUse);
    if (!slot) return; // Pool exhausted — skip silently (no fallback creation)

    slot.inUse = true;
    const t = slot.text;

    t.setText(Math.round(damage));
    t.setPosition(x, y);
    t.setFontSize(26); // smaller than kill (32px) or crit
    t.setColor('#aaffaa'); // soft green for non-kill hits
    t.setScale(1.0);
    t.setAlpha(0.55); // reduced opacity — not as prominent as kill numbers
    t.setActive(true).setVisible(true);

    this._scene.tweens.add({
      targets: t,
      y: y - 35,
      alpha: 0,
      duration: 700,
      ease: 'Quad.easeOut',
      onComplete: () => {
        t.setActive(false).setVisible(false);
        slot.inUse = false;
      },
    });
  }

  /**
   * Reset all pool slots — call from GameScene shutdown to prevent stale state
   * after scene restarts.
   */
  reset() {
    for (const slot of this._pool) {
      slot.inUse = false;
      slot.text.setActive(false).setVisible(false);
    }
  }
}

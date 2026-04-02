import { GAME } from '../config/constants.js';
import { WEAPON_CONFIGS, WEAPON_STATS } from '../config/weapons.js';
import { UPGRADES } from '../config/upgrades.js';

const PAUSE_DEPTH   = 500; // above all game objects but below floating text
const OVERLAY_ALPHA = 0.82;
const PANEL_W       = 600;
const PANEL_H       = 800;
const SLIDER_W      = 400;
const SLIDER_H      = 12;
const KNOB_R        = 18;

export class PauseMenu {
  constructor(scene, audioManager) {
    this._scene  = scene;
    this._audio  = audioManager;
    this._active = false;
    this._objects = []; // all display objects — destroyed on hide()
    this._draggingSlider = null; // { key, trackX, onMove }
  }

  // ─── Public API ────────────────────────────────────────────────────────────

  show() {
    if (this._active) return;
    this._active = true;
    this._audio?.playSFX('ui_pause_in');

    // Pause game logic (same pattern as UpgradeCardUI)
    this._scene.physics.pause();
    this._scene.upgradePaused = true;
    // Note: do NOT pause this._scene.time — tweens for music ducking must keep running

    this._buildUI();
  }

  hide() {
    if (!this._active) return;
    this._active = false;
    this._audio?.playSFX('ui_pause_out');

    // Resume game
    this._scene.physics.resume();
    this._scene.upgradePaused = false;

    // Remove global pointermove/pointerup listeners for slider dragging
    if (this._onPointerMove) {
      this._scene.input.off('pointermove', this._onPointerMove);
      this._onPointerMove = null;
    }
    if (this._onPointerUp) {
      this._scene.input.off('pointerup', this._onPointerUp);
      this._onPointerUp = null;
    }

    // Destroy all UI objects
    this._objects.forEach(o => o?.destroy?.());
    this._objects = [];
    this._draggingSlider = null;
  }

  get isActive() {
    return this._active;
  }

  // ─── Static utility ────────────────────────────────────────────────────────

  static loadFromLocalStorage(audioManager) {
    const parse = (key, def) => {
      const v = parseFloat(localStorage.getItem(key));
      return isNaN(v) ? def : Math.min(1, Math.max(0, v));
    };
    audioManager._sfxVolume   = parse('sa_sfx_vol',   1.0);
    audioManager._musicVolume = parse('sa_music_vol', 1.0);
  }

  // ─── Private: UI construction ──────────────────────────────────────────────

  _buildUI() {
    const scene   = this._scene;
    const cx      = GAME.WIDTH  / 2;
    const cy      = GAME.HEIGHT / 2;
    const panelX  = (GAME.WIDTH  - PANEL_W) / 2;

    // Clamp panel to screen — if panel is taller than screen, pin to top
    const panelY  = Math.max(20, (GAME.HEIGHT - PANEL_H) / 2);

    // Fullscreen dark overlay — setInteractive() blocks clicks reaching game objects
    const overlay = scene.add.rectangle(cx, cy, GAME.WIDTH, GAME.HEIGHT, 0x000000, OVERLAY_ALPHA)
      .setDepth(PAUSE_DEPTH)
      .setScrollFactor(0)
      .setInteractive();
    this._objects.push(overlay);

    // Panel background
    const panel = scene.add.graphics()
      .setDepth(PAUSE_DEPTH + 1)
      .setScrollFactor(0);
    panel.fillStyle(0x1a1a2e, 0.96);
    panel.fillRoundedRect(panelX, panelY, PANEL_W, PANEL_H, 16);
    panel.lineStyle(2, 0x4466aa, 0.9);
    panel.strokeRoundedRect(panelX, panelY, PANEL_W, PANEL_H, 16);
    this._objects.push(panel);

    // "PAUSED" title
    const title = scene.add.text(cx, panelY + 46, 'PAUSED', {
      fontFamily: 'Arial',
      fontSize:   '64px',
      color:      '#ffffff',
      fontStyle:  'bold',
    }).setOrigin(0.5, 0.5)
      .setDepth(PAUSE_DEPTH + 2)
      .setScrollFactor(0);
    this._objects.push(title);

    // Two sliders — SFX and Music (voice removed)
    const sliderStartY = panelY + 130;
    const sliderSpacing = 90;

    this._buildSlider('SFX',   'sfx',   sliderStartY);
    this._buildSlider('MUSIC', 'music', sliderStartY + sliderSpacing);

    // Stats panel — below sliders
    const statsStartY = sliderStartY + 2 * sliderSpacing + 20;
    const weaponsStartY = this._buildStatsPanel(statsStartY);

    // Weapons section
    const pickupsStartY = this._buildWeaponsPanel(weaponsStartY);

    // Pickups section
    this._buildPickupsPanel(pickupsStartY);

    // Resume button — anchored to bottom of panel
    const btnY   = panelY + PANEL_H - 46;
    const btnText = this._scene.add.text(cx, btnY, '[ RESUME ]', {
      fontFamily: 'Arial',
      fontSize:   '42px',
      color:      '#44ff88',
      fontStyle:  'bold',
    }).setOrigin(0.5, 0.5)
      .setDepth(PAUSE_DEPTH + 2)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });

    btnText.on('pointerover',  () => {
      btnText.setColor('#88ffaa');
      this._audio?.playSFX('ui_button_hover');
    });
    btnText.on('pointerout',   () => btnText.setColor('#44ff88'));
    btnText.on('pointerdown',  () => { this._audio?.playUIClick?.(); this.hide(); });
    this._objects.push(btnText);

    // Global pointer listeners for slider dragging
    this._onPointerMove = (pointer) => {
      if (!this._draggingSlider) return;
      const { key, trackLeftX, redraw } = this._draggingSlider;
      const relX = pointer.x - trackLeftX;
      const v    = Math.min(1, Math.max(0, relX / SLIDER_W));
      this._applyVolume(key, v);
      redraw(v);
      this._saveVolumes();
    };

    this._onPointerUp = () => {
      this._draggingSlider = null;
    };

    scene.input.on('pointermove', this._onPointerMove);
    scene.input.on('pointerup',   this._onPointerUp);
  }

  // ─── Stats Panel ──────────────────────────────────────────────────────────

  _buildStatsPanel(topY) {
    const scene = this._scene;
    const cx    = GAME.WIDTH / 2;
    const depth = PAUSE_DEPTH + 2;
    const leftX = cx - PANEL_W / 2 + 28;

    // Divider
    const divGfx = scene.add.graphics().setDepth(depth).setScrollFactor(0);
    divGfx.lineStyle(1, 0x4466aa, 0.5);
    divGfx.lineBetween(leftX, topY, cx + PANEL_W / 2 - 28, topY);
    this._objects.push(divGfx);

    this._objects.push(
      scene.add.text(cx, topY + 14, 'PLAYER STATS', {
        fontFamily: 'Arial', fontSize: '22px', color: '#aaaacc', fontStyle: 'bold',
      }).setOrigin(0.5, 0).setDepth(depth).setScrollFactor(0)
    );

    let y = topY + 48;
    const stats = scene.playerStats;
    const ROW_H = 30;

    const statLines = [
      this._statLine('HP', Math.round(scene.hp || 0), Math.round(scene.playerMaxHP || 100),
        stats?.getDefault('playerMaxHP') || 100, 'playerMaxHP'),
      this._statLine('Shield', Math.round(scene.playerShieldCurrent || 0), Math.round(scene.playerShield || 0),
        stats?.getDefault('playerShield') || 50, 'playerShield'),
      this._statSimple('Damage', Math.round(scene.playerDamage || 10),
        stats?.getDefault('playerDamage') || 10),
      this._statSimple('Speed', Math.round(scene.playerSpeed || 450),
        stats?.getDefault('playerSpeed') || 450),
      this._statPercent('Crit', scene.playerCrit || 0.05,
        stats?.getDefault('playerCrit') || 0.05),
      this._statSimple('HP Regen', Math.round(scene.playerHPRegen || 10),
        stats?.getDefault('playerHPRegen') || 10, '/min'),
    ];

    statLines.forEach(({ label, display }) => {
      // Label
      this._objects.push(
        scene.add.text(leftX, y, label, {
          fontFamily: 'Arial', fontSize: '20px', color: '#8899aa',
        }).setOrigin(0, 0).setDepth(depth).setScrollFactor(0)
      );
      // Value
      this._objects.push(
        scene.add.text(cx + PANEL_W / 2 - 28, y, display, {
          fontFamily: 'Arial', fontSize: '20px', color: '#ffffff',
        }).setOrigin(1, 0).setDepth(depth).setScrollFactor(0)
      );
      y += ROW_H;
    });

    return y + 8;
  }

  _statLine(label, current, max, base, statKey) {
    const bonus = max - base;
    let display = `${current}/${max}`;
    if (bonus > 0) display += `  (base ${base}, +${bonus})`;
    return { label, display };
  }

  _statSimple(label, current, base, suffix = '') {
    const bonus = current - base;
    let display = `${current}${suffix}`;
    if (bonus > 0) display += `  (base ${base}, +${bonus})`;
    else if (bonus < 0) display += `  (base ${base}, ${bonus})`;
    return { label, display };
  }

  _statPercent(label, current, base) {
    const curPct = Math.round(current * 100);
    const basePct = Math.round(base * 100);
    const bonus = curPct - basePct;
    let display = `${curPct}%`;
    if (bonus > 0) display += `  (base ${basePct}%, +${bonus}%)`;
    return { label, display };
  }

  // ─── Weapons Panel ────────────────────────────────────────────────────────

  _buildWeaponsPanel(topY) {
    const scene = this._scene;
    const cx    = GAME.WIDTH / 2;
    const depth = PAUSE_DEPTH + 2;
    const leftX = cx - PANEL_W / 2 + 28;

    // Divider
    const divGfx = scene.add.graphics().setDepth(depth).setScrollFactor(0);
    divGfx.lineStyle(1, 0x4466aa, 0.5);
    divGfx.lineBetween(leftX, topY, cx + PANEL_W / 2 - 28, topY);
    this._objects.push(divGfx);

    this._objects.push(
      scene.add.text(cx, topY + 14, 'WEAPONS', {
        fontFamily: 'Arial', fontSize: '22px', color: '#aaaacc', fontStyle: 'bold',
      }).setOrigin(0.5, 0).setDepth(depth).setScrollFactor(0)
    );

    let y = topY + 48;

    const loadout = scene.upgradeManager?.getLoadout?.() ?? {};
    const weaponEntries = Object.entries(loadout.weapons || {});

    if (weaponEntries.length === 0) {
      this._objects.push(
        scene.add.text(cx, y, '— no weapons equipped —', {
          fontFamily: 'Arial', fontSize: '18px', color: '#555566', fontStyle: 'italic',
        }).setOrigin(0.5, 0).setDepth(depth).setScrollFactor(0)
      );
      y += 36;
    } else {
      weaponEntries.forEach(([id, level]) => {
        const cfg  = WEAPON_CONFIGS[id];
        const name = cfg?.name ?? id;

        // Weapon name + LV
        this._objects.push(
          scene.add.text(leftX, y, `${name}  LV ${level}`, {
            fontFamily: 'Arial', fontSize: '20px', color: '#ffffff', fontStyle: 'bold',
          }).setOrigin(0, 0).setDepth(depth).setScrollFactor(0)
        );

        // 3-pip level bar
        const pipGfx = scene.add.graphics().setDepth(depth).setScrollFactor(0);
        const pipStartX = cx + PANEL_W / 2 - 28 - 3 * 16;
        for (let p = 0; p < 3; p++) {
          pipGfx.fillStyle(p < level ? 0xFFD700 : 0x444444, 1);
          pipGfx.fillCircle(pipStartX + p * 16, y + 10, 6);
        }
        this._objects.push(pipGfx);

        y += 26;

        // Damage info line from WEAPON_STATS
        const ws = WEAPON_STATS?.[id];
        if (ws && ws.levels[level - 1]) {
          const lv = ws.levels[level - 1];
          const parts = [`${lv.dmg} DMG`];
          if (lv.interval > 0) parts.push(`${lv.interval}s`);
          if (lv.special) parts.push(lv.special);
          this._objects.push(
            scene.add.text(leftX + 12, y, parts.join('  |  '), {
              fontFamily: 'Arial', fontSize: '17px', color: '#6688aa',
            }).setOrigin(0, 0).setDepth(depth).setScrollFactor(0)
          );
          y += 24;
        }

        y += 8;
      });
    }

    return y;
  }

  // ─── Pickups Panel ────────────────────────────────────────────────────────

  _buildPickupsPanel(topY) {
    const scene = this._scene;
    const cx    = GAME.WIDTH / 2;
    const depth = PAUSE_DEPTH + 2;
    const leftX = cx - PANEL_W / 2 + 28;

    // Get owned passive upgrades (non-weapon)
    const owned = scene.upgradeManager?.ownedUpgrades;
    if (!owned || owned.size === 0) return;

    const passiveEntries = [];
    for (const [id, level] of owned) {
      if (id.startsWith('W')) continue; // skip weapons — shown above
      if (id.startsWith('META-')) continue; // skip meta rewards
      const upg = UPGRADES.find(u => u.id === id);
      if (!upg) continue;
      passiveEntries.push({ id, level, name: upg.name });
    }

    if (passiveEntries.length === 0) return;

    // Divider
    const divGfx = scene.add.graphics().setDepth(depth).setScrollFactor(0);
    divGfx.lineStyle(1, 0x4466aa, 0.3);
    divGfx.lineBetween(leftX, topY, cx + PANEL_W / 2 - 28, topY);
    this._objects.push(divGfx);

    this._objects.push(
      scene.add.text(cx, topY + 10, 'UPGRADES', {
        fontFamily: 'Arial', fontSize: '20px', color: '#aaaacc', fontStyle: 'bold',
      }).setOrigin(0.5, 0).setDepth(depth).setScrollFactor(0)
    );

    let y = topY + 40;
    passiveEntries.forEach(({ name, level }) => {
      this._objects.push(
        scene.add.text(leftX, y, `${name}  LV ${level}`, {
          fontFamily: 'Arial', fontSize: '17px', color: '#88ccff',
        }).setOrigin(0, 0).setDepth(depth).setScrollFactor(0)
      );
      y += 28;
    });
  }

  _buildSlider(label, volumeKey, centerY) {
    const scene   = this._scene;
    const cx      = GAME.WIDTH / 2;
    const trackX  = cx - SLIDER_W / 2; // left edge of track
    const depth   = PAUSE_DEPTH + 2;

    const currentVol = this._audio['_' + volumeKey + 'Volume'] ?? 1.0;

    // Label text (left of panel)
    const labelText = scene.add.text(cx - SLIDER_W / 2 - 10, centerY, label, {
      fontFamily: 'Arial',
      fontSize:   '32px',
      color:      '#aaaacc',
      fontStyle:  'bold',
    }).setOrigin(1, 0.5)
      .setDepth(depth)
      .setScrollFactor(0);
    this._objects.push(labelText);

    // Track graphics (redrawn on drag)
    const gfx = scene.add.graphics()
      .setDepth(depth)
      .setScrollFactor(0);
    this._objects.push(gfx);

    // Value text (right of track)
    const valText = scene.add.text(cx + SLIDER_W / 2 + 14, centerY, Math.round(currentVol * 100) + '%', {
      fontFamily: 'Arial',
      fontSize:   '28px',
      color:      '#ffffff',
    }).setOrigin(0, 0.5)
      .setDepth(depth)
      .setScrollFactor(0);
    this._objects.push(valText);

    // Draw track + knob helper
    const redraw = (v) => {
      gfx.clear();

      // Track background
      gfx.fillStyle(0x444466, 0.8);
      gfx.fillRect(trackX, centerY - SLIDER_H / 2, SLIDER_W, SLIDER_H);

      // Active fill
      gfx.fillStyle(0x4488ff, 1.0);
      gfx.fillRect(trackX, centerY - SLIDER_H / 2, v * SLIDER_W, SLIDER_H);

      // Knob
      const knobX = trackX + v * SLIDER_W;
      gfx.fillStyle(0xffffff, 1.0);
      gfx.fillCircle(knobX, centerY, KNOB_R);
      gfx.fillStyle(0x4488ff, 1.0);
      gfx.fillCircle(knobX, centerY, KNOB_R - 5);

      // Update value text
      valText.setText(Math.round(v * 100) + '%');
    };

    redraw(currentVol);

    // Hit zone — interactive zone over the whole track (wider than visual for touch)
    const hitH  = KNOB_R * 2 + 10;
    const zone  = scene.add.zone(cx, centerY, SLIDER_W + KNOB_R * 2, hitH)
      .setDepth(depth + 1)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true, draggable: false });

    zone.on('pointerdown', (pointer) => {
      this._draggingSlider = { key: volumeKey, trackLeftX: trackX, redraw };
      // Apply immediately on click
      const relX = pointer.x - trackX;
      const v    = Math.min(1, Math.max(0, relX / SLIDER_W));
      this._applyVolume(volumeKey, v);
      redraw(v);
      this._saveVolumes();
    });

    this._objects.push(zone);
  }

  // ─── Private: audio + persistence ──────────────────────────────────────────

  _applyVolume(key, v) {
    if (key === 'sfx')   this._audio.setSFXVolume(v);
    if (key === 'music') this._audio.setMusicVolume(v);
  }

  _saveVolumes() {
    try {
      localStorage.setItem('sa_sfx_vol',   String(this._audio._sfxVolume));
      localStorage.setItem('sa_music_vol', String(this._audio._musicVolume));
    } catch {
      // localStorage unavailable — no-op
    }
  }
}

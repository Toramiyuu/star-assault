import { GAME } from '../config/constants.js';

const PAUSE_DEPTH   = 500; // above all game objects but below floating text
const OVERLAY_ALPHA = 0.82;
const PANEL_W       = 740;
const PANEL_H       = 900;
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

    // Pause game logic (same pattern as UpgradeCardUI)
    this._scene.physics.pause();
    this._scene.upgradePaused = true;
    // Note: do NOT pause this._scene.time — tweens for music ducking must keep running

    this._buildUI();
  }

  hide() {
    if (!this._active) return;
    this._active = false;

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

  /**
   * Load saved volume preferences from localStorage into audioManager.
   * AudioManager.init() already does this, but calling again is safe (idempotent).
   */
  static loadFromLocalStorage(audioManager) {
    const parse = (key, def) => {
      const v = parseFloat(localStorage.getItem(key));
      return isNaN(v) ? def : Math.min(1, Math.max(0, v));
    };
    audioManager._sfxVolume   = parse('sa_sfx_vol',   1.0);
    audioManager._musicVolume = parse('sa_music_vol', 1.0);
    audioManager._voiceVolume = parse('sa_voice_vol', 1.0);
  }

  // ─── Private: UI construction ──────────────────────────────────────────────

  _buildUI() {
    const scene   = this._scene;
    const cx      = GAME.WIDTH  / 2;
    const cy      = GAME.HEIGHT / 2;
    const panelX  = (GAME.WIDTH  - PANEL_W) / 2;
    const panelY  = (GAME.HEIGHT - PANEL_H) / 2;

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
    const title = scene.add.text(cx, panelY + 56, 'PAUSED', {
      fontFamily: 'Arial',
      fontSize:   '72px',
      color:      '#ffffff',
      fontStyle:  'bold',
    }).setOrigin(0.5, 0.5)
      .setDepth(PAUSE_DEPTH + 2)
      .setScrollFactor(0);
    this._objects.push(title);

    // Three sliders — stacked vertically inside the panel
    const sliderStartY = panelY + 170;
    const sliderSpacing = 110;

    this._buildSlider('SFX',   'sfx',   sliderStartY + 0 * sliderSpacing);
    this._buildSlider('MUSIC', 'music', sliderStartY + 1 * sliderSpacing);
    this._buildSlider('VOICE', 'voice', sliderStartY + 2 * sliderSpacing);

    // Loadout panel — below volume sliders
    const loadoutStartY = panelY + 170 + 3 * 110 + 30; // after 3 sliders + 30px gap
    this._buildLoadout(loadoutStartY);

    // Resume button
    const btnY   = panelY + PANEL_H - 52;
    const btnText = this._scene.add.text(cx, btnY, '[ RESUME ]', {
      fontFamily: 'Arial',
      fontSize:   '42px',
      color:      '#44ff88',
      fontStyle:  'bold',
    }).setOrigin(0.5, 0.5)
      .setDepth(PAUSE_DEPTH + 2)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });

    btnText.on('pointerover',  () => btnText.setColor('#88ffaa'));
    btnText.on('pointerout',   () => btnText.setColor('#44ff88'));
    btnText.on('pointerdown',  () => this.hide());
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

  _buildLoadout(topY) {
    const scene  = this._scene;
    const cx     = GAME.WIDTH / 2;
    const depth  = PAUSE_DEPTH + 2;

    // Get current loadout from UpgradeManager
    const loadout = scene.upgradeManager?.getLoadout?.() ?? { kill: [], control: [], assist: [] };

    // Section divider line
    const divGfx = scene.add.graphics().setDepth(depth).setScrollFactor(0);
    divGfx.lineStyle(1, 0x4466aa, 0.5);
    divGfx.lineBetween(cx - PANEL_W / 2 + 20, topY, cx + PANEL_W / 2 - 20, topY);
    this._objects.push(divGfx);

    // Section title
    const sectionTitle = scene.add.text(cx, topY + 18, 'LOADOUT', {
      fontFamily: 'Arial', fontSize: '24px', color: '#aaaacc', fontStyle: 'bold',
    }).setOrigin(0.5, 0).setDepth(depth).setScrollFactor(0);
    this._objects.push(sectionTitle);

    // 3-column layout: Kill | Control | Assist
    const COL_W   = 220;
    const COL_GAP = 10;
    const colXs   = [
      cx - COL_W - COL_GAP / 2 - COL_W / 2,  // Kill column center
      cx,                                       // Control column center
      cx + COL_W + COL_GAP / 2 + COL_W / 2,  // Assist column center
    ];
    // Simpler: equal thirds of PANEL_W
    const colCenters = [
      cx - (PANEL_W / 2) + PANEL_W / 6,
      cx,
      cx + (PANEL_W / 2) - PANEL_W / 6,
    ];

    const HEADERS   = ['KILL', 'CONTROL', 'ASSIST'];
    const HDR_COLORS = ['#FF4444', '#44AAFF', '#44BBAA'];
    const CATEGORIES = ['kill', 'control', 'assist'];
    const headerY    = topY + 50;
    const rowStartY  = headerY + 38;
    const ROW_H      = 52;

    CATEGORIES.forEach((cat, ci) => {
      const hx = colCenters[ci];

      // Category header
      const hdr = scene.add.text(hx, headerY, HEADERS[ci], {
        fontFamily: 'Arial', fontSize: '20px', color: HDR_COLORS[ci], fontStyle: 'bold',
      }).setOrigin(0.5, 0).setDepth(depth).setScrollFactor(0);
      this._objects.push(hdr);

      const weapons = loadout[cat] || [];
      if (weapons.length === 0) {
        // Show 3 empty slot placeholders
        for (let row = 0; row < 3; row++) {
          const emptyTxt = scene.add.text(hx, rowStartY + row * ROW_H, '--- empty ---', {
            fontFamily: 'Arial', fontSize: '18px', color: '#555566', fontStyle: 'italic',
          }).setOrigin(0.5, 0).setDepth(depth).setScrollFactor(0);
          this._objects.push(emptyTxt);
        }
      } else {
        weapons.forEach((w, row) => {
          const rowY = rowStartY + row * ROW_H;
          // Weapon name
          const nameTxt = scene.add.text(hx, rowY, w.name, {
            fontFamily: 'Arial', fontSize: '18px', color: '#ffffff', fontStyle: 'bold',
            wordWrap: { width: PANEL_W / 3 - 10 },
          }).setOrigin(0.5, 0).setDepth(depth).setScrollFactor(0);
          this._objects.push(nameTxt);

          // Level pips — 3 circles (8px radius each) centered below name
          const pipGfx = scene.add.graphics().setDepth(depth).setScrollFactor(0);
          const maxLevel = 3;
          const pipR = 7;
          const pipSpacing = 20;
          const pipsW = maxLevel * pipR * 2 + (maxLevel - 1) * (pipSpacing - pipR * 2);
          const pipStartX = hx - pipsW / 2 + pipR;
          for (let p = 0; p < maxLevel; p++) {
            const px = pipStartX + p * pipSpacing;
            const py = rowY + 26;
            const filled = p < w.level;
            pipGfx.fillStyle(filled ? 0xFFFF44 : 0x444444, 1.0);
            pipGfx.fillCircle(px, py, pipR);
          }
          this._objects.push(pipGfx);
        });
      }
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
    if (key === 'voice') this._audio.setVoiceVolume(v);
  }

  _saveVolumes() {
    try {
      localStorage.setItem('sa_sfx_vol',   String(this._audio._sfxVolume));
      localStorage.setItem('sa_music_vol', String(this._audio._musicVolume));
      localStorage.setItem('sa_voice_vol', String(this._audio._voiceVolume));
    } catch {
      // localStorage unavailable — no-op
    }
  }
}

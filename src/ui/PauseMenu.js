import { GAME } from '../config/constants.js';
import { WEAPON_CONFIGS, WEAPON_STATS } from '../config/weapons.js';
import { UPGRADES } from '../config/upgrades.js';
import { PauseReason } from '../systems/PauseManager.js';
import { announceGameStatus, getReducedMotion, setReducedMotion } from '../systems/AccessibilitySettings.js';

const PAUSE_DEPTH   = 500; // above all game objects but below floating text
const OVERLAY_ALPHA = 0.82;
const PANEL_W       = 600;
const PANEL_H       = 1000;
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
    if (this._scene.pauseManager?.isPaused && !this._scene.pauseManager?.canUserResume) return;
    this._pauseToken = this._scene.pauseManager?.acquire(PauseReason.USER, { userOwned: true }) ?? null;
    if (!this._pauseToken) return;
    this._active = true;
    this._audio?.playSFX('ui_pause_in');
    if (this._scene.isMobile && typeof document !== 'undefined') this._previousFocus = document.activeElement;
    this._hideGameplayDom();
    // Note: do NOT pause this._scene.time — tweens for music ducking must keep running

    if (this._scene.isMobile) this._buildMobileUI();
    else this._buildUI();
    announceGameStatus('Game paused. Adjust sound or reduced motion, review your loadout, then resume.');
  }

  hide() {
    if (!this._active) return;
    this._active = false;
    this._audio?.playSFX('ui_pause_out');
    this._restoreGameplayDom();
    this._destroyMobileUI();

    // Resume game
    this._pauseToken?.release?.();
    this._pauseToken = null;

    // Remove global pointermove/pointerup listeners for slider dragging
    if (this._onPointerMove) {
      this._scene.input.off('pointermove', this._onPointerMove);
      this._onPointerMove = null;
    }
    if (this._onPointerUp) {
      this._scene.input.off('pointerup', this._onPointerUp);
      this._onPointerUp = null;
    }
    if (this._onMotionKey) {
      this._scene.input.keyboard?.off?.('keydown-M', this._onMotionKey);
      this._onMotionKey = null;
    }

    // Destroy all UI objects
    this._objects.forEach(o => o?.destroy?.());
    this._objects = [];
    this._draggingSlider = null;
    announceGameStatus('Game resumed.');
  }

  get isActive() {
    return this._active;
  }

  destroy() {
    // Unlike hide(), teardown must not resume a scene that is shutting down.
    if (this._onPointerMove) this._scene?.input?.off?.('pointermove', this._onPointerMove);
    if (this._onPointerUp) this._scene?.input?.off?.('pointerup', this._onPointerUp);
    if (this._onMotionKey) this._scene?.input?.keyboard?.off?.('keydown-M', this._onMotionKey);
    this._objects.forEach((object) => object?.destroy?.());
    this._restoreGameplayDom();
    this._destroyMobileUI();
    this._objects = [];
    this._onPointerMove = null;
    this._onPointerUp = null;
    this._onMotionKey = null;
    this._draggingSlider = null;
    this._active = false;
    this._pauseToken?.release?.();
    this._pauseToken = null;
    this._scene = null;
    this._audio = null;
  }

  _hideGameplayDom() {
    if (typeof document === 'undefined' || this._hiddenDom) return;
    this._hiddenDom = ['hud-top', 'touch-actions'].map((id) => {
      const element = document.getElementById(id);
      if (!element) return null;
      const display = element.style.display;
      element.style.display = 'none';
      return { element, display };
    }).filter(Boolean);
  }

  _restoreGameplayDom() {
    for (const entry of this._hiddenDom || []) entry.element.style.display = entry.display;
    this._hiddenDom = null;
  }

  _buildMobileUI() {
    if (typeof document === 'undefined') return;
    const scene = this._scene;
    this._previousFocus ||= document.activeElement;
    const make = (tag, className = '', text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const dialog = make('section', 'mobile-pause-dialog');
    dialog.id = 'mobile-pause-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'mobile-pause-title');
    const title = make('h2', '', 'PAUSED');
    title.id = 'mobile-pause-title';
    dialog.append(title);

    const controls = make('div', 'mobile-pause-controls');
    const addVolume = (label, key) => {
      const row = make('label', 'mobile-pause-control');
      const input = make('input');
      input.type = 'range';
      input.min = '0'; input.max = '1'; input.step = '0.01';
      input.value = String(this._audio?.[`_${key}Volume`] ?? 1);
      input.setAttribute('aria-label', `${label} volume`);
      const value = make('output', '', `${Math.round(Number(input.value) * 100)}%`);
      input.addEventListener('input', () => {
        const next = Number(input.value);
        this._applyVolume(key, next);
        this._saveVolumes();
        value.textContent = `${Math.round(next * 100)}%`;
      });
      row.append(make('span', '', label), input, value);
      controls.append(row);
    };
    addVolume('SFX', 'sfx');
    addVolume('Music', 'music');
    dialog.append(controls);

    const motion = make('label', 'mobile-pause-motion');
    const motionInput = make('input');
    motionInput.type = 'checkbox';
    motionInput.checked = getReducedMotion();
    motionInput.setAttribute('aria-label', 'Reduce motion');
    const applyMotion = () => {
      const reduced = setReducedMotion(motionInput.checked);
      scene.reducedMotion = reduced;
      scene.registry?.set?.('reducedMotion', reduced);
      if (scene.cameraFX) scene.cameraFX.reducedMotion = reduced;
      if (scene.particles) scene.particles.reducedMotion = reduced;
    };
    motionInput.addEventListener('change', applyMotion);
    motion.append(motionInput, make('span', '', 'Reduce motion'));
    dialog.append(motion, make('h3', '', 'PLAYER STATS'));

    const stats = make('div', 'mobile-pause-grid');
    const statRows = [
      ['HP', `${Math.round(scene.hp || 0)}/${Math.round(scene.playerMaxHP || 100)}`],
      ['Shield', `${Math.round(scene.playerShieldCurrent || 0)}/${Math.round(scene.playerShield || 0)}`],
      ['Damage', `${Math.round(scene.playerDamage || 10)}`],
      ['Speed', `${Math.round(scene.playerSpeed || 450)}`],
      ['Crit', `${Math.round((scene.playerCrit || 0.05) * 100)}%`],
      ['HP Regen', `${Math.round(scene.playerHPRegen || 10)}/min`],
    ];
    for (const [label, value] of statRows) {
      const row = make('div', 'mobile-pause-row');
      row.append(make('span', '', label), make('strong', '', value));
      stats.append(row);
    }
    dialog.append(stats, make('h3', '', 'WEAPONS'));

    const weapons = make('div', 'mobile-pause-weapons');
    const loadout = scene.upgradeManager?.getLoadout?.() ?? {};
    const entries = Object.entries(loadout.weapons || {}).slice(0, 4);
    if (entries.length === 0) weapons.append(make('span', '', 'No weapons equipped'));
    for (const [id, level] of entries) {
      const filled = '●'.repeat(Math.min(4, level));
      const empty = '○'.repeat(Math.max(0, 4 - level));
      weapons.append(make('span', '', `${WEAPON_CONFIGS[id]?.name ?? id} · LV ${level} · ${filled}${empty}`));
    }
    dialog.append(weapons);

    const passives = [];
    for (const [id, level] of scene.upgradeManager?.ownedUpgrades || []) {
      if (id.startsWith('W') || id.startsWith('META-')) continue;
      const upgrade = UPGRADES.find((entry) => entry.id === id);
      if (upgrade) passives.push(`${upgrade.name} LV ${level}`);
    }
    if (passives.length) {
      dialog.append(make('h3', '', 'UPGRADES'));
      dialog.append(make('div', 'mobile-pause-upgrades', passives.slice(0, 8).join(' · ')));
    }

    const resume = make('button', 'mobile-pause-resume', 'RESUME');
    resume.type = 'button';
    resume.addEventListener('click', () => this.hide());
    dialog.append(resume);
    document.body.append(dialog);
    this._mobileDialog = dialog;
    this._onMobileMotionKey = (event) => {
      if (!this._active) return;
      if (event.code === 'KeyM') {
        motionInput.checked = !motionInput.checked;
        applyMotion();
        event.preventDefault();
        return;
      }
      if (event.code === 'Escape') {
        event.preventDefault();
        this.hide();
        return;
      }
      if (event.code !== 'Tab') return;
      const focusable = [...dialog.querySelectorAll('button, input')]
        .filter((element) => !element.disabled && !element.hidden);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', this._onMobileMotionKey, true);
    resume.focus({ preventScroll: true });
  }

  _destroyMobileUI() {
    if (this._onMobileMotionKey) window.removeEventListener('keydown', this._onMobileMotionKey, true);
    this._onMobileMotionKey = null;
    this._mobileDialog?.remove?.();
    this._mobileDialog = null;
    const previous = this._previousFocus;
    this._previousFocus = null;
    if (previous?.isConnected) previous.focus?.({ preventScroll: true });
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
    const panelW  = scene.isMobile ? 1000 : PANEL_W;
    this._panelW = panelW;
    const panelX  = (GAME.WIDTH  - panelW) / 2;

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
    panel.fillRoundedRect(panelX, panelY, panelW, PANEL_H, 16);
    panel.lineStyle(2, 0x4466aa, 0.9);
    panel.strokeRoundedRect(panelX, panelY, panelW, PANEL_H, 16);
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

    const reason = scene.add.text(cx, panelY + 88,
      this._scene.pauseManager?.reasonText || 'Player pause', {
        fontFamily: 'Arial', fontSize: '20px', color: '#99aacc',
      }).setOrigin(0.5, 0.5).setDepth(PAUSE_DEPTH + 2).setScrollFactor(0);
    this._objects.push(reason);

    const motionButton = scene.add.text(cx + panelW / 2 - 28, panelY + 88,
      '', { fontFamily: 'Arial', fontSize: scene.isMobile ? '26px' : '17px', color: '#88ddff' })
      .setOrigin(1, 0.5).setDepth(PAUSE_DEPTH + 2).setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    const redrawMotion = () => motionButton.setText(`(M) REDUCE MOTION: ${getReducedMotion() ? 'ON' : 'OFF'}`);
    const toggleMotion = () => {
      const reduced = setReducedMotion(!getReducedMotion());
      scene.reducedMotion = reduced;
      scene.registry?.set?.('reducedMotion', reduced);
      if (scene.cameraFX) scene.cameraFX.reducedMotion = reduced;
      if (scene.particles) scene.particles.reducedMotion = reduced;
      redrawMotion();
    };
    redrawMotion();
    motionButton.on('pointerdown', toggleMotion);
    this._objects.push(motionButton);
    this._onMotionKey = () => { if (this._active) toggleMotion(); };
    scene.input.keyboard.on('keydown-M', this._onMotionKey);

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
    const panelW = this._panelW || PANEL_W;
    const mobile = !!scene.isMobile;
    const leftX = cx - panelW / 2 + 28;

    // Divider
    const divGfx = scene.add.graphics().setDepth(depth).setScrollFactor(0);
    divGfx.lineStyle(1, 0x4466aa, 0.5);
    divGfx.lineBetween(leftX, topY, cx + panelW / 2 - 28, topY);
    this._objects.push(divGfx);

    this._objects.push(
      scene.add.text(cx, topY + 14, 'PLAYER STATS', {
        fontFamily: 'Arial', fontSize: mobile ? '30px' : '22px', color: '#aaaacc', fontStyle: 'bold',
      }).setOrigin(0.5, 0).setDepth(depth).setScrollFactor(0)
    );

    let y = topY + 48;
    const stats = scene.playerStats;
    const ROW_H = mobile ? 34 : 30;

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
          fontFamily: 'Arial', fontSize: mobile ? '28px' : '20px', color: '#8899aa',
        }).setOrigin(0, 0).setDepth(depth).setScrollFactor(0)
      );
      // Value
      this._objects.push(
        scene.add.text(cx + panelW / 2 - 28, y, display, {
          fontFamily: 'Arial', fontSize: mobile ? '28px' : '20px', color: '#ffffff',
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
    const panelW = this._panelW || PANEL_W;
    const mobile = !!scene.isMobile;
    const leftX = cx - panelW / 2 + 28;

    // Divider
    const divGfx = scene.add.graphics().setDepth(depth).setScrollFactor(0);
    divGfx.lineStyle(1, 0x4466aa, 0.5);
    divGfx.lineBetween(leftX, topY, cx + panelW / 2 - 28, topY);
    this._objects.push(divGfx);

    this._objects.push(
      scene.add.text(cx, topY + 14, 'WEAPONS', {
        fontFamily: 'Arial', fontSize: mobile ? '30px' : '22px', color: '#aaaacc', fontStyle: 'bold',
      }).setOrigin(0.5, 0).setDepth(depth).setScrollFactor(0)
    );

    const startY = topY + 48;
    let y = startY;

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
      weaponEntries.slice(0, 4).forEach(([id, level], index) => {
        const cfg  = WEAPON_CONFIGS[id];
        const name = cfg?.name ?? id;
        const column = index % 2;
        const row = Math.floor(index / 2);
        const columnW = (panelW - 56) / 2;
        const x = leftX + column * columnW;
        y = startY + row * 38;

        // Weapon name + LV
        this._objects.push(
          scene.add.text(x, y, `${name}  LV ${level}`, {
            fontFamily: 'Arial', fontSize: mobile ? '25px' : '17px', color: '#ffffff', fontStyle: 'bold',
          }).setOrigin(0, 0).setDepth(depth).setScrollFactor(0)
        );

        // Four pips match the authoritative W-series level cap.
        const pipGfx = scene.add.graphics().setDepth(depth).setScrollFactor(0);
        const pipStartX = x + columnW - 62;
        for (let p = 0; p < 4; p++) {
          pipGfx.fillStyle(p < level ? 0xFFD700 : 0x444444, 1);
          pipGfx.fillCircle(pipStartX + p * 14, y + 9, 5);
        }
        this._objects.push(pipGfx);
      });
      y = startY + Math.ceil(Math.min(weaponEntries.length, 4) / 2) * 38;
    }

    return y;
  }

  // ─── Pickups Panel ────────────────────────────────────────────────────────

  _buildPickupsPanel(topY) {
    const scene = this._scene;
    const cx    = GAME.WIDTH / 2;
    const depth = PAUSE_DEPTH + 2;
    const panelW = this._panelW || PANEL_W;
    const mobile = !!scene.isMobile;
    const leftX = cx - panelW / 2 + 28;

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
    divGfx.lineBetween(leftX, topY, cx + panelW / 2 - 28, topY);
    this._objects.push(divGfx);

    this._objects.push(
      scene.add.text(cx, topY + 10, 'UPGRADES', {
        fontFamily: 'Arial', fontSize: mobile ? '28px' : '20px', color: '#aaaacc', fontStyle: 'bold',
      }).setOrigin(0.5, 0).setDepth(depth).setScrollFactor(0)
    );

    const startY = topY + 40;
    let y = startY;
    passiveEntries.slice(0, 8).forEach(({ name, level }, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      const x = leftX + column * ((panelW - 56) / 2);
      y = startY + row * 28;
      this._objects.push(
        scene.add.text(x, y, `${name}  LV ${level}`, {
          fontFamily: 'Arial', fontSize: mobile ? '24px' : '17px', color: '#88ccff',
        }).setOrigin(0, 0).setDepth(depth).setScrollFactor(0)
      );
    });
    if (passiveEntries.length > 8) {
      this._objects.push(scene.add.text(cx, startY + 112, `+${passiveEntries.length - 8} more upgrades`, {
        fontFamily: 'Arial', fontSize: mobile ? '22px' : '15px', color: '#667788',
      }).setOrigin(0.5, 0).setDepth(depth).setScrollFactor(0));
    }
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

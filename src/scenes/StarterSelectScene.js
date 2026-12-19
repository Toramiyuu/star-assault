import { Scene } from 'phaser';
import { GAME } from '../config/constants.js';
import { UPGRADES } from '../config/upgrades.js';
import { WEAPON_CONFIGS, WEAPON_STATS, WEAPON_RATINGS } from '../config/weapons.js';
import { WEAPON_CATALOGUE, WEAPON_IDS } from '../config/weaponCatalogue.js';
import { SceneTransitionManager } from '../systems/SceneTransitionManager.js';
import { hashString } from '../systems/SeededRandom.js';
import {
  announceGameStatus, getReducedMotion, hideChoiceDetail, motionDuration, showChoiceDetail,
} from '../systems/AccessibilitySettings.js';

// ── Card layout — 3 vertical cards, vertically centred on 1920x1080 landscape ─
const CARD_W   = 310;
const CARD_H   = 420;     // reduced from 620 to fit 1080px viewport height
const CARD_GAP = 24;
const STAR_DISPLAY = 34;   // display size for star images (scaled down for landscape)

// Spritesheet lookup for weapon card animations
const WEAPON_SPRITES = Object.freeze(Object.fromEntries(WEAPON_IDS.map((id) => [id, {
  key: WEAPON_CATALOGUE[id].animationKey,
  frames: WEAPON_CATALOGUE[id].animationFrames,
}])));

export class StarterSelectScene extends Scene {
  constructor() { super('StarterSelectScene'); }

  create(data) {
    this._seed    = data?.seed || 'starassault-default';
    this._devMode = data?.dev  || false;
    this._ranked = data?.ranked !== false && !this._devMode;
    this._rankedAttemptId = data?.rankedAttemptId || null;
    this.reducedMotion = getReducedMotion();
    this._rng = mulberry32(hashString(`${this._seed}:starter-weapons`));
    this._selectedId  = null;
    this._cardObjects = [];
    this._animSprites = [];
    this._buildUI();
    this._bindKeyboardInput();
    this._domStartButton = document.getElementById('choice-start-button');
    if (this._domStartButton) {
      this._domStartButton.hidden = true;
      this._onDomStart = () => this._onStartRun();
      this._domStartButton.addEventListener('click', this._onDomStart);
    }
  }

  _buildUI() {
    // ── Background ───────────────────────────────────────────────────
    this.add.rectangle(GAME.WIDTH / 2, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, 0x000000);
    for (let i = 0; i < 60; i++) {
      this.add.circle(
        Phaser.Math.Between(0, GAME.WIDTH),
        Phaser.Math.Between(0, GAME.HEIGHT),
        Phaser.Math.FloatBetween(0.5, 2.5),
        0xffffff, Phaser.Math.FloatBetween(0.15, 0.5)
      );
    }

    // ── Measure total content height, then centre vertically ─────────
    // Layout slots: ship(120) + gap(16) + title(52) + subtitle(32) + gap(12) +
    //   cards(CARD_H) + gap(16) + hint(24) + gap(20) + button(54) + gap(16) + subhint(20)
    const SHIP_H = 120;
    const TITLE_H = 52;
    const SUBTITLE_H = 32;
    const HINT_H = 24;
    const BTN_H = 54;
    const SUBHINT_H = 20;
    const totalContentH = SHIP_H + 16 + TITLE_H + SUBTITLE_H + 12 + CARD_H + 16 + HINT_H + 20 + BTN_H + 16 + SUBHINT_H;
    const topPad = Math.max(20, (GAME.HEIGHT - totalContentH) / 2);
    let cy = topPad;

    // ── Player ship showcase ────────────────────────────────────────
    const shipKey = 'cp_player_lv1';
    if (this.textures.exists(shipKey)) {
      // Ship label ABOVE ship in prominent text
      this.add.text(GAME.WIDTH / 2, cy, 'MK-I Scout', {
        fontFamily: 'Arial Black, Arial', fontSize: '22px', color: '#88CCEE',
        fontStyle: 'bold', stroke: '#000', strokeThickness: 4,
      }).setOrigin(0.5, 0);
      const labelH = 30;
      const shipImg = this.add.image(GAME.WIDTH / 2, cy + labelH + (SHIP_H - labelH) / 2, shipKey)
        .setScale(0.12).setDepth(5);
      if (!this.reducedMotion) {
        this.tweens.add({
          targets: shipImg, y: shipImg.y - 6,
          duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
        });
      }
    }
    cy += SHIP_H + 16;

    // ── Title — "Weapon Choice" ──────────────────────────────────────
    this.add.text(GAME.WIDTH / 2, cy, 'Weapon Choice', {
      fontFamily: 'Arial Black, Arial', fontSize: '40px', color: '#FFD700',
      fontStyle: 'bold', stroke: '#000000', strokeThickness: 5,
    }).setOrigin(0.5, 0);
    cy += TITLE_H;

    this.add.text(GAME.WIDTH / 2, cy, 'Select your starting weapon', {
      fontFamily: 'Arial', fontSize: '22px', color: '#CCDDEE',
    }).setOrigin(0.5, 0);
    cy += SUBTITLE_H + 12;

    // ── 3 weapon cards ───────────────────────────────────────────────
    const allWeapons = UPGRADES.filter(u =>
      u.type === 'weapon' && !u.disabled && WEAPON_CONFIGS[u.id]?.starterEligible !== false
    );
    const chosen = shuffleSeeded(allWeapons, this._rng).slice(0, 3);
    this._choiceIds = chosen.map((weapon) => weapon.id);

    const numCards = chosen.length;
    const totalW = numCards * CARD_W + (numCards - 1) * CARD_GAP;
    const startX = (GAME.WIDTH - totalW) / 2 + CARD_W / 2;
    const cardCY = cy + CARD_H / 2;

    chosen.forEach((weapon, idx) => {
      this._buildCard(startX + idx * (CARD_W + CARD_GAP), cardCY, weapon);
    });
    if (chosen[0]) this._showWeaponDetail(chosen[0]);
    cy += CARD_H + 16;

    // ── "Select a weapon to learn" ───────────────────────────────────
    this.add.text(GAME.WIDTH / 2, cy, 'Tap a card or press 1–3 · Enter starts the run', {
      fontFamily: 'Arial', fontSize: '20px', color: '#CCDDEE',
    }).setOrigin(0.5, 0);
    cy += HINT_H + 20;

    // ── START RUN button (CraftPix btn_table) ────────────────────────
    const btnY = cy + BTN_H / 2;
    this._startBtnY = btnY;

    const btnW = 240;
    const hasBtn = this.textures.exists('gui_btn_table');
    this._startBtnGfx = hasBtn
      ? this.add.image(GAME.WIDTH / 2, btnY, 'gui_btn_table').setDisplaySize(btnW, BTN_H).setAlpha(0)
      : this.add.graphics().setAlpha(0);
    if (!hasBtn) {
      this._startBtnGfx.fillStyle(0x2a7a2a, 1);
      this._startBtnGfx.fillRoundedRect(GAME.WIDTH / 2 - btnW / 2, btnY - BTN_H / 2, btnW, BTN_H, 12);
    }

    this._startBtnLabel = this.add.text(GAME.WIDTH / 2, btnY, 'START RUN', {
      fontFamily: 'Arial Black, Arial', fontSize: '26px', color: '#ffffff',
      fontStyle: 'bold', stroke: '#000000', strokeThickness: 3,
    }).setOrigin(0.5).setAlpha(0);

    this._startBtnHit = this.add.rectangle(GAME.WIDTH / 2, btnY, btnW, BTN_H, 0x000000, 0)
      .setInteractive({ useHandCursor: true }).setAlpha(0);
    this._startBtnHit.on('pointerdown', () => this._onStartRun());
    cy += BTN_H + 16;

    // Sub hint
    this.add.text(GAME.WIDTH / 2, cy, 'Weapons fire automatically · Move with WASD, arrows, or the touch joystick', {
      fontFamily: 'Arial', fontSize: '18px', color: '#AABBCC',
    }).setOrigin(0.5, 0);
  }

  // ── Card builder ────────────────────────────────────────────────────

  _bindKeyboardInput() {
    this._onStarterKeyDown = (event) => {
      if (this._transitioning) return;
      const digit = /^Digit([1-3])$/.exec(event.code)?.[1];
      if (digit) {
        const id = this._choiceIds?.[Number(digit) - 1];
        if (id) this._selectCard(id);
        return;
      }
      if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
        const current = Math.max(0, this._choiceIds.indexOf(this._selectedId));
        const direction = event.code === 'ArrowRight' ? 1 : -1;
        const next = (current + direction + this._choiceIds.length) % this._choiceIds.length;
        this._selectCard(this._choiceIds[next]);
        return;
      }
      if (event.code === 'Enter' || event.code === 'Space') {
        if (!this._selectedId) this._selectCard(this._choiceIds[0]);
        else this._onStartRun();
      }
    };
    this.input.keyboard.on('keydown', this._onStarterKeyDown);
    this.events.once('shutdown', () => {
      this.input.keyboard?.off?.('keydown', this._onStarterKeyDown);
      if (this._domStartButton && this._onDomStart) {
        this._domStartButton.removeEventListener('click', this._onDomStart);
      }
      if (this._domStartButton) this._domStartButton.hidden = true;
      hideChoiceDetail();
    });
    announceGameStatus(`Choose a starting weapon. ${this._choiceIds.map((id, index) => `${index + 1}: ${WEAPON_CATALOGUE[id].name}`).join('. ')}. Weapons fire automatically.`);
  }

  _buildCard(cx, cy, weapon) {
    const container = this.add.container(cx, cy);
    const hw = CARD_W / 2;
    const hh = CARD_H / 2;

    // ── CraftPix panel background ────────────────────────────────────
    const hasPanel = this.textures.exists('gui_card_panel');
    let panelImg = null;
    if (hasPanel) {
      panelImg = this.add.image(0, 0, 'gui_card_panel').setDisplaySize(CARD_W, CARD_H);
      container.add(panelImg);
    } else {
      const bg = this.add.graphics();
      bg.fillStyle(0x111528, 0.95);
      bg.fillRoundedRect(-hw, -hh, CARD_W, CARD_H, 12);
      bg.lineStyle(2, 0x44aadd, 0.5);
      bg.strokeRoundedRect(-hw, -hh, CARD_W, CARD_H, 12);
      container.add(bg);
    }

    // ── Header area — weapon name ────────────────────────────────────
    const headerY = -hh + 30;
    const nameT = this.add.text(0, headerY, weapon.name, {
      fontFamily: 'Arial Black, Arial', fontSize: '20px', color: '#FFFFFF',
      fontStyle: 'bold', stroke: '#000000', strokeThickness: 3, align: 'center',
      wordWrap: { width: CARD_W - 40 },
    }).setOrigin(0.5);
    container.add(nameT);

    // ── "New!" badge ─────────────────────────────────────────────────
    const badgeX = hw - 8;
    const badgeY = -hh - 4;
    const newBg = this.add.graphics();
    newBg.fillStyle(0xFF3333, 0.95);
    newBg.fillRoundedRect(badgeX - 42, badgeY - 12, 48, 24, 6);
    container.add(newBg);
    container.add(this.add.text(badgeX - 18, badgeY, 'New!', {
      fontFamily: 'Arial Black', fontSize: '14px', color: '#FFFFFF', fontStyle: 'bold',
    }).setOrigin(0.5));

    // ── Animated weapon sprite (centred in card) ─────────────────────
    const iconY = -hh + 80 + 70; // push into the main body (adjusted for landscape card)
    const iconSize = 120;
    const spriteInfo = WEAPON_SPRITES[weapon.id];
    if (spriteInfo && this.textures.exists(spriteInfo.key)) {
      const animKey = `starter_anim_${weapon.id}`;
      if (!this.anims.exists(animKey)) {
        this.anims.create({
          key: animKey,
          frames: this.anims.generateFrameNumbers(spriteInfo.key, {
            start: 0, end: spriteInfo.frames - 1,
          }),
          frameRate: 12, repeat: -1,
        });
      }
      const spr = this.add.sprite(0, iconY, spriteInfo.key, 0)
        .setDisplaySize(iconSize, iconSize);
      if (!this.reducedMotion) spr.play(animKey);
      container.add(spr);
      this._animSprites.push(spr);
    } else {
      const iconKey = `wicon_${weapon.id}`;
      if (this.textures.exists(iconKey)) {
        const src = this.textures.get(iconKey).source[0];
        const scale = iconSize / Math.max(src.width, src.height);
        container.add(this.add.image(0, iconY, iconKey).setScale(scale));
      }
    }

    // ── Stat ratings (DMG/SPD/RNG/AOE) with numeric values ─────────
    const ratings = WEAPON_RATINGS[weapon.id];
    const wStats = WEAPON_STATS[weapon.id];
    const descY = iconY + iconSize / 2 + 16;
    if (ratings) {
      const labels = ['DMG', 'SPD', 'RNG', 'AOE'];
      const keys   = ['dmg', 'spd', 'rng', 'aoe'];
      const colors = [0xFF6644, 0x44CC88, 0x44AAFF, 0xFFCC44];
      const colorHex = ['#FF6644', '#44CC88', '#44AAFF', '#FFCC44'];
      const labelW = 50;
      const pipSize = 10;
      const pipGap = 4;
      const rowH = 26;
      const barStartX = -hw + 14;

      // Build stat value strings from level 1 data
      const lv1 = wStats?.levels?.[0];
      const statValues = [
        lv1 ? `${lv1.dmg}` : '',
        lv1 ? `${lv1.interval}s` : '',
        '', // RNG — rating pips only
        '', // AOE — use special text
      ];
      if (lv1?.special) {
        statValues[3] = lv1.special.split(',')[0].trim();
      }

      labels.forEach((lbl, ri) => {
        const ry = descY + ri * rowH;
        // Label
        container.add(this.add.text(barStartX + labelW - 4, ry, lbl, {
          fontFamily: 'Arial Black', fontSize: '14px', color: '#88AABB',
          fontStyle: 'bold',
        }).setOrigin(1, 0.5));
        // Pips
        const val = ratings[keys[ri]] || 0;
        const g = this.add.graphics();
        const pipsEndX = barStartX + labelW + 6;
        for (let p = 0; p < 5; p++) {
          const px = pipsEndX + p * (pipSize * 2 + pipGap);
          if (p < val) {
            g.fillStyle(colors[ri], 1);
            g.fillRoundedRect(px, ry - pipSize / 2, pipSize * 2, pipSize, 4);
          } else {
            g.fillStyle(0x222233, 0.8);
            g.fillRoundedRect(px, ry - pipSize / 2, pipSize * 2, pipSize, 4);
          }
        }
        container.add(g);
        // Numeric value after pips — clip to card width
        const numX = pipsEndX + 5 * (pipSize * 2 + pipGap) + 6;
        if (statValues[ri]) {
          const maxTextW = hw - numX - 4; // stay inside card border
          container.add(this.add.text(numX, ry, statValues[ri], {
            fontFamily: 'Arial Black', fontSize: '14px', color: colorHex[ri],
            fontStyle: 'bold', maxLines: 1,
          }).setOrigin(0, 0.5).setCrop(0, 0, maxTextW, 26));
        }
      });
    }

    // ── Description ──────────────────────────────────────────────────
    const descTextY = descY + (ratings ? 108 : 0);
    const desc = weapon.description || '';
    container.add(this.add.text(0, descTextY, desc, {
      fontFamily: 'Arial', fontSize: '15px', color: '#CCDDEE',
      wordWrap: { width: CARD_W - 44 }, align: 'center', lineSpacing: 1,
    }).setOrigin(0.5, 0));

    // ── Star rating (bottom of card) ─────────────────────────────────
    const maxLevel = weapon.maxLevel || 4;
    const totalStars = Math.min(maxLevel, 4);
    const starsY = hh - 36;
    const starsW = totalStars * (STAR_DISPLAY + 5) - 5;
    const starsStartX = -starsW / 2 + STAR_DISPLAY / 2;

    const hasGold  = this.textures.exists('gui_star_gold');
    const hasEmpty = this.textures.exists('gui_star_empty');
    for (let s = 0; s < totalStars; s++) {
      const sx = starsStartX + s * (STAR_DISPLAY + 5);
      if (s < 1 && hasGold) {
        container.add(this.add.image(sx, starsY, 'gui_star_gold')
          .setDisplaySize(STAR_DISPLAY, STAR_DISPLAY));
      } else if (hasEmpty) {
        container.add(this.add.image(sx, starsY, 'gui_star_empty')
          .setDisplaySize(STAR_DISPLAY, STAR_DISPLAY));
      }
    }

    // ── Hit zone ─────────────────────────────────────────────────────
    const hitZone = this.add.rectangle(0, 0, CARD_W, CARD_H, 0x000000, 0)
      .setInteractive({ useHandCursor: true });
    hitZone.on('pointerover', () => {
      this._showWeaponDetail(weapon);
      if (this._selectedId === weapon.id) return;
      this.tweens.add({ targets: container, scaleX: 1.04, scaleY: 1.04, duration: 100 });
    });
    hitZone.on('pointerout', () => {
      if (this._selectedId === weapon.id) return;
      this.tweens.add({ targets: container, scaleX: 1, scaleY: 1, duration: 100 });
    });
    hitZone.on('pointerdown', () => this._selectCard(weapon.id));
    container.add(hitZone);

    this._cardObjects.push({ container, weaponId: weapon.id });
  }

  // ── Selection ──────────────────────────────────────────────────────

  _selectCard(weaponId) {
    this._selectedId = weaponId;
    const selectedWeapon = UPGRADES.find((upgrade) => upgrade.id === weaponId);
    if (selectedWeapon) this._showWeaponDetail(selectedWeapon);
    this._cardObjects.forEach(({ container, weaponId: wid }) => {
      if (wid === weaponId) {
        this.tweens.add({ targets: container, scaleX: 1.06, scaleY: 1.06, duration: motionDuration(this, 120) });
        container.setAlpha(1.0);
      } else {
        this.tweens.add({ targets: container, scaleX: 1, scaleY: 1, duration: motionDuration(this, 120) });
        container.setAlpha(0.4);
      }
    });

    if (this._startBtnGfx.alpha === 0) {
      this.tweens.add({
        targets: [this._startBtnGfx, this._startBtnLabel, this._startBtnHit],
        alpha: 1, duration: 220,
      });
      if (!this.reducedMotion) {
        this.tweens.add({
          targets: this._startBtnLabel,
          scaleX: { from: 1, to: 1.04 }, scaleY: { from: 1, to: 1.04 },
          duration: 600, yoyo: true, repeat: -1, delay: 250,
        });
      }
    }
    if (this._domStartButton) this._domStartButton.hidden = false;
    announceGameStatus(`${WEAPON_CATALOGUE[weaponId]?.name || weaponId} selected. Press Enter or activate Start Run.`);
  }

  _showWeaponDetail(weapon) {
    const lv1 = WEAPON_STATS[weapon.id]?.levels?.[0];
    const stats = lv1 ? `Damage ${lv1.dmg}; fire interval ${lv1.interval}s. ` : '';
    showChoiceDetail(weapon.name, `${stats}${weapon.description || ''}`);
  }

  _onStartRun() {
    if (!this._selectedId) return;
    if (this._transitioning) return;
    this._transitioning = true;
    if (this._domStartButton) this._domStartButton.hidden = true;
    hideChoiceDetail();
    this._animSprites.forEach(s => { if (s?.anims) s.stop(); });
    this.game.registry.get('menuMusic')?.stop();
    this.game.registry.remove('menuMusic');
    // Prologue already shown before weapon select — go directly to Game
    SceneTransitionManager.dissolveToScene(this, 'RunLoad', {
      targetScene: 'Game',
      targetData: {
        seed: this._seed, dev: this._devMode, starterWeaponId: this._selectedId,
        ranked: this._ranked, rankedAttemptId: this._rankedAttemptId,
        // This path begins a genuinely new run. Explicit defaults prevent a
        // prior focused/test session from leaking through the restart registry.
        featureProfile: 'full', featureOverrides: {},
      },
    });
  }
}

// ── Utilities ──────────────────────────────────────────────────────────────
function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s |= 0; s = s + 0x6d2b79f5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function shuffleSeeded(arr, rng) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

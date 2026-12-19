import { GAME } from '../config/constants.js';
import { WEAPON_STATS } from '../config/weapons.js';
import { WEAPON_CATALOGUE, WEAPON_IDS } from '../config/weaponCatalogue.js';
import {
  announceGameStatus, hideChoiceDetail, isReducedMotion, motionDuration, showChoiceDetail,
} from '../systems/AccessibilitySettings.js';

// ── Card layout — 3 vertical cards, centred on 1920x1080 landscape ───────────
const CARD_W   = 290;
const CARD_H   = 400;     // reduced from 580 to fit 1080px viewport height
const CARD_GAP = 22;
const OVERLAY_ALPHA = 0.82;

// Spritesheet lookup for weapon animations on cards
const WEAPON_SPRITES = Object.freeze(Object.fromEntries(WEAPON_IDS.map((id) => [id, {
  key: WEAPON_CATALOGUE[id].animationKey,
  frames: WEAPON_CATALOGUE[id].animationFrames,
}])));

const TYPE_LABELS = { passive: 'P', defense: 'D', utility: 'U', cosmic: 'C', heal: '+' };

export class UpgradeCardUI {
  constructor(scene, upgradeManager) {
    this.scene          = scene;
    this.upgradeManager = upgradeManager;
    this._objects       = [];   // all display objects for cleanup
    this.cards          = [];
    this.animSprites    = [];
    this.active         = false;
  }

  show(cardData) {
    // Never replace a live choice screen. Replacing _objects while active would
    // orphan the previous cards and their hit zones, leaving stacked modals.
    if (this.active) return false;
    this.active = true;
    this._objects = [];

    // ── Determine title: "Weapon Choice" if all weapons, else "Skill Choice"
    const allWeapons = cardData.every(d => !d.isHeal && d.upgrade?.type === 'weapon');
    const titleText = allWeapons ? 'Weapon Choice' : 'Skill Choice';

    // ── Card appear SFX
    this.scene.audio?.playCardAppear();

    // ── Dark overlay
    // Overlay must be pinned to camera viewport (not world space)
    const overlay = this.scene.add.graphics().setDepth(300).setScrollFactor(0);
    overlay.fillStyle(0x000000, OVERLAY_ALPHA);
    overlay.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);
    overlay.setAlpha(0);
    this.scene.tweens.add({ targets: overlay, alpha: 1, duration: 200 });
    this._objects.push(overlay);

    // ── Player ship showcase (compact for landscape) ──────────────────
    const SHIP_AREA_H = 100;
    let shipAreaBottom = 30 + SHIP_AREA_H;
    const shipTexKey = this.scene.player?.texture?.key || 'cp_player';
    if (this.scene.textures.exists(shipTexKey)) {
      // Ship label ABOVE ship in prominent text
      const shipLabel = this.scene.shipEvolution?.getConfig?.()?.label;
      let labelH = 0;
      if (shipLabel) {
        const lbl = this.scene.add.text(GAME.WIDTH / 2, 30, shipLabel, {
          fontFamily: 'Arial Black, Arial', fontSize: '22px', color: '#88CCEE',
          fontStyle: 'bold', stroke: '#000', strokeThickness: 4,
        }).setOrigin(0.5, 0).setDepth(350).setScrollFactor(0).setAlpha(0);
        this.scene.tweens.add({ targets: lbl, alpha: 1, duration: 300 });
        this._objects.push(lbl);
        labelH = 28;
      }

      const shipY = 30 + labelH + (SHIP_AREA_H - labelH) / 2;
      const shipImg = this.scene.add.image(GAME.WIDTH / 2, shipY, shipTexKey)
        .setScale(0.10).setDepth(350).setScrollFactor(0).setAlpha(0);
      this.scene.tweens.add({ targets: shipImg, alpha: 1, duration: 300 });
      // Gentle idle bob
      if (!isReducedMotion(this.scene)) {
        this.scene.tweens.add({
          targets: shipImg, y: shipImg.y - 4,
          duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
        });
      }
      this._objects.push(shipImg);
    }

    // ── Vertical layout — centre the block below the ship ──────────
    const usableTop = shipAreaBottom;
    const usableH   = GAME.HEIGHT - usableTop;
    const blockH    = 40 + 8 + 44 + 12 + CARD_H + 14 + 22 + 12 + 44;
    const blockTop  = usableTop + (usableH - blockH) / 2;
    let cy = blockTop;

    // ── Title (compact for landscape)
    const header = this.scene.add.text(GAME.WIDTH / 2, cy, titleText, {
      fontFamily: 'Arial Black, Arial', fontSize: '36px', color: '#FFD700',
      fontStyle: 'bold', stroke: '#000000', strokeThickness: 5,
    }).setOrigin(0.5, 0).setDepth(350).setScrollFactor(0).setAlpha(0);
    this.scene.tweens.add({ targets: header, alpha: 1, duration: 200 });
    this._objects.push(header);
    cy += 48;

    // ── Inventory bar
    this._drawInventoryBar(cy);
    cy += 56;

    // ── 3 cards side by side
    const numCards = cardData.length;
    const totalW = numCards * CARD_W + (numCards - 1) * CARD_GAP;
    const startX = (GAME.WIDTH - totalW) / 2 + CARD_W / 2;
    const cardCY = cy + CARD_H / 2;

    this.cards = [];
    this.animSprites = [];
    cardData.forEach((data, i) => {
      const card = this._createCard(startX + i * (CARD_W + CARD_GAP), cardCY, data, i);
      this.cards.push(card);
    });
    cy += CARD_H + 14;

    // ── "Select a skill to learn"
    const hint = this.scene.add.text(GAME.WIDTH / 2, cy, 'Select a skill to learn', {
      fontFamily: 'Arial', fontSize: '18px', color: '#8899BB',
    }).setOrigin(0.5, 0).setDepth(350).setScrollFactor(0).setAlpha(0);
    this.scene.tweens.add({ targets: hint, alpha: 1, duration: 300, delay: 400 });
    this._objects.push(hint);
    cy += 34;

    // ── Refresh button
    this._drawRefreshButton(cy);
    this._bindKeyboard();
    announceGameStatus(`Upgrade choice. ${this.cards.map((card, index) => `${index + 1}: ${card.data.isHeal ? 'Repair' : card.data.upgrade.name}`).join('. ')}. Press 1 to 3, or use arrows and Enter. R refreshes.`);
    return true;
  }

  _bindKeyboard() {
    this._focusedCard = 0;
    this._focusCard(0);
    this._onCardKeyDown = (event) => {
      if (!this.active) return;
      const digit = /^Digit([1-3])$/.exec(event.code)?.[1];
      if (digit) return this._selectCardIndex(Number(digit) - 1);
      if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
        const direction = event.code === 'ArrowRight' ? 1 : -1;
        this._focusCard((this._focusedCard + direction + this.cards.length) % this.cards.length);
      } else if (event.code === 'Enter' || event.code === 'Space') {
        this._selectCardIndex(this._focusedCard);
      } else if (event.code === 'KeyR' && this.upgradeManager.refreshesLeft > 0) {
        this.upgradeManager.refreshCards();
      }
    };
    this.scene.input.keyboard.on('keydown', this._onCardKeyDown);
  }

  _focusCard(index) {
    this._focusedCard = Math.max(0, Math.min(index, this.cards.length - 1));
    this.cards.forEach(({ container, data }, cardIndex) => {
      container.setScale(cardIndex === this._focusedCard ? 1.045 : 1);
      if (cardIndex === this._focusedCard) {
        this._showCardDetail(data);
        announceGameStatus(`${data.isHeal ? 'Repair' : data.upgrade.name} focused. Press Enter to choose.`);
      }
    });
  }

  _showCardDetail(data) {
    if (data.isHeal) {
      showChoiceDetail('Repair', 'Restores health immediately.');
      return;
    }
    const upgrade = data.upgrade;
    const currentLevel = this.upgradeManager.getUpgradeLevel?.(upgrade.id) || 0;
    const nextLevel = Math.min(currentLevel + 1, upgrade.maxLevel || upgrade.levels?.length || 1);
    const levelStat = upgrade.levels?.[nextLevel - 1]?.stat;
    const detail = [upgrade.description, levelStat, `Level ${currentLevel} → ${nextLevel}`]
      .filter(Boolean).join(' · ');
    showChoiceDetail(upgrade.name, detail);
  }

  _selectCardIndex(index) {
    const card = this.cards[index];
    if (!this.active || !card) return;
    this.active = false;
    this._onCardSelected(card.container, card.data);
  }

  // ── Inventory bar ───────────────────────────────────────────────────

  _drawInventoryBar(y) {
    const equipped = this.upgradeManager.getEquippedWeapons();
    // Only show slots the player has unlocked (from ship evolution), max 4
    const totalSlots = this.scene.shipEvolution?.getConfig?.()?.weaponSlots || equipped.length || 1;
    const slotW = 44;
    const slotH = 44;
    const slotGap = 6;
    const totalW = totalSlots * (slotW + slotGap) - slotGap;
    const startX = (GAME.WIDTH - totalW) / 2;

    const hasHex = this.scene.textures.exists('gui_inv_hex');

    for (let s = 0; s < totalSlots; s++) {
      const sx = startX + s * (slotW + slotGap) + slotW / 2;
      const sy = y + slotH / 2;

      if (hasHex) {
        const slot = this.scene.add.image(sx, sy, 'gui_inv_hex')
          .setDisplaySize(slotW + 8, slotH + 4).setDepth(350).setScrollFactor(0).setAlpha(0.6);
        this._objects.push(slot);
      } else {
        const g = this.scene.add.graphics().setDepth(350).setScrollFactor(0);
        g.fillStyle(0x1a1a2e, 0.8);
        g.fillRoundedRect(sx - slotW / 2, sy - slotH / 2, slotW, slotH, 6);
        g.lineStyle(1, 0x334466, 0.5);
        g.strokeRoundedRect(sx - slotW / 2, sy - slotH / 2, slotW, slotH, 6);
        this._objects.push(g);
      }

      if (s < equipped.length) {
        const w = equipped[s];
        const iconKey = `wicon_${w.id}`;
        if (this.scene.textures.exists(iconKey)) {
          const src = this.scene.textures.get(iconKey).source[0];
          const scale = (slotW - 12) / Math.max(src.width, src.height);
          const img = this.scene.add.image(sx, sy, iconKey).setScale(scale).setDepth(351).setScrollFactor(0);
          this._objects.push(img);
        }
      }
    }
  }

  // ── Refresh button ──────────────────────────────────────────────────

  _drawRefreshButton(y) {
    const canRefresh = this.upgradeManager.refreshesLeft > 0;
    const btnW = 200;
    const btnH = 44;

    const hasBtn = this.scene.textures.exists('gui_btn_table');
    if (hasBtn) {
      const bg = this.scene.add.image(GAME.WIDTH / 2, y + btnH / 2, 'gui_btn_table')
        .setDisplaySize(btnW, btnH).setDepth(350).setScrollFactor(0);
      this._objects.push(bg);
    } else {
      const bg = this.scene.add.graphics().setDepth(350).setScrollFactor(0);
      bg.fillStyle(canRefresh ? 0xD4A017 : 0x1a1a2a, canRefresh ? 0.9 : 0.7);
      bg.fillRoundedRect(GAME.WIDTH / 2 - btnW / 2, y, btnW, btnH, 10);
      this._objects.push(bg);
    }

    const label = this.scene.add.text(GAME.WIDTH / 2, y + btnH / 2 - 3,
      canRefresh ? 'Refresh' : 'No Refreshes', {
        fontFamily: 'Arial Black', fontSize: '18px',
        color: canRefresh ? '#FFFFFF' : '#555566', fontStyle: 'bold',
        stroke: canRefresh ? '#000000' : undefined, strokeThickness: canRefresh ? 2 : 0,
      }).setOrigin(0.5).setDepth(351).setScrollFactor(0);
    this._objects.push(label);

    if (canRefresh) {
      const sub = this.scene.add.text(GAME.WIDTH / 2, y + btnH / 2 + 14,
        `Refreshes left: ${this.upgradeManager.refreshesLeft}`, {
          fontFamily: 'Arial', fontSize: '12px', color: '#AABB99',
        }).setOrigin(0.5).setDepth(351).setScrollFactor(0);
      this._objects.push(sub);

      const hit = this.scene.add.rectangle(GAME.WIDTH / 2, y + btnH / 2, btnW, btnH + 10, 0x000000, 0)
        .setInteractive({ useHandCursor: true }).setDepth(352).setScrollFactor(0);
      hit.on('pointerdown', () => { if (this.active) this.upgradeManager.refreshCards(); });
      this._objects.push(hit);
    }
  }

  // ── Card builder ────────────────────────────────────────────────────

  _createCard(x, y, data, index) {
    const isHeal  = data.isHeal === true;
    const upgrade = data.upgrade;
    const type    = isHeal ? 'heal' : upgrade.type;
    const isWeapon = !isHeal && type === 'weapon';
    // Read current level directly from ownedUpgrades for accuracy
    const curLevel = (!isHeal && this.upgradeManager?.ownedUpgrades)
      ? (this.upgradeManager.ownedUpgrades.get(upgrade.id) || 0)
      : data.currentLevel;
    const nextLevel = curLevel + 1;
    const maxLevel = isHeal ? 1 : upgrade.maxLevel;
    const isNew = !isHeal && curLevel === 0;

    const hw = CARD_W / 2;
    const hh = CARD_H / 2;

    // Start off-screen below — pinned to camera viewport
    const container = this.scene.add.container(x, GAME.HEIGHT + CARD_H).setDepth(350).setScrollFactor(0);
    this._objects.push(container);

    // ── CraftPix panel background ────────────────────────────────────
    const hasPanel = this.scene.textures.exists('gui_card_panel');
    if (hasPanel) {
      container.add(this.scene.add.image(0, 0, 'gui_card_panel')
        .setDisplaySize(CARD_W, CARD_H));
    } else {
      const bg = this.scene.add.graphics();
      bg.fillStyle(0x111528, 0.95);
      bg.fillRoundedRect(-hw, -hh, CARD_W, CARD_H, 12);
      bg.lineStyle(2, 0x44aadd, 0.5);
      bg.strokeRoundedRect(-hw, -hh, CARD_W, CARD_H, 12);
      container.add(bg);
    }

    // ── Header — name + level indicator ───────────────────────────────
    const headerY = -hh + 24;
    const cardName = isHeal ? 'REPAIR' : upgrade.name;
    container.add(this.scene.add.text(0, headerY, cardName, {
      fontFamily: 'Arial Black, Arial', fontSize: '18px', color: '#FFFFFF',
      fontStyle: 'bold', stroke: '#000000', strokeThickness: 3, align: 'center',
      wordWrap: { width: CARD_W - 40 },
    }).setOrigin(0.5));

    // Level indicator: "Lv.1 → Lv.2" or "NEW" for first acquisition
    if (!isHeal) {
      const lvText = isNew
        ? 'NEW'
        : `Lv.${curLevel} → Lv.${nextLevel}`;
      const lvColor = isNew ? '#44FF88' : '#FFCC44';
      container.add(this.scene.add.text(0, headerY + 20, lvText, {
        fontFamily: 'Arial Black', fontSize: '12px', color: lvColor,
        fontStyle: 'bold', stroke: '#000000', strokeThickness: 2,
      }).setOrigin(0.5));
    }

    // ── "New!" badge ─────────────────────────────────────────────────
    if (isNew) {
      const bx = hw - 8, by = -hh - 4;
      const nbg = this.scene.add.graphics();
      nbg.fillStyle(0xFF3333, 0.95);
      nbg.fillRoundedRect(bx - 42, by - 12, 48, 24, 6);
      container.add(nbg);
      container.add(this.scene.add.text(bx - 18, by, 'New!', {
        fontFamily: 'Arial Black', fontSize: '14px', color: '#FFFFFF', fontStyle: 'bold',
      }).setOrigin(0.5));
    }

    // ── Animated icon (centred in card body, compact for landscape) ───
    const iconY = -hh + 70 + 60;
    const iconSize = 100;

    if (isWeapon) {
      const spriteInfo = WEAPON_SPRITES[upgrade.id];
      if (spriteInfo && this.scene.textures.exists(spriteInfo.key)) {
        const animKey = `card_anim_${upgrade.id}`;
        if (!this.scene.anims.exists(animKey)) {
          this.scene.anims.create({
            key: animKey,
            frames: this.scene.anims.generateFrameNumbers(spriteInfo.key, {
              start: 0, end: spriteInfo.frames - 1,
            }),
            frameRate: 12, repeat: -1,
          });
        }
        const spr = this.scene.add.sprite(0, iconY, spriteInfo.key, 0)
          .setDisplaySize(iconSize, iconSize);
        if (!isReducedMotion(this.scene)) spr.play(animKey);
        container.add(spr);
        this.animSprites.push(spr);
      } else {
        const iconKey = `wicon_${upgrade.id}`;
        if (this.scene.textures.exists(iconKey)) {
          const src = this.scene.textures.get(iconKey).source[0];
          const scale = iconSize / Math.max(src.width, src.height);
          container.add(this.scene.add.image(0, iconY, iconKey).setScale(scale));
        }
      }
    } else {
      const letter = TYPE_LABELS[type] || '?';
      container.add(this.scene.add.text(0, iconY, letter, {
        fontFamily: 'Arial Black', fontSize: '48px', color: '#ffffff',
        fontStyle: 'bold', stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5));
    }

    // ── Stat display for weapons / description for passives ─────────
    const descY = iconY + iconSize / 2 + 10;
    if (isWeapon) {
      const ws = WEAPON_STATS[upgrade.id];
      const lvNext = ws?.levels[nextLevel - 1];
      const lvCur = curLevel > 0 ? ws?.levels[curLevel - 1] : null;

      let cy = descY;

      if (lvNext) {
        // ── Divider line ──
        const divG = this.scene.add.graphics();
        divG.lineStyle(1, 0x334466, 0.6);
        divG.lineBetween(-hw + 16, cy, hw - 16, cy);
        container.add(divG);
        cy += 8;

        // ── Compact stat row: DMG + SPD side by side ──
        const colW = (CARD_W - 32) / 2;
        const col1X = -hw + 16 + colW / 2;
        const col2X = hw - 16 - colW / 2;

        // DMG column
        container.add(this.scene.add.text(col1X, cy, 'DMG', {
          fontFamily: 'Arial', fontSize: '15px', color: '#FF6644',
          fontStyle: 'bold',
        }).setOrigin(0.5, 0));
        const dmgVal = lvCur ? `${lvCur.dmg}→${lvNext.dmg}` : `${lvNext.dmg}`;
        container.add(this.scene.add.text(col1X, cy + 12, dmgVal, {
          fontFamily: 'Arial Black', fontSize: '15px',
          color: lvCur && lvCur.dmg !== lvNext.dmg ? '#FFCC44' : '#FFFFFF',
          fontStyle: 'bold',
        }).setOrigin(0.5, 0));

        // SPD column
        container.add(this.scene.add.text(col2X, cy, 'SPD', {
          fontFamily: 'Arial', fontSize: '15px', color: '#44CC88',
          fontStyle: 'bold',
        }).setOrigin(0.5, 0));
        const spdVal = lvNext.interval > 0
          ? (lvCur && lvCur.interval !== lvNext.interval
              ? `${lvCur.interval}→${lvNext.interval}s`
              : `${lvNext.interval}s`)
          : '—';
        container.add(this.scene.add.text(col2X, cy + 12, spdVal, {
          fontFamily: 'Arial Black', fontSize: '15px',
          color: lvCur && lvCur.interval !== lvNext.interval ? '#FFCC44' : '#FFFFFF',
          fontStyle: 'bold',
        }).setOrigin(0.5, 0));
        cy += 34;

        // ── Special ability description ──
        if (lvNext.special) {
          // For level-ups, show delta description
          let specialText = lvNext.special;
          if (lvCur?.special && lvCur.special !== lvNext.special) {
            specialText = lvNext.special;
          }
          container.add(this.scene.add.text(0, cy, specialText, {
            fontFamily: 'Arial', fontSize: '16px', color: '#BBCCEE',
            fontStyle: 'bold', align: 'center',
            wordWrap: { width: CARD_W - 24 }, lineSpacing: 1,
          }).setOrigin(0.5, 0));
        }
      }
    } else {
      // Non-weapon: description + stat
      const descText = isHeal ? 'Restores health.' : (upgrade.description || '');
      const descT = this.scene.add.text(0, descY, descText, {
        fontFamily: 'Arial', fontSize: '14px', color: '#99AABB',
        wordWrap: { width: CARD_W - 32 }, align: 'center', lineSpacing: 1,
      }).setOrigin(0.5, 0);
      container.add(descT);

      if (!isHeal) {
        const stat = upgrade.levels?.[nextLevel - 1]?.stat || '';
        if (stat) {
          container.add(this.scene.add.text(0, descY + descT.height + 8, stat, {
            fontFamily: 'Arial Black', fontSize: '15px', color: '#88CCFF',
            fontStyle: 'bold', align: 'center', wordWrap: { width: CARD_W - 32 },
          }).setOrigin(0.5, 0));
        }
      }
    }

    // ── Star rating (CraftPix stars) ─────────────────────────────────
    // Catalogue-derived synergy/evolution preview. It describes the state
    // after taking this card, so new milestones are visible before selection.
    const progressLines = data.progress?.summaryLines?.slice(0, 2) || [];
    progressLines.forEach((line, lineIndex) => {
      const ready = line.includes('READY');
      container.add(this.scene.add.text(0, hh - 76 + lineIndex * 14, line, {
        fontFamily: 'Arial Black, Arial', fontSize: '16px',
        color: ready ? '#66FFAA' : '#88CCFF', fontStyle: 'bold', align: 'center',
        stroke: '#000000', strokeThickness: 2,
        wordWrap: { width: CARD_W - 24 },
      }).setOrigin(0.5));
    });

    const totalStars = Math.min(maxLevel, 5);
    const starSize = 22;
    const starGap = 5;
    const starsY = hh - 22;
    const starsW = totalStars * (starSize + starGap) - starGap;
    const starsStartX = -starsW / 2 + starSize / 2;

    const hasGold  = this.scene.textures.exists('gui_star_gold');
    const hasEmpty = this.scene.textures.exists('gui_star_empty');
    for (let s = 0; s < totalStars; s++) {
      const sx = starsStartX + s * (starSize + starGap);
      const filled = s < nextLevel;
      if (filled && hasGold) {
        container.add(this.scene.add.image(sx, starsY, 'gui_star_gold')
          .setDisplaySize(starSize, starSize));
      } else if (hasEmpty) {
        container.add(this.scene.add.image(sx, starsY, 'gui_star_empty')
          .setDisplaySize(starSize, starSize));
      }
    }

    // ── Hit zone ─────────────────────────────────────────────────────
    // IMPORTANT: In Phaser 3, interactive objects inside containers with
    // setScrollFactor(0) break when the camera is scrolled (e.g. open world).
    // Fix: add the hit zone directly to the scene (not container) at the same
    // screen-space position, with its own setScrollFactor(0).
    const hitZone = this.scene.add.rectangle(x, y, CARD_W, CARD_H, 0x000000, 0)
      .setDepth(351).setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    hitZone.on('pointerover', () => {
      if (!this.active) return;
      this._showCardDetail(data);
      this.scene.tweens.add({ targets: container, scaleX: 1.05, scaleY: 1.05, duration: 100 });
    });
    hitZone.on('pointerout', () => {
      if (!this.active) return;
      this.scene.tweens.add({ targets: container, scaleX: 1, scaleY: 1, duration: 100 });
    });
    hitZone.on('pointerdown', () => {
      if (!this.active) return;
      this.active = false;
      this._onCardSelected(container, data);
    });
    this._objects.push(hitZone);

    // Slide up from bottom
    this.scene.tweens.add({
      targets: container, y, duration: 350, delay: index * 120, ease: 'Back.easeOut',
    });

    return { container, data, targetY: y };
  }

  // ── Selection ───────────────────────────────────────────────────────

  _onCardSelected(selectedContainer, data) {
    const scene = this.scene;
    scene.audio?.playCardSelect?.();
    scene.tweens.add({ targets: selectedContainer, scaleX: 1.08, scaleY: 1.08, duration: 160 });

    this.cards.forEach(({ container }) => {
      if (container !== selectedContainer) {
        scene.tweens.add({
          targets: container, alpha: 0, scaleX: 0.9, scaleY: 0.9,
          duration: 200, ease: 'Quad.easeIn',
        });
      }
    });

    const finishSelection = () => {
      this.upgradeManager.applyUpgrade(data.upgrade.id);
      this._cleanup();
      this.upgradeManager.onCardSelected();
    };
    const selectionDelay = motionDuration(scene, 300);
    scene.resources?.timeout?.(finishSelection, selectionDelay, 'ui')
      ?? scene.time.delayedCall(selectionDelay, finishSelection);
  }

  settleForPausedClock() {
    for (const object of this._objects) object?.setAlpha?.(1);
    for (const card of this.cards) card.container?.setY?.(card.targetY);
  }

  _cleanup() {
    hideChoiceDetail();
    if (this._onCardKeyDown) this.scene.input.keyboard?.off?.('keydown', this._onCardKeyDown);
    this._onCardKeyDown = null;
    this.animSprites.forEach(spr => { if (spr?.anims) spr.stop(); });
    this.animSprites = [];
    this._objects.forEach(obj => { if (obj?.destroy) obj.destroy(); });
    this._objects = [];
    this.cards = [];
    this.active = false;
  }
}

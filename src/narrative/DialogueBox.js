// src/narrative/DialogueBox.js
// RPG-style portrait dialogue box at bottom of screen.
// Game PAUSES during dialogue (cutscenePlaying = true).
// Separate from DialogueOverlay (used for boss phase transitions).
//
// Portrait animation cycle:
//   TALKING  → plays figgykun_normal (odd lines) or figgykun_normal2 (even lines)
//   IDLE     → switches to figgykun_blink loop while waiting for tap
//   Next tap → resumes TALKING with the alternate normal spritesheet

import { GAME } from '../config/constants.js';
import { CHARACTERS } from '../config/story.js';
import { isReducedMotion } from '../systems/AccessibilitySettings.js';

// ═══════════════════════════════════════════════════════════════════════════
// Animal Crossing-style procedural talk blips
// Each letter triggers a short pitched oscillator blip.
// ═══════════════════════════════════════════════════════════════════════════
let _talkCtx = null; // shared AudioContext
const TALK_BASE_FREQ = 280;  // base pitch (higher = more chirpy)
const TALK_BLIP_DUR = 0.06;  // seconds per blip
const TALK_VOLUME = 0.12;

function _getTalkCtx() {
  if (!_talkCtx) {
    _talkCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return _talkCtx;
}

/** Play a single talk blip pitched by the character code */
function playTalkBlip(char) {
  if (!char || char === ' ' || char === '\n') return;
  try {
    const ctx = _getTalkCtx();
    const code = char.toLowerCase().charCodeAt(0);
    // Map a-z to a pitch range; punctuation gets a lower blip
    const isLetter = code >= 97 && code <= 122;
    const freq = isLetter
      ? TALK_BASE_FREQ + ((code - 97) / 26) * 120 + Math.random() * 20
      : TALK_BASE_FREQ * 0.7 + Math.random() * 30;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    // Quick pitch slide down for that Animal Crossing feel
    osc.frequency.exponentialRampToValueAtTime(freq * 0.85, ctx.currentTime + TALK_BLIP_DUR);
    gain.gain.setValueAtTime(TALK_VOLUME, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + TALK_BLIP_DUR);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + TALK_BLIP_DUR);
  } catch (_) { /* audio not available */ }
}

const BOX_H = Math.floor(GAME.HEIGHT * 0.20); // bottom 20%
const BOX_W = GAME.WIDTH;
const BOX_Y = GAME.HEIGHT - BOX_H;
const DEPTH = 350;
const PORTRAIT_MARGIN = 20;
const PORTRAIT_PAD = 16; // vertical padding inside box
const TYPEWRITER_MS = 30; // ms per character
const NAME_SIZE = 28;
const TEXT_SIZE = 24;

// Alternate talk sheets for variety between lines
const TALK_SHEETS = ['figgykun_normal', 'figgykun_normal2'];
const BLINK_SHEET = 'figgykun_blink';

// Shoulder width in source pixels (measured at 70% content height).
// Used to scale all portrait sheets so the character's shoulders are
// the same on-screen width, preventing size jumps between animations.
const SHOULDER_PX = {
  figgykun_normal:  173,
  figgykun_normal2: 206,
  figgykun_blink:   279,
  figgykun_scared:  200,
  figgykun_defeated: 200,
  figgykun_beforehelmet: 200,
  figgykun_helmettalking1: 280,
  figgykun_helmettalking2: 280,
  jose_talk1: 336,
  jose_talk2: 336,
  jose_blink: 336,
  jose_brokentalk1: 336,
  jose_brokentalk2: 336,
  aax_calm: 280,
  aax_smug: 280,
  aax_rage: 280,
  aax_unhinged: 280,
  darian_neutral: 280,
  darian_open: 280,
};
const TARGET_SHOULDER_W = 120; // desired on-screen shoulder width in game pixels
export const DIALOGUE_BOX_UI_DELAYS = Object.freeze({
  INPUT_GRACE: 200,
  BLINK_FIRST: 3000,
  BLINK_NEXT: 5000,
  JOSE_BLINK_NEXT: 3000,
  UPGRADE_CONTINUATION: 300,
});

// Per-sheet display sizes — exact ratios from measured frame dims (187x333, 139x333, 191x333)
const DIALOGUE_SIZES = {
  figgykun_beforehelmet:    { w: 179, h: 320 },
  figgykun_helmeton:        { w: 134, h: 320 },
  figgykun_helmettalking1:  { w: 183, h: 320 },
  figgykun_helmettalking2:  { w: 183, h: 320 },
};

export class DialogueBox {
  constructor(scene) {
    this.scene = scene;
    this._objects = [];
    this._visible = false;
    this._queue = [];
    this._onComplete = null;
    this._typeTimer = null;
    this._inputGraceTimer = null;
    this._fullText = '';
    this._charIndex = 0;
    this._textObj = null;
    this._tapReady = false;
    this._typingDone = false;
    this.portrait = null;
    this._lineIndex = 0; // tracks which talk sheet to use
    this._destroyed = false;
    this._lifecycleGeneration = 1;
    this._uiContinuations = new Set();
  }

  showSequence(lines, onComplete) {
    if (this._destroyed) return;
    if (!lines || lines.length === 0) {
      onComplete?.();
      return;
    }
    this._queue = [...lines];
    this._onComplete = onComplete || null;
    this._lineIndex = 0;
    this.scene.cutscenePlaying = true;
    this._showNext();
  }

  _showNext() {
    if (this._queue.length === 0) {
      this._cleanup();
      this.scene.cutscenePlaying = false;
      this._fireQueuedUpgrades();
      this._onComplete?.();
      return;
    }
    const entry = this._queue.shift();
    this._showLine(entry);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ANIMATION HELPERS
  // ═══════════════════════════════════════════════════════════════════════════

  /** Ensure anim exists for a spritesheet key, return the anim key string */
  _ensureAnim(texKey, { suffix = '', frameRate = 10, repeat = -1 } = {}) {
    const scene = this.scene;
    const animKey = `dialogue_${texKey}${suffix}`;
    if (!scene.anims.exists(animKey)) {
      if (!scene.textures.exists(texKey)) return null;
      const totalFrames = scene.textures.get(texKey).frameTotal - 1;
      // Guard: single-frame or placeholder textures can't be animated
      if (totalFrames < 2) return null;
      scene.anims.create({
        key: animKey,
        frames: scene.anims.generateFrameNumbers(texKey, {
          start: 0, end: totalFrames - 1,
        }),
        frameRate,
        repeat,
      });
    }
    return animKey;
  }

  /** Pick the talk spritesheet: use the portrait from story config if it's
   *  a special expression (scared, nervous etc.), otherwise alternate
   *  between normal/normal2 for variety. */
  _getTalkSheet(storyPortrait) {
    // If the story specifies a portrait, use it directly
    // Only alternate figgykun normal/normal2 when no specific portrait is given
    // or when figgykun_normal is explicitly requested
    if (storyPortrait && !storyPortrait.startsWith('figgykun_normal')) {
      return storyPortrait;
    }
    if (!storyPortrait) {
      // No portrait specified — return null to skip portrait rendering
      return null;
    }
    // Alternate between normal and normal2 for FiggyKun
    return TALK_SHEETS[this._lineIndex % TALK_SHEETS.length];
  }

  /** Switch the portrait sprite to a different animation, shoulder-grounded sizing */
  _switchPortraitAnim(texKey, animKey) {
    if (!this.portrait || !this.portrait.active) return;
    animKey = animKey || this._ensureAnim(texKey);
    if (!animKey) return;
    if (this.portrait.anims.currentAnim?.key === animKey) return;
    this.portrait.play(animKey);
    // Per-key display size if available, else shoulder-based scaling
    const pds = DIALOGUE_SIZES[texKey];
    if (pds) {
      this.portrait.setDisplaySize(pds.w, pds.h);
    } else {
      const frame = this.portrait.frame;
      const shoulderSrc = SHOULDER_PX[texKey] || frame.width * 0.45;
      const scale = TARGET_SHOULDER_W / shoulderSrc;
      this.portrait.setDisplaySize(frame.width * scale, frame.height * scale);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SHOW LINE
  // ═══════════════════════════════════════════════════════════════════════════

  _showLine({ char, portrait, text }) {
    this._cleanup();
    this._visible = true;
    this._tapReady = false;
    this._typingDone = false;

    const scene = this.scene;
    const reducedMotion = isReducedMotion(scene);
    const charDef = CHARACTERS[char] || CHARACTERS.SYSTEM;

    // ── Backdrop — GUI window image or fallback ──
    if (scene.textures.exists('gui_dialogue_window')) {
      const bgImg = scene.add.image(BOX_W / 2, BOX_Y + BOX_H / 2, 'gui_dialogue_window');
      bgImg.setDisplaySize(BOX_W, BOX_H);
      bgImg.setDepth(DEPTH).setScrollFactor(0).setAlpha(0.92);
      this._objects.push(bgImg);
    } else {
      const bg = scene.add.graphics().setDepth(DEPTH).setScrollFactor(0);
      bg.fillStyle(0x0A0A1A, 0.9);
      bg.fillRoundedRect(0, BOX_Y, BOX_W, BOX_H, { tl: 8, tr: 8, bl: 0, br: 0 });
      this._objects.push(bg);
    }

    // ── Determine talk sheet for this line ──
    const talkSheet = this._getTalkSheet(portrait);
    this._currentTalkSheet = talkSheet;
    this._lineIndex++;

    // ── Portrait — animated sprite, shoulder-grounded sizing ──
    let portraitDisplayW = 0;
    const talkAnimKey = this._ensureAnim(talkSheet);
    this._ensureAnim(BLINK_SHEET);

    // Portrait offset tweaks: +10px right, -10px up from default position
    const portraitX = PORTRAIT_MARGIN + 10;
    const portraitY = BOX_Y + BOX_H - PORTRAIT_PAD - 10;

    if (talkAnimKey && scene.textures.exists(talkSheet)) {
      this.portrait = scene.add.sprite(0, 0, talkSheet, 0);
      // Per-key display size if available, else shoulder-based scaling
      const pds = DIALOGUE_SIZES[talkSheet];
      let portraitDisplayH;
      if (pds) {
        portraitDisplayW = pds.w;
        portraitDisplayH = pds.h;
      } else {
        const frame = this.portrait.frame;
        const srcW = frame.width;
        const srcH = frame.height;
        const shoulderSrc = SHOULDER_PX[talkSheet] || srcW * 0.45;
        const scale = TARGET_SHOULDER_W / shoulderSrc;
        portraitDisplayW = srcW * scale;
        portraitDisplayH = srcH * scale;
      }
      this.portrait.setOrigin(0, 1);
      this.portrait.setPosition(portraitX, portraitY);
      this.portrait.setDisplaySize(portraitDisplayW, portraitDisplayH);
      this.portrait.setDepth(DEPTH + 1).setScrollFactor(0);
      if (!reducedMotion) this.portrait.play(talkAnimKey);
      else this.portrait.setFrame(0);
      this._objects.push(this.portrait);
    }

    // ── Name label — positioned at roughly eye-height of the portrait ──
    const fixedPortraitW = Math.max(portraitDisplayW, 255);
    const textX = portraitX + fixedPortraitW + 16;
    // Eye height is roughly 40% down from portrait top; portrait bottom is at portraitY
    // Portrait display height ≈ 427 for normal, so top ≈ portraitY - 427
    // Eye ≈ top + 40% = portraitY - 427 + 171 ≈ portraitY - 256
    // Simplified: place name at BOX_Y + 40% of BOX_H
    const nameY = BOX_Y + Math.floor(BOX_H * 0.28);
    const nameLabel = scene.add.text(textX, nameY, charDef.name, {
      fontFamily: 'Arial Black, Arial',
      fontSize: `${NAME_SIZE}px`,
      color: charDef.color,
      fontStyle: 'bold',
      stroke: '#000',
      strokeThickness: 2,
    }).setDepth(DEPTH + 1).setScrollFactor(0);
    this._objects.push(nameLabel);

    // ── Dialogue text (typewriter) ──
    this._fullText = text;
    this._charIndex = 0;
    this._textObj = scene.add.text(textX, nameY + NAME_SIZE + 8, '', {
      fontFamily: 'Arial',
      fontSize: `${TEXT_SIZE}px`,
      color: '#EEEEEE',
      stroke: '#000',
      strokeThickness: 1,
      wordWrap: { width: BOX_W - textX - 20 },
      lineSpacing: 4,
    }).setDepth(DEPTH + 1).setScrollFactor(0);
    this._objects.push(this._textObj);

    // ── TAP TO CONTINUE hint ──
    this._tapHint = scene.add.text(BOX_W - 20, BOX_Y + BOX_H - 16, 'TAP TO CONTINUE \u25B6', {
      fontFamily: 'Arial',
      fontSize: '14px',
      color: '#888888',
      stroke: '#000',
      strokeThickness: 1,
    }).setOrigin(1, 1).setDepth(DEPTH + 1).setScrollFactor(0).setAlpha(0);
    this._objects.push(this._tapHint);

    // ── Typewriter ──
    if (reducedMotion) {
      this._charIndex = this._fullText.length;
      this._textObj?.setText(this._fullText);
      this._onTypingDone();
    } else this._typeTimer = this._setUiInterval(() => {
        if (this._charIndex < this._fullText.length) {
          this._charIndex++;
          this._textObj?.setText(this._fullText.substring(0, this._charIndex));
          // Animal Crossing talk blip on every other character (skip spaces)
          if (this._charIndex % 2 === 0) {
            playTalkBlip(this._fullText[this._charIndex - 1]);
          }
        } else {
          this._cancelUiHandle(this._typeTimer);
          this._typeTimer = null;
          this._onTypingDone();
        }
    }, TYPEWRITER_MS);

    // ── Input (200ms grace) ──
    this._inputGraceTimer = this._setUiTimeout(() => {
      this._inputGraceTimer = null;
      if (!this._visible) return;
      this._tapReady = true;
      this._inputHandler = () => this._onTap();
      if (typeof window !== 'undefined' && window.__SA_DIALOGUE_INPUT_ROUTED) {
        window.__SA_DIALOGUE_ADVANCE = this._inputHandler;
      } else {
        scene.input.on('pointerdown', this._inputHandler);
        this._keyHandler = (e) => {
          if (e.key === ' ' || e.key === 'Enter' || e.code === 'Space' || e.code === 'Enter') this._onTap();
        };
        window.addEventListener('keydown', this._keyHandler, true);
      }
      this._dialogueButton = typeof document !== 'undefined'
        ? document.getElementById('dialogue-advance') : null;
      if (this._dialogueButton) {
        const rect = scene.game?.canvas?.getBoundingClientRect?.();
        if (rect) {
          this._dialogueButton.style.left = `${rect.left}px`;
          this._dialogueButton.style.top = `${rect.top + rect.height * 0.8}px`;
          this._dialogueButton.style.width = `${rect.width}px`;
          this._dialogueButton.style.height = `${rect.height * 0.2}px`;
        }
        this._dialogueButtonHandler = (event) => {
          event.preventDefault();
          this._onTap();
        };
        this._dialogueButton.addEventListener('click', this._dialogueButtonHandler);
        this._dialogueButton.hidden = false;
      }
    }, reducedMotion ? 0 : DIALOGUE_BOX_UI_DELAYS.INPUT_GRACE);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TYPING DONE → IDLE BLINK CYCLE
  // ═══════════════════════════════════════════════════════════════════════════

  _onTypingDone() {
    this._typingDone = true;

    // Start the idle blink cycle: hold frame 0 → quick blink → hold → repeat
    this._startIdleBlink();

    // Show tap hint
    if (this._tapHint?.active !== false) {
      this._tapHint.setAlpha(1);
      this._tapHint.setAlpha(1);
    }
  }

  /** Idle cycle: hold on blink frame 0, then play blink once at 2x speed, repeat.
   *  For helmet portraits (figgykun_helmet*), skip the blink sheet entirely
   *  and just freeze on frame 0 of the current talk sheet. */
  _startIdleBlink() {
    this._stopIdleBlink();

    if (isReducedMotion(this.scene)) {
      if (this.portrait?.active) {
        this.portrait.anims.stop();
        this.portrait.setFrame(0);
      }
      return;
    }

    // Non-FiggyKun/Jose portraits (AAX, Darian, etc.) or helmet/broken: no blink — freeze on frame 0
    if (this._currentTalkSheet && (
      this._currentTalkSheet.startsWith('figgykun_helmet') ||
      this._currentTalkSheet.startsWith('jose_broken') ||
      this._currentTalkSheet.startsWith('aax_') ||
      this._currentTalkSheet.startsWith('darian_')
    )) {
      if (this.portrait?.active) {
        this.portrait.anims.stop();
        this.portrait.setFrame(0);
      }
      return;
    }

    // Jose portraits: use jose_blink (first row = 6 frames only)
    if (this._currentTalkSheet && this._currentTalkSheet.startsWith('jose_talk')) {
      const joseBlinkKey = 'jose_blink';
      const joseBlinkAnimKey = this._ensureAnim(joseBlinkKey, {
        suffix: '_row1', frameRate: 40, repeat: 0,
      });
      // Override: only use first 6 frames (first row)
      if (joseBlinkAnimKey && !this._joseBlinkFixed) {
        this._joseBlinkFixed = true;
        const scene = this.scene;
        const fixedKey = 'dialogue_jose_blink_row1_6';
        if (!scene.anims.exists(fixedKey)) {
          scene.anims.create({
            key: fixedKey,
            frames: scene.anims.generateFrameNumbers(joseBlinkKey, { start: 0, end: 5 }),
            frameRate: 40,
            repeat: 0,
          });
        }
      }
      const blinkKey = 'dialogue_jose_blink_row1_6';
      if (!this.scene.anims.exists(blinkKey)) {
        // Fallback: freeze
        if (this.portrait?.active) { this.portrait.anims.stop(); this.portrait.setFrame(0); }
        return;
      }
      this._switchPortraitAnim(joseBlinkKey, blinkKey);
      if (this.portrait?.active) {
        this.portrait.anims.stop();
        this.portrait.setFrame(0);
      }
      this._idleBlinkTimer = this._setUiTimeout(() => {
        this._playJoseBlink(blinkKey, joseBlinkKey);
      }, DIALOGUE_BOX_UI_DELAYS.BLINK_FIRST);
      return;
    }

    // Ensure the single-play blink animation exists (20fps, plays once)
    const blinkOnceKey = this._ensureAnim(BLINK_SHEET, {
      suffix: '_once', frameRate: 40, repeat: 0,
    });
    if (!blinkOnceKey) return;

    // Switch to blink sheet and freeze on frame 0 (idle hold)
    this._switchPortraitAnim(BLINK_SHEET, blinkOnceKey);
    if (this.portrait?.active) {
      this.portrait.anims.stop();
      this.portrait.setFrame(0);
      // Re-apply shoulder scaling for blink sheet
      const frame = this.portrait.frame;
      const shoulderSrc = SHOULDER_PX[BLINK_SHEET] || frame.width * 0.45;
      const scale = TARGET_SHOULDER_W / shoulderSrc;
      this.portrait.setDisplaySize(frame.width * scale, frame.height * scale);
    }

    // First blink after 3 seconds
    this._idleBlinkTimer = this._setUiTimeout(() => {
      this._playIdleBlink(blinkOnceKey);
    }, DIALOGUE_BOX_UI_DELAYS.BLINK_FIRST);
  }

  _playIdleBlink(blinkOnceKey) {
    if (!this.portrait?.active || !this._visible) return;

    // Play the blink animation once at 2x speed
    this.portrait.play(blinkOnceKey);
    // Re-apply shoulder scaling
    const frame = this.portrait.frame;
    const shoulderSrc = SHOULDER_PX[BLINK_SHEET] || frame.width * 0.45;
    const scale = TARGET_SHOULDER_W / shoulderSrc;
    this.portrait.setDisplaySize(frame.width * scale, frame.height * scale);

    // When blink finishes, hold frame 0 again, then schedule next blink
    this.portrait.once('animationcomplete', () => {
      if (!this.portrait?.active || !this._visible) return;
      this.portrait.anims.stop();
      this.portrait.setFrame(0);
      // Next blink after 5 seconds
      this._idleBlinkTimer = this._setUiTimeout(() => {
        this._playIdleBlink(blinkOnceKey);
      }, DIALOGUE_BOX_UI_DELAYS.BLINK_NEXT);
    });
  }

  _playJoseBlink(blinkAnimKey, blinkTexKey) {
    if (!this.portrait?.active || !this._visible) return;
    this._switchPortraitAnim(blinkTexKey, blinkAnimKey);
    this.portrait.play(blinkAnimKey);
    const frame = this.portrait.frame;
    const shoulderSrc = SHOULDER_PX[blinkTexKey] || frame.width * 0.45;
    const scale = TARGET_SHOULDER_W / shoulderSrc;
    this.portrait.setDisplaySize(frame.width * scale, frame.height * scale);
    this.portrait.once('animationcomplete', () => {
      if (!this.portrait?.active || !this._visible) return;
      this.portrait.anims.stop();
      this.portrait.setFrame(0);
      this._idleBlinkTimer = this._setUiTimeout(() => {
        this._playJoseBlink(blinkAnimKey, blinkTexKey);
      }, DIALOGUE_BOX_UI_DELAYS.JOSE_BLINK_NEXT);
    });
  }

  _stopIdleBlink() {
    if (this._idleBlinkTimer) {
      this._cancelUiHandle(this._idleBlinkTimer);
      this._idleBlinkTimer = null;
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // INPUT
  // ═══════════════════════════════════════════════════════════════════════════

  _onTap() {
    if (!this._tapReady) return;
    if (!this._typingDone) {
      // Skip to full text
      if (this._typeTimer) {
        this._cancelUiHandle(this._typeTimer);
        this._typeTimer = null;
      }
      this._charIndex = this._fullText.length;
      this._textObj?.setText(this._fullText);
      this._onTypingDone();
      return;
    }
    this._removeInput();
    this._showNext();
  }

  _removeInput() {
    if (this._dialogueButton) {
      if (this._dialogueButtonHandler) {
        this._dialogueButton.removeEventListener('click', this._dialogueButtonHandler);
      }
      this._dialogueButton.hidden = true;
    }
    this._dialogueButton = null;
    this._dialogueButtonHandler = null;
    if (this._inputHandler) {
      if (typeof window !== 'undefined' && window.__SA_DIALOGUE_ADVANCE === this._inputHandler) {
        window.__SA_DIALOGUE_ADVANCE = null;
      } else {
        this.scene.input.off('pointerdown', this._inputHandler);
      }
      this._inputHandler = null;
    }
    if (this._keyHandler) {
      window.removeEventListener('keydown', this._keyHandler, true);
      this._keyHandler = null;
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // CLEANUP
  // ═══════════════════════════════════════════════════════════════════════════

  _cleanup() {
    this._removeInput();
    this._cancelUiHandle(this._inputGraceTimer);
    this._inputGraceTimer = null;
    this._stopIdleBlink();
    if (this._typeTimer) {
      this._cancelUiHandle(this._typeTimer);
      this._typeTimer = null;
    }
    for (const obj of this._objects) {
      obj?.destroy?.();
    }
    this._objects = [];
    this._textObj = null;
    this._tapHint = null;
    this.portrait = null;
    this._visible = false;
  }

  _fireQueuedUpgrades() {
    const um = this.scene.upgradeManager;
    if (!um) return;
    if (um._queuedWeaponSelection) {
      um._queuedWeaponSelection = false;
      this._setUiTimeout(() => um.triggerWeaponOnlySelection(), DIALOGUE_BOX_UI_DELAYS.UPGRADE_CONTINUATION);
    } else if (um._queuedLevelUp) {
      um._queuedLevelUp = false;
      this._setUiTimeout(() => um.triggerCardSelection(), DIALOGUE_BOX_UI_DELAYS.UPGRADE_CONTINUATION);
    }
  }

  _setUiTimeout(callback, delay) {
    if (this._destroyed) return null;
    const generation = this._lifecycleGeneration;
    let handle = null;
    const wrapped = () => {
      this._uiContinuations.delete(handle);
      if (this._destroyed || generation !== this._lifecycleGeneration) return;
      callback();
    };
    handle = this.scene?.resources?.timeout?.(wrapped, delay, 'ui');
    if (!handle) {
      const id = setTimeout(wrapped, delay);
      handle = { remove: () => clearTimeout(id) };
    }
    this._uiContinuations.add(handle);
    return handle;
  }

  _setUiInterval(callback, delay) {
    if (this._destroyed) return null;
    const generation = this._lifecycleGeneration;
    let handle = null;
    const wrapped = () => {
      if (this._destroyed || generation !== this._lifecycleGeneration) return;
      callback();
    };
    handle = this.scene?.resources?.interval?.(wrapped, delay, 'ui');
    if (!handle) {
      const id = setInterval(wrapped, delay);
      handle = { remove: () => clearInterval(id) };
    }
    this._uiContinuations.add(handle);
    return handle;
  }

  _cancelUiHandle(handle) {
    if (!handle) return false;
    this._uiContinuations.delete(handle);
    if (this.scene?.resources?.cancel?.(handle)) return true;
    handle.remove?.(false);
    return true;
  }

  isVisible() {
    return this._visible;
  }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._lifecycleGeneration++;
    for (const handle of [...this._uiContinuations]) this._cancelUiHandle(handle);
    this._uiContinuations.clear();
    this._cleanup();
    this._queue = [];
    this._onComplete = null;
    if (this.scene) this.scene.cutscenePlaying = false;
  }
}

// src/narrative/CutscenePlayer.js
// Boss intro/defeat cinematic sequences.
//
// INTRO FLOW (2-phase, all within full-screen cutscene overlay):
//   Phase 1 — Dark overlay + "BOSS" label + portrait card (name/title/quote).
//             Player taps to dismiss.
//   Phase 2 — Card elements fade, overlay stays. Dialogue lines shown
//             one at a time with large portrait, typewriter text, talk blips,
//             all within the same full-screen cutscene overlay.
//   After all dialogue → onComplete fires (boss moves to attack position).

import { GAME } from '../config/constants.js';
import { CHARACTERS } from '../config/story.js';

const DEPTH = 380;
const BAR_H = 80;
const BAR_SLIDE_MS = 300;
const PORTRAIT_SIZE = 550; // large boss portrait — head fills the card
const SHOULDER_PX = {
  figgykun_normal:          173,
  figgykun_normal2:         206,
  figgykun_blink:           279,
  figgykun_scared:          200,
  figgykun_beforehelmet:    200,
  figgykun_helmeton:        280,
  figgykun_helmettalking1:  280,
  figgykun_helmettalking2:  280,
  figgykun_defeated:        200,
  figgykun_brokenhelmettalk: 240,
  jose_talk1:               336,
  jose_talk2:               336,
  jose_helmeton:            336,
  jose_brokentalk1:         336,
  jose_brokentalk2:         336,
  aax_calm:                 280,
  aax_smug:                 280,
  aax_rage:                 280,
  aax_unhinged:             280,
  darian_neutral:           280,
  darian_open:              280,
};
const DIALOGUE_TARGET_SHOULDER_W = 200;
const DIALOGUE_LOCK_W = 280; // fixed display width for all dialogue portraits (consistent left/right edges)
const CARD_TARGET_SHOULDER_W = 240;
const CARD_SHOULDER_PX = SHOULDER_PX;

// Per-sheet display sizes — exact ratios from measured frame dims (187x333, 139x333, 191x333)
const INTRO_SIZES = {
  figgykun_beforehelmet:       { w: 314, h: 560 },
  figgykun_helmeton:           { w: 314, h: 749 },
  figgykun_helmettalking1:     { w: 321, h: 560 },
  figgykun_helmettalking2:     { w: 321, h: 560 },
  figgykun_brokenhelmettalk:   { w: 321, h: 560 },
};
const DIALOGUE_SIZES = {
  figgykun_beforehelmet:       { w: 179, h: 320 },
  figgykun_helmeton:           { w: 134, h: 320 },
  figgykun_helmettalking1:     { w: 183, h: 320 },
  figgykun_helmettalking2:     { w: 183, h: 320 },
  figgykun_brokenhelmettalk:   { w: 183, h: 320 },
};
const TYPEWRITER_MS = 30; // ms per character
const TALK_BASE_FREQ = 280;
const TALK_BLIP_DUR = 0.06;
const TALK_VOLUME = 0.12;

let _talkCtx = null;
function _getTalkCtx() {
  if (!_talkCtx) _talkCtx = new (window.AudioContext || window.webkitAudioContext)();
  return _talkCtx;
}
function playTalkBlip(char) {
  if (!char || char === ' ' || char === '\n') return;
  try {
    const ctx = _getTalkCtx();
    const code = char.toLowerCase().charCodeAt(0);
    const isLetter = code >= 97 && code <= 122;
    const freq = isLetter
      ? TALK_BASE_FREQ + ((code - 97) / 26) * 120 + Math.random() * 20
      : TALK_BASE_FREQ * 0.7 + Math.random() * 30;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.85, ctx.currentTime + TALK_BLIP_DUR);
    gain.gain.setValueAtTime(TALK_VOLUME, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + TALK_BLIP_DUR);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + TALK_BLIP_DUR);
  } catch (_) { /* audio not available */ }
}

export class CutscenePlayer {
  constructor(scene) {
    this.scene = scene;
    this._objects = [];
    this._visible = false;
    this._lineQueue = [];
    this._onComplete = null;
    this._tapReady = false;
    this._rafIds = []; // track requestAnimationFrame IDs for cleanup
  }

  // ── Timer/Tween helpers (bypass broken Phaser 4 RC6 timers) ────────────

  _delay(ms, fn) {
    return this.scene.time.delayedCall(ms, fn);
  }

  _manualTween(target, props, duration, ease, onComplete) {
    if (!target) { onComplete?.(); return; }
    const startVals = {};
    for (const key of Object.keys(props)) {
      startVals[key] = target[key];
    }
    let lastTime = null;
    let elapsed = 0;
    const tick = (now) => {
      if (lastTime !== null) elapsed += now - lastTime;
      lastTime = now;
      let t = Math.min(elapsed / duration, 1);
      if (ease === 'easeOut') t = t * (2 - t);
      else if (ease === 'easeInOut') t = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
      for (const key of Object.keys(props)) {
        target[key] = startVals[key] + (props[key] - startVals[key]) * t;
      }
      if (elapsed >= duration) {
        for (const key of Object.keys(props)) {
          target[key] = props[key];
        }
        onComplete?.();
      } else {
        const id = requestAnimationFrame(tick);
        this._rafIds.push(id);
      }
    };
    const id = requestAnimationFrame(tick);
    this._rafIds.push(id);
    return id;
  }

  _delayedTween(target, props, duration, ease, delayMs, onComplete) {
    this._delay(delayMs, () => {
      this._manualTween(target, props, duration, ease, onComplete);
    });
  }

  _pulseTween(target, prop, minVal, maxVal, duration) {
    let lastTime = null;
    let elapsed = 0;
    const tick = (now) => {
      if (target?.active === false) return;
      if (lastTime !== null) elapsed += now - lastTime;
      lastTime = now;
      const phase = (elapsed / duration) * Math.PI;
      const t = (Math.sin(phase) + 1) / 2; // 0→1→0→1...
      target[prop] = minVal + (maxVal - minVal) * t;
      const id = requestAnimationFrame(tick);
      this._rafIds.push(id);
    };
    const id = requestAnimationFrame(tick);
    this._rafIds.push(id);
    return id;
  }

  /**
   * Play a boss intro cutscene (2-phase: card → dialogue).
   * @param {object} introData - from STORY.bossN.intro
   * @param {function} [onComplete]
   */
  playIntro(introData, onComplete) {
    if (!introData) { onComplete?.(); return; }
    this.scene.cutscenePlaying = true;
    this._visible = true;
    this._onComplete = onComplete || null;
    this._lineQueue = [...(introData.lines || [])];

    this._showPhase1Card(introData);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PHASE 1 — Dark overlay + BOSS label + portrait card
  // ═══════════════════════════════════════════════════════════════════════════

  _showPhase1Card(introData) {
    const scene = this.scene;
    const card = introData.card || {};

    // ── Full-screen dark overlay ──
    const dim = scene.add.rectangle(
      GAME.WIDTH / 2, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT,
      0x000000, 0
    ).setDepth(DEPTH - 1).setScrollFactor(0);
    this._manualTween(dim, { fillAlpha: 0.85 }, 400, 'linear');
    this._objects.push(dim);
    this._dimOverlay = dim;

    // ── "BOSS" label ──
    const bossLabelY = GAME.HEIGHT * 0.08;
    const bossLabel = scene.add.text(GAME.WIDTH / 2, bossLabelY, 'BOSS', {
      fontFamily: 'Arial Black, Arial',
      fontSize: '72px',
      color: '#FF2222',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 8,
      align: 'center',
    }).setOrigin(0.5).setDepth(DEPTH + 1).setScrollFactor(0).setAlpha(0);
    this._delayedTween(bossLabel, { alpha: 1 }, 500, 'linear', 300);
    this._objects.push(bossLabel);

    // ── Large portrait (static frame 0, no animation on card) ──
    const portraitKey = card.portrait;
    const portraitCenterY = GAME.HEIGHT * 0.38;
    if (portraitKey && scene.textures.exists(portraitKey)) {
      const tex = scene.textures.get(portraitKey);
      const isSheet = tex.frameTotal > 2;

      // Use sprite for spritesheets (frozen on frame 0), image for statics
      const portrait = isSheet
        ? scene.add.sprite(GAME.WIDTH / 2, portraitCenterY, portraitKey, 0)
        : scene.add.image(GAME.WIDTH / 2, portraitCenterY, portraitKey, 0);

      // Per-key intro display size if available, else scale by shoulder width
      const pds = INTRO_SIZES[portraitKey];
      if (pds) {
        portrait.setDisplaySize(pds.w, pds.h);
        this._lastCardPortraitHalfH = pds.h / 2;
      } else {
        const frame = portrait.frame;
        const shoulderSrc = CARD_SHOULDER_PX[portraitKey] || frame.width * 0.5;
        const scale = CARD_TARGET_SHOULDER_W / shoulderSrc;
        portrait.setDisplaySize(frame.width * scale, frame.height * scale);
        this._lastCardPortraitHalfH = (frame.height * scale) / 2;
      }
      portrait.setDepth(DEPTH + 1).setScrollFactor(0).setAlpha(0);
      this._delayedTween(portrait, { alpha: 1 }, 500, 'linear', 500);
      this._objects.push(portrait);
    }

    // ── Name (below portrait) ──
    let charKey = card.name?.toUpperCase?.();
    if (charKey === 'FIGGY-KUN') charKey = 'FIGGYKUN';
    const charColor = (CHARACTERS[charKey] || CHARACTERS.SYSTEM).color;

    // Use actual portrait display height (scaled), not the fixed PORTRAIT_SIZE constant
    const actualPortraitHalfH = this._lastCardPortraitHalfH || PORTRAIT_SIZE / 2;
    const nameY = Math.min(portraitCenterY + actualPortraitHalfH + 20, GAME.HEIGHT * 0.72);
    const nameText = scene.add.text(GAME.WIDTH / 2, nameY, card.name || '', {
      fontFamily: 'Arial Black, Arial',
      fontSize: '42px',
      color: '#FFFFFF',
      fontStyle: 'bold',
      stroke: '#000',
      strokeThickness: 6,
      align: 'center',
    }).setOrigin(0.5).setDepth(DEPTH + 1).setScrollFactor(0).setAlpha(0);
    this._delayedTween(nameText, { alpha: 1 }, 400, 'linear', 700);
    this._objects.push(nameText);

    // ── Title ──
    if (card.title) {
      const titleText = scene.add.text(GAME.WIDTH / 2, nameY + 56, card.title, {
        fontFamily: 'Arial Black, Arial',
        fontSize: '32px',
        color: '#CCCCCC',
        fontStyle: 'bold',
        stroke: '#000',
        strokeThickness: 4,
        align: 'center',
      }).setOrigin(0.5).setDepth(DEPTH + 1).setScrollFactor(0).setAlpha(0);
      this._delayedTween(titleText, { alpha: 1 }, 400, 'linear', 800);
      this._objects.push(titleText);
    }

    // ── Quote ──
    if (card.quote) {
      const quoteY = Math.min(nameY + (card.title ? 100 : 56), GAME.HEIGHT * 0.82);
      const quoteText = scene.add.text(GAME.WIDTH / 2, quoteY, card.quote, {
        fontFamily: 'Arial',
        fontSize: '22px',
        color: '#888888',
        fontStyle: 'italic',
        stroke: '#000',
        strokeThickness: 1,
        align: 'center',
      }).setOrigin(0.5).setDepth(DEPTH + 1).setScrollFactor(0).setAlpha(0);
      this._delayedTween(quoteText, { alpha: 1 }, 400, 'linear', 900);
      this._objects.push(quoteText);
    }

    // ── "TAP TO CONTINUE" hint ──
    const tapHint = scene.add.text(GAME.WIDTH / 2, GAME.HEIGHT * 0.82, 'TAP TO CONTINUE', {
      fontFamily: 'Arial',
      fontSize: '20px',
      color: '#666666',
      stroke: '#000',
      strokeThickness: 2,
    }).setOrigin(0.5).setDepth(DEPTH + 1).setScrollFactor(0).setAlpha(0);
    this._delayedTween(tapHint, { alpha: 1 }, 400, 'linear', 1200);
    // Pulse after appearing
    this._delay(1800, () => {
      this._pulseTween(tapHint, 'alpha', 0.3, 1, 600);
    });
    this._objects.push(tapHint);

    // ── Tap input to dismiss card and transition to Phase 2 ──
    this._tapReady = false;
    this._delay(1000, () => {
      this._tapReady = true;
      this._inputHandler = () => {
        if (!this._tapReady) return;
        this._tapReady = false;
        this._removeInput();
        this._transitionToPhase2();
      };
      scene.input.once('pointerdown', this._inputHandler);
      scene.input.once('pointerup', this._inputHandler);
      this._keyHandler = (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          if (!this._tapReady) return;
          this._tapReady = false;
          this._removeInput();
          this._transitionToPhase2();
        }
      };
      window.addEventListener('keydown', this._keyHandler, { once: true });
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TRANSITION — Card elements fade out, overlay stays, dialogue in cutscene
  // ═══════════════════════════════════════════════════════════════════════════

  _transitionToPhase2() {
    // Fade out all Phase 1 objects EXCEPT the dim overlay (which stays)
    for (const obj of this._objects) {
      if (obj === this._dimOverlay) continue;
      if (obj?.active !== false) {
        this._manualTween(obj, { alpha: 0 }, 300, 'linear');
      }
    }

    // After fade, destroy Phase 1 card objects (keep overlay) and start dialogue
    this._delay(400, () => {
      for (const obj of this._objects) {
        if (obj === this._dimOverlay) continue;
        obj?.destroy?.();
      }
      // Reset objects to only contain the dim overlay
      this._objects = this._dimOverlay ? [this._dimOverlay] : [];

      if (this._lineQueue.length > 0) {
        this._showCutsceneDialogueLine();
      } else {
        this._finish();
      }
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // IN-CUTSCENE DIALOGUE — Full-screen overlay with large portrait + text
  // ═══════════════════════════════════════════════════════════════════════════

  _showCutsceneDialogueLine() {
    if (this._lineQueue.length === 0) {
      this._finish();
      return;
    }

    // Clean up previous dialogue objects (but keep dim overlay)
    if (this._dialogueObjects) {
      const deadSet = new Set(this._dialogueObjects);
      for (const obj of this._dialogueObjects) obj?.destroy?.();
      this._objects = this._objects.filter(o => !deadSet.has(o));
    }
    this._dialogueObjects = [];
    this._typingDone = false;

    if (this._typeTimer) {
      clearInterval(this._typeTimer);
      this._typeTimer = null;
    }

    const entry = this._lineQueue.shift();
    const scene = this.scene;
    const charDef = CHARACTERS[entry.char] || CHARACTERS.SYSTEM;
    this._helmetAnimDone = true; // default: no helmet anim to wait for

    // ── Portrait (large, centered, width-scaled for shoulder consistency) ──
    const portraitKey = entry.portrait;
    // Taller portraits (helmet) need a higher center so name+text still fit
    const isHelmetPortrait = portraitKey === 'figgykun_helmeton' ||
      portraitKey?.startsWith('figgykun_helmet') ||
      portraitKey?.startsWith('jose_') ||
      portraitKey?.startsWith('aax_');
    const portraitCenterY = isHelmetPortrait ? GAME.HEIGHT * 0.30 : GAME.HEIGHT * 0.34;
    let portraitDisplayH = 400; // fallback if no portrait loaded
    if (portraitKey && scene.textures.exists(portraitKey)) {
      const tex = scene.textures.get(portraitKey);
      const isSheet = tex.frameTotal > 2;
      const isHelmetOn = portraitKey === 'figgykun_helmeton';

      if (isSheet) {
        const spr = scene.add.sprite(GAME.WIDTH / 2, portraitCenterY, portraitKey, 0);
        // Per-key display size if available, else lock width and derive height
        const pds = INTRO_SIZES[portraitKey];
        let displayW, displayH;
        if (pds) {
          displayW = pds.w;
          displayH = pds.h;
        } else {
          const frame = spr.frame;
          displayW = DIALOGUE_LOCK_W;
          const aspectRatio = frame.height / frame.width;
          if (!this._dialogueLockH) {
            this._dialogueLockH = displayW * aspectRatio;
          }
          displayH = this._dialogueLockH;
        }
        spr.setDisplaySize(displayW, displayH);
        portraitDisplayH = displayH;
        spr.setDepth(DEPTH + 1).setScrollFactor(0).setAlpha(0);
        this._manualTween(spr, { alpha: 1 }, 250, 'linear');
        this._dialogueObjects.push(spr);
        this._objects.push(spr);
        this._dialoguePortrait = spr;

        if (isHelmetOn) {
          // Helmet-on animation: play ONCE, hold last frame, block tap until done
          this._helmetAnimDone = false;
          const animKey = `cutscene_helmeton_once`;
          if (!scene.anims.exists(animKey)) {
            scene.anims.create({
              key: animKey,
              frames: scene.anims.generateFrameNumbers(portraitKey, {
                start: 0, end: tex.frameTotal - 3, // skip last frame (cut artifact)
              }),
              frameRate: 12,
              repeat: 0, // play once
            });
          }
          spr.play(animKey);
          spr.once('animationcomplete', () => {
            // Hold on last frame (helmet fully on)
            this._helmetAnimDone = true;
            // Check if typing is also done — if so, show tap hint
            if (this._typingDone) this._showTapHint();
          });
        } else {
          // Normal talk: loop animation
          const animKey = `cutscene_talk_${portraitKey}`;
          if (!scene.anims.exists(animKey)) {
            scene.anims.create({
              key: animKey,
              frames: scene.anims.generateFrameNumbers(portraitKey, {
                start: 0, end: tex.frameTotal - 2,
              }),
              frameRate: 10,
              repeat: -1,
            });
          }
          spr.play(animKey);
        }
      } else {
        const img = scene.add.image(GAME.WIDTH / 2, portraitCenterY, portraitKey, 0);
        // Per-key display size if available, else lock width and derive height
        const pds = INTRO_SIZES[portraitKey];
        let displayW, displayH;
        if (pds) {
          displayW = pds.w;
          displayH = pds.h;
        } else {
          const frame = img.frame;
          displayW = DIALOGUE_LOCK_W;
          const aspectRatio = frame.height / frame.width;
          if (!this._dialogueLockH) {
            this._dialogueLockH = displayW * aspectRatio;
          }
          displayH = this._dialogueLockH;
        }
        img.setDisplaySize(displayW, displayH);
        portraitDisplayH = displayH;
        img.setDepth(DEPTH + 1).setScrollFactor(0).setAlpha(0);
        this._manualTween(img, { alpha: 1 }, 250, 'linear');
        this._dialogueObjects.push(img);
        this._objects.push(img);
        this._dialoguePortrait = img;
      }
    }

    // ── Character name (always below portrait, capped so it doesn't go off screen) ──
    const nameY = Math.min(portraitCenterY + portraitDisplayH / 2 + 16, GAME.HEIGHT * 0.72);
    const nameObj = scene.add.text(GAME.WIDTH / 2, nameY, charDef.name, {
      fontFamily: 'Arial Black, Arial',
      fontSize: '36px',
      color: charDef.color,
      fontStyle: 'bold',
      stroke: '#000',
      strokeThickness: 5,
      align: 'center',
    }).setOrigin(0.5).setDepth(DEPTH + 2).setScrollFactor(0);
    this._dialogueObjects.push(nameObj);
    this._objects.push(nameObj);

    // ── Dialogue text (typewriter) ──
    const textY = nameY + 48;
    this._fullText = entry.text;
    this._charIndex = 0;
    this._textObj = scene.add.text(GAME.WIDTH / 2, textY, '', {
      fontFamily: 'Arial',
      fontSize: '24px',
      color: '#EEEEEE',
      stroke: '#000',
      strokeThickness: 2,
      align: 'center',
      wordWrap: { width: GAME.WIDTH - 120 },
      lineSpacing: 6,
    }).setOrigin(0.5, 0).setDepth(DEPTH + 2).setScrollFactor(0);
    this._dialogueObjects.push(this._textObj);
    this._objects.push(this._textObj);

    // ── TAP TO CONTINUE hint ──
    this._tapHint = scene.add.text(GAME.WIDTH / 2, GAME.HEIGHT * 0.88, 'TAP TO CONTINUE', {
      fontFamily: 'Arial',
      fontSize: '18px',
      color: '#666666',
      stroke: '#000',
      strokeThickness: 2,
    }).setOrigin(0.5).setDepth(DEPTH + 2).setScrollFactor(0).setAlpha(0);
    this._dialogueObjects.push(this._tapHint);
    this._objects.push(this._tapHint);

    // ── Typewriter effect ──
    this._typeTimer = setInterval(() => {
      if (this._charIndex < this._fullText.length) {
        this._charIndex++;
        this._textObj?.setText(this._fullText.substring(0, this._charIndex));
        if (this._charIndex % 2 === 0) {
          playTalkBlip(this._fullText[this._charIndex - 1]);
        }
      } else {
        clearInterval(this._typeTimer);
        this._typeTimer = null;
        this._onDialogueTypingDone();
      }
    }, TYPEWRITER_MS);

    // ── Input (300ms grace) ──
    this._tapReady = false;
    this._delay(300, () => {
      this._tapReady = true;
      this._inputHandler = () => this._onCutsceneDialogueTap();
      scene.input.on('pointerdown', this._inputHandler);
      this._keyHandler = (e) => {
        if (e.key === ' ' || e.key === 'Enter') this._onCutsceneDialogueTap();
      };
      window.addEventListener('keydown', this._keyHandler);
    });
  }

  _onDialogueTypingDone() {
    this._typingDone = true;

    // Stop talk animation — freeze on frame 0 (but NOT for helmet-on, it holds last frame)
    if (this._dialoguePortrait?.active && this._dialoguePortrait.anims && this._helmetAnimDone) {
      // Only stop if it's a looping talk animation (not the one-shot helmet anim)
      const curAnim = this._dialoguePortrait.anims.currentAnim;
      if (curAnim && curAnim.repeat === -1) {
        this._dialoguePortrait.anims.stop();
        this._dialoguePortrait.setFrame(0);
      }
    }

    // Only show tap hint if helmet animation is also done (or no helmet anim)
    if (this._helmetAnimDone) this._showTapHint();
  }

  _showTapHint() {
    if (this._tapHint?.active !== false && this._tapHint.alpha === 0) {
      this._tapHint.setAlpha(1);
      this._pulseTween(this._tapHint, 'alpha', 0.3, 1, 600);
    }
  }

  _onCutsceneDialogueTap() {
    if (!this._tapReady) return;

    // If helmet animation is playing, block ALL taps until it finishes
    if (!this._helmetAnimDone) return;

    if (!this._typingDone) {
      // Skip to full text
      if (this._typeTimer) {
        clearInterval(this._typeTimer);
        this._typeTimer = null;
      }
      this._charIndex = this._fullText.length;
      this._textObj?.setText(this._fullText);
      this._onDialogueTypingDone();
      return;
    }
    // Advance to next line
    this._removeInput();
    this._showCutsceneDialogueLine();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // BOSS DEFEAT (unchanged — simple dialogue sequence)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Play a boss defeat sequence (simpler: just dialogue lines).
   * @param {Array} lines - array of {char, portrait, text}
   * @param {function} [onComplete]
   */
  playDefeat(lines, onComplete) {
    if (!lines || lines.length === 0) { onComplete?.(); return; }
    this.scene.cutscenePlaying = true;
    this._visible = true;
    this._onComplete = onComplete || null;

    const scene = this.scene;

    // Dim overlay
    const dim = scene.add.rectangle(GAME.WIDTH / 2, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, 0x000000, 0.6)
      .setDepth(DEPTH - 1).setScrollFactor(0);
    this._objects.push(dim);

    this._lineQueue = [...lines];
    this._dialogueY = GAME.HEIGHT / 2;
    this._showNextDefeatLine();
  }

  _showNextDefeatLine() {
    if (this._lineQueue.length === 0) {
      this._finish();
      return;
    }

    // Remove previous dialogue text + video
    if (this._currentDialogue) {
      for (const obj of this._currentDialogue) obj?.destroy?.();
    }
    this._currentDialogue = [];
    if (this._defeatVideoEl) {
      this._defeatVideoEl.pause();
      this._defeatVideoEl.remove();
      this._defeatVideoEl = null;
    }

    const entry = this._lineQueue.shift();
    const charDef = CHARACTERS[entry.char] || CHARACTERS.SYSTEM;
    const scene = this.scene;

    // ── VIDEO entry: play MP4 full-viewport, auto-advance when done ─────
    if (entry.video) {
      this._playDefeatVideo(entry.video, () => {
        this._showNextDefeatLine();
      });
      return;
    }

    // Portrait above text (if available)
    const portraitKey = entry.portrait;
    const portraitCenterY = GAME.HEIGHT * 0.32;
    if (portraitKey && scene.textures.exists(portraitKey)) {
      const tex = scene.textures.get(portraitKey);
      const isSheet = tex.frameTotal > 2;
      const portraitObj = isSheet
        ? scene.add.sprite(GAME.WIDTH / 2, portraitCenterY, portraitKey, 0)
        : scene.add.image(GAME.WIDTH / 2, portraitCenterY, portraitKey);

      const pds = INTRO_SIZES[portraitKey];
      if (pds) {
        portraitObj.setDisplaySize(pds.w, pds.h);
      } else {
        // Fit within 200x280 preserving aspect ratio
        const frame = portraitObj.frame;
        const scale = Math.min(200 / frame.width, 280 / frame.height);
        portraitObj.setDisplaySize(frame.width * scale, frame.height * scale);
      }
      portraitObj.setDepth(DEPTH + 1).setScrollFactor(0).setAlpha(0);
      this._manualTween(portraitObj, { alpha: 1 }, 300, 'linear');
      this._currentDialogue.push(portraitObj);
      this._objects.push(portraitObj);

      // Play talk animation if spritesheet
      if (isSheet) {
        const animKey = `defeat_talk_${portraitKey}`;
        if (!scene.anims.exists(animKey) && tex.frameTotal > 2) {
          scene.anims.create({
            key: animKey,
            frames: scene.anims.generateFrameNumbers(portraitKey, { start: 0, end: tex.frameTotal - 3 }),
            frameRate: 10,
            repeat: -1,
          });
        }
        if (scene.anims.exists(animKey)) portraitObj.play(animKey);
      }
    }

    // Name + text below portrait
    const y = this._dialogueY;
    const nameObj = scene.add.text(GAME.WIDTH / 2, y - 30, charDef.name, {
      fontFamily: 'Arial Black, Arial',
      fontSize: '20px',
      color: charDef.color,
      fontStyle: 'bold',
      stroke: '#000',
      strokeThickness: 3,
      align: 'center',
    }).setOrigin(0.5).setDepth(DEPTH + 2).setScrollFactor(0);
    this._currentDialogue.push(nameObj);
    this._objects.push(nameObj);

    const textObj = scene.add.text(GAME.WIDTH / 2, y + 10, entry.text, {
      fontFamily: 'Arial',
      fontSize: '22px',
      color: '#EEEEEE',
      stroke: '#000',
      strokeThickness: 2,
      align: 'center',
      wordWrap: { width: GAME.WIDTH - 120 },
      lineSpacing: 6,
    }).setOrigin(0.5, 0).setDepth(DEPTH + 2).setScrollFactor(0);
    this._currentDialogue.push(textObj);
    this._objects.push(textObj);

    // Tap to advance (only pointerdown — no pointerup, player may be holding)
    this._tapReady = false;
    this._delay(600, () => {
      this._tapReady = true;
      this._inputHandler = () => {
        if (!this._tapReady) return;
        this._tapReady = false;
        this._removeInput();
        this._showNextDefeatLine();
      };
      scene.input.once('pointerdown', this._inputHandler);
      this._keyHandler = (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          this._tapReady = false;
          this._removeInput();
          this._showNextDefeatLine();
        }
      };
      window.addEventListener('keydown', this._keyHandler, { once: true });
    });
  }

  /**
   * Play an MP4 video as a DOM overlay during defeat sequence.
   * Video fills the portrait area, auto-advances to next line when done.
   */
  _playDefeatVideo(videoKey, onDone) {
    const scene = this.scene;

    // Stream directly from URL — not preloaded into Phaser cache to save memory
    const videoSrc = 'assets/portraits/figgykunhelmetexplosion.mp4';

    // Create a DOM <video> element overlaid on the game canvas
    const canvas = scene.game.canvas;
    const canvasRect = canvas.getBoundingClientRect();

    const video = document.createElement('video');
    video.src = videoSrc;
    video.autoplay = true;
    video.playsInline = true;
    video.muted = false;
    video.style.position = 'absolute';
    video.style.zIndex = '9999';
    video.style.background = '#000';
    video.style.objectFit = 'contain';

    // Position to match the portrait area (center of game, upper portion)
    // Use the same area as portrait: centered, roughly 320x500 scaled to game
    const gameScaleX = canvasRect.width / GAME.WIDTH;
    const gameScaleY = canvasRect.height / GAME.HEIGHT;
    const vidW = 400 * gameScaleX;
    const vidH = 560 * gameScaleY;
    const vidX = canvasRect.left + (canvasRect.width - vidW) / 2;
    const vidY = canvasRect.top + (GAME.HEIGHT * 0.32 - 280) * gameScaleY;

    video.style.left = `${vidX}px`;
    video.style.top = `${vidY}px`;
    video.style.width = `${vidW}px`;
    video.style.height = `${vidH}px`;
    video.style.borderRadius = '8px';

    document.body.appendChild(video);
    this._defeatVideoEl = video;

    // Auto-advance when video ends
    video.addEventListener('ended', () => {
      video.pause();
      video.remove();
      this._defeatVideoEl = null;
      onDone?.();
    });

    // Safety fallback: if video fails to play, advance after 3s
    video.addEventListener('error', () => {
      console.warn('[CutscenePlayer] Video playback failed, skipping');
      video.remove();
      this._defeatVideoEl = null;
      onDone?.();
    });

    // Also allow tap to skip the video
    const skipHandler = () => {
      if (this._defeatVideoEl) {
        this._defeatVideoEl.pause();
        this._defeatVideoEl.remove();
        this._defeatVideoEl = null;
      }
      scene.input.off('pointerdown', skipHandler);
      onDone?.();
    };
    // Grace period before allowing skip
    this._delay(1000, () => {
      if (this._defeatVideoEl) {
        scene.input.once('pointerdown', skipHandler);
      }
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // FINISH + CLEANUP
  // ═══════════════════════════════════════════════════════════════════════════

  _finish() {
    // Clean up typewriter timer
    if (this._typeTimer) {
      clearInterval(this._typeTimer);
      this._typeTimer = null;
    }

    // Fade out any remaining objects
    for (const obj of this._objects) {
      if (obj?.active !== false) {
        this._manualTween(obj, { alpha: 0 }, 300, 'linear');
      }
    }

    this._delay(350, () => {
      // Clean up any lingering video element
      if (this._defeatVideoEl) {
        this._defeatVideoEl.pause();
        this._defeatVideoEl.remove();
        this._defeatVideoEl = null;
      }
      for (const obj of this._objects) obj?.destroy?.();
      this._objects = [];
      this._currentDialogue = [];
      this._dialogueObjects = [];
      this._dialoguePortrait = null;
      this._textObj = null;
      this._tapHint = null;
      this._dimOverlay = null;
      this._dialogueLockH = null;
      this._visible = false;
      this.scene.cutscenePlaying = false;
      // Fire any queued upgrade selections that were blocked by the cutscene
      this._fireQueuedUpgrades();
      this._onComplete?.();
    });
  }

  _removeInput() {
    if (this._inputHandler) {
      this.scene.input.off('pointerdown', this._inputHandler);
      this.scene.input.off('pointerup', this._inputHandler);
      this._inputHandler = null;
    }
    if (this._keyHandler) {
      window.removeEventListener('keydown', this._keyHandler);
      this._keyHandler = null;
    }
  }

  /** Fire any queued level-up / weapon selection that was blocked during cutscene */
  _fireQueuedUpgrades() {
    const um = this.scene.upgradeManager;
    if (!um) return;
    if (um._queuedWeaponSelection) {
      um._queuedWeaponSelection = false;
      this._delay(300, () => um.triggerWeaponOnlySelection());
    } else if (um._queuedLevelUp) {
      um._queuedLevelUp = false;
      this._delay(300, () => um.triggerCardSelection());
    }
  }

  isVisible() {
    return this._visible;
  }

  destroy() {
    this._removeInput();
    if (this._typeTimer) {
      clearInterval(this._typeTimer);
      this._typeTimer = null;
    }
    // scene.time.delayedCall auto-cleans on scene shutdown — no manual timer cleanup needed
    this._rafIds.forEach(id => cancelAnimationFrame(id));
    this._rafIds = [];
    for (const obj of this._objects) obj?.destroy?.();
    this._objects = [];
    this._currentDialogue = [];
    this._dialogueObjects = [];
    this._dialoguePortrait = null;
    this._textObj = null;
    this._tapHint = null;
    this._dimOverlay = null;
    this._visible = false;
  }
}

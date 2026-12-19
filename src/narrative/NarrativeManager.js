// src/narrative/NarrativeManager.js
// Orchestrator: triggers all story events based on wave starts, boss HP thresholds, and defeats.
// Wired into GameScene.create() and GameScene.update().

import { STORY } from '../config/story.js';
import { DialogueBox } from './DialogueBox.js';
import { CutscenePlayer } from './CutscenePlayer.js';
import { TauntSystem } from './TauntSystem.js';

export class NarrativeManager {
  constructor(scene) {
    this.scene = scene;
    this.dialogueBox = new DialogueBox(scene);
    this.cutscenePlayer = new CutscenePlayer(scene);
    this.tauntSystem = new TauntSystem(scene);

    // Track which scenes have played (no replays)
    this._played = new Set();
    // Poll wave changes
    this._lastWave = 0;
    // Boss tracking
    this._bossDefeatListening = false;
  }

  /**
   * Called every frame from GameScene.update().
   */
  update() {
    const wave = this.scene.waveManager?.currentWave || 0;
    if (wave !== this._lastWave) {
      this._lastWave = wave;
      this._onWaveStart(wave);
    }
  }

  // ── Wave-triggered dialogue ─────────────────────────────────────────────

  _onWaveStart(wave) {
    switch (wave) {
      case 1:
        this._playDialogue('act1_wave1', STORY.act1.wave1);
        break;
      case 3:
        this._playDialogue('act1_wave3', STORY.act1.wave3);
        break;
      case 5:
        this._playDialogue('act3_wave5', STORY.act3.wave5);
        break;
      case 7:
        this._playDialogue('act3_wave7', STORY.act3.wave7);
        break;
      case 9:
        this._playDialogue('act5_wave9', STORY.act5.wave9);
        break;
    }
  }

  _playDialogue(key, lines, onComplete) {
    if (this._played.has(key)) { onComplete?.(); return; }
    this._played.add(key);
    this.dialogueBox.showSequence(lines, onComplete);
  }

  // ── Boss intro cutscenes ────────────────────────────────────────────────

  /**
   * Called by BossManager/AreaBoss after boss sprite is created.
   * @param {string} bossKey - 'boss_01', 'boss_02', or 'boss_03'
   * @param {function} onComplete - resume boss entry after cutscene
   */
  onBossIntro(bossKey, onComplete) {
    const introMap = {
      boss_01: STORY.boss1.intro,
      boss_02: STORY.boss2.intro,
      boss_aax: STORY.boss3.intro,
    };
    const intro = introMap[bossKey];
    const key = `boss_intro_${bossKey}`;
    if (!intro || this._played.has(key)) {
      onComplete?.();
      return;
    }
    this._played.add(key);
    if (bossKey === 'boss_01') {
      this.dialogueBox.showSequence(intro.lines || intro, onComplete);
      return;
    }
    this.cutscenePlayer.playIntro(intro, onComplete);
  }

  onBossGateIntro(bossKey, onComplete) {
    const introMap = {
      boss_01: STORY.boss1.gateIntro,
    };
    const lines = introMap[bossKey];
    const key = `boss_gate_intro_${bossKey}`;
    if (!lines || this._played.has(key)) {
      onComplete?.();
      return;
    }
    this._played.add(key);
    this.dialogueBox.showSequence(lines, onComplete);
  }

  // ── Boss HP phase triggers ──────────────────────────────────────────────

  /**
   * Called from AreaBoss._checkPhaseTransition or AAXBoss._checkPhase
   * when boss enters a new phase.
   * @param {string} bossKey - 'boss_01', 'boss_02', 'boss_03', or 'aax'
   * @param {number} phase - new phase number
   */
  onBossPhaseChange(bossKey, phase) {
    const key = `boss_phase_${bossKey}_${phase}`;
    if (this._played.has(key)) return;
    this._played.add(key);

    // Map boss+phase to dialogue
    // boss_01 = FiGGY-Kun (wave 4), boss_02 = Jose (wave 8), boss_aax = Alex (wave 12)
    const phaseDialogueMap = {
      'boss_01_2': STORY.boss1.phase2Trigger,
      'boss_02_2': STORY.boss2.phase2Trigger,
      'boss_02_3': STORY.boss2.phase3Trigger,
      'boss_aax_2': STORY.boss3.phase2Trigger,  // AAX phase 2 at 75%
      'boss_aax_3': STORY.boss3.phase3Trigger,  // AAX phase 3 at 50%
      'boss_aax_4': STORY.boss3.phase4Trigger,  // AAX phase 4 at 25% (horn mode)
    };

    const mapKey = `${bossKey}_${phase}`;
    const lines = phaseDialogueMap[mapKey];
    if (lines) {
      this.dialogueBox.showSequence(lines);
    }

    // Set up taunts for the new phase
    this._setActiveTaunts(bossKey, phase);
  }

  _setActiveTaunts(bossKey, phase) {
    const tauntMap = {
      'boss_01_1': STORY.boss1.phase1Taunts,
      'boss_01_2': STORY.boss1.phase2Taunts,
      'boss_02_1': STORY.boss2.phase1Taunts,
      'boss_02_2': STORY.boss2.phase2Taunts,
      'boss_02_3': STORY.boss2.phase3Taunts,
      'boss_aax_1': STORY.boss3.phase1Taunts,
      'boss_aax_2': STORY.boss3.phase2Taunts,
      'boss_aax_3': STORY.boss3.phase3Taunts,
      'boss_aax_4': STORY.boss3.phase4Taunts,
    };
    this._activeTaunts = tauntMap[`${bossKey}_${phase}`] || null;
  }

  /**
   * Called periodically during boss fights to trigger taunts.
   * Triggers: phase change (handled above), kill streak, player damage, etc.
   */
  triggerTaunt() {
    if (!this._activeTaunts) return;
    if (this.dialogueBox.isVisible() || this.cutscenePlayer.isVisible()) return;
    this.tauntSystem.showRandomTaunt(this._activeTaunts);
  }

  // ── Boss defeat ─────────────────────────────────────────────────────────

  /**
   * Called when a boss is defeated.
   * @param {string} bossKey
   * @param {function} onComplete
   */
  onBossDefeat(bossKey, onComplete) {
    const defeatMap = {
      boss_01: STORY.boss1.defeat,
      boss_02: STORY.boss2.defeat,
    };
    const lines = defeatMap[bossKey];
    const key = `boss_defeat_${bossKey}`;
    if (!lines || this._played.has(key)) {
      onComplete?.();
      return;
    }
    this._played.add(key);
    this._activeTaunts = null;
    this.cutscenePlayer.playDefeat(lines, onComplete);
  }

  // ── AAX (Boss 3) ending ─────────────────────────────────────────────────

  /**
   * Called after AAX defeat animation, before transitioning to results.
   * @param {function} onComplete
   */
  onAAXDefeat(onComplete) {
    const key = 'aax_defeat_ending';
    if (this._played.has(key)) { onComplete?.(); return; }
    this._played.add(key);
    this._activeTaunts = null;

    // Boss 3 defeat lines, then score reveal, then Darian's final words
    const allLines = [
      ...STORY.boss3.defeat,
      ...STORY.ending.scoreReveal,
      ...STORY.ending.darian,
    ];
    this.cutscenePlayer.playDefeat(allLines, onComplete);
  }

  // ── Cleanup ─────────────────────────────────────────────────────────────

  destroy() {
    this.dialogueBox?.destroy();
    this.cutscenePlayer?.destroy();
    this.tauntSystem?.destroy();
  }
}

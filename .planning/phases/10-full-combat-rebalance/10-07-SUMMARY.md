---
plan: "10-07"
phase: "10-full-combat-rebalance"
status: complete
completed: 2026-03-02
---

# Plan 10-07 Summary: Audio Priority System

## What Was Built

### Task 1: Priority-Aware Audio in AudioManager
`src/systems/AudioManager.js` received four major additions:

**Priority parameter on playSFX():**
- Signature changed to `playSFX(key, volume, priority='normal')`
- `priority='low'`: when 8+ sounds are concurrently playing, volume ducks to 30% of normal
- `priority='high'`: no ducking — plays at full effective volume regardless of concurrency
- `priority='normal'`: existing behavior (no modification)

**playEnemyDeath() priority assignments:**
- grunt, zigzagger → `'low'` (high-frequency; acceptable to duck in dense waves)
- diver, formation_leader → `'normal'`
- bomber → `'high'` (always heard clearly — significant event)

**High-priority existing calls:**
- `playHitImpact()` → `'high'` (player being hit must always be heard)
- `playBombDetonate()` → `'high'` (unmistakable big boom)

**duckAllAudio(durationMs=1000):**
- Ducks music to 15% (200ms tween)
- Ducks `_sfxVolume` channel to 20%
- Restores both after `durationMs - 300` ms (400ms music restore tween)
- Called by GroundDropManager bomb drama (already wired in Plan 10-03)

**playBossPhaseTransition() and playBossFury():**
- Both use `'boss_phase_transition'` SFX key at `'high'` priority
- Both guarded by `cache.audio.exists()` — silent if file not present
- Expected file: `assets/audio/sfx/boss_phase_transition.mp3`

### Task 2: Boss Audio Hooks (already present from Plan 10-01)
Confirmed in Boss.js and AAXBoss.js:
- `Boss.js _onBoss01Phase2()` → `this.scene.audio?.playBossPhaseTransition?.()`
- `Boss.js _onBoss02Phase3()` → `this.scene.audio?.playBossPhaseTransition?.()`
- `AAXBoss.js _startFury()` → `this.scene.audio?.playBossFury?.()`
No additional changes needed.

### Task 3: GroundDropManager duckAllAudio (already present from Plan 10-03)
Confirmed in GroundDropManager.js line 518:
- `scene.audio?.duckAllAudio?.(1000)` after `playBombDetonate()`
No additional changes needed.

## Key Files
- `src/systems/AudioManager.js` — priority-aware playSFX, duckAllAudio, boss phase audio methods

## Self-Check: PASSED
- game-loads.test.js: PASS
- boss-phases.test.js: 11/11 PASS

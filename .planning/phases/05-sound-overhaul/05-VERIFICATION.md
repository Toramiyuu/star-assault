---
phase: 05-sound-overhaul
verified: 2026-02-28T08:30:00Z
status: human_needed
score: 4/4 must-haves verified
human_verification:
  - test: "Fire each weapon type in a live game session (after running generate-sfx-phase5.js with a valid ELEVENLABS_API_KEY)"
    expected: "Each weapon — main gun, twin laser (sustained hum loop), orbital cannon, rear guard, homing missiles — plays a clearly distinct sound. No weapon is silent."
    why_human: "Audio file generation requires an ELEVENLABS_API_KEY spend and listening in-browser. The runtime wiring is verified; the perceptual distinctness of the generated SFX cannot be verified programmatically."
  - test: "Collect each ground drop type in a live game session (after generating SFX)"
    expected: "Heart, shield, bomb, magnet (suction whoosh + activation), boost, and elite_shard pickups each produce a distinct, recognizable sound cue."
    why_human: "Requires generated audio files and in-browser listening."
  - test: "Play to wave start, wave clear, level-up card, player death, and boss entry in a live session"
    expected: "Enemy radio chatter fires at wave start and wave clear. Ship computer announces upgrade name when level-up card appears. Player killed fires player_killed chatter. Boss entry fires boss_entry chatter line."
    why_human: "Voice line wiring is verified in code. Whether the audio files exist (post generation) and the lines read clearly through the radio filter requires human ears."
  - test: "Verify music variation and crossfade in a live session"
    expected: "Background music plays continuously from wave 1. When the zone changes (every 2-3 waves), music smoothly crossfades to the zone tier track (early/mid/intense) over ~3 seconds — no hard cut, no silence. Boss battle plays dedicated track."
    why_human: "Music tracks must be user-supplied Suno files placed in assets/audio/music/. The crossfade engine is wired and verified in code; the actual audio experience requires human verification with supplied tracks."
  - test: "Pause menu functional verification"
    expected: "Tapping/clicking the pause button (top-right HUD) shows PAUSED overlay with 3 sliders. Dragging sliders changes volume immediately. Tap RESUME resumes game. Refresh page and reopen pause — slider positions match saved values."
    why_human: "Visual and interactive verification of Phaser Graphics overlay, slider drag behavior, and localStorage persistence requires in-browser testing."
---

# Phase 5: Sound Overhaul — Verification Report

**Phase Goal:** Every weapon, pickup, and key moment has a distinct, satisfying sound — the game communicates through audio as clearly as it does visually
**Verified:** 2026-02-28
**Status:** human_needed (all automated checks pass — awaiting human QA with generated audio files)
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Main gun, twin laser, orbital cannon, rear guard, homing missiles each play a distinct fire sound | VERIFIED (wired) | Each weapon calls its distinct AudioManager method: `playWeaponMainGun()`, `startTwinLaserHum()`, `playWeaponOrbitalCannon()`, `playWeaponRearGuard()`, `playWeaponHoming()` — confirmed in weapon fire() methods |
| 2 | Magnet pickup plays a suction-pull sound; heart/shield/bomb/boost pickups each have a distinct sound cue | VERIFIED (wired) | `GroundDropManager._collectDrop()` calls `scene.audio?.playPickup(drop.type)` — AudioManager.playPickup() maps all 6 types to distinct SFX keys |
| 3 | At least one ElevenLabs voice line fires on boss entry; level-up card display announces upgrade type | VERIFIED (wired) | `BossManager.spawn()` calls `scene.voice?.fireChatter('boss_entry')`. `UpgradeCardUI.show()` calls `scene.voice?.announceUpgrade(card.name)` for each non-heal card |
| 4 | At least 2 distinct in-game music tracks exist with smooth crossfade; boss battle plays a dedicated track | VERIFIED (wired) | AudioManager has `music_early_zone`, `music_mid_zone`, `music_intense_zone`, `music_boss_battle`, `music_victory` keys loaded. `playMusic()` uses tween proxy crossfade. `ScrollingBackground.setTheme()` calls `setMusicZone(zoneIndex)`. `BossManager.spawn()` calls `audio.setMusicPhase('boss')` → `playBossMusic()` |

**Score:** 4/4 truths verified (wiring verified — perceptual quality awaits human audio QA)

---

## Required Artifacts

| Artifact | Min Lines | Actual Lines | Status | Notes |
|----------|-----------|--------------|--------|-------|
| `tests/smoke/audio-sfx.test.js` | 50 | 136 | VERIFIED | Script-level; no dev server required; 32/32 checks pass live |
| `scripts/generate-sfx-phase5.js` | 150 | 465 | VERIFIED | Full ElevenLabs pipeline; --dry-run confirms 25 SFX + 103 chatter + 40 computer lines |
| `scripts/apply-radio-filter.js` | 40 | 146 | VERIFIED | ffmpeg check at startup; skips computer_*.mp3; tmp-rename atomic writes |
| `src/systems/AudioManager.js` | 150 | 414 | VERIFIED | Phaser file-based; no ProceduralMusic import; all required methods present |
| `src/systems/VoiceManager.js` | 100 | 247 | VERIFIED | `fireChatter()`, `announceUpgrade()`, ALWAYS_FIRE set, 20s cooldown, music ducking |
| `src/ui/PauseMenu.js` | 120 | 256 | VERIFIED | 3 volume sliders, localStorage persistence, show/hide lifecycle |

---

## Key Link Verification

| From | To | Via | Status | Evidence |
|------|----|----|--------|---------|
| `src/systems/AudioManager.js` | `src/scenes/GameScene.js` | `audio.playSFX()`, `startMusic()`, `setMusicZone()` | WIRED | GameScene.js imports AudioManager; `this.audio = new AudioManager(); this.audio.init(this)` — confirmed |
| `src/scenes/PreloadScene.js` | `assets/audio/sfx/` | `this.load.audio(key, \`assets/audio/sfx/${key}.mp3\`)` | WIRED | 25 SFX keys loaded in AUDIO_SFX_KEYS loop — confirmed |
| `src/scenes/PreloadScene.js` | `assets/audio/music/` | `this.load.audio(\`music_${key}\`, ...)` for 6 tracks | WIRED | 6 MUSIC_KEYS loaded — confirmed |
| `src/scenes/PreloadScene.js` | `assets/audio/voice/` | CHATTER_KEYS loop + dynamic computer_* keys | WIRED | 103 chatter keys + dynamic UPGRADES-derived computer keys — confirmed |
| `src/systems/ScrollingBackground.js` | `src/systems/AudioManager.js` | `scene.audio.setMusicZone(zoneIndex)` in `setTheme()` | WIRED | Optional-chained call confirmed at line 47-51 of ScrollingBackground.js |
| `src/systems/VoiceManager.js` | `src/systems/AudioManager.js` | `audioManager.duckMusic()` / `restoreMusic()` in `_playChatter()` | WIRED | Confirmed in VoiceManager._playChatter() lines 159, 167 |
| `src/scenes/GameScene.js` | `src/systems/VoiceManager.js` | `this.voice = new VoiceManager(this, this.audio)` in `create()` | WIRED | Confirmed in GameScene.js line 78 |
| `src/systems/WaveManager.js` | `src/scenes/GameScene.js` | `scene.voice?.fireChatter('wave_start')` / `'wave_clear'` | WIRED | Lines 87 and 119 of WaveManager.js — confirmed |
| `src/ui/PauseMenu.js` | `src/systems/AudioManager.js` | `setSFXVolume()` / `setMusicVolume()` / `setVoiceVolume()` on slider drag | WIRED | `_applyVolume()` calls confirmed; localStorage save in `_saveVolumes()` |
| `src/systems/HUD.js` | `src/ui/PauseMenu.js` | `pause_btn.on('pointerdown', () => scene.pauseMenu?.show())` | WIRED | Confirmed in HUD.js constructor — pause_btn image wired |

---

## Weapon-Level Wiring Detail

| Weapon | File | Call | Status |
|--------|------|------|--------|
| MainGun | `src/weapons/MainGun.js:65` | `this.scene.audio?.playWeaponMainGun()` | WIRED |
| TwinLaser | `src/weapons/TwinLaser.js:106-108` | `startTwinLaserHum()` / `stopTwinLaserHum()` based on `anyHit` flag | WIRED |
| OrbitalCannon | `src/weapons/OrbitalCannon.js:113` | `this.scene.audio?.playWeaponOrbitalCannon()` | WIRED |
| RearGuard | `src/weapons/RearGuard.js:61` | `this.scene.audio?.playWeaponRearGuard()` | WIRED |
| SeekerDrone | `src/weapons/SeekerDrone.js:28` | `this.scene.audio?.playWeaponHoming()` | WIRED |

---

## Voice Trigger Wiring

| Event | File | Call | Cooldown |
|-------|------|------|----------|
| Wave start | `WaveManager.js:87` | `fireChatter('wave_start')` | Mandatory |
| Wave clear | `WaveManager.js:119` | `fireChatter('wave_clear')` | Mandatory |
| Bomber spawn | `WaveManager.js:233` | `fireChatter('bomber_spawn')` | 20s |
| Boss entry | `BossManager.js:24` | `fireChatter('boss_entry')` | Mandatory |
| Boss 75% HP | `BossManager.js:174` | `fireChatter('boss_75')` | One-shot flag |
| Boss 50% HP | `BossManager.js:178` | `fireChatter('boss_50')` | One-shot flag |
| Boss death | `BossManager.js:211` | `fireChatter('boss_death')` | Mandatory |
| Player HP damage | `GameScene.js:297` | `fireChatter('player_hit')` | 20s |
| Player killed | `GameScenePlayer.js:223` | `fireChatter('player_killed')` | Mandatory |
| Enemy death | `CombatUtils.js:54` | `fireChatter('enemy_death')` | 20s |
| Kill streak (every 5) | `CombatUtils.js:73` | `fireChatter('kill_streak')` | 20s |
| Upgrade card show | `UpgradeCardUI.js:92` | `announceUpgrade(card.name)` | Queue (max 3) |

---

## Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|---------|
| SND-01 | 05-02 | Each weapon type plays a distinct sound effect | WIRED | All 5 weapon files call distinct AudioManager methods; AudioManager maps each to a distinct SFX key |
| SND-02 | 05-02 | Contextual SFX for pickups and hazards — magnet suction, heart/shield/bomb/boost pickup sounds, bomb detonation, shield break/recharge | WIRED | `playPickup(type)` covers all 6 types; `playBombDetonate()` in GroundDropManager; `playShieldHit/Break/Recharge()` shims present |
| SND-03 | 05-03 | ElevenLabs voice lines for boss taunts, level-up callouts, kill streak milestones | WIRED | VoiceManager has 14 context pools, 103 chatter lines, all trigger points wired across 7 game systems; kill streak at every 5 kills in CombatUtils |
| SND-04 | 05-02 | Music variation: 2+ distinct in-game tracks + boss track, smooth crossfade | WIRED | 5 game tracks defined (early_zone, mid_zone, intense_zone, boss_battle, victory); tween proxy crossfade engine in AudioManager; zone changes trigger setMusicZone(); boss triggers playBossMusic() |

**All 4 SND requirements: WIRED** — pending human audio QA with generated files.

---

## Anti-Patterns Found

| File | Pattern | Severity | Impact |
|------|---------|----------|--------|
| `src/systems/ProceduralMusic.js` | Dead file (no imports) | Info | File exists on disk but is not imported anywhere in the codebase. No runtime impact — orphaned dead code from pre-Phase-5 implementation. |
| `src/systems/AudioManager.js` (backward-compat shims) | Deprecated methods | Info | `playShoot()`, `playEnemyExplosion()`, `playBossLaughEntry()` etc. exist as no-ops or thin wrappers. These are intentional shims per plan design, documented with `@deprecated` JSDoc. Not blockers. |

No blocker anti-patterns found. No TODO/FIXME/placeholder comments in any Phase 5 files.

---

## Human Verification Required

Phase 5 runtime wiring is fully verified programmatically. The phase goal requires actual audio — generated SFX, voice lines, and music files. The following items require human in-browser verification after running `node scripts/generate-sfx-phase5.js` (requires `ELEVENLABS_API_KEY`) and supplying music tracks.

### 1. Weapon Audio Distinctness (SND-01)

**Test:** Play game through wave 1-3. Fire the main gun, activate twin laser, orbital cannon, rear guard, and homing missiles in sequence.
**Expected:** Each weapon makes a clearly distinct sound — no two weapons sound the same. Twin laser produces a sustained hum while beam is active; hum stops when beam loses all targets.
**Why human:** Perceptual audio distinctness cannot be verified by grep. Requires generated SFX files and in-browser listening.

### 2. Pickup SFX Coverage (SND-02)

**Test:** Collect each of the 6 drop types during gameplay. Also let a bomb explode.
**Expected:** Heart pickup produces a warm ascending chime. Shield pickup produces a metallic ping. Magnet pickup plays suction whoosh + activation sound. Bomb pickup clicks mechanically. Boost pickup revs an engine. Elite shard chimes crystalline. Bomb detonation produces a massive boom with music duck.
**Why human:** Requires generated audio files and a listener to confirm each is distinct and matches its intended character.

### 3. Voice Line System (SND-03)

**Test:** Play through wave start/clear cycles; trigger a boss fight; level up several times; build a 5-kill streak.
**Expected:** Enemy chatter fires at wave start (distinct voice), wave clear (different voice). Ship computer announces upgrade name when level-up card appears. Boss entry fires a contemptuous one-liner. Kill streak at 5 kills fires a chatter quip. Music ducks during chatter, restores after.
**Why human:** Voice lines require API generation and human evaluation of intelligibility, timing, and radio filter effect on chatter files.

### 4. Music Crossfade + Zone Transitions (SND-04)

**Test:** Play through 3-4 zone changes (occurs every 2-3 waves). Trigger boss fight.
**Expected:** Zone music crossfades smoothly over ~3 seconds — no pop, no silence, no hard cut. Different zone tiers (early/mid/intense) are audibly distinct. Boss fight switches to a dedicated boss track. Defeating boss transitions to victory music.
**Why human:** Music tracks must be user-supplied (Suno .mp3 files in `assets/audio/music/`). The crossfade engine is verified in code; the musical experience requires human ears.

### 5. Pause Menu + Volume Controls

**Test:** Tap pause button during gameplay. Drag each slider. Tap Resume. Refresh page and reopen pause menu.
**Expected:** Dark overlay appears with "PAUSED" title and 3 sliders (SFX, MUSIC, VOICE). Slider drag immediately changes respective volume. Music volume change is audible in real-time. Resume closes overlay and game continues. After refresh, slider positions match saved values.
**Why human:** Interactive Phaser Graphics overlay and localStorage persistence require in-browser verification.

---

## Automated Test Results

**Smoke test (`node tests/smoke/audio-sfx.test.js`):** 32/32 PASS

The smoke test was rewritten from a Puppeteer game-load test (Plan 05-00) to a script-level test (Plan 05-01) to run without a dev server. It validates:
- Both generation scripts exist on disk
- `--dry-run` outputs all 14 voice categories + 25 SFX + 40 ship computer lines
- Music slot documentation is present
- Missing API key produces a clean error (not a crash)
- `apply-radio-filter.js` handles missing voice directory gracefully

---

## Notes on Scope

**Boss phase1_regen / phase2_entry / phase2_25 hooks not wired to simple BossManager:** Per the 05-03 SUMMARY deviation note, the simple BossManager (used in current waves) uses a 3-phase model (66%/33% HP ratios) without a regen mechanic. The full boss voice line pools for `boss_phase1_regen`, `boss_phase2_entry`, and `boss_phase2_25` exist in VoiceManager's VOICE_LINES constant and the audio keys are loaded in PreloadScene. The trigger wiring for these three contexts was deferred — they target the AAX boss architecture which is a future plan. This does NOT block SND-03: the requirement specifies "boss taunts (entry, 50% HP, death)" which are all wired. The additional phase contexts are bonus content.

**No actual audio files committed:** The phase design is pre-baked assets — audio files are not committed to the repo. They are generated on demand by the developer. The game is designed to degrade gracefully (via `cache.audio.exists()` guards) when files are absent. This is not a gap — it is intentional architecture per the plan.

---

_Verified: 2026-02-28_
_Verifier: Claude (gsd-verifier)_
_Smoke test: 32/32 PASS (node tests/smoke/audio-sfx.test.js)_

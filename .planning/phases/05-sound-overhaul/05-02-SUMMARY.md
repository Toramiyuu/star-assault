---
phase: 05-sound-overhaul
plan: 02
subsystem: audio
tags: [phaser, audio, sfx, music, weapon-audio, crossfade, polyphony]

# Dependency graph
requires:
  - phase: 05-01
    provides: generate-sfx-phase5.js and apply-radio-filter.js generation scripts
provides:
  - AudioManager.js rewritten with Phaser file-based audio, tween proxy crossfades, polyphony limiting
  - All 25 SFX keys + 6 music track keys loaded in PreloadScene
  - Per-weapon audio methods wired in all weapon fire() calls
  - Pickup SFX wired in GroundDropManager for all 6 drop types
  - Enemy death type-specific SFX wired in CombatUtils.killEnemy()
  - Zone-change music transitions wired in ScrollingBackground.setTheme()
  - Volume channel properties (_sfxVolume, _musicVolume, _voiceVolume) ready for PauseMenu
affects: [05-03-voice-manager, 05-04-pause-menu]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Tween proxy pattern for Phaser music crossfade (avoids Pitfall 7 — Phaser ignores tween targets with underscore-prefixed props)
    - Per-key polyphony limiting via sound.getAll(key).filter(s => s.isPlaying).length guard
    - Optional chaining (?.) on all audio call sites so missing AudioManager never crashes
    - TwinLaser hum loop: single persistent instance managed by anyHit flag per fire() tick

key-files:
  created: []
  modified:
    - src/systems/AudioManager.js
    - src/scenes/PreloadScene.js
    - src/systems/ScrollingBackground.js
    - src/weapons/MainGun.js
    - src/weapons/TwinLaser.js
    - src/weapons/OrbitalCannon.js
    - src/weapons/RearGuard.js
    - src/weapons/SeekerDrone.js
    - src/systems/GroundDropManager.js
    - src/systems/XPManager.js
    - src/entities/EnemyBehaviors.js
    - src/utils/CombatUtils.js

key-decisions:
  - "AudioManager starts music at end of init() — music never silent on GameScene load, cache.exists() guard handles missing files gracefully"
  - "TwinLaser hum uses anyHit bool in fire() tick — starts hum when beam has live targets, stops when beam is clear"
  - "Optional chaining (?.) on all call sites — audio unavailability never crashes game logic"
  - "Backward-compat shims kept (playShoot, playEnemyExplosion, etc.) — existing call sites work until Plan 04 cleanup"
  - "ScrollingBackground derives zoneIndex via ZONES.indexOf(zone) — no signature change to setTheme(waveNum)"

patterns-established:
  - "Tween proxy pattern: { vol: track.volume } proxy object, onUpdate sets track.setVolume(proxy.vol) — required for Phaser music volume tweening"
  - "Polyphony guard: sound.getAll(key).filter(s => s.isPlaying).length vs MAX_SIMULTANEOUS[key] — prevents audio blur at high fire rates"
  - "Audio call site pattern: this.scene.audio?.methodName() with optional chain — all weapons/systems use this"

requirements-completed: [SND-01, SND-02, SND-04]

# Metrics
duration: 4min
completed: 2026-02-28
---

# Phase 5 Plan 02: AudioManager Rewrite + Full Call-Site Wiring Summary

**Phaser file-based AudioManager with 3s tween-proxy crossfade, polyphony limiting, and audio wired into all weapon fire, pickup collect, enemy death, and zone-change call sites**

## Performance

- **Duration:** 4 min
- **Started:** 2026-02-28T00:00:45Z
- **Completed:** 2026-02-28T00:04:55Z
- **Tasks:** 2
- **Files modified:** 12

## Accomplishments

- AudioManager fully rewritten: no ProceduralMusic import, no Web Audio oscillators, Phaser file-based sound API throughout
- All 25 SFX + 6 music track keys registered in PreloadScene.preload() (graceful 404s until generation scripts run)
- Every weapon now calls a distinct audio method: main gun, orbital cannon, rear guard, seeker drone (per-burst), TwinLaser (hum loop starts/stops based on beam hitting targets)
- All 6 pickup types wire to playPickup(type) in GroundDropManager, bomb drama calls playBombDetonate() with music duck
- Enemy deaths route to type-specific SFX via playEnemyDeath(enemyType) in CombatUtils — replaces generic playEnemyExplosion()
- Zone music transitions wired in ScrollingBackground.setTheme() — setMusicZone(zoneIndex) + playZoneStinger() on every zone change

## Task Commits

Each task was committed atomically:

1. **Task 1: Rewrite AudioManager** - `3966d8f` (feat)
2. **Task 2: Wire audio call sites** - `660924d` (feat)

## Files Created/Modified

- `src/systems/AudioManager.js` - Complete rewrite: Phaser sound API, polyphony SFX, tween proxy crossfades, weapon/pickup/death/zone methods, volume channels, backward-compat shims
- `src/scenes/PreloadScene.js` - Replace legacy sfx_* loads with Phase 5 AUDIO_SFX_KEYS array (25 keys) + MUSIC_KEYS array (6 tracks)
- `src/systems/ScrollingBackground.js` - setTheme() now calls setMusicZone(ZONES.indexOf(zone)) + playZoneStinger() on zone change
- `src/weapons/MainGun.js` - playShoot() → playWeaponMainGun() (optional chain)
- `src/weapons/TwinLaser.js` - anyHit flag drives startTwinLaserHum()/stopTwinLaserHum() per fire tick
- `src/weapons/OrbitalCannon.js` - playWeaponOrbitalCannon() added to fire()
- `src/weapons/RearGuard.js` - playWeaponRearGuard() added to fire()
- `src/weapons/SeekerDrone.js` - playWeaponHoming() added to fire()
- `src/systems/GroundDropManager.js` - playPickup(drop.type) at top of _collectDrop(); playBombDetonate() in _playBombDrama()
- `src/systems/XPManager.js` - playXPCollect() on orb collect
- `src/entities/EnemyBehaviors.js` - playEnemyBulletFire() in fireAimedBullet, fireDiveSpread, fireFormationLeaderBurst
- `src/utils/CombatUtils.js` - playEnemyExplosion() → playEnemyDeath(enemyType)

## Decisions Made

- TwinLaser hum managed by anyHit boolean in fire() rather than drawEffects() — fire() is the canonical damage source and already runs 100ms ticks, no separate tracking needed
- ScrollingBackground.setTheme() uses ZONES.indexOf(zone) to recover zone index without changing the method signature — clean and safe
- Backward-compat shims (playShoot, playEnemyExplosion, etc.) preserved as no-ops or thin wrappers — Plan 04 cleans them up; keeps game functional during Phase 5 rollout
- playPickup() placed at top of _collectDrop() before the switch/early-returns — ensures both bomb and magnet types get their pickup SFX before the early return paths

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None - all 32 smoke test checks passed before and after each task.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- AudioManager is complete and all call sites wired — Plan 03 (VoiceManager) can now build on top with playVoiceLine()/duckMusic() APIs already in place
- Plan 04 (PauseMenu) can bind sliders to _sfxVolume/_musicVolume/_voiceVolume and call setSFXVolume()/setMusicVolume()/setVoiceVolume()
- Audio files (SFX + music) still need generation (scripts/generate-sfx-phase5.js) and music files need user-supplied Suno tracks — 404s in Network tab are expected and handled gracefully

---
*Phase: 05-sound-overhaul*
*Completed: 2026-02-28*

## Self-Check: PASSED

- All 12 modified files exist on disk: FOUND
- Commit 3966d8f (Task 1: AudioManager rewrite): FOUND
- Commit 660924d (Task 2: Wire all audio call sites): FOUND

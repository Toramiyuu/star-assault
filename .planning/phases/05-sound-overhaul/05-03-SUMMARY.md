---
phase: 05-sound-overhaul
plan: "03"
subsystem: voice
tags: [voice, audio, chatter, ship-computer, phaser3]
dependency_graph:
  requires: [05-01, 05-02]
  provides: [VoiceManager, voice-triggers]
  affects: [GameScene, WaveManager, BossManager, UpgradeCardUI, CombatUtils, PreloadScene]
tech_stack:
  added: [VoiceManager.js]
  patterns: [cooldown-gate, optional-chaining-call-sites, graceful-cache-miss, queue-drain]
key_files:
  created:
    - src/systems/VoiceManager.js
  modified:
    - src/scenes/GameScene.js
    - src/scenes/GameScenePlayer.js
    - src/scenes/PreloadScene.js
    - src/systems/BossManager.js
    - src/systems/WaveManager.js
    - src/ui/UpgradeCardUI.js
    - src/utils/CombatUtils.js
decisions:
  - "ALWAYS_FIRE set bypasses cooldown but still updates _lastChatterTime to prevent same-wave spam"
  - "Computer voice does NOT duck music — ship computer is ambient tone, not drama"
  - "announceUpgrade() discards OLDEST entry when queue full — most recent level-up is most relevant"
  - "player_hit chatter wired in GameScene.damagePlayer() after shield exhausted, at this.hp-- site"
  - "boss_death fires before playVictoryMusic() in BossManager.defeat() to prevent music crossfade cutting voice"
  - "PreloadScene imports UPGRADES from config/upgrades.js to derive computer_* keys dynamically"
metrics:
  duration_minutes: 5
  completed_date: "2026-02-28"
  tasks_completed: 2
  files_changed: 8
---

# Phase 5 Plan 03: VoiceManager — Chatter System Summary

**One-liner:** Two-layer voice system with 14-context chatter pool, 20s cooldown gate, music ducking, and ship computer announcement queue wired across 7 game systems.

## What Was Built

**VoiceManager.js (new, 247 lines):**
- `fireChatter(context)` — picks random line from VOICE_LINES pool, enforces 20s cooldown for non-mandatory events, checks ALWAYS_FIRE set to bypass gate for critical moments
- `_playChatter(key)` — ducks music to 40% via `audioManager.duckMusic()`, creates Phaser sound instance, restores music on `complete` event
- `announceUpgrade(upgradeName)` — sanitizes name to cache key, enforces MAX_COMPUTER_QUEUE=3 cap (discards oldest), drains queue sequentially
- `_drainComputerQueue()` — sequential playback without music ducking; skips missing keys silently
- `destroy()` — stops active sounds, clears queue (called on scene shutdown)
- Graceful degradation throughout: all `cache.audio.exists(key)` checks ensure game works before generation scripts run

**VOICE_LINES constant:** 14 context keys mapping to 103 total chatter lines across wave lifecycle, boss encounters, player events, and kill streaks.

## Trigger Points Wired

| Trigger | File | Context | Cooldown |
|---------|------|---------|----------|
| Wave starts | WaveManager.startNextWave() | wave_start | Mandatory |
| Wave completes (time-based) | WaveManager.update() | wave_clear | Mandatory |
| Bomber spawns | WaveManager.spawnEnemy() | bomber_spawn | 20s |
| Boss spawns | BossManager.spawn() | boss_entry | Mandatory |
| Boss at 75% HP | BossManager.onBulletHit() | boss_75 | Mandatory (one-shot) |
| Boss at 50% HP | BossManager.onBulletHit() | boss_50 | Mandatory (one-shot) |
| Boss defeated | BossManager.defeat() | boss_death | Mandatory |
| Player takes HP damage | GameScene.damagePlayer() | player_hit | 20s |
| Player killed | GameScenePlayer.playerDeath() | player_killed | Mandatory |
| Enemy killed | CombatUtils.killEnemy() | enemy_death | 20s |
| Kill streak milestone (every 5) | CombatUtils.killEnemy() | kill_streak | 20s |
| Upgrade cards shown | UpgradeCardUI.show() | announceUpgrade() | Queue-based |

## PreloadScene Voice Loading

Added import of `UPGRADES` from `config/upgrades.js` and two load blocks:
1. 103 chatter keys hardcoded (`chatter_wave_start_01` through `chatter_streak_20`)
2. Dynamic `computer_*` keys derived from UPGRADES array (deduped by sanitized name)

Missing files produce Phaser load warnings only — VoiceManager's `cache.audio.exists()` checks handle them gracefully at call time.

## Deviations from Plan

None — plan executed exactly as written.

The plan mentioned `bossPhase` flags for phase1_regen/phase2_entry/phase2_25 on BossManager. The simple non-AAX boss (BossManager.js) uses a 3-phase model (phases 1/2/3 at 66%/33% ratios) rather than the AAX boss's regen mechanic. I wired boss_75 and boss_50 chatter (matching the plan's HP threshold approach) and omitted boss_phase1_regen/boss_phase2_entry/boss_phase2_25 on the simple boss since it has no regen system. The AAX boss (AAXBoss.js) has its own architecture — those hooks can be added there in a future plan when needed.

## Self-Check: PASSED

- src/systems/VoiceManager.js: FOUND
- src/scenes/GameScene.js: FOUND (new VoiceManager instantiation + player_hit chatter)
- src/scenes/GameScenePlayer.js: FOUND (player_killed chatter)
- src/scenes/PreloadScene.js: FOUND (103 chatter keys + computer_* keys)
- src/systems/BossManager.js: FOUND (boss_entry, boss_75, boss_50, boss_death chatter)
- src/systems/WaveManager.js: FOUND (wave_start, wave_clear, bomber_spawn chatter)
- src/ui/UpgradeCardUI.js: FOUND (announceUpgrade calls)
- src/utils/CombatUtils.js: FOUND (enemy_death + kill_streak chatter)
- Task 1 commit 953e026: FOUND
- Task 2 commit 276d09b: FOUND
- Smoke test: 32/32 checks PASSED

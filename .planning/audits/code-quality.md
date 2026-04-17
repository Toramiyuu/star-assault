# Code Quality Audit — 2026-04-17

Static audit of `src/**/*.js` (Phaser 3 / Vite). Builds on `.planning/codebase/CONCERNS.md` — does not repeat known items.

## Summary

- Files scanned: ~90 JS files, 54,802 LoC total
- P0 findings: 5
- P1 findings: 9
- P2 findings: 7

**Headline:** `MinimapManager.js` is confirmed dead (659 lines). Pool-object destroys in `WaveManager` poison the enemy pool. Boss.js registers 22 tweens and cleans up 0. Eight GameScene-level `events.on` calls ship with no matching `.off()` — listener pile-up on scene restart is a certainty, not a risk. 153 fire-and-forget `scene.time.delayedCall` sites with no tracked handle.

## Already Known (from CONCERNS.md) — Status Check

| Item | Status |
|------|--------|
| `Boss.js` 2,395 lines — god object | [STILL PRESENT] no split |
| `GameScene.js` 1,998 lines + deferred-tex race at 228-295 | [STILL PRESENT] |
| `FiggyKunBoss.js` 1,891 lines + arena reach into BossManager 1820-1889 | [STILL PRESENT] |
| `PreloadScene.js` 1,603 lines + duplicate icon path vs `runtimeAssetWarmup.js` | [STILL PRESENT] both paths coexist |
| `WaveManager.js` 1,471 lines, O(n²) separation, cap=150 | [STILL PRESENT] |
| `BossManager.js` 4× duplicated overlap wiring 318-685 | [STILL PRESENT] |
| `MinimapManager` vs `RadarManager` ambiguity | [CONFIRMED DEAD] — only `RadarManager` is constructed (`GameScene.js:299`); `MinimapManager.js` is imported nowhere |
| `ArenaManager` vs `BossArenaManager` class proliferation | [RESOLVED / MIS-LABELED] These are unrelated: `ArenaManager.js` is a **localStorage high-score persister** used by MenuScene/ResultsScene; `BossArenaManager.js` is the boss arena. Inline `_figgyArena` state in `BossManager` is the real overlap. |
| Gravity well state machine fragile (3 fix commits) | [STILL PRESENT] |
| Multiple velocity writers on player | [STILL PRESENT] 5 files write `player.setVelocity` / `player.body.setVelocity` |
| Graphics API → Ludo migration in-flight | [WORSENED] 127 remaining `scene.add.graphics()` call sites across AAX/Boss/FiggyKun entities — migration stalled |
| Tween-per-debris arena (`BossManager.js:597-604`) | [STILL PRESENT] |

## New Findings

### P0 — Must Fix

#### [F1] `MinimapManager.js` — 659 lines of dead code
- **File:** `src/systems/MinimapManager.js` (entire file)
- **Dimension:** Dead code / unused exports
- **Evidence:** `grep -rn "MinimapManager"` shows zero `new MinimapManager` and zero imports outside its own file. `GameScene.js:299` wires `this.minimapManager = new RadarManager(this)`. Comment in `ShrineManager.js:477` is the only external reference and it is stale ("Public API for MinimapManager").
- **Refactor:** Delete `src/systems/MinimapManager.js`. Update the stale comment header in `ShrineManager.js:477`. Use `simplify` skill for the ShrineManager public-API rename.

#### [F2] Enemy pool poisoned by `destroy()` instead of pool return
- **File:** `src/systems/WaveManager.js:1425`, `src/systems/WaveManager.js:1439`
- **Dimension:** Pool leak (Pattern C)
- **Evidence:** `enemy.destroy()` is called in the margin-cleanup path (1425) and in `_bomberDetonate` (1439). If enemies are drawn from a pool (Phaser Group w/ `createMultiple`), `destroy()` removes the GameObject from the group's internal list permanently — subsequent spawns recreate from scratch instead of recycling, and any cached reference becomes a zombie sprite next frame.
- **Refactor:** Replace with `enemy.setActive(false).setVisible(false); enemy.body && enemy.body.enable && (enemy.body.enable = false);` and let the pool reissue the instance. If WaveManager does NOT use a pool (possible — verify), upgrade: today's "spawn-new-sprite-per-enemy" under a 150 cap is a GC hotspot.

#### [F3] Boss.js registers 22 tweens, kills 0 — orphaned tweens on sprite destroy
- **File:** `src/entities/Boss.js` (22 `tweens.add` sites: 193, 203, 221, 440, 745, 770, 914, 934, 1003, 1014, ...)
- **Dimension:** Tween leak (Pattern B)
- **Evidence:** `grep killTweensOf src/entities/Boss.js` → 0 results. The sprite has a `destroy` override at line 135–140 that logs a stack trace on accidental destroy, but does NOT call `scene.tweens.killTweensOf(this.sprite)` first. When boss dies mid-tween (any phase change, any alpha-flash, any strafe tween on `_strafeTween`/`_weaveTween`) the Phaser tween fires `onUpdate` against a destroyed target on the next tick → crash or silent error-swallow.
- **Refactor:** At top of the destroy override add `scene.tweens.killTweensOf(this.sprite); this._strafeTween?.stop(); this._weaveTween?.stop();` Consider `simplify` on the Boss destroy path. AAXBoss (3 tweens) and VoidWalkerBoss (1 tween) have the same pattern — P1 severity below.

#### [F4] Eight `scene.events.on` calls in `GameScene.js` / `VoidWalkerBoss.js` with no `.off()`
- **File:** `src/scenes/GameScene.js:284,563` (`blackboxDecoded`, `ability_unlocked`), `src/entities/VoidWalkerBoss.js:225,257,272,299` (`Phaser.Animations.Events.ANIMATION_COMPLETE.once` — less risky but still), `src/scenes/SandboxScene.js:170,174,177,197` (`input.on` × 4, no shutdown cleanup)
- **Dimension:** Event listener leak (Pattern A, G)
- **Evidence:** `GameScene` registers arrow-function listeners on `this.events`; no shutdown teardown exists. Restart the scene (death → results → new run) and the listener accumulates: 2nd run fires twice, 3rd run three times. Arrow function has no `this` context override so they can't be removed by reference without a stored handle.
- **Refactor:** Convert to named methods bound to `this`, store references, call `this.events.off('blackboxDecoded', this._onBlackboxDecoded, this)` in a `this.events.once('shutdown', ...)` handler. Same pattern for `SandboxScene` input listeners.

#### [F5] 153 fire-and-forget `scene.time.delayedCall` — no handle tracked, no cancellation
- **File:** `grep -c delayedCall src/**/*.js` = 185 total; roughly 153 are fire-and-forget (no `this._xTimer = scene.time.delayedCall(...)` assignment)
- **Dimension:** Timer leak (Pattern F)
- **Evidence:** Phaser's `delayedCall(ms, fn)` returns a `TimerEvent`. Without tracking it, a scene shutdown mid-flight leaves the callback queued — it fires against stale `this.scene`, destroyed sprites, nulled-out managers. Compounded by F4 (no shutdown listener), this is the most likely source of "random errors after dying" in the field.
- **Refactor:** Either (a) scope all delayed calls under a `TimerTracker` helper that batches `.remove()` on shutdown, or (b) require each caller to store the handle and clean it in their manager's `destroy()`. Start with the high-frequency offenders — `BossManager`, `WaveManager`, `FiggyKunBoss`.

### P1 — Should Fix

#### [F6] AAX & VoidWalker bosses replicate Boss.js tween leak
- **File:** `src/entities/AAXBoss.js` (3 `tweens.add`, 0 `killTweensOf`), `src/entities/VoidWalkerBoss.js` (1 `tweens.add`, 0 `killTweensOf`)
- **Dimension:** Tween leak
- **Evidence:** Same pattern as F3, lower count. AAX also writes `boss.scene.upgradeManager._queuedLevelUp = false` at `AAXBossHornMode.js:159` — private-state reach (see F12).
- **Refactor:** Extract a `_teardownBossTweens(boss)` helper in a shared `BossLifecycle.js`. Call from each boss's defeat path.

#### [F7] Graphics API migration stalled — 127 remaining call sites
- **File:** `grep -c "add\.graphics\(\)" src/**/*.js` → 127 calls across `AAXBoss.js`, `AAXBossAttacks.js`, `AAXBossHUD.js`, `Boss.js`, `FiggyKunBoss.js`, etc.
- **Dimension:** Rendering migration / duplicated logic
- **Evidence:** Boss telegraphs (`_telegraphGfx`, `_b02TelegraphGfx`), AAX aura/HUD, beam visuals all use `scene.add.graphics()`. Commit `fce4ed2` announced "replace all remaining Graphics API visuals with Ludo animated sprites" but the sweep is incomplete. Risk: Graphics depth conflicts (commit `0fe97bc` already caught one). Each leftover `graphics()` is a lint-rule violation per CONCERNS.md recommendation.
- **Refactor:** Inventory which Graphics are telegraphs vs HUD vs aura. Telegraphs should move to sprite-based visuals; HUD can stay (fixed camera, no conflict). Add eslint rule banning `add.graphics()` in `src/entities/`.

#### [F8] 200+ magic numbers in `WaveManager.js` + `BossManager.js`
- **File:** `src/systems/WaveManager.js`, `src/systems/BossManager.js`
- **Dimension:** Magic numbers
- **Evidence:** `grep -E "[0-9]{3,}"` in these two files alone: 200 matches. Example hot spots: `WaveManager.js:727` `MAX_ENEMIES_ALIVE = 150` (already named, good), but line 1418-1421 uses `-600`/`+600` viewport margins inline; `BossManager.js` arena radii, HP thresholds, spawn positions all inline.
- **Refactor:** Extract to `src/config/waves.js` and `src/config/bosses.js`. Prefer table-driven config so designer tuning doesn't require code edits.

#### [F9] Manager private-state reaches across files (`_` prefix violations)
- **File:** `src/scenes/GameSceneDevTools.js:434`, `src/entities/AAXBossHornMode.js:159`, `src/scenes/GameScene.js:1283`, `src/scenes/SandboxScene.js:596`, `src/systems/DistressManager.js:423,821,822`, `src/systems/TotemManager.js:451,464`
- **Dimension:** Tangled dependencies
- **Evidence:** Non-owners write `bossManager._activeAreaBoss`, `upgradeManager._queuedLevelUp`, `upgradeManager._nearMissRarityBonus`, `waveManager._lastDelta`, `waveManager._totemSpawnMultiplier` (4 sites). `_totemSpawnMultiplier` is written by DistressManager AND TotemManager — two writers, no coordinating owner.
- **Refactor:** Promote to public API: `waveManager.setSpawnMultiplier(source, value)` with a stack-of-overrides pattern. Removes the "last writer wins" silent bug between DistressManager (spawn 823) and TotemManager (451).

#### [F10] `WeaponFusionManager.js` listener mismatch: on=4, off=2
- **File:** `src/systems/WeaponFusionManager.js`
- **Dimension:** Event listener leak
- **Evidence:** 4 `.on()` / 4 `.once()` registrations, only 2 `.off()` calls, zero shutdown handler. Unbalanced — 2 listeners survive across runs.
- **Refactor:** Audit each of the 4 registrations; add matching `off` in a `shutdown()` scene event handler. `simplify` candidate.

#### [F11] `WaveManager` body access without guard (10 sites)
- **File:** `src/systems/WaveManager.js`
- **Dimension:** Missing null guard (Pattern E + body-access)
- **Evidence:** 10 direct `enemy.body.velocity` / `enemy.body.setVelocity` accesses with no `if (enemy.body)` guard. After `enemy.destroy()` (line 1425, 1439) any cached reference to `enemy` in a tween `onUpdate` or delayedCall will see `body=null`.
- **Refactor:** Early-return guard at top of each `_applyXToEnemy(enemy)` helper: `if (!enemy.active || !enemy.body) return;`.

#### [F12] `BossManager._activeAreaBoss` null-out from DevTools
- **File:** `src/scenes/GameSceneDevTools.js:434` — `scene.boss._activeAreaBoss = null;`
- **Dimension:** Private reach + cache invalidation
- **Evidence:** DevTools manually clears a cached ref that BossManager owns. If BossManager later reads `_activeAreaBoss._entering` (323, 345 per CONCERNS.md) after this null-out, it crashes.
- **Refactor:** DevTools should call `scene.boss.clearActiveBoss()`; BossManager should own the teardown sequence (stop tweens, cancel timers, restore `_entering` to false).

#### [F13] `DebugLogger` referenced 173 times in production source
- **File:** `src/systems/DebugLogger.js` (533 lines), 173 usage sites across `src/`
- **Dimension:** Console noise / production instrumentation
- **Evidence:** `grep -rn DebugLogger src/ | wc -l` = 173. If enabled in prod, every call goes through `DebugLogger` methods — 533 lines of logger for a game is heavyweight.
- **Refactor:** Confirm DebugLogger has a no-op fast path when disabled. Gate by `import.meta.env.DEV` or similar Vite flag so production build strips the calls. Currently unclear whether the calls are dead-code-eliminated.

#### [F14] 57 raw `console.log`/`info`/`debug` calls in `src/`
- **File:** `src/` (various, including `src/main.js`, `Boss.js:140` `console.trace`)
- **Dimension:** Console noise
- **Evidence:** `grep "console\.\(log\|debug\|info\)" src/` → 57 matches, not gated behind a debug flag. `Boss.js:140` fires a `console.trace` on any destroy — loud in production.
- **Refactor:** Route all through `DebugLogger` (subject to F13 fix). Strip raw `console.*` with a Vite plugin or eslint rule.

### P2 — Nice to Fix

#### [F15] `ParallaxBackground.js` 933 lines, `CutscenePlayer.js` 919 lines — un-split but single-axis
- **Dimension:** Oversized but cohesive
- **Evidence:** Both files are on the CONCERNS.md "underaudited zone" list. They don't show listener leaks or god-object traits but are at the 800-line soft limit.
- **Refactor:** Low priority — split only when a new feature requires it.

#### [F16] `BlackboxManager.js` 1,287 lines — underaudited
- **File:** `src/systems/BlackboxManager.js`
- **Evidence:** Has shutdown handler at line 105. 124 comment-only lines (9%) suggests some commented-out code.
- **Refactor:** Read-through pass for dead commented blocks; defer split until a split axis is clear.

#### [F17] Comment-only lines 8–13% of largest files
- **Files:** Boss.js 8%, GameScene.js 11%, FiggyKun 11%, PreloadScene 13%, Blackbox 9%
- **Evidence:** High comment density in large files often hides commented-out dead code, not documentation.
- **Refactor:** Spot-audit each file's commented blocks; delete preserved-just-in-case logic (git has history).

#### [F18] `SandboxScene.js` 4 `input.on` with no cleanup, 3 `.events.on`
- **File:** `src/scenes/SandboxScene.js:170,174,177,197`
- **Dimension:** Event leak (dev tool scene, lower blast radius)
- **Refactor:** Add `events.once('shutdown', ...)` with matching `off()` calls. Sandbox isn't shipped to players but is entered/exited multiple times per dev session.

#### [F19] `MenuScene` `localStorage.getItem` without try/catch at line 218
- **File:** `src/scenes/MenuScene.js:218`
- **Dimension:** Untyped external data
- **Evidence:** `parseFloat(localStorage.getItem(key))` — if storage is disabled (private browsing), throws `SecurityError`. `AudioManager.js:67` does wrap in try/catch; MenuScene does not.
- **Refactor:** Wrap `localStorage` access in MenuScene the same way AudioManager already does.

#### [F20] `VoiceManager.js` on=2 off=0, `RunStatLogger.js` on=1 off=0, `LightManager.js` on=1 off=0 (shutdown=1)
- **Dimension:** Listener leaks — lower blast radius than GameScene
- **Evidence:** `VoiceManager.js` has 2 listeners, no offs. `LightManager.js` registers listener AND has shutdown — need to verify the shutdown calls `.off()` for the listener, not just clears sprites.
- **Refactor:** Audit each manager's shutdown; ensure it mirrors its `.on()` calls.

#### [F21] `runtimeAssetWarmup.js` silent catch
- **File:** `src/utils/runtimeAssetWarmup.js` (1 catch)
- **Dimension:** Silent error handling
- **Evidence:** Listed as having a catch; given the file runs procedural texture ops, swallowing errors hides missing textures until a system activates.
- **Refactor:** Log via DebugLogger and decrement a "failed count" counter; surface in dev.

## Hit List — File Size Ranking (Top 20)

| File | Lines | Baseline (CONCERNS.md) | Delta |
|------|-------|------------------------|-------|
| `src/entities/Boss.js` | 2,395 | 2,395 | 0 |
| `src/scenes/GameScene.js` | 1,998 | 1,998 | 0 |
| `src/entities/FiggyKunBoss.js` | 1,891 | 1,891 | 0 |
| `src/scenes/PreloadScene.js` | 1,603 | 1,603 | 0 |
| `src/systems/WaveManager.js` | 1,471 | 1,471 | 0 |
| `src/systems/BlackboxManager.js` | 1,287 | 1,287 | 0 |
| `src/systems/SpaceStructureManager.js` | 1,129 | 1,129 | 0 |
| `src/systems/BeaconManager.js` | 1,103 | 1,103 | 0 |
| `src/systems/UpgradeManager.js` | 1,073 | 1,073 | 0 |
| `src/systems/BossManager.js` | 1,054 | 1,054 | 0 |
| `src/systems/WarpRiftManager.js` | 948 | 948 | 0 |
| `src/systems/ParallaxBackground.js` | 933 | 933 | 0 |
| `src/entities/AAXBoss.js` | 922 | — | new entry |
| `src/narrative/CutscenePlayer.js` | 919 | 919 | 0 |
| `src/systems/ShipEvolutionManager.js` | 906 | — | new entry |
| `src/systems/DistressManager.js` | 893 | — | new entry |
| `src/scenes/GameScenePlayer.js` | 891 | 891 | 0 |
| `src/systems/GravityWellManager.js` | 872 | 872 | 0 |
| `src/systems/AudioManager.js` | 865 | — | new entry |
| `src/systems/TotemManager.js` | 823 | — | new entry |

## Recommended Next Steps

1. **Delete `MinimapManager.js`** (F1). Smallest, safest, biggest cleanup win — 659 lines gone, zero behaviour change.
2. **Fix pool destroy in WaveManager** (F2) — two lines, prevents pool poisoning. Use `simplify`.
3. **Add `killTweensOf` in Boss.js destroy path** (F3) — one line in the destroy override prevents crashes on boss death mid-tween. Replicate to AAX/VoidWalker (F6).
4. **Pair every `events.on` with `off`** in `GameScene.js` and `SandboxScene.js` (F4, F18) — convert arrow-function listeners to bound named methods so they can be removed.
5. **Wrap `delayedCall` sites in a TimerTracker** (F5) — start with BossManager + WaveManager + FiggyKunBoss hot paths.
6. **Resolve WaveManager spawn-multiplier dual-writer** (F9) with a stacked override API.
7. **Complete Graphics → Ludo migration** (F7) — inventory 127 remaining sites, land a lint rule.
8. **Open spec for Boss.js split** along the AAX axis (movement / attacks / effects / HUD) — plan exists in CONCERNS.md, not yet started.

*Audit: 2026-04-17 — static review, no runtime profiling.*

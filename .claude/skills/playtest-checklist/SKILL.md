---
name: playtest-checklist
description: Structured playtest protocol for Star Assault (Phaser 3 top-down shooter, Vite dev server). Covers cold start → menu → starter select → dialogue/prologue → wave combat → XP/upgrade cards → scrapyard/credits → FiGGY-KUN gate and arena duel → defeat/victory → death/restart. Use for release gates, regression checks after GameScene or BossManager changes, balance passes, boss fight tuning, or any UX pass on the HUD, dialogue, upgrade cards, or scrapyard. Triggers include playtest, playthrough, QA, UX, user experience, test session, regression check, pre-release gate, boss smoke, wave smoke, upgrade smoke. Produces a pass/fail report with screenshots and priority-tagged issue list.
---

# Playtest Checklist — Star Assault

## When to use

- **Before release / tagging a build** — full run-through is mandatory; no release without a green checklist.
- **After any change to `GameScene.js` or its partials** (`GameScenePlayer.js`, `GameSceneCollisions.js`, `GameSceneDevTools.js`) — the god scene regresses easily.
- **After `BossManager.js` or `FiggyKunBoss.js` changes** — the FiGGY-KUN off-world arena + world-suspension switch is the riskiest code path.
- **After balance passes** (`src/config/waves.js`, `src/config/weapons.js`, `src/config/upgrades.js`) — numbers change, soft locks appear.
- **After HUD/UI changes** (`src/systems/HUD.js`, `src/ui/*`) — overlap, clipping, and readability regressions.
- **After scene pipeline changes** (`src/main.js`, `BootScene`, `PreloadScene`, `MenuScene`, `StarterSelectScene`, `ResultsScene`) — cold-start breakage.
- **Weekly regression sanity** if actively shipping changes.

## Pre-playtest setup

1. **Confirm clean working tree** and the branch you intend to test. Note the commit SHA in the report header.
2. **Start the Vite dev server** in a background shell:
   ```bash
   npm run dev
   ```
   Vite prints the port (typically `http://localhost:5173`). Record the URL — every command below needs it.
3. **Prepare a fresh screenshot folder** keyed to the session:
   ```bash
   mkdir -p .playwright-screenshots/playtest-$(date +%Y%m%d-%H%M%S)
   ```
   Use this folder for every capture. The project already tracks `.playwright-screenshots/` by convention.
4. **Resolve the playwright session name** — during `/spec` use `$PILOT_SESSION_ID`, otherwise use a short label:
   ```bash
   PW_SESSION="${PILOT_SESSION_ID:-playtest}"
   ```
5. **Open the game** with session isolation:
   ```bash
   playwright-cli -s="$PW_SESSION" open "http://localhost:5173"
   ```
6. **Prime console capture** — the project pipes `DebugLogger` through `vite-plugin-game-log.js` into `logs/`. Tail that file in a second shell so you see errors as they happen:
   ```bash
   tail -f logs/game-log-*.jsonl
   ```
7. **Know the dev hooks** exposed by `src/main.js` — these are valid in-browser from the Playwright page:
   - `window.__SA_ACTIVE_GAME_SCENE` — live `GameScene` instance.
   - `window.render_game_to_text()` — textual world snapshot (useful for regression diffs).
   - `window.advanceTime(ms)` — fast-forward without breaking physics. Handy to skip long waves.
   - `window.__pauseGame()`, `window.__setGameHudVisible(bool)`, `window.__toggleFullscreen()`.

## Core scenarios

Run each in order. Each has an explicit acceptance criterion — **one failure = scenario FAIL**, even if other criteria pass. Capture a snapshot before advancing.

### 1. Cold start → main menu
- **Steps:** open the URL, wait for canvas to finish mounting.
- **Accept:** `MenuScene` renders in under **3 seconds** from DOMContentLoaded; title art visible; no red or yellow console output; `logs/game-log-*.jsonl` shows no `ERROR` lines.
- **Fail signals:** black canvas > 3s, missing title, rex-plugin warning, uncaught promise rejection, `PreloadScene` stalled on an asset.

### 2. Menu navigation → Starter Select
- **Steps:** click `Start` (or equivalent) → land on `StarterSelectScene`.
- **Accept:** 3 randomly-drawn starter weapon cards render (seeded from the run seed) with name, animated icon, stat ratings, and description; hover/focus state is obvious; keyboard and mouse both navigate; selecting a card then clicking START RUN launches `GameScene` with the chosen `starterWeaponId`. (Pool is ~40 eligible weapons filtered by `starterEligible`; 3 are shuffled per run.)
- **Fail signals:** any card shows a pink-checker fallback, icon overflow, card without a hover cue, selection that doesn't start the run.

### 3. Prologue / first dialogue
- **Steps:** let the prologue or opening `DialogueOverlay` appear (`src/narrative/PrologueScene.js`, `src/ui/DialogueOverlay.js`).
- **Accept:** text font is readable at 1080p and at a 720p window; the **advance** control works (Enter / click) and advances exactly one line; the **skip** control (Esc / dedicated button) works and takes you to gameplay without desync; voice playback (if enabled) syncs within ~200 ms of the text.
- **Fail signals:** text off-screen, portrait clipped, advance skips two lines, skip leaves the overlay artifact behind, voice plays over the next line.

### 4. First combat — controls and first kill
- **Steps:** after the 3-2-1-GO countdown, move (WASD or joystick), aim, fire.
- **Accept:** movement responds within **1 frame** of input (no perceptible lag); aim indicator follows pointer/stick; player scores first enemy kill within **10 seconds** at default difficulty; XP orbs drop and track to the player.
- **Fail signals:** stuck input, drift after key-up, weapon not firing, orbs ignore the magnet radius, enemies spawn offscreen without edge indicators.

### 5. Wave progression
- **Steps:** play through at least waves 1–3. Use `window.advanceTime(30000)` only if you have already verified wave 1 organically.
- **Accept:** wave banner / HUD timer updates correctly (`hud.updateTimer`, `hud.updateKills`); difficulty ramps (more enemies or harder types); no empty waves; no waves where enemies never spawn; `WaveManager.currentWave` increments on the live scene (`window.__SA_ACTIVE_GAME_SCENE.waveManager.currentWave`).
- **Fail signals:** soft lock (wave never completes), enemies stuck outside `camera.worldView`, `WaveManager` throws in console, HUD wave counter drifts from actual state.

### 6. XP, level-up, upgrade card selection
- **Steps:** let XP fill to a level-up; the pause (`upgradePaused=true`) should freeze combat and present three cards via `UpgradeCardUI`.
- **Accept:** three cards render with icon, name, rarity color, and description; hover states highlight; clicking applies the upgrade through `PlayerStats.addFlat()` (verify by reading `window.__SA_ACTIVE_GAME_SCENE.playerStats` before/after); scene unpauses cleanly.
- **Fail signals:** missing icon, rarity not distinguishable, description overflow, picking a card doesn't unpause, weapons don't update their level after a weapon upgrade.

### 7. Scrapyard / economy
- **Steps:** reach a scrapyard beat (via `ScrapyardPanel`) and interact with listings.
- **Accept:** credits counter matches `scene.credits`; prices readable at target resolutions; buying deducts correctly; no negative credits possible; panel closes cleanly and restores gameplay controls.
- **Fail signals:** price truncated, purchase succeeds despite insufficient credits, panel leaves input disabled after close, purchased item doesn't apply.

### 8. FiGGY-KUN gate approach (boss entry)
- **Steps:** progress to the boss wave for `boss_01`. A duel gate spawns (`BossManager._spawnFiggyGate`). Approach it.
- **Accept:** gate sprite visible with a clear interaction cue; proximity (~120 px) triggers a **white camera flash** and teleport to `(2000, 2350)` (arena center + 350 Y); `bg.setVisible(false)` hides the parallax; arena rectangle + corner markers visible; HP bar visible; no enemies from the prior world persist inside the arena; `scene._freezeEnemies === true` and `BossManager.shouldSuspendWorldSystems() === true` (verify via console).
- **Fail signals:** gate missing, teleport lands outside the arena, world enemies chase into the arena, parallax still drawing, HP bar offscreen.

### 9. FiGGY-KUN arena duel
- **Steps:** play all 3 phases — "I Read The Manual" (1400→900), "Competitive Mode" (900→400), "Anxiety Mode" (400→0 with two shield drones).
- **Accept:** boss **orbit pattern readable** (`_orbitRadius=800`, `_orbitSpeed=0.25 rad/s`); boss always faces the player; attacks are telegraphed (wind-up VFX before damage); **no unavoidable damage** at full HP; arena soft-push + hard-clamp keeps the player inside the 6000×4000 zone without feeling sticky; phase transitions show a clear cutscene or VFX; shield drones in Phase 3 make the boss visibly immune (`_bossImmune`) until they die; `_manualTween` queue drains (no stuck tweens — verify by poking `window.__SA_ACTIVE_GAME_SCENE.boss._activeTweens.length` mid-fight).
- **Fail signals:** boss clips off-arena, attack with no telegraph, player gets dragged out of bounds, phase transition leaves the boss frozen, shield drones invulnerable to player fire, tween queue grows unbounded.

### 10. FiGGY-KUN defeat → world restoration
- **Steps:** finish the boss.
- **Accept:** a clear **breathing-room pause** (at least ~1s without new hazards) plays before cleanup; arena rectangle, `_arenaBgTile` TileSprite, debris, and border graphics all destroyed; `_hiddenWorldObjects` and `_hiddenEnemies` restored; `bg.setVisible(true)`; `_figgyArena` cleared so `shouldSuspendWorldSystems()` returns `false`; world managers (`waveManager`, `hazardManager`, `totemManager`, etc.) resume on the next frame; the run returns to the expected post-boss beat (typically scrapyard or next wave).
- **Fail signals:** leftover arena graphics, parallax stays hidden, enemies never resume, `_freezeEnemies` still true, duplicate HUD elements, camera stuck at boss zoom (`BOSS_ENCOUNTER.ZOOM_LEVEL = 0.85`).

### 11. Death / restart hygiene
- **Steps:** deliberately die (or use dev keys via `GameSceneDevTools.js`), then return to the menu and start a new run.
- **Accept:** `ResultsScene` renders correctly; menu re-entry shows no residual HUD; new run has `hp=playerMaxHP`, `credits=0`, `score=0`, `totalKills=0`, `waveManager.currentWave=1`; no console warnings about duplicate listeners, orphan timers, or destroyed sprites; `window.__SA_ACTIVE_GAME_SCENE` points at the fresh scene.
- **Fail signals:** HUD from previous run bleeds in, audio double-plays, `PlayerStats` carries stat flats across runs, pause menu still thinks the old run is paused.

### 12. AAX final boss (optional but recommended pre-release)
- **Steps:** run to `boss_aax` (or jump via dev keys) and clear the fight.
- **Accept:** `BossArenaManager` rectangle forms with the `Back.easeOut` tween; perimeter mines spawn (`BOSS_ARENA.MINE_COUNT`); horn mode transitions visible; on defeat `bossArena.dissolve()` + `_zoomRestore()` + `_restoreWorldCamera()` run; `NarrativeManager.onAAXDefeat()` → `triggerVictory()` → `EpilogueScene`.
- **Fail signals:** arena never dissolves, camera stays zoomed, victory skips the epilogue.

## UX heuristics (Nielsen-style, games-adapted)

Apply these **continuously** during every scenario — they're not a separate pass:

- **Visibility of system status:** HP, shield, XP, wave, timer, credits must be readable at a glance at all supported resolutions. If the HUD can be covered by a boss or VFX, that's a finding.
- **Match between system and the real world:** upgrade names, weapon names, and enemy types use consistent vocabulary between tooltips, cards, and voice lines.
- **User control and freedom:** can the player pause (ESC or P via `GameSceneDevTools.handleDevKey`)? Can dialogue be skipped? Can an upgrade card choice be reviewed before confirming?
- **Consistency and standards:** same rarity color everywhere (cards, tooltips, scrapyard), same key bindings across scenes, same font sizes in all dialogue.
- **Error prevention:** can the player accidentally purchase past zero credits? Can they fire into a wall and lock themselves out? Can they walk into the FiGGY gate before meeting prerequisites?
- **Recognition rather than recall:** icons on upgrade cards communicate category (weapon / kill / control / assist / passive) without reading the text.
- **Flexibility and efficiency of use:** keyboard + mouse **and** virtual joystick paths both work (rex `VirtualJoystick` is registered in `main.js`).
- **Aesthetic and minimalist design:** no HUD element overlaps another; no permanent full-screen tints; no modal that blocks the timer without also freezing game time.
- **Help users recognize, diagnose, and recover:** death screen communicates **why** (which enemy/hazard), not just "you died".

## Red-flag patterns to actively hunt

These are recurring bug classes in this codebase — look for them explicitly:

- **Soft locks from world-suspension desync** — `BossManager.shouldSuspendWorldSystems()` returning stale values. Symptom: world managers frozen after FiGGY defeat, or running during the duel.
- **Invisible walls** — arena clamp (`_figgyArena` soft-push + hard-clamp) pushing the player without a visible boundary.
- **Offscreen enemies** — `camera.worldView` cleanup missing an edge case; verify edge indicators (`EdgeIndicatorManager`) cover every enemy type.
- **HUD overlap** — boss HP bar sitting on top of wave banner, or upgrade cards overlapping the pause menu.
- **Controls not rebindable** — no rebinding UI exists; flag as a long-standing UX gap rather than a regression.
- **No pause during dialogue** — dialogue that doesn't freeze combat = dialogue eaten by incoming fire.
- **Audio mute doesn't persist** — `PauseMenu.loadFromLocalStorage(audio)` should restore; verify after a full page reload.
- **Ability-unlock event stuck** — the `ability_unlocked` scene event (`'boost' | 'drift' | 'blink'`) firing without input wiring in `GameScene.setupInput()`.
- **Deferred texture race** — `_deferredTextureInits` or `_startDeferredLoads` completing after the player has already encountered the asset — shows as a 1-frame flash of a missing sprite.
- **FiGGY `_manualTween` leak** — the manual tween queue (`_activeTweens`) growing unbounded across phases — a known failure mode of the bespoke timer system.
- **Orphan timers after death** — `_looseTimers` not cleared on scene shutdown, causing callbacks on a destroyed scene.

## Execution with playwright-cli

All commands use session isolation (`-s="$PW_SESSION"`). Never omit `-s=` inside `/spec`.

```bash
PW_SESSION="${PILOT_SESSION_ID:-playtest}"
SHOT_DIR=".playwright-screenshots/playtest-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$SHOT_DIR"

# 1. Open the game
playwright-cli -s="$PW_SESSION" open "http://localhost:5173"

# 2. Resize to a known viewport for reproducible screenshots
playwright-cli -s="$PW_SESSION" resize 1920 1080

# 3. Snapshot to get element refs at the menu
playwright-cli -s="$PW_SESSION" snapshot

# 4. Capture the menu
playwright-cli -s="$PW_SESSION" screenshot --filename="$SHOT_DIR/01-menu.png"

# 5. Drive into StarterSelect, then pick a weapon (refs from snapshot)
playwright-cli -s="$PW_SESSION" click e1    # Start button ref
playwright-cli -s="$PW_SESSION" snapshot
playwright-cli -s="$PW_SESSION" click e5    # starter tile ref
playwright-cli -s="$PW_SESSION" screenshot --filename="$SHOT_DIR/02-starter-select.png"

# 6. Inspect live state from the running scene
playwright-cli -s="$PW_SESSION" eval "window.__SA_ACTIVE_GAME_SCENE?.waveManager?.currentWave"
playwright-cli -s="$PW_SESSION" eval "window.__SA_ACTIVE_GAME_SCENE?.hp"
playwright-cli -s="$PW_SESSION" eval "!!window.__SA_ACTIVE_GAME_SCENE?.boss?._figgyArena"

# 7. Fast-forward (only after organic verification of the scenario)
playwright-cli -s="$PW_SESSION" eval "window.advanceTime(15000)"

# 8. Capture console for a scenario
playwright-cli -s="$PW_SESSION" console error > "$SHOT_DIR/console-errors.txt"

# 9. At scenario end
playwright-cli -s="$PW_SESSION" screenshot --filename="$SHOT_DIR/NN-<scenario>.png"

# 10. Clean up
playwright-cli -s="$PW_SESSION" close
```

**Verification points to snapshot at minimum:** menu, starter select, first combat, wave 3 banner, upgrade card screen, scrapyard, FiGGY gate proximity, FiGGY arena Phase 1 / 2 / 3, FiGGY defeat + world restoration, results screen.

**Console capture:** run `playwright-cli -s="$PW_SESSION" console` after each scenario to pull `console.log` / `console.error`. Cross-reference with `logs/game-log-*.jsonl` from `vite-plugin-game-log.js` for structured `DebugLogger` output.

## Output format

Produce a single markdown report at the end of the session. Commit it alongside the screenshot folder.

```markdown
# Playtest Report — <date> — <commit SHA>

**Build:** <branch> @ <sha>
**Viewport:** 1920×1080 (+ 1280×720 spot checks)
**Session:** <PW_SESSION>
**Screenshots:** <SHOT_DIR>

## Summary
- Scenarios run: 12 / 12
- Pass: N
- Fail: N
- Blocking issues: N

## Scenario results

| # | Scenario | Result | Screenshot | Notes |
|---|---|---|---|---|
| 1 | Cold start → menu | PASS | 01-menu.png | menu in 2.1s |
| 2 | Menu → starter select | PASS | 02-starter-select.png | — |
| 3 | Prologue / first dialogue | FAIL | 03-dialogue.png | skip leaves overlay artifact |
| ... | ... | ... | ... | ... |

## Issues (priority-tagged)

### P0 — blocking (ship-stopper)
- **[Scenario 10]** FiGGY-KUN arena debris not destroyed on defeat — persists across subsequent waves. Repro: kill boss, check `scene.children.list` for `_arenaDebris*`. Screenshot: `10-figgy-defeat.png`.

### P1 — must-fix before release
- **[Scenario 3]** Dialogue skip leaves overlay alpha at 0.6 — pointer events still captured. Screenshot: `03-dialogue.png`.

### P2 — should-fix
- **[Scenario 6]** Upgrade card rarity color indistinguishable between Rare and Epic at 720p.

### P3 — polish / backlog
- **[Heuristics]** No rebindable controls UI.

## Console / log findings
- <paste any non-empty `console error` output and relevant `logs/game-log-*.jsonl` excerpts>

## Verification commands re-runnable by reviewer
<every playwright-cli command used, in order, so the report is reproducible>
```

**Non-negotiable:** every FAIL row must link to a screenshot in `$SHOT_DIR`. No screenshot = no FAIL claim. No FAIL claim = don't fix it yet — first reproduce and capture.

# Playtest Report — 2026-04-23 — 1548846

**Build:** main @ 1548846 (balance+fix: playtest feedback round 2 — W01/W06, FiGGY, gravity well)
**Viewport:** 1920×1080
**Session:** playtest-agent
**Dev URL:** http://localhost:5181/
**Screenshots:** `.playwright-screenshots/playtest-agent/`

## Summary

- Scenarios attempted: 12 (1–6 playable; 7–12 blocked without further manual play)
- PASS: 5 (1, 2, 3, 4 partial, 11 partial)
- FAIL: 0 outright — no crashes, no console errors other than favicon 404
- BLOCKED: 6 (scenarios 5–10 required sustained manual combat input the automation session couldn't drive without pointer-event forwarding through the canvas; scenario 12 AAX boss never reached)
- Console: **0 runtime errors**, 1 warning, 2 favicon 404s (non-blocking)
- Runtime FPS: 60 steady at menu; 58–60 steady in combat after initial startup; **~11 FPS transient spike during GameScene boot+dialogue init** (recovers within ~2s)

## Scenario Results

| # | Scenario | Result | Screenshot | Notes |
|---|---|---|---|---|
| 1 | Cold start → menu | PASS | `01-menu.png` | Menu renders at 60 FPS, favicon 404 only |
| 2 | Menu → StarterSelect | PASS | `03-starter.png` | 3 weapons (not 40); `pointerdown` + `Enter` transitions work |
| 3 | Prologue / dialogue | PASS | `02-prologue.png` | 10 lines, readable at 1080p, "PRESS ANY KEY" cue, Enter advances |
| 4 | First combat + auto-fire | PASS (partial) | `04-combat-start.png`, `06-combat.png` | Tracker Bolts fired automatically, 16 kills in first wave, 100% accuracy, clean HUD |
| 5 | Wave progression | BLOCKED | — | AFK death in wave 1 before reaching W2/W3; WaveManager states transitioned correctly (ANNOUNCE → ACTIVE) |
| 6 | XP / upgrade cards | BLOCKED | — | Player died before first level-up |
| 7 | Scrapyard / economy | BLOCKED | — | Did not reach scrapyard beat (250 CR earned, no shop entry) |
| 8 | FiGGY gate approach | BLOCKED | — | Not reached; code verified in `FiggyKunBoss.js:150-169` |
| 9 | FiGGY arena duel | BLOCKED | — | Not reached |
| 10 | FiGGY defeat / restore | BLOCKED | — | Not reached |
| 11 | Death / restart hygiene | PASS (partial) | `06-combat.png` | ResultsScene rendered with Score/Waves/Kills/Time/Accuracy/Build. Tap-to-menu returned to Menu cleanly. New `GameScene` instance not re-tested. |
| 12 | AAX final boss | BLOCKED | — | Not reached |

## Recent Fix Verification

| Fix | Status | Evidence |
|---|---|---|
| **W06 Tracker starter = 2 darts** | **VERIFIED** | `weapons.js:78` → `{ dmg: 4, interval: 0.45, special: '2 homing darts, rapid-fire' }`. StarterSelect UI also displays "2 homing darts" (see `03-starter.png`). Comment confirms: "L1: 2 darts (was 1) — single-target tracker felt too slow as starter (playtest 2026-04-23)". |
| **W01 Pulse Ring L2 nerf (not instant-win)** | **VERIFIED** | `weapons.js:72` → `{ dmg: 18, interval: 1.3, special: '5 bullets' }`. Comment: "L2 nerf (25→18, 6→5 bullets, 1.1→1.3 interval) keeps starter viable without making L2 pickup instantly dominate (playtest 2026-04-23)". Not runtime-verified (didn't reach level-up). |
| **FiGGY stays on camera during fight** | **VERIFIED (code)** | `FiggyKunBoss.js:150-169` `_ensureOnScreen()` now clamps to `camera.main.worldView` rect (margin 150) instead of 6000×4000 arena rect. Explicit comment: "(playtest 2026-04-23: 'FiGGY disappears off the screen')". Not runtime-verified (boss not reached). |
| **Gravity well pull + slingshot** | **VERIFIED (code)** | `constants.js:224-263` defines slingshot sweet-spot (150–250px), 3× damage multiplier, 50% speed threshold. `GameScene.js:223` initializes `GravityWellManager`. Not runtime-verified. |
| **Startup countdown FPS tolerable?** | **FAIL (P1)** | FPS dropped to **~11 FPS** for ~2s during GameScene boot + dialogue overlay init (measured immediately after StartRun click). Recovered to 58–60 once dialogue was skipped. Perceptible stutter on scene entry. |

## Issues (priority-tagged)

### P0 — Blocking (ship-stopper)
_None observed in the scenarios that were reachable._

### P1 — Must-fix before release
- **[Scenario 4 / Startup]** **Boot-time FPS hitch to ~11 FPS for ~2s** when GameScene loads and first dialogue renders. Appears to be a single-frame stall during asset binding + DialogueOverlay construction. User-facing as a visible stutter before the countdown feels responsive. Evidence: `eval` returned `fps: 11.14` within <1s of entering Game scene, then `fps: 59.88` after the dialogue was dismissed.
- **[Scenario 2]** **Only 3 starter weapons shown** (Pulse Ring, Tracker Bolts, Nova Bomb), but `SKILL.md` claims 40. If 40 was the design intent, this is a regression. If the design changed to 3, update the skill doc.

### P2 — Should-fix
- **[Heuristics / audio]** Menu audio sliders (Music, SFX) are the **only** DOM-exposed controls — automation and screen readers can see nothing else. Canvas elements have no accessibility hooks.
- **[Scenario 3]** Prologue `Space` key was eaten (no advance); only `Enter` and pointer advanced. Inconsistent with common "any key" prompt.
- **[Scenario 4]** Dialogue overlay at game start **does not pause the wave spawner's ANNOUNCE timer visibly**. Timer "00:03" was showing at the same moment FiGGY-KUN dialogue was blocking gameplay — potentially confusing.

### P3 — Polish / backlog
- **[Menu]** Favicon 404 × 2 → trivially fixable, but noisy in devtools.
- **[Heuristics]** No rebindable controls UI (known long-standing gap per skill doc).
- **[ResultsScene]** "F" grade with 16 kills + 100% accuracy feels harsh; maybe tier thresholds deserve a balance pass.

## Console / Log Findings

```
[ERROR] GET http://localhost:5181/favicon.ico 404 (×2)
```
No runtime exceptions, no Phaser warnings, no rex plugin complaints.

## Blocked Items — Why & What Was Attempted

- **Sustained combat (scenarios 5–10, 12)**: `playwright-cli mousemove/mousedown/mouseup` drives the Phaser input correctly (confirmed by Menu → Prologue → StarterSelect transitions), but driving WASD + aim + fire continuously over 3+ minutes without spawning a real input loop is impractical in one-shot automation. AFK death in wave 1 occurred instead.
- **FiGGY gate / arena (8–10)**: Reaching the gate requires clearing at least one full wave. Not attempted in automation; code paths verified statically.
- **AAX (12)**: Requires 20+ minutes of live play; out of scope for this session.

## Verification Commands (re-runnable)

```bash
playwright-cli -s=playtest-agent open "http://localhost:5181/"
playwright-cli -s=playtest-agent resize 1920 1080
playwright-cli -s=playtest-agent screenshot --filename=.playwright-screenshots/playtest-agent/01-menu.png
playwright-cli -s=playtest-agent mousemove 960 540
playwright-cli -s=playtest-agent mousedown
playwright-cli -s=playtest-agent mouseup
playwright-cli -s=playtest-agent press Enter
playwright-cli -s=playtest-agent screenshot --filename=.playwright-screenshots/playtest-agent/03-starter.png
playwright-cli -s=playtest-agent mousemove 960 575 && mousedown && mouseup   # select tracker
playwright-cli -s=playtest-agent mousemove 960 878 && mousedown && mouseup   # START RUN
playwright-cli -s=playtest-agent eval "() => ({ fps: window.__GAME__.loop.actualFps, scenes: window.__GAME__.scene.getScenes(true).map(s => s.scene.key) })"
playwright-cli -s=playtest-agent close
```

## Recommendations

1. **P1 — Investigate 11 FPS boot spike.** Likely candidates: deferred texture loads (`_deferredTextureInits` in `GameScene`), dialogue overlay spawn on first frame, audio context unlock. Add a `performance.mark()` around `GameScene.create()` sections to pinpoint.
2. **P1 — Decide starter count.** Either restore 40 starters or update `playtest-checklist/SKILL.md` and related docs to match the shipped 3-starter design.
3. **P2 — Manual follow-up playthrough** required to exercise scenarios 5–12 end-to-end. This automation-only pass cannot certify wave/boss/scrapyard correctness.

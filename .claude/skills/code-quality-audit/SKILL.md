---
name: code-quality-audit
description: Hunt shit code, code smells, tech debt, and latent bugs in Star Assault (Phaser 3, JavaScript, Vite). Use when the user asks for a code quality audit, code review for smells, tech debt scan, refactor candidates, dead code hunt, god-object check, file-size audit, leak review (event listeners, tweens, timers), null-guard / defensive review, complexity review, or says things like "find shit code", "audit code quality", "what's rotting", "latent bugs", "is this a mess", "scan for tech debt", "find duplication", "dead code", "god objects", "tangled dependencies", "defensive review". Distinct from perf-profiling (runtime cost) and boss-design-review (gameplay tuning) — this skill reads source and flags structural / correctness risk.
---

# Code Quality Audit — Star Assault

Hunt structural rot, latent bugs, and maintenance hazards in the Star Assault codebase. This skill reads source (does not run the game) and produces an actionable report with file:line references and severity.

## When to Use

Invoke when the user:
- Asks for a code review, code quality audit, or tech-debt scan.
- Suspects a file or system has gotten messy ("this is getting out of hand", "too long", "refactor this").
- Wants to find dead code, duplication, leaks, or god objects.
- Asks for a "defensive review" / latent-bug sweep before a release or a risky change.
- Asks about file sizes, complexity, or architecture rot.

**Do NOT use this skill for:**
- Runtime performance (FPS, frame time, pooling tuning) → use `perf-profiling`.
- Boss fight pacing / telegraphs → use `boss-design-review`.
- Game feel / juice → use `juice-review`.
- Combat balance → use `phaser-balance-audit`.

## Reference Prior Findings First — Do Not Duplicate

**Before scanning, read `.planning/codebase/CONCERNS.md` in full.** It already documents:
- Oversized files (Boss.js 2395, GameScene.js 1998, FiggyKunBoss.js 1891, PreloadScene.js 1603, WaveManager.js 1471, BlackboxManager.js 1287, etc.)
- Duplicate icon-processing paths (`PreloadScene._processUpgradeIcons` vs `runtimeAssetWarmup.js`)
- Deferred-texture-init race in `GameScene.js:228-295`
- Inline arena cleanup in `FiggyKunBoss.js:1820-1889` reaching into BossManager internals
- Arena/Boss class proliferation (`ArenaManager.js`, `BossArenaManager.js`, inline `BossManager._figgyArena`)
- Repeated overlap wiring per boss type (`BossManager.js:318-685`)
- Gravity well state-machine fragility, multiple velocity writers on player, minimap/RadarManager duplication, Graphics→Ludo migration in-flight
- O(n²) enemy separation, synchronous canvas icon gen

**Also read:**
- `.planning/codebase/ARCHITECTURE.md` — scene/manager layout.
- `.planning/codebase/STRUCTURE.md` — file layout.
- `.planning/codebase/CONVENTIONS.md` — established patterns; deviations are smells.

**Rule:** Your report has two sections — "Already known (from CONCERNS.md)" and "New findings". Only confirm or extend known items; spend your effort finding **new** rot that CONCERNS.md has not captured.

## The Eight Audit Dimensions

For each dimension: run the listed commands, classify findings by severity, and reference file:line.

### 1. File Size & God Objects

**What to check:** Files over 500 lines warn, over 800 lines critical, over 1500 lines P0. God objects = managers with 10+ public methods and 5+ unrelated responsibility axes.

**How to check:**
```bash
# Top 30 largest source files
find src -name "*.js" -exec wc -l {} + | sort -rn | head -30

# Files over 800 lines
find src -name "*.js" -exec wc -l {} + | awk '$1 > 800 { print }' | sort -rn

# Method count per manager (god-object proxy)
grep -c "^\s*[a-zA-Z_][a-zA-Z0-9_]*\s*(" src/systems/BossManager.js
```

**Severity rubric:**
- P0: > 1500 lines OR a single class with > 30 methods.
- P1: 800–1500 lines OR a class mixing 3+ distinct axes (input, rendering, state, net).
- P2: 500–800 lines without a clear single responsibility.

**Clean looks like:** AAX family split — `AAXBoss.js`, `AAXBossAttacks.js`, `AAXBossEffects.js`, `AAXBossHornMode.js`, `AAXBossHUD.js`. Each under ~900 lines, single axis.

### 2. Duplicated Logic Across Managers

**What to check:** Identical or near-identical blocks copy-pasted between managers (especially collision wiring, texture creation, tween setup, state teardown).

**How to check:**
```bash
# Find repeated physics.add.overlap patterns
grep -rn "physics.add.overlap" src/systems/ src/scenes/

# Find repeated texture gen patterns
grep -rn "generateTexture\|makeTexture" src/

# Find repeated tween-per-sprite loops
grep -rn "scene.tweens.add" src/systems/ | wc -l
grep -rn "forEach.*tweens.add\|tweens.add.*forEach" src/
```

**Known example (already in CONCERNS.md):** 4× copy of boss overlap wiring in `BossManager.js:318-685`.

**Severity rubric:**
- P0: > 3 copies of a block with divergent behavior (bug-by-copy-paste).
- P1: 2–3 copies without shared helper.
- P2: Similar structure, different data — candidate for table-driven refactor.

**Clean looks like:** Shared helper (`_wireBossCollision(boss, opts)`) called once per boss type.

### 3. Dead Code, Unused Exports, Commented-Out Blocks

**What to check:** Entire files never imported, exports never used, large `/* ... */` or `// ...` blocks preserving old logic, unreachable branches.

**How to check:**
```bash
# Find files never imported
for f in $(find src -name "*.js" | sed 's|src/||' | sed 's|\.js$||'); do
  base=$(basename "$f")
  count=$(grep -rn "from.*['\"].*$base['\"]" src/ --include="*.js" | wc -l)
  [ "$count" = "0" ] && echo "UNUSED: $f"
done

# Large commented-out blocks (3+ consecutive // lines)
grep -rn --include="*.js" -B0 -A0 "^\s*//" src/ | awk -F: '{print $1":"$2}' | \
  awk 'NR==1{f=$1;l=$2;n=1;next} $1==f && $2==l+1 {n++;l=$2;next} {if(n>=3)print f":"l-n+1"-"l" ("n" lines)";f=$1;l=$2;n=1}'

# Known suspect: MinimapManager vs RadarManager — one is dead
grep -rn "new MinimapManager\|new RadarManager" src/
```

**Known example (CONCERNS.md):** `MinimapManager.js` (659 lines) vs `RadarManager.js` (666) — `GameScene.js:299` uses Radar; confirm Minimap is dead.

**Severity rubric:**
- P0: Entire manager file unused (659+ lines dead).
- P1: Exported function with zero callers.
- P2: 10+ line commented-out block preserved "just in case".

**Clean looks like:** No unused files, no commented-out code blocks (git preserves history).

### 4. Deep Nesting & Complex Functions

**What to check:** Functions with cyclomatic complexity proxy: 5+ if/else branches, 3+ nested loops, or > 100 lines.

**How to check:**
```bash
# Functions over 100 lines (rough — counts between method signatures)
awk '/^\s*[a-zA-Z_][a-zA-Z0-9_]*\s*\(.*\)\s*\{/{if(start)print file":"start"-"NR-1" ("NR-start" lines)";start=NR;file=FILENAME} END{if(start)print file":"start"-"NR}' src/systems/*.js src/entities/*.js | awk -F'[()]' '$2 > 100'

# if/else density per file (complexity proxy)
for f in $(find src -name "*.js"); do
  c=$(grep -c "^\s*\(if\|else if\|else\|while\|for\|switch\)" "$f")
  l=$(wc -l < "$f")
  [ "$l" -gt 0 ] && echo "$((c * 100 / l))% $c/$l $f"
done | sort -rn | head -20

# Nested ternaries and long && chains
grep -rn --include="*.js" "?\s*[^:]*\s*:\s*[^?]*?" src/
```

**Severity rubric:**
- P0: Function > 200 lines with > 10 branches — untestable.
- P1: Function > 100 lines OR > 6 nested blocks.
- P2: Function > 50 lines with unclear intent.

**Clean looks like:** Functions under 50 lines, 3–4 decision points max, early returns.

### 5. Event Listener, Tween, Timer & Pool Leaks

**What to check:** Phaser subscriptions created without matching teardown. This is the #1 source of latent bugs in scene-restart flows.

**How to check:**
```bash
# Event listeners without corresponding off / removeAllListeners
grep -rn --include="*.js" "\.on(\|\.once(\|scene\.events\.on\|scene\.events\.once" src/ | wc -l
grep -rn --include="*.js" "\.off(\|removeAllListeners\|removeListener" src/ | wc -l
# Large gap = leak candidates — audit per manager

# Per-manager: does it register listeners without a shutdown/destroy teardown?
for f in src/systems/*.js; do
  on=$(grep -c "\.on(\|\.once(" "$f")
  off=$(grep -c "\.off(\|removeAllListeners\|removeListener" "$f")
  [ "$on" -gt 0 ] && echo "$f  on=$on off=$off"
done | awk '$3 == "off=0" || ($2+0 > $3+0 + 2)'

# Tweens created vs killed
grep -rn "tweens.add\|tweens.create" src/ | wc -l
grep -rn "tweens.killTweensOf\|.stop()\|.remove()" src/ | wc -l

# Timers / delayed calls without cleanup
grep -rn --include="*.js" "scene\.time\.\(delayedCall\|addEvent\)" src/
grep -rn --include="*.js" "\.timerEvent\s*=\|\.remove()\|\.destroy()" src/

# Object pool usage — check re-add to scene list after kill
grep -rn --include="*.js" "setActive(false)\|setVisible(false)" src/ | head
grep -rn --include="*.js" "add.existing\|sys.displayList.add" src/
```

**Known Phaser leak patterns specific to this codebase** (see Section "Latent Bug Patterns" below):
- `scene.events.on('shutdown', fn)` without `off('shutdown', fn)` — fires multiple times after scene restart.
- Tween target sprite destroyed before tween completes → Phaser 3 throws on next tick.
- Pool objects `.destroy()`-ed instead of `.setActive(false)` → pool is poisoned.

**Severity rubric:**
- P0: Listener / tween / timer leak that grows every scene restart (linear memory growth).
- P1: Single-instance leak that only manifests on rare teardown paths (boss-defeat-during-death).
- P2: Cleanup exists but conditional — fails on early-return paths.

**Clean looks like:** Every `scene.events.on` paired with `off` in a `shutdown` handler; tweens tracked in an array and `killTweensOf` called on teardown.

### 6. Missing Null Guards on Phaser References

**What to check:** `scene.sys`, `sprite.body`, `sprite.scene`, `this.scene`, pool refs — accessed without checking if the object was destroyed. Phaser silently sets many fields to `null` on destroy.

**How to check:**
```bash
# body access without guard
grep -rn --include="*.js" -E "\.body\.(velocity|setVelocity|position|x|y)" src/ | \
  grep -v "if.*\.body\|&&\s*\.body\|\.body\s*&&\|\?\."

# scene access without guard (post-destroy risk)
grep -rn --include="*.js" -E "this\.scene\.(add|tweens|time|physics)" src/entities/ | \
  grep -v "if.*this\.scene\|this\.scene\s*&&"

# sprite.active check before use
grep -rn --include="*.js" "\.active\s*=\|if.*\.active" src/ | head
```

**Severity rubric:**
- P0: Reference accessed in an `update()` loop after possible destroy — crashes on next frame.
- P1: Reference in a tween `onUpdate` or `delayedCall` callback without active-check.
- P2: Defensive guard missing but current flow prevents the race.

**Clean looks like:** `if (!this.sprite || !this.sprite.active) return;` at the top of update methods; `this.scene?.tweens?.add(...)` for post-destroy callbacks.

### 7. Tangled Dependencies / Manager Reaching

**What to check:** Manager A mutates manager B's private state (`_` prefix), circular imports, scene reaching into manager internals, bidirectional coupling.

**How to check:**
```bash
# Underscore-prefixed field writes from outside the owner
grep -rn --include="*.js" -E "\.(bm|boss|wm|um)_[a-zA-Z]" src/
grep -rn --include="*.js" -E "\.[a-zA-Z]+Manager\._[a-zA-Z]+\s*=" src/

# Circular imports (file A imports B, B imports A)
for f in $(find src -name "*.js"); do
  base=$(basename "$f" .js)
  grep -l "from.*$base" src/**/*.js 2>/dev/null | while read other; do
    other_base=$(basename "$other" .js)
    grep -l "from.*$other_base" "$f" 2>/dev/null && echo "CYCLE: $f <-> $other"
  done
done | sort -u

# Scene reaching into manager privates
grep -rn --include="*.js" "scene\.[a-zA-Z]*Manager\._" src/
```

**Known example (CONCERNS.md):** `FiggyKunBoss.js:1820-1889` reaches into `bm._arenaFill`, `bm._arenaBgTile`, `bm._arenaDebris`, `bm._hiddenEnemies`, `bm._preBossPlayerX`, etc.

**Severity rubric:**
- P0: Circular import OR external mutation of another object's `_private` state across > 3 fields.
- P1: One-way reach into private fields of another manager.
- P2: Public API exists but callers bypass it.

**Clean looks like:** Managers expose public methods; teardown owned by the creator, triggered by event/callback from the consumer.

### 8. Magic Numbers, Error Handling, Console Noise, Untyped External Data

**What to check:** Numeric constants scattered without named config, silent catch blocks, `console.log` in production paths, external data (JSON, localStorage, Ludo API responses) used without shape validation.

**How to check:**
```bash
# console.log in src (production noise)
grep -rn --include="*.js" "console\.\(log\|debug\|info\)" src/ | grep -v "^\s*//" | wc -l
grep -rn --include="*.js" "console\.\(log\|debug\|info\)" src/ | head -30

# Silent catches
grep -rn --include="*.js" -A2 "catch\s*(" src/ | grep -B1 -A1 "^\s*}\s*$\|^\s*//"

# Magic numbers (3+ digit constants outside config)
grep -rn --include="*.js" -E "[^a-zA-Z_]([0-9]{3,})[^a-zA-Z_0-9]" src/systems/ | \
  grep -v "src/config\|CONFIG\|const [A-Z_]* =" | head -30

# Untyped external data — localStorage, JSON.parse without validation
grep -rn --include="*.js" "JSON\.parse\|localStorage\.\(get\|set\)Item" src/
```

**Severity rubric:**
- P0: Silent catch swallows bugs OR `JSON.parse` on external data with no schema check.
- P1: 10+ `console.log` in a hot path OR 5+ magic numbers in one function.
- P2: Scattered magic number that appears in 2–3 places.

**Clean looks like:** Named constants at file top or in `src/config/`; catches log and re-throw or return a Result type; no `console.log` in shipping code (use a debug flag); JSON schema or shape check on external data.

## Files & Areas Known to Be Risky

Start here — these are the highest-probability hit zones (sizes as of 2026-04-17):

| File | Lines | Why Risky |
|------|-------|-----------|
| `src/entities/Boss.js` | 2,395 | Multi-axis god object (movement + attacks + dialogue + visuals + lifecycle) |
| `src/scenes/GameScene.js` | 1,998 | Deferred texture race (228-295), dozens of manager wirings |
| `src/entities/FiggyKunBoss.js` | 1,891 | Inline arena cleanup reaching into BossManager (1820-1889) |
| `src/scenes/PreloadScene.js` | 1,603 | Dual icon-processing path vs runtimeAssetWarmup |
| `src/systems/WaveManager.js` | 1,471 | O(n²) separation, hardcoded enemy cap |
| `src/systems/BlackboxManager.js` | 1,287 | Large, underaudited in CONCERNS.md — new findings likely here |
| `src/systems/SpaceStructureManager.js` | 1,129 | Large, underaudited |
| `src/systems/BeaconManager.js` | 1,103 | Large, underaudited |
| `src/systems/UpgradeManager.js` | 1,073 | Large, underaudited |
| `src/systems/BossManager.js` | 1,054 | 4× duplicated overlap wiring, arena state owner |
| `src/systems/WarpRiftManager.js` | 948 | Velocity writer — part of player-movement coupling |
| `src/systems/MinimapManager.js` | 659 | Possibly DEAD — verify vs RadarManager |
| `src/systems/RadarManager.js` | 666 | Possibly the live replacement for MinimapManager |
| `src/systems/GravityWellManager.js` | 872 | 3 recent fix commits — fragile state machine |

**Underaudited zones** (CONCERNS.md has little on these — good hunting ground for new findings):
- `BlackboxManager.js`, `SpaceStructureManager.js`, `BeaconManager.js`, `UpgradeManager.js`
- `ShipEvolutionManager.js`, `DistressManager.js`, `TotemManager.js`, `ShieldSurfManager.js`, `WeaponFusionManager.js`, `TimeDilationManager.js`
- `ParallaxBackground.js` (933 lines)
- `narrative/CutscenePlayer.js` (919 lines)

## Latent Bug Patterns — Phaser Specifics

These are the high-severity patterns that unit tests won't catch. Look for them in every manager.

### Pattern A: Missing `scene.events.off` in Shutdown
```js
// SMELL — listener accumulates on scene restart
create() {
  this.scene.events.on('update', this.onTick, this);
}
// (no shutdown handler, or shutdown exists but forgets the off)
```
**Check:** every `scene.events.on` or `scene.events.once` must have a matching `off` in a `shutdown`/`destroy` handler. Otherwise the listener fires on the NEXT run of the scene, referencing a destroyed `this`.

### Pattern B: Tween Target Destroyed Before Completion
```js
// SMELL — sprite.destroy() before tween ends → Phaser crashes on next tick
scene.tweens.add({ targets: sprite, alpha: 0, duration: 500, onComplete: () => sprite.destroy() });
sprite.destroy(); // elsewhere, e.g. on scene shutdown or boss defeat
```
**Check:** when a sprite is destroyed outside of tween `onComplete`, call `scene.tweens.killTweensOf(sprite)` first. Arena teardown in `BossManager.js:582-605` is a prime suspect.

### Pattern C: Pool Object Re-Added to Scene List
```js
// SMELL — destroying a pool object makes the pool hand out a zombie reference next time
bullet.destroy(); // pool still holds a reference in its internal list
```
**Check:** bullets, enemies, drops must `setActive(false).setVisible(false)` and return to pool — never `destroy()`.

### Pattern D: Physics Body Not Removed on Destroy
```js
// SMELL — sprite destroyed but body stays in physics world
sprite.destroy(); // Arcade body may or may not be cleaned depending on flags
```
**Check:** for custom physics objects, verify `scene.physics.world.disable(sprite)` or `sprite.body = null` is called on teardown. Most Phaser sprite destroys handle this, but manual `add.existing` patterns don't.

### Pattern E: Cached Reference to Destroyed Sprite
```js
// SMELL — manager caches a sprite; consumer destroys it; manager still indexes it next frame
this._activeBoss = bossSprite;
// (bossSprite.destroy() called elsewhere — this._activeBoss is now a zombie)
```
**Check:** on destroy, null out back-references. Or check `.active` / `.scene` before using cached refs. Known risk in `BossManager._activeAreaBoss` around the VoidWalker `_entering` flag (`BossManager.js:323, 345`).

### Pattern F: Timer / DelayedCall Not Cancelled
```js
// SMELL — delayedCall fires after scene shutdown, references stale this
scene.time.delayedCall(3000, () => this.spawn()); // scene may be gone in 3s
```
**Check:** track returned `Phaser.Time.TimerEvent` and call `.remove()` on shutdown.

### Pattern G: Duplicate Scene-Level `update()` Callbacks
Managers that wire `scene.events.on('update', ...)` without matching `off` stack up — after one scene restart you get 2 update callbacks, then 3, then 4. Only the first run appears correct.

## Output Format

Produce a single markdown report. Structure:

```markdown
# Code Quality Audit — YYYY-MM-DD

## Summary
- Files scanned: N
- P0 findings: N
- P1 findings: N
- P2 findings: N

## Already Known (from CONCERNS.md) — Status Check
(confirm still present / fixed / worsened, one line each; do NOT re-explain)

- [STILL PRESENT] Boss.js 2,395 lines — no split yet.
- [WORSENED]      GameScene.js 1,998 → was 1,920 at audit — deferred-init still racy at line 242.
- [FIXED]         Icon duplicate path removed.

## New Findings

### P0 — Must Fix
#### [F1] <short title>
- **File:** `src/systems/Foo.js:123-145`
- **Dimension:** Event leak
- **Evidence:** `scene.events.on('update', this._tick, this)` at line 30; no matching `off` in `shutdown()` handler at line 412. Listener accumulates every scene restart.
- **Suggested refactor:** Add `this.scene.events.off('update', this._tick, this)` in `shutdown()`. Consider invoking `simplify` skill for the cleanup.

### P1 — Should Fix
(same structure)

### P2 — Nice to Fix
(same structure)

## Hit List — File Size Ranking
(top 20 files with line counts and delta vs CONCERNS.md baseline)

## Recommended Next Steps
1. Run `simplify` skill against top-3 P0 findings.
2. Open spec for MinimapManager-vs-RadarManager dead-code deletion.
3. Extract `_wireBossCollision` helper (tracked in CONCERNS.md already).
```

**Rules for the report:**
- Every finding has file:line.
- Every finding has severity (P0/P1/P2).
- Every finding has a one-sentence refactor suggestion.
- Refactor suggestions should reference the `simplify` skill when the fix is a local cleanup.
- Do not repeat CONCERNS.md — confirm status in one line each, spend tokens on NEW findings.
- Do not recommend fixes that require running the game — this is a static audit.

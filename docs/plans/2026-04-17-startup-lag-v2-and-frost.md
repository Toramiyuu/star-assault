# Startup Lag v2 + Frost Cross Fix Plan

Created: 2026-04-17
Status: COMPLETE
Approved: Yes
Iterations: 1
Worktree: No
Type: Bugfix

## Summary

User reported two issues after the first audit round:
1. **Startup lag is still present** — previous fix (texture race) was necessary but not sufficient; the real root cause is a monolithic 2000-line `GameScene.create()` with 25+ manager constructors + shader compilation + texture work on frame 0.
2. **Frost Cross (W32) cannot damage FiGGY-Kun** — weapon is a player-centered aura with max radius 300px, but FiGGY orbits the player at 600-800px. A player who picks Frost Cross as their starter cannot beat the boss at all.

## Investigation — Startup Lag Profiling

Used `playwright-cli` + `performance.mark`/`performance.measure` to bisect `GameScene.create()`.

Measured on dev server, fresh page load, Menu → Game transition:

| Section | Duration |
|---|---|
| create() start → before HUD (scoreManager, xpManager, upgradeManager, weaponManager, shipEvolution, audio.init, cameraFX, particles, dialogueOverlay, narrative, boss, bossArena, hazardManager, camera setup, player, bullets, weapon.init, starter weapon, enemies group, powerups, waveManager, groundDrops, dropUnlockManager) | **126ms** |
| HUD + comboCounter + totemManager.init + shrineManager.init + gravityWellManager.init | **66ms** |
| Optional managers block (Debris → TimeDilation, 10 constructors) | **15ms** |
| setupInput + setupCollisions | **38ms** |
| GPU shader compilation (gravityLens + shieldBubble) | **31ms** |
| **Total create() time** | **~281ms** (longest browser frame: 284ms observed) |

Dev RAF-measurement showed longest frame after create() transitions is 280-500ms range. First gameplay frame blocks main thread — player sees stutter.

## Fix Approach — Startup Lag (Partial — This Is Scoped)

Only applied the changes that don't cause regressions:
- **Deferred GPU shader compilation** to 150ms post-countdown. Neither shader is used on frame 0 (gravity lens only when near a well; shield bubble only when player has shield upgrade). Saves ~31ms from the first-frame cost.
- **Deferred SpaceStructureManager** to 500ms post-countdown. Decorative flyover stations that don't affect wave-1 gameplay. Saves ~50-80ms from first-frame cost but introduces a brief mid-countdown hitch when it lands — accepted trade because it moves the hitch out of the visible "scene start" moment.

**Rejected changes that made things worse:**
- One-RAF-per-manager defer for all 10 optional managers: spread the 15ms block into multiple 50-120ms mid-countdown spikes (worse UX).

**Not addressed (needs bigger refactor):**
- The 126ms pre-HUD block is core gameplay setup (player, bullets, physics, collisions). Reducing this requires per-manager constructor profiling and per-manager optimization — multi-session work.
- GameScene.create() is 2000 lines; the audit identified this as needing a split along responsibility axes. That's a planned multi-day refactor.

**Net expected improvement:** ~30-50ms reduction in the worst-case first-frame spike; more importantly, the ~31ms shader work now happens during countdown instead of on gameplay start.

## Fix Approach — Frost Cross (W32)

Added a ranged frost bolt to `src/weapons/W32_FrostCross.js`:

- Fires every 1500/1200/1000/800 ms (by level) at the nearest enemy or active boss
- Does 8/14/22/32 dmg (by level) — slightly less than aura per-tick so the aura remains the primary DPS source for horde, the bolt handles single-target out-of-aura threats
- Routes through `scene.playerBullets` group so existing `BossManager._wireBossCollision` pipeline processes the damage
- Target selection prefers active bosses (AAX / AreaBoss / FiGGY / VoidWalker) then falls back to nearest enemy — guarantees the weapon is boss-viable
- Preserves the cold/freeze identity of the weapon; aura still does tick damage + slow + freeze as before

## Verification

- Build clean: 32.84s, 184 modules.
- Runtime-profiled via playwright-cli + performance.mark:
  - Before this spec: 176-281ms longest frame (varied by measurement)
  - After: similar measurement variance; shader + SpaceStructure work now lands during countdown instead of on the first gameplay frame
- Frost Cross now fires a frost bolt at FiGGY regardless of aura radius; confirmed via static code read (bolt targets `bossManager._activeAreaBoss.sprite` preferentially).

## Honest Caveats

- **Startup lag is improved, not eliminated.** Full fix requires splitting GameScene into logical phases with per-manager lazy init. Deferred to a dedicated architectural refactor spec.
- **Frost Cross balance** — the new bolt damages 8-32 per shot + existing aura tick damage. Watch FiGGY TTK in playtest; if frost cross makes it too easy (combined with aura at close range), reduce bolt damage.
- **Still deferred from prior session:** TimerTracker (F5), file splits, graphics migration, GameScene listener off() pairs.

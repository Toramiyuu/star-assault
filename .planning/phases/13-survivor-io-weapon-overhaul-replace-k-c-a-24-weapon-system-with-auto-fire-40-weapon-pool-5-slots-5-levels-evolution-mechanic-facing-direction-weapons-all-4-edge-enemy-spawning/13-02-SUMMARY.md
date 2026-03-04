---
phase: 13-survivor-io-weapon-overhaul
plan: 02
subsystem: ui
tags: [upgrades, weapons, survivor-io, evolution, slot-cap]

# Dependency graph
requires:
  - phase: 13-01
    provides: WEAPON_CONFIGS registry with 40 weapons and evolutionPassive fields

provides:
  - upgrades.js with 40 W-series weapon entries (maxLevel:5, 5 levels each)
  - upgrades.js with 6 support passive entries PS01-PS06 (maxLevel:3)
  - UpgradeManager.weaponSlots Map (max 5 unique weapons)
  - UpgradeManager.passiveSlots Map (max 6 unique support passives)
  - UpgradeManager.checkEvolution(weaponId) — L5 + passive = evolve
  - UpgradeManager._showEvolutionBanner(name) — gold text, 2s fade

affects:
  - 13-03 (StarterSelectScene draws from new UPGRADES W-series pool)
  - 13-04 through 13-07 (weapon implementations read weaponSlots)
  - UpgradeCardUI (renders from UPGRADES — new stat/level shape)
  - GameScene (getLoadout, ownedUpgrades, resetUpgrades)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "weaponSlots/passiveSlots Maps replace K/C/A triple-slot system"
    - "drawCards() slot cap: type='weapon' checks weaponSlots.size>=5; type='passive' checks passiveSlots.size>=6"
    - "applyUpgrade routes by upgrade.type: 'weapon' -> addWeapon(); 'passive' -> _applySupportPassive()"
    - "checkEvolution reads WEAPON_CONFIGS[id].evolutionPassive — null means deferred"
    - "killSlots/controlSlots/assistSlots kept as stub Maps for backward-compat with external .set()/.delete() call sites"

key-files:
  created: []
  modified:
    - src/config/upgrades.js
    - src/systems/UpgradeManager.js

key-decisions:
  - "upgrades.js: 40 W-series weapon entries (common/rare/epic) + 6 PS-series passives, no K/C/A entries"
  - "UpgradeManager: weaponSlots cap 5, passiveSlots cap 6, slot cap only blocks NEW entries (owned===0)"
  - "killSlots/controlSlots/assistSlots retained as empty stub Maps — GameScene.js and SandboxScene.js directly call .set()/.delete() on them; stub prevents crashes without breaking Phase 13 slot logic"
  - "PS01-PS06 support passives use cumulative remove-then-apply pattern on level-up (same as legacy stat cards)"
  - "getLoadout() returns both new { weapons, passives } format and legacy { kill, control, assist } stubs for PauseMenu backward compat"
  - "arsenal cosmic upgrade updated to activate all WEAPON_CONFIGS keys instead of old B/P/R weapon IDs"

patterns-established:
  - "Weapon type routing in applyUpgrade: check upgrade.type === 'weapon' before checking upgrade.category"
  - "Evolution check triggered from both weapon upgrade path (checkEvolution) and passive upgrade path (_checkEvolutionForPassive)"

requirements-completed:
  - WEAPON-OVERHAUL-01
  - WEAPON-OVERHAUL-03

# Metrics
duration: 9min
completed: 2026-03-04
---

# Phase 13 Plan 02: Upgrade Config + UpgradeManager Rewrite Summary

**upgrades.js rewritten with 40 W-series weapons (5 levels, common/rare/epic) + 6 PS-series support passives; UpgradeManager upgraded to weaponSlots/passiveSlots Maps with 5/6-slot caps, evolution hook, and backward-compat stubs**

## Performance

- **Duration:** ~9 min
- **Started:** 2026-03-04T09:29:59Z
- **Completed:** 2026-03-04T09:38:24Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Completely replaced K01-K08, C01-C08, A01-A08 upgrade entries with 40 W-series weapons at 5 levels each
- Added 6 PS-series support passive entries (PS01-PS06, maxLevel:3, matching CONTEXT.md spec exactly)
- UpgradeManager now uses weaponSlots (max 5) + passiveSlots (max 6) instead of the K/C/A triple-slot system
- Added checkEvolution() and _showEvolutionBanner() for the L5 + support passive evolution mechanic
- Build passes clean (78 modules, no errors)

## Task Commits

Each task was committed atomically:

1. **Task 1: Rewrite upgrades.js** - `974c765` (feat)
2. **Task 2: Rewrite UpgradeManager.js** - `e659560` (feat)

**Plan metadata:** `[docs commit hash]` (docs: complete plan)

## Files Created/Modified
- `src/config/upgrades.js` - 40 weapon entries (W01-W40, maxLevel:5) + 6 passive entries (PS01-PS06, maxLevel:3); removed all K/C/A entries; RARITY_COLORS/WEIGHTS retain both old and new rarity key sets
- `src/systems/UpgradeManager.js` - weaponSlots/passiveSlots Maps; slot cap filter in drawCards(); applyUpgrade routes by type; checkEvolution() + _showEvolutionBanner(); PS01-PS06 apply/remove helpers; legacy stub Maps preserved

## Decisions Made
- **killSlots/controlSlots/assistSlots stubs:** GameScene.js (line 103, 555, 563, 630) and SandboxScene.js (lines 208-410) directly call `.set()/.delete()` on these Maps. Per STATE.md Phase 13 decision: kept as empty stub Maps to prevent crashes. The authoritative slot-cap logic now uses only `weaponSlots`/`passiveSlots`.
- **RARITY_COLORS dual keys:** Both `GREY/GREEN/BLUE` (legacy) and `common/rare/epic` (Phase 13) keys added to avoid breaking UpgradeCardUI which reads rarity colors by the card's rarity string.
- **arsenal cosmic upgrade:** Updated from hardcoded old B/P/R IDs to iterate `Object.keys(WEAPON_CONFIGS)` so all 40 weapons are activated.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- upgrades.js ready for StarterSelectScene (13-03) to draw from W01-W40 pool
- UpgradeManager slot system ready for Plans 13-04 through 13-07 (weapon implementations)
- Evolution mechanic wired but weapon `onEvolution()` implementations deferred to individual weapon plans
- No blockers

---
*Phase: 13-survivor-io-weapon-overhaul*
*Completed: 2026-03-04*

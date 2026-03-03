---
phase: 11-weapon-redesign
plan: 01
subsystem: ui
tags: [upgrades, weapons, roguelite, slot-system, phaser3]

# Dependency graph
requires:
  - phase: 09-area-defense
    provides: PassiveCCManager slot-cap pattern used as reference model
  - phase: 07-wave-pacing-scoring-rebalance
    provides: UPGRADES array structure, UpgradeManager applyUpgrade() routing conventions
provides:
  - "K01-K08 Kill weapon card definitions in upgrades.js with category:'kill'"
  - "C01-C08 Control weapon card definitions in upgrades.js with category:'control'"
  - "A01-A08 Assist weapon card stubs in upgrades.js with category:'assist'"
  - "killSlots/controlSlots/assistSlots Maps in UpgradeManager with 3-unique-type cap"
  - "drawCards() slot-cap filter: 4th unique type excluded when category is full"
  - "applyUpgrade() routing: kill/control/assist weapon cards tracked in category Maps"
  - "getLoadout() API returning {kill, control, assist} arrays for HUD/pause display"
affects:
  - 11-weapon-redesign plans 02-05 (weapon behavior wiring)
  - UpgradeCardUI (category badge display)
  - HUD/pause screen (loadout display)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "3-category slot-cap pattern: killSlots/controlSlots/assistSlots Maps each capped at 3 unique entries"
    - "Category routing in applyUpgrade(): check upgrade.category before routing to slot tracking"
    - "Slot filter in drawCards(): exclude new weapons when category is full; leveling existing always allowed"
    - "Stub method pattern: _applyKillWeapon/_applyControlWeapon/_applyAssistWeapon return immediately, wired in later plans"

key-files:
  created: []
  modified:
    - src/config/upgrades.js
    - src/systems/UpgradeManager.js

key-decisions:
  - "Kill category: 8 weapons (K01-K08), rarity:'rare', weight:4 — draw weight calibrated for 1-2 Kill draws per run"
  - "Control category: 8 weapons (C01-C08), rarity:'uncommon', weight:6 — slightly more common than Kill to encourage combo building"
  - "Assist weapon stubs (A01-A08): rarity:'rare', weight:3 — rarest of weapon draws, encourages deliberate selection"
  - "Slot cap filter in drawCards() only blocks NEW weapons (owned===0); leveling up existing weapons always allowed regardless of slot count"
  - "Assist passive stat caps (G01-G06, Gn01-Gn08) are NOT slot-capped — only A01-A08 assist weapons are capped"
  - "Old weapon IDs B01/B02/B03/B04/B07/P01/P02/P03/P08/R01/R02/R04 fully removed — galactic arsenal cosmic references these but will be updated when weapons are wired"
  - "All passive stat cards retain existing behavior; category:'assist' added purely as metadata, routing unchanged"

patterns-established:
  - "Category guard pattern: if (upgrade.category === 'kill') route to killSlots; preserves existing passive stat routing unchanged"
  - "Slot-cap exclusion: alreadyOwned === 0 && this.killSlots.size >= 3 — new weapon blocked; alreadyOwned > 0 always passes"

requirements-completed: [WEAPON-01, UPGR-01]

# Metrics
duration: 7min
completed: 2026-03-03
---

# Phase 11 Plan 01: Weapon Redesign Data Layer Summary

**8 Kill + 8 Control + 8 Assist weapon card stubs with 3-unique-slot-cap tracking in UpgradeManager; all old weapon IDs removed**

## Performance

- **Duration:** 7 min
- **Started:** 2026-03-03T08:55:11Z
- **Completed:** 2026-03-03T09:02:11Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Rewrote upgrades.js with 24 new weapon card definitions (K01-K08 Kill, C01-C08 Control, A01-A08 Assist) using behavior-evolving level descriptions from CONTEXT.md
- Removed 12 old weapon card IDs (B01/B02/B03/B04/B07/P01/P02/P03/P08/R01/R02/R04) — zero retained
- Added killSlots/controlSlots/assistSlots Maps to UpgradeManager with 3-unique-type slot cap enforced in drawCards()
- Added applyUpgrade() routing: Kill/Control/Assist weapon cards tracked in category Maps with stub methods
- Added getLoadout() API returning structured {kill, control, assist} object for future HUD/pause display

## Task Commits

Each task was committed atomically:

1. **Task 1: Rewrite upgrades.js — Kill and Control card definitions (K01-K08, C01-C08)** - `bf3489d` (feat)
2. **Task 2: UpgradeManager — slot tracking, drawCards filter, applyUpgrade routing, getLoadout()** - `52dfae8` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified
- `src/config/upgrades.js` - Rewritten with 8 Kill + 8 Control + 8 Assist weapon stubs + all passive stat cards retained with category:'assist'
- `src/systems/UpgradeManager.js` - Added killSlots/controlSlots/assistSlots Maps, drawCards slot filter, applyUpgrade category routing, getLoadout(), _nameFor(), 3 stub methods

## Decisions Made
- Kill category weight=4 (rare), Control weight=6 (uncommon), Assist weapon weight=3 — ensures Kill and Control draw balance
- Slot cap filter only blocks zero-owned weapons; leveling up is always available regardless of slot count
- A01-A08 assist weapons are slot-capped (max 3 unique); passive stat cards (G/Gn series) are not slot-capped
- Galactic Arsenal cosmic (Au04) references old weapon IDs — will need update when Plans 02-05 wire behaviors

## Deviations from Plan

None — plan executed exactly as written. All 8 Kill cards, 8 Control cards, and 8 Assist weapon stubs created. All old weapon IDs removed. UpgradeManager slot tracking complete.

## Issues Encountered
- None

## User Setup Required
None — no external service configuration required.

## Next Phase Readiness
- Data layer and slot tracking complete — Plans 02-05 can wire Kill and Control weapon behaviors into the stub methods
- getLoadout() API ready for HUD/pause display implementation
- drawCards() slot cap correctly prevents 4th-unique-type overflow
- One concern: Galactic Arsenal (Au04) in _applyCosmicUpgrade() references old weapon IDs ['B01','B02',...] — update needed when Plans 02-05 establish new weapon IDs

## Self-Check

**Files exist:**
- `src/config/upgrades.js` — FOUND
- `src/systems/UpgradeManager.js` — FOUND

**Commits exist:**
- `bf3489d` — Task 1 (upgrades.js rewrite)
- `52dfae8` — Task 2 (UpgradeManager slot tracking)

## Self-Check: PASSED

---
*Phase: 11-weapon-redesign*
*Completed: 2026-03-03*

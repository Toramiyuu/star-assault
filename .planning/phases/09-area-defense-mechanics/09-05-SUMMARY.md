---
plan: 09-05
phase: 09-area-defense-mechanics
status: complete
completed: "2026-03-02"
---

# Plan 09-05: Integration — All 9 Passives in Draw Pool, Cap Enforcement, Teal A Badge

## What Was Built

Full passive CC system end-to-end integration:
- `src/systems/PassiveCCManager.js` — all 9 passive classes registered in PASSIVE_CC_CLASSES map (PA01-PA09)
- `src/config/upgrades.js` — import + spread PASSIVE_CC_ABILITIES into UPGRADES array at end of file
- `src/scenes/GameScene.js` — pre-own PA01 at level 1 in ownedUpgrades so card draws offer L2/L3
- `src/systems/UpgradeManager.js` — drawCards() cap filter (new passiveCC cards excluded when 3 active); applyUpgrade() passiveCC branch routes to passiveCCManager.addPassive(), returns early
- `src/ui/UpgradeCardUI.js` — TYPE_COLORS passiveCC=0x00ffaa (teal), TYPE_LETTERS passiveCC='A'

## Key Decisions

- Cap filter: new passive CC cards excluded when cap is full; L2/L3 upgrades to existing passives still shown (alreadyOwned > 0 check)
- applyUpgrade() passiveCC branch placed BEFORE `_removeUpgradeValues` call — passiveCC cards have no levels[n].values, so calling remove-old would throw or no-op
- Teal (0x00ffaa) with 'A' badge — distinct from blue (0x4488ff) 'P' passive stat cards; existing rendering code picks color/letter automatically by type
- PA01 pre-owned at level 1 via ownedUpgrades.set — card draw filter sees owned=1, maxLevel=3; both L2 and L3 can still appear naturally

## Self-Check: PASSED

- [x] PassiveCCManager.js: 9 passive classes imported and mapped (PA01-PA09)
- [x] upgrades.js: PASSIVE_CC_ABILITIES spread at bottom; node import test shows 9 passiveCC cards
- [x] UpgradeManager.drawCards(): passiveCC cap filter added before `return true`
- [x] UpgradeManager.applyUpgrade(): passiveCC handler before _removeUpgradeValues, returns early
- [x] UpgradeCardUI: teal + 'A' in TYPE_COLORS and TYPE_LETTERS
- [x] Build: `npx vite build` succeeds, 0 errors, 1445kb bundle

## key-files

### modified
- src/systems/PassiveCCManager.js
- src/config/upgrades.js
- src/scenes/GameScene.js
- src/systems/UpgradeManager.js
- src/ui/UpgradeCardUI.js

## Commits

- `feat(09-05): register all 9 passives in PassiveCCManager; merge into UPGRADES array` (6245f64)
- `feat(09-05): passiveCC cap filter, applyUpgrade handler, teal A badge in card UI` (5efd874)

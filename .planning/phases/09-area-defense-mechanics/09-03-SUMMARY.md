---
plan: 09-03
phase: 09-area-defense-mechanics
status: complete
completed: "2026-03-02"
---

# Plan 09-03: CrystalOrbiters, SlowField, RepelBurst, ShockRing + Boss slowFactor

## What Was Built

4 passive CC class files implementing orbiting, slowing, pushing, and pulsing archetypes:
- `src/passives/CrystalOrbiters.js` (PA02) — orbiting crystal bodies, 400ms hit cooldown per orbiter, single-pass collision
- `src/passives/SlowField.js` (PA03) — slowFactor data key on regular enemies AND boss sprites; resets on destroy
- `src/passives/RepelBurst.js` (PA04) — periodic outward position-offset push, orange expanding ring visual
- `src/passives/ShockRing.js` (PA05) — periodic expanding damage ring, damage at 80% expansion

WaveManager and boss movement hooks:
- `src/systems/WaveManager.js` — reads `slowFactor` before ALL setVelocity calls in updateEnemy()
- `src/entities/Boss.js` — _updateSweep() multiplies speed by slowFactor
- `src/entities/AAXBoss.js` — _updateMovement() divides oscillation period by slowFactor (extends period = slower)

## Key Decisions

- CrystalOrbiters uses single-pass collision (not damageEnemiesInRadius) — avoids duplicate work at 30-enemy density
- SlowField sets slowFactor on boss sprites (areaBoss.sprite, aaxBoss.sprite) in addition to regular enemies — no boss immunity per locked user decision
- AAXBoss slow: period extended (not amplitude reduced) — preserves feel, just slows sweep rate
- Dive states excluded from slowFactor — only patrol movement is affected (dives are attack patterns)
- All enemies default to slowFactor=1.0 when no SlowField active — no movement regression

## Self-Check: PASSED

- [x] CrystalOrbiters.js: 110 lines, orbCount 2/3, single-pass collision, hit cooldown
- [x] SlowField.js: 85 lines, boss sprite slowFactor set, onDestroy() reset
- [x] RepelBurst.js: 75 lines, position-offset push, orange ring visual
- [x] ShockRing.js: 75 lines, 80% expansion damage, cyan-white ring visual
- [x] WaveManager.updateEnemy(): slowFactor read at top of switch, applied to all setVelocity calls
- [x] Boss.js _updateSweep(): slowFactor applied to sweep speed
- [x] AAXBoss.js _updateMovement(): slowFactor divides period
- [x] Build: `npx vite build` succeeds, 0 errors

## key-files

### created
- src/passives/CrystalOrbiters.js
- src/passives/SlowField.js
- src/passives/RepelBurst.js
- src/passives/ShockRing.js

### modified
- src/systems/WaveManager.js
- src/entities/Boss.js
- src/entities/AAXBoss.js

## Commits

- `feat(09-03): add CrystalOrbiters (PA02), SlowField (PA03) + WaveManager slowFactor hook` (a729e72)
- `feat(09-03): add RepelBurst (PA04) and ShockRing (PA05)` (23686a3)
- `feat(09-03): add slowFactor hooks to AreaBoss._updateSweep() and AAXBoss._updateMovement()` (1975637)

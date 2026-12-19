# Stage 3 Combat Contract

`CombatResolver.resolvePlayerDamage` is the only production owner of player,
weapon, passive, companion and allied damage to regular enemy HP and boss HP.

## Active source inventory

- Player projectiles: exported base fan gun, missile power-up, MAIN, B01, all ten W-series projectile factories.
- Direct/continuous weapons: P01 Twin Laser, R02 Photon Devastator, W14, W20, W23, W28, W32 and W34.
- Legacy radius/zone weapons: B03 Plasma Burst, B07 Nebula Rounds, P03 Black Hole, P08 Warp Strike and R01 Event Horizon.
- Retired passive factories still reachable through compatibility APIs: PA01 Proximity Aura, PA02 Crystal Orbiters, PA05 Shock Ring, PA06 Gravity Well, PA08 Arc Sentinels and PA09 Void Shroud. PA03/PA04/PA07 are control-only.
- Allied/player systems: Beacon turrets, recruited companions, debris drones, Shield Surf ram/contact/shockwave, boost plasma wake, ordinary player contact, Pulsar Shield burst, Blackbox nuke, Death Nova and the rift mini-boss projectile path.
- Bosses: AAX, FiGGY-Kun, generic AreaBoss, Void Walker and legacy BossManager all use the same resolver for incoming damage and `awardBossKill` for scoring.

## Semantics

- Every cast, projectile or tick receives one registered `attackId` and canonical `weaponId` before damage resolves.
- Accuracy counts one successful target interaction per attack ID. `totalHitEvents` separately counts every resolved target interaction, including pierce, chain and AOE targets.
- Default hit identity is `attackId + WeakMap target identity`; target movement cannot bypass deduplication.
- The actual projectile callback uses that identity before advancing pierce, so a duplicate moving-target overlap cannot deal damage or consume another pierce.
- Null, undefined, inactive and already-dead targets return before attack registration or resolver cache access; invalid callbacks cannot create attempts, hits or combat events.
- Projectile crit is finalized at spawn. Direct/AOE crit is cached once per attack and target. Legacy/allied/contact sources that never crit explicitly disable crit.
- Lifesteal uses non-overkill health damage only. Shield damage, allied/contact damage, dead/inactive/game-over players and invulnerable players do not heal.
- Shield resolution reports requested/applied shield damage and attribution. W14 retains shield-break spill into its health hit; W23/W32 shield contacts stop at the shield.
- Radius calls require an explicit source/weapon. Splash reuses its parent attack ID; context-free `aoe` telemetry is rejected.
- Recent telemetry IDs use insertion-ordered Map eviction and are FIFO-bounded (4096); per-target resolved-hit and crit caches are weak and bounded (256/64).
- Boss score is base × permanent × temporary × streak exactly once, with one normalized `scoreAwarded` event and boss stat record.

- Power-up collection score is owned by `ScoreManager.addPowerup`: permanent multiplier applies once, `scene.score` is synchronized, collection count is retained in the results breakdown, and one normalized score event is emitted.

## Intentional exclusions

The following mutate enemy/boss HP but are environmental world hazards, not
player/allied attacks, and therefore do not affect player accuracy, lifesteal or
weapon attribution: `AsteroidStorm`, hazard `BlackHole`, and `SolarFlare`.
Boss-owned drone/orb/satellite HP and beacon/companion/turret structure HP are
also independent target lifecycles rather than regular-enemy combat damage.

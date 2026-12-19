# Run Flow Audit

Generated: 2026-04-02T09:20:06.481Z

## Spine

- Waves: 12
- Boss waves: 4, 8, 12
- Nanobot evolution triggers: wave 2 -> ship level 2; wave 5 -> ship level 3; wave 7 -> ship level 4; wave 9 -> ship level 5; wave 11 -> ship level 6
- Ability unlocks: wave 4 -> boost, wave 8 -> drift, wave 10 -> blink
- Arden/shop cadence: guaranteed on boss ability beats (4, 8, 10); otherwise only on evolution waves if credits >= 20

## Enemy Introductions

- grunt: intro wave 1, HP 15, speed 130, XP 2, credits 10
- zigzagger: intro wave 2, HP 25, speed 160, XP 4, credits 20
- diver: intro wave 3, HP 22, speed 210, XP 6, credits 25
- formation_leader: intro wave 5, HP 35, speed 100, XP 12, credits 40
- bomber: intro wave 7, HP 45, speed 90, XP 10, credits 80
- crimson: intro wave 6, HP 25, speed 150, XP 8, credits 15
- sentinel: intro wave 9, HP 15, speed 220, XP 5, credits 12

## XP Curve

- Threshold formula: 40 + level * 35
- First thresholds: L0->1=40, L1->2=75, L2->3=110, L3->4=145, L4->5=180, L5->6=215, L6->7=250, L7->8=285

## Side Systems

- Distress: first at 1.5m, then every 3m-4m, max 6, protection surge 3x
- Blackbox: 10% elite drop chance, guaranteed on boss kills, carry max 3, decode 3s
- Ground drops start with heart/shield; unlocks sold by Arden: bomb, magnet, boost, elite_shard

## Waves

### Wave 1

- Type: normal
- Total enemies: 40
- Spawn interval: 800 ms
- Spawn duration floor: 32s
- HP multiplier: 1 | contact rushers: 0
- Base HP pool: 600 | scaled HP pool: 600
- Base kill XP: 80 | base kill credits: 400
- Enemies: grunt x40

### Wave 2

- Type: normal
- Total enemies: 45
- Spawn interval: 650 ms
- Spawn duration floor: 29.3s
- HP multiplier: 1.1 | contact rushers: 0
- Base HP pool: 825 | scaled HP pool: 908
- Base kill XP: 120 | base kill credits: 600
- Enemies: grunt x30, zigzagger x15
- Events: Arden available (evolution wave) | nanobot evolution -> ship level 2 (MK-II Striker), slots 2, weapon max 2

### Wave 3

- Type: normal
- Total enemies: 52
- Spawn interval: 600 ms
- Spawn duration floor: 31.2s
- HP multiplier: 1.3 | contact rushers: 0.05
- Base HP pool: 964 | scaled HP pool: 1253
- Base kill XP: 172 | base kill credits: 800
- Enemies: grunt x30, zigzagger x10, diver x12

### Wave 4

- Type: boss
- Boss: boss_01 (800 HP)
- Boss reward: 200 credits, 200 XP
- Events: ability unlock: boost | Arden available (boss ability unlock wave)

### Wave 5

- Type: normal
- Total enemies: 51
- Spawn interval: 550 ms
- Spawn duration floor: 28.1s
- HP multiplier: 1.3 | contact rushers: 0.05
- Base HP pool: 1105 | scaled HP pool: 1437
- Base kill XP: 232 | base kill credits: 990
- Enemies: grunt x20, zigzagger x15, diver x10, formation_leader x6
- Events: Arden available (evolution wave) | nanobot evolution -> ship level 3 (MK-III Vanguard), slots 2, weapon max 3

### Wave 6

- Type: normal
- Total enemies: 53
- Spawn interval: 500 ms
- Spawn duration floor: 26.5s
- HP multiplier: 1.6 | contact rushers: 0.1
- Base HP pool: 1151 | scaled HP pool: 1842
- Base kill XP: 268 | base kill credits: 950
- Enemies: grunt x20, zigzagger x10, diver x8, formation_leader x5, crimson x10

### Wave 7

- Type: normal
- Total enemies: 62
- Spawn interval: 400 ms
- Spawn duration floor: 24.8s
- HP multiplier: 2.2 | contact rushers: 0.2
- Base HP pool: 1430 | scaled HP pool: 3146
- Base kill XP: 326 | base kill credits: 1320
- Enemies: grunt x20, zigzagger x14, diver x10, formation_leader x5, bomber x3, crimson x10
- Events: Arden available (evolution wave) | nanobot evolution -> ship level 4 (MK-IV Dreadnought), slots 3, weapon max 3

### Wave 8

- Type: boss
- Boss: boss_02 (1500 HP)
- Boss reward: 400 credits, 200 XP
- Events: ability unlock: drift | Arden available (boss ability unlock wave)

### Wave 9

- Type: normal
- Total enemies: 79
- Spawn interval: 300 ms
- Spawn duration floor: 23.7s
- HP multiplier: 2.8 | contact rushers: 0.25
- Base HP pool: 1695 | scaled HP pool: 4746
- Base kill XP: 396 | base kill credits: 1544
- Enemies: grunt x25, zigzagger x15, diver x10, formation_leader x6, bomber x3, crimson x8, sentinel x12
- Events: Arden available (evolution wave) | nanobot evolution -> ship level 5 (MK-V Apex), slots 3, weapon max 4

### Wave 10

- Type: normal
- Total enemies: 85
- Spawn interval: 250 ms
- Spawn duration floor: 21.3s
- HP multiplier: 3.2 | contact rushers: 0.25
- Base HP pool: 1815 | scaled HP pool: 5808
- Base kill XP: 439 | base kill credits: 1620
- Enemies: grunt x25, zigzagger x14, diver x10, formation_leader x6, bomber x3, crimson x12, sentinel x15
- Events: ability unlock: blink | Arden available (boss ability unlock wave)

### Wave 11

- Type: normal
- Total enemies: 103
- Spawn interval: 200 ms
- Spawn duration floor: 20.6s
- HP multiplier: 3.8 | contact rushers: 0.3
- Base HP pool: 2155 | scaled HP pool: 8189
- Base kill XP: 533 | base kill credits: 1896
- Enemies: grunt x30, zigzagger x15, diver x10, formation_leader x8, bomber x3, crimson x14, sentinel x23
- Events: Arden available (evolution wave) | nanobot evolution -> ship level 6 (MK-VI Omega), slots 3, weapon max 4

### Wave 12

- Type: boss
- Boss: void_walker (2200 HP)
- Boss reward: 800 credits, 200 XP

## Upgrade Pool

- Weapon cards: 9
- Passive cards: 6
- Weapon rarities: {"common":["W01","W06","W14","W18","W28"],"rare":["W10","W20"],"epic":["W23","W32"]}
- Passive rarities: {"common":["STAT_HP","STAT_DMG","STAT_SPD"],"rare":["STAT_SHIELD","STAT_CRIT"],"epic":["STAT_LIFESTEAL"]}

## Audit Notes

- Arden/shop access is guaranteed on waves 4, 8, and 10 because those are boss ability unlock beats.
- Arden also appears on evolution waves, but only if the player has at least 20 credits.
- Nanobot evolution triggers after clearing waves 2, 5, 7, 9, and 11.
- WaveManager comments still mention Arden on 2,4,6,8,10, but the actual evolution trigger table is 2,5,7,9,11.
- Live weapon pool in config is 9, even though upgrade comments describe a 10-weapon system.


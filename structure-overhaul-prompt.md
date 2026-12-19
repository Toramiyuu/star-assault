# STAR ASSAULT: Space Structure Megastructure Overhaul

## Context
The current SpaceStructureManager uses procedural canvas textures (Graphics API rectangles). That's placeholder garbage. We're replacing it with proper tileable megastructures built from Ludo-generated sprites, with animated elements, turret gameplay on hostile stations, and proper Light2D integration.

IMPORTANT PERSPECTIVE: These are space stations viewed from DIRECTLY ABOVE from hundreds of meters up. Like satellite imagery. You see the EXTERIOR HULL from above. You do NOT see internal corridors, walkways, rooms, or floor plans. You see: hull plating, solar panel wings, docking bays, antenna arrays, reactor glow vents, engine thrusters, hangar doors, and running lights. Everything is the station's roof/exterior surface as seen from space.

Do not stop between sections. Do not ask questions. Read the full spec, execute everything, verify at the end.

---

## SECTION 1: Generate Tile Assets with Ludo MCP

Generate 6 base tile types at 128x128 using Ludo's generateWithStyle tool. Every prompt must include "top-down satellite view from directly above in space, exterior hull surface, sci-fi, 128x128, dark background, seamless tileable."

### Static Tiles

**Tile 1: Hull Plating**
Ludo prompt: "Top-down satellite view of space station exterior hull plating seen from directly above in space, flat metal panels with visible seam lines between sections, rivets, weathered grey metal, sci-fi, 128x128, dark background, seamless tileable"
Generate 2 variants (clean hull, weathered hull). Save to public/assets/structures/tiles/hull_01.png, hull_02.png

**Tile 2: Solar Panel Array**
Ludo prompt: "Top-down satellite view of space station solar panel wing seen from directly above in space, geometric blue-black photovoltaic grid pattern, metallic frame structure, sci-fi, 128x128, dark background, seamless tileable"
Generate 2 variants. Save to public/assets/structures/tiles/solar_01.png, solar_02.png

**Tile 3: Docking Bay**
Ludo prompt: "Top-down satellite view of space station docking bay seen from directly above in space, rectangular opening in hull with small parked ships visible inside, lit edges with yellow guide lights, sci-fi, 128x128, dark background, seamless tileable"
Generate 2 variants (occupied bay, empty bay). Save to public/assets/structures/tiles/dock_01.png, dock_02.png

**Tile 4: Antenna and Sensor Array**
Ludo prompt: "Top-down satellite view of space station antenna array and radar dishes seen from directly above in space, communication equipment, sensor spires, satellite dishes, sci-fi, 128x128, dark background, seamless tileable"
Generate 2 variants. Save to public/assets/structures/tiles/antenna_01.png, antenna_02.png

**Tile 5: Reactor Core Vent**
Ludo prompt: "Top-down satellite view of space station reactor core vent seen from directly above in space, bright glowing blue-white energy visible through armored vent grating, power core radiation glow, sci-fi, 128x128, dark background, seamless tileable"
Generate 1 variant. Save to public/assets/structures/tiles/reactor_01.png

**Tile 6: Damaged Hull**
Ludo prompt: "Top-down satellite view of destroyed space station hull seen from directly above in space, torn metal, exposed structure, scorch marks, floating debris, battle damage, sci-fi, 128x128, dark background, seamless tileable"
Generate 2 variants. Save to public/assets/structures/tiles/damaged_01.png, damaged_02.png

### Animated Tiles (generate first frame, then use animateSprite)

**Tile 7: Reactor Core (animated) — 4 frames**
First frame Ludo prompt: "Top-down satellite view of space station reactor core glowing blue-white through armored vents, energy pulsing, seen from directly above in space, sci-fi, 128x128, dark background"
Then animateSprite to create 4-frame pulse cycle (glow brightens and dims).
Save to public/assets/structures/animated/reactor_anim.png
Animation frame rate: 4fps

**Tile 8: Engine Thruster (animated) — 4 frames**
First frame Ludo prompt: "Top-down satellite view of space station engine thruster nozzle glowing orange-blue, exhaust flame visible from above, sci-fi, 128x128, dark background"
Then animateSprite for 4-frame flicker cycle.
Save to public/assets/structures/animated/engine_anim.png
Animation frame rate: 6fps

**Tile 9: Docking Bay Lights (animated) — 4 frames**
First frame Ludo prompt: "Top-down satellite view of space station docking bay with yellow guide lights along edges, landing pad lights, seen from above in space, sci-fi, 128x128, dark background"
Then animateSprite for 4-frame cycling light sequence.
Save to public/assets/structures/animated/dock_lights_anim.png
Animation frame rate: 8fps

**Tile 10: Antenna Dish Rotating (animated) — 6 frames**
First frame Ludo prompt: "Top-down satellite view of space station radar dish antenna seen from directly above, circular dish, sci-fi communication equipment, 128x128, dark background"
Then animateSprite for 6-frame slow rotation.
Save to public/assets/structures/animated/antenna_rotate_anim.png
Animation frame rate: 3fps

**Tile 11: Damaged Sparking (animated) — 4 frames**
First frame Ludo prompt: "Top-down satellite view of damaged space station hull with electrical sparks and small fires, battle damage seen from above in space, sci-fi, 128x128, dark background"
Then animateSprite for 4-frame spark/flicker cycle.
Save to public/assets/structures/animated/damaged_spark_anim.png
Animation frame rate: 3fps

### Turret Assets

**Turret Idle (animated) — 8 frames**
Ludo prompt: "Top-down view of space station mounted defense turret gun, rotating barrel scanning, military sci-fi, small 64x64, dark background"
Then animateSprite for 8-frame slow rotation scan.
Save to public/assets/structures/turrets/turret_idle.png
Animation frame rate: 4fps

**Turret Firing (animated) — 4 frames**
Ludo prompt: "Top-down view of space station turret firing, muzzle flash, barrel recoil, energy blast, military sci-fi, 64x64, dark background"
Then animateSprite for 4-frame fire sequence.
Save to public/assets/structures/turrets/turret_fire.png
Animation frame rate: 12fps

**Turret Destroyed (animated) — 6 frames**
Ludo prompt: "Top-down view of destroyed space station turret, explosion, smoking wreckage, broken barrel, sci-fi, 64x64, dark background"
Then animateSprite for 6-frame destruction sequence.
Save to public/assets/structures/turrets/turret_destroyed.png
Play once, stay on final frame.

**Turret Projectile**
Ludo prompt: "Top-down view of orange-red energy projectile bullet, glowing, sci-fi weapon fire, small 16x16, dark background"
Save to public/assets/structures/turrets/turret_bullet.png

### Station Overlay Assets

**Hostile Warning Beacon (animated) — 4 frames**
Ludo prompt: "Top-down view of red rotating warning beacon light, emergency signal, seen from above in space, sci-fi, 32x32, dark background"
Then animateSprite for 4-frame rotation.
Save to public/assets/structures/hostile_beacon.png
Animation frame rate: 4fps

**Friendly Shield Dome (animated) — 6 frames**
Ludo prompt: "Top-down view of translucent blue energy shield dome over space station, shimmering protective barrier, seen from above in space, sci-fi, 256x256, dark background"
Then animateSprite for 6-frame shimmer.
Save to public/assets/structures/friendly_shield.png
Animation frame rate: 3fps

If ANY Ludo call fails, create a detailed procedural placeholder using Phaser Graphics API (not a plain rectangle — draw panel lines, glow circles, detail patterns) and log a TODO with the exact Ludo prompt that failed so we can retry later.

---

## SECTION 2: Station Template System

Create a StructureGenerator class that assembles stations from the tiles above.

### Template Format
Define stations as 2D arrays where each number maps to a tile type:
```
0 = empty (space, no tile)
1 = hull plating
2 = solar panel
3 = docking bay
4 = antenna/sensor array
5 = reactor core vent
6 = damaged hull
7 = reactor animated
8 = engine thruster animated
9 = docking lights animated
10 = antenna rotating animated
11 = damaged sparking animated
```

### Station Templates

**Large Military Station (hostile) — 15x10 tiles = 1920x1280**
```
[0,0,1,1,4,4,1,1,0,0,0,0,1,1,0],
[0,1,1,3,1,1,1,3,1,0,0,1,1,1,0],
[1,1,7,1,1,5,1,1,7,1,1,1,1,1,1],
[2,1,1,1,1,1,1,1,1,1,1,1,1,1,2],
[2,2,1,1,7,1,7,1,1,1,1,7,1,2,2],
[2,2,1,1,7,1,7,1,1,1,1,7,1,2,2],
[2,1,1,1,1,1,1,1,1,1,1,1,1,1,2],
[1,1,7,1,1,5,1,1,7,1,1,1,1,1,1],
[0,1,1,3,1,1,1,3,1,0,0,1,1,1,0],
[0,0,1,1,8,8,1,1,0,0,0,0,8,8,0],
```

**Research Station (friendly) — 12x8 tiles = 1536x1024**
```
[0,0,1,1,10,10,1,1,0,0,0,0],
[0,1,1,1,1,1,1,1,1,0,0,0],
[1,1,9,1,7,7,1,9,1,1,0,0],
[2,1,1,1,1,1,1,1,1,2,2,0],
[2,1,1,1,1,1,1,1,1,2,2,0],
[1,1,9,1,5,5,1,9,1,1,0,0],
[0,1,1,1,1,1,1,1,1,0,0,0],
[0,0,1,1,8,8,1,1,0,0,0,0],
```

**Derelict Wreck (derelict) — 10x6 tiles = 1280x768**
```
[0,0,6,11,6,1,0,0,0,0],
[0,6,11,6,1,6,11,0,0,0],
[6,6,1,6,11,6,6,6,0,0],
[6,1,6,11,6,1,6,6,0,0],
[0,6,11,6,6,6,6,0,0,0],
[0,0,6,6,11,6,0,0,0,0],
```

**Small Outpost (friendly) — 6x6 tiles = 768x768**
```
[0,4,1,1,4,0],
[1,1,9,9,1,1],
[1,9,7,7,9,1],
[1,9,7,7,9,1],
[1,1,9,9,1,1],
[0,2,1,1,2,0],
```

**Fuel Depot (can be hostile or friendly) — 8x5 tiles = 1024x640**
```
[0,1,1,5,5,1,1,0],
[1,1,7,7,7,7,1,1],
[1,3,1,1,1,1,3,1],
[1,1,7,7,7,7,1,1],
[0,1,1,8,8,1,1,0],
```

Create at least 5 templates. Randomise which template is used at each placement point. Add 10-20% random tile replacement (swap some hull tiles for damaged tiles on derelict stations, swap some hull for reactor on military stations) to make each instance feel unique.

### Assembly Process
1. For each station placement, pick a template
2. Iterate through the 2D array
3. For static tiles (types 1-6): render to a RenderTexture (single cached sprite for the base)
4. For animated tiles (types 7-11): place AnimatedSprite on top of the cached base at the correct grid position. Stagger animation start frames randomly so they don't all pulse in sync.
5. Group the RenderTexture base + animated sprites + turrets into a Container per station
6. Place the container in world space at the designated position

---

## SECTION 3: Station Types with Gameplay

### Friendly Stations (3-4 on map)
- Built from research station or small outpost templates
- Scan stations and some totems located ON these structures
- Friendly shield dome sprite overlaid (animated shimmer)
- PointLight: warm white/yellow, radius 400, intensity 0.5
- Flying over a friendly station slowly regens 1HP per second
- Safe feeling: enemies avoid friendly stations (reduce spawn near them)

### Derelict Stations (4-5 on map)
- Built from derelict wreck template
- Heavy use of damaged and sparking animated tiles
- Debris particles floating around the perimeter (tie into debris crafting system)
- PointLight: dim red, flickering (tween intensity 0.1-0.3), eerie
- Hidden loot cache at center: fly to center tile, 3-second pickup timer, random rare reward (one-time per derelict per run)
- Some derelicts are near map edges (exploration reward for flying out there)

### Hostile Stations (3-4 on map)
- Built from large military station or fuel depot templates
- Hostile warning beacons at corners (animated red rotating lights)
- Turret placements at specific tile positions (antenna and reactor tiles serve as turret mounts)

**Turret System:**
- Each hostile station has 4-8 turrets placed at predefined grid positions within the template
- Create a StationTurret class:
  - Detection range: 800px from turret position
  - Fire rate: 1 shot per 2 seconds
  - Turret projectile: orange-red, moderate damage (15-20% of player max HP), travels at 300px/sec
  - Turret projectile pooled (max 30 active across all stations)
  - Turret health: 200HP
  - Turret can be damaged by player weapons (normal weapon damage applies)
- Turret behaviour states:
  - IDLE: plays idle rotation animation (scanning), no target
  - ACQUIRING: player enters detection range, turret snaps to aim at player, plays acquiring animation, 0.5 second delay before first shot (gives player warning)
  - FIRING: plays fire animation on each shot, tracks player position, fires projectile toward player's current position (not predictive, so player can dodge)
  - DESTROYED: plays destruction animation once, stays on final wreckage frame, stops firing permanently, emits smoke particles
- Turret laser sight: when ACQUIRING or FIRING, draw a thin red line (alpha 0.3) from turret to player showing aim direction. This is the visual warning that you're being targeted.
- Turrets only fire at the PLAYER, not at enemies or companions
- Turrets only active when within camera viewport + 500px (performance)

**Station Capture Mechanic:**
- Track destroyed turret count per hostile station
- When ALL turrets on a station are destroyed:
  - "STATION CAPTURED!" text popup with camera flash
  - Station type changes from hostile to friendly
  - Warning beacons stop, shield dome appears
  - One-time reward: choice of weapon upgrade, massive XP dump (equivalent to 2 level-ups), or unique ability unlock
  - Captured station now provides the HP regen benefit of friendly stations
  - Radar icon changes from red outline to green outline
- Late game (after minute 12): enemy "reinforcement" waves can target captured stations. If enemies reach a captured station and stay near it for 10 seconds unchallenged, turrets reactivate (respawn at 50% health) and station reverts to hostile. Player must defend or recapture.

---

## SECTION 4: Shadow Casting on Structures

Keep the existing shadow system but update for the new larger structures:
- Player shadow: dark ellipse, offset x+15 y+20, alpha 0.35, scale 1.2x
- Enemy shadows: alpha 0.25, only render for enemies within camera viewport that are over a structure
- Boss shadow: scale 1.5x, alpha 0.4
- Shadow only renders when entity AABB overlaps a structure's AABB
- With stations being 1920x1280 or larger, shadows will be visible for extended flight-overs, creating sustained visual depth
- Max 50 shadow sprites in pool (unchanged)

---

## SECTION 5: Light2D on Structures

Apply Light2D pipeline to the structure RenderTexture base sprites ONLY:
```
stationBase.setPipeline('Light2D');
```

Do NOT apply Light2D to animated tile sprites on top (they keep preFX for glow effects).

The existing PointLight system now naturally illuminates structures:
- Player's cyan PointLight lights up the station hull as you fly over
- Explosion PointLights briefly illuminate nearby structures
- Turret muzzle flash creates a brief PointLight (orange, radius 100, 150ms)
- Reactor animated tiles should have their own small PointLight (blue, radius 80, pulsing with the animation)

This means flying over a dark derelict station with only your ship's light illuminating the hull looks atmospheric and eerie. Flying over a hostile station lit by red warning beacons and turret fire looks dangerous.

---

## SECTION 6: Radar Integration

Update the RadarManager for the new structure system:
- Friendly stations: green outline shape on radar (simplified rectangle matching station proportions)
- Derelict stations: grey outline shape on radar
- Hostile stations: red outline shape on radar
- Active turrets on hostile stations: small red dots at turret positions within the station outline
- Captured stations: transition from red to green outline
- Station under attack (reinforcement wave): flashing red-green outline

Structure outlines on radar should be proportional to actual station size. A large military station should look noticeably bigger on radar than a small outpost.

---

## SECTION 7: Minimap Geography Update

With 10-12 large structures placed strategically, the radar should now feel like a real navigational instrument. The player should be able to look at the radar and immediately identify:
- "There's a hostile station to my northeast with active turrets"
- "There's a derelict to my west I haven't explored"
- "The friendly station to my south is under attack"

The directional enemy density glow from the radar spec still applies. Enemy density near hostile stations will naturally be higher (turret fire attracts attention and reinforcements arrive), making those radar sectors glow brighter red.

---

## SECTION 8: Performance

- Static station base: 1 draw call per station via RenderTexture (10-12 total)
- Animated tiles: 3-6 per station, ~50 total AnimatedSprites across all stations
- Turrets: 4-8 per hostile station, ~25 total turret sprites, only active near camera
- Turret projectiles: pooled, max 30 active
- Shadows: pooled, max 50 active
- PointLights on reactors: ~10-15 total, small radius, low cost
- Total new draw call budget: ~100 additional sprites. Acceptable.
- If FPS drops below 50: reduce animated tiles to only render within camera viewport + 300px. Turrets already have this culling.

Log all structure system performance data to the diagnostic logger.

---

## SECTION 9: Verify Everything

1. All Ludo-generated tiles load correctly (or placeholders exist with logged TODOs)
2. Stations assemble correctly from tile templates
3. Animated tiles pulse/rotate/flicker at correct frame rates, staggered start
4. Friendly stations have shield dome, warm lighting, HP regen works
5. Derelict stations have damage tiles, sparks, hidden loot cache works
6. Hostile stations have warning beacons, turrets detect and fire at player
7. Turrets track player, fire projectiles, can be destroyed
8. Destroying all turrets captures the station (reward given, type changes)
9. Shadows cast correctly when flying over stations
10. Light2D responds to PointLights on structure surfaces
11. Radar shows correct coloured outlines for each station type
12. Turret dots visible on radar for hostile stations
13. Captured station radar icon changes from red to green
14. FPS stays above 50 with all structures active and 100+ enemies
15. Build compiles clean with no errors

Go. Execute all 9 sections sequentially. Do not stop.

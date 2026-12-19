import { mkdir, readdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import sharp from 'sharp';

const root = resolve(import.meta.dirname, '..');
const sourceDir = resolve(root, 'assets/upgrade-icons');
const outputDir = resolve(root, 'assets/runtime/upgrade-icons');
await mkdir(outputDir, { recursive: true });
const sources = (await readdir(sourceDir)).filter((name) => name.toLowerCase().endsWith('.png')).sort();
for (const source of sources) {
  const target = `${source.slice(0, -4)}.webp`;
  await sharp(resolve(sourceDir, source))
    .resize(172, 172, { fit: 'cover', position: 'centre' })
    .webp({ quality: 84, effort: 5 })
    .toFile(resolve(outputDir, target));
}

const weaponIconDir = resolve(root, 'assets/runtime/weapons');
await mkdir(weaponIconDir, { recursive: true });
const weaponIconNames = [
  'W01_Pulse_Ring', 'W06_Tracker_Bolts', 'W10_Railgun', 'W14_Plasma_Whip',
  'W18_Ricochet_Round', 'W20_Arc_Discharge', 'W23_Orbital_Drones',
  'W28_Nova_Bomb', 'W32_Frost_Cross', 'W34_Inferno_Trail',
];
for (const name of weaponIconNames) {
  await sharp(resolve(root, `assets/weapons/${name}.png`))
    .resize(256, 256, { fit: 'cover', position: 'centre' })
    .webp({ quality: 86, effort: 5 })
    .toFile(resolve(weaponIconDir, `${name}.webp`));
}

const halfScaleSheets = [
  // FiGGY narrative grids
  ['assets/portraits/figgykun_nervous_spritesheet.webp', 'assets/runtime/portraits/figgykun_nervous_spritesheet.webp'],
  ['assets/portraits/figgykunnormal.webp', 'assets/runtime/portraits/figgykunnormal.webp'],
  ['assets/portraits/figgykunnormal2.webp', 'assets/runtime/portraits/figgykunnormal2.webp'],
  ['assets/portraits/figgykunblink.webp', 'assets/runtime/portraits/figgykunblink.webp'],
  ['assets/portraits/figgykunscared.webp', 'assets/runtime/portraits/figgykunscared.webp'],
  ['assets/portraits/figgykunbeforehelmet.webp', 'assets/runtime/portraits/figgykunbeforehelmet.webp'],
  ['assets/portraits/figgykunhelmeton.webp', 'assets/runtime/portraits/figgykunhelmeton.webp'],
  ['assets/portraits/figgykunhelmettalking1.webp', 'assets/runtime/portraits/figgykunhelmettalking1.webp'],
  ['assets/portraits/figgykunhelmettalking2.webp', 'assets/runtime/portraits/figgykunhelmettalking2.webp'],
  ['assets/portraits/figgykunbrokenhelmettalk.webp', 'assets/runtime/portraits/figgykunbrokenhelmettalk.webp'],
  // Jose narrative grids
  ['assets/portraits/josetalk1.webp', 'assets/runtime/portraits/josetalk1.webp'],
  ['assets/portraits/josetalk2.webp', 'assets/runtime/portraits/josetalk2.webp'],
  ['assets/portraits/joseblink.webp', 'assets/runtime/portraits/joseblink.webp'],
  ['assets/portraits/josehelmeton.webp', 'assets/runtime/portraits/josehelmeton.webp'],
  ['assets/portraits/josehelmetbroken.webp', 'assets/runtime/portraits/josehelmetbroken.webp'],
  ['assets/portraits/josebrokenhelmettalk1.webp', 'assets/runtime/portraits/josebrokenhelmettalk1.webp'],
  ['assets/portraits/josebrokenhelmettalke2.webp', 'assets/runtime/portraits/josebrokenhelmettalke2.webp'],
  // Evolution grids are sampled into a fixed canvas, so half resolution keeps all frames.
  ['assets/craftpix-981156-space-shooter-game-kit/Spaceship-2d-game-sprites/shiplv1-2.png', 'assets/runtime/evolution/shiplv1-2.webp'],
  ['assets/craftpix-981156-space-shooter-game-kit/Spaceship-2d-game-sprites/shiplv2-3.png', 'assets/runtime/evolution/shiplv2-3.webp'],
  ['assets/craftpix-981156-space-shooter-game-kit/Spaceship-2d-game-sprites/shiplv3-4.png', 'assets/runtime/evolution/shiplv3-4.webp'],
  ['assets/craftpix-981156-space-shooter-game-kit/Spaceship-2d-game-sprites/shiplv4-5.png', 'assets/runtime/evolution/shiplv4-5.webp'],
  ['assets/craftpix-981156-space-shooter-game-kit/Spaceship-2d-game-sprites/shiplv5-6.png', 'assets/runtime/evolution/shiplv5-6.webp'],
  // Large late spritesheet grids
  ['assets/bosses/void_walker_spritesheet.webp', 'assets/runtime/bosses/void_walker_spritesheet.webp'],
  ['assets/bosses/void_walker_attack1_spritesheet.webp', 'assets/runtime/bosses/void_walker_attack1_spritesheet.webp'],
  ['assets/bosses/void_walker_attack2_spritesheet.webp', 'assets/runtime/bosses/void_walker_attack2_spritesheet.webp'],
  ['assets/bosses/void_walker_attack3_spritesheet.webp', 'assets/runtime/bosses/void_walker_attack3_spritesheet.webp'],
  ['assets/bosses/void_walker_death_spritesheet.webp', 'assets/runtime/bosses/void_walker_death_spritesheet.webp'],
  ['assets/ludo/merchant_enter_spritesheet.webp', 'assets/runtime/ludo/merchant_enter_spritesheet.webp'],
  ['assets/ludo/merchant_idle_spritesheet.webp', 'assets/runtime/ludo/merchant_idle_spritesheet.webp'],
  ['assets/nanobots/nanobotswarmanimation.webp', 'assets/runtime/nanobots/nanobotswarmanimation.webp'],
  ['assets/vfx/enemy_bullet_spritesheet.png', 'assets/runtime/vfx/enemy_bullet_spritesheet.webp'],
  ['assets/vfx/boss_missile_spritesheet.png', 'assets/runtime/vfx/boss_missile_spritesheet.webp'],
  ['assets/vfx/boss_laser_spritesheet.png', 'assets/runtime/vfx/boss_laser_spritesheet.webp'],
];
for (const [sourcePath, targetPath] of halfScaleSheets) {
  const source = resolve(root, sourcePath);
  const target = resolve(root, targetPath);
  const metadata = await sharp(source).metadata();
  await mkdir(dirname(target), { recursive: true });
  await sharp(source)
    .resize(Math.floor(metadata.width / 2), Math.floor(metadata.height / 2), { fit: 'fill' })
    .webp({ quality: 84, effort: 5 })
    .toFile(target);
}
console.log(`[assets] prepared ${sources.length} upgrade icons, ${weaponIconNames.length} weapon icons, and ${halfScaleSheets.length} grid-safe runtime sheets.`);

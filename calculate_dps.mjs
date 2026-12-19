import { WEAPON_STATS } from './src/config/weapons.js';

const dps = {};

for (const [weaponId, weaponData] of Object.entries(WEAPON_STATS)) {
  dps[weaponId] = {};
  for (let i = 0; i < weaponData.levels.length; i++) {
    const level = i + 1;
    const levelData = weaponData.levels[i];
    const dpsValue = levelData.dmg / levelData.interval;
    dps[weaponId][level] = dpsValue;
  }
}

console.log(JSON.stringify(dps, null, 2));

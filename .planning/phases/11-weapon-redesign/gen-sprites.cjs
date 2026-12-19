// Star Assault — W01-W40 Weapon Sprite Generator
// Uses Nano Banana (gemini-3.1-flash-image-preview)
// Run: node --env-file=.env .planning/phases/11-weapon-redesign/gen-sprites.cjs

const https  = require('https');
const fs     = require('fs');
const path   = require('path');

const API_KEY = process.env.GEMINI_API_KEY;
const MODEL   = 'gemini-3.1-flash-image-preview';
const OUT_DIR = path.join(__dirname, 'sprites');

if (!API_KEY) {
  throw new Error('GEMINI_API_KEY is required. Copy .env.example to .env and load it before running this script.');
}

if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

// Prompt suffix common to all weapons
const STYLE = 'Top-down sci-fi space shooter weapon sprite. Dark transparent background. Clean glowing FX, vibrant neon colors. 128x128 pixels. No text, no UI, no HUD.';

const WEAPONS = [
  { id: 'W01', name: 'Pulse Ring',        prompt: `Glowing blue-white expanding ring pulse radiating outward, concentric ripples. ${STYLE}` },
  { id: 'W02', name: 'Plasma Aura',       prompt: `Purple-pink plasma energy field surrounding a small ship, crackling electricity arcing outward. ${STYLE}` },
  { id: 'W03', name: 'Ion Strike',        prompt: `Yellow-white lightning bolt striking down from above, thin jagged electric discharge. ${STYLE}` },
  { id: 'W04', name: 'Extinction Pulse',  prompt: `Massive shockwave ring blast, white and orange energy expanding from center, destructive. ${STYLE}` },
  { id: 'W05', name: 'Repulsor',          prompt: `Blue force-push shockwave ring expanding outward, pushing objects away, clean blue-white glow. ${STYLE}` },
  { id: 'W06', name: 'Tracker Bolts',     prompt: `Three bright green tracking energy bolts with curving light trails, homing in on a target. ${STYLE}` },
  { id: 'W07', name: 'Smart Rifle',       prompt: `Single bright blue precision laser beam shot, narrow and intense, with small muzzle flash. ${STYLE}` },
  { id: 'W08', name: 'Seeker Wand',       prompt: `Glowing purple magical energy orb projectile with sparkling trail, seeking toward target. ${STYLE}` },
  { id: 'W09', name: 'Phantom Needles',   prompt: `Cluster of 9 thin white needle projectiles fanning out in a narrow cone, fast and sharp. ${STYLE}` },
  { id: 'W10', name: 'Railgun',           prompt: `Single hyper-velocity blue-white slug with electric discharge trail, piercing through enemies. ${STYLE}` },
  { id: 'W11', name: 'Spread Cannon',     prompt: `Five orange projectiles spreading in a fan pattern, heavy spread shot. ${STYLE}` },
  { id: 'W12', name: 'Laser Cross',       prompt: `Four red laser beams shooting in cardinal directions forming a glowing + cross. ${STYLE}` },
  { id: 'W13', name: 'Forward Beam',      prompt: `Continuous cyan laser beam fired straight ahead, sustained energy stream. ${STYLE}` },
  { id: 'W14', name: 'Plasma Whip',       prompt: `Purple plasma energy whip arc slashing in a wide curve, crackling energy line. ${STYLE}` },
  { id: 'W15', name: 'Plasma Torch',      prompt: `Short-range orange-red plasma flame burst shooting forward, fire and plasma glow. ${STYLE}` },
  { id: 'W16', name: 'Plasma Orb',        prompt: `Glowing teal-green plasma orb floating in orbit around a ship, with energy corona. ${STYLE}` },
  { id: 'W17', name: 'Seeking Disk',      prompt: `Spinning metallic silver disc projectile with cyan edge glow and rotation trail. ${STYLE}` },
  { id: 'W18', name: 'Ricochet Round',    prompt: `Yellow bullet with bright bounce trail showing it ricocheting off a surface. ${STYLE}` },
  { id: 'W19', name: 'Beam Lancer',       prompt: `Long narrow concentrated white-hot energy lance beam, extreme range sniper laser. ${STYLE}` },
  { id: 'W20', name: 'Arc Discharge',     prompt: `Electric arc jumping between two enemy ships, yellow lightning bolts branching. ${STYLE}` },
  { id: 'W21', name: 'Shock Net',         prompt: `Electric net expanding outward, grid of blue lightning threads catching enemies. ${STYLE}` },
  { id: 'W22', name: 'Explosive Chain',   prompt: `Chain explosion sequence — orange fireballs detonating in a rapid cascade line. ${STYLE}` },
  { id: 'W23', name: 'Orbital Drones',    prompt: `Three small blue combat drones orbiting a ship in circular formation, armed and glowing. ${STYLE}` },
  { id: 'W24', name: 'Shield Satellites', prompt: `Two gold shield satellites orbiting a ship, deflecting incoming projectiles. ${STYLE}` },
  { id: 'W25', name: 'Gravity Well',      prompt: `Black hole gravity vortex pulling objects inward, swirling dark energy with purple rim. ${STYLE}` },
  { id: 'W26', name: 'Soul Ring',         prompt: `Ethereal ghostly blue-white ring of soul energy orbiting slowly, spectral glow. ${STYLE}` },
  { id: 'W27', name: 'Drone Swarm',       prompt: `Five small cyan attack drones scattering outward from a central point, buzzing swarm. ${STYLE}` },
  { id: 'W28', name: 'Nova Bomb',         prompt: `Large red bomb projectile with blinking fuse, then massive nova explosion ring. ${STYLE}` },
  { id: 'W29', name: 'Space Mine',        prompt: `Floating spherical space mine with red warning spikes, proximity detonation hazard. ${STYLE}` },
  { id: 'W30', name: 'Rain Strike',       prompt: `Multiple small lightning bolts raining down from above in a scattered pattern. ${STYLE}` },
  { id: 'W31', name: 'Cryo Bolt',         prompt: `Ice-blue cryo projectile with frost crystal trail, freezing energy sphere. ${STYLE}` },
  { id: 'W32', name: 'Frost Cross',       prompt: `Ice crystal cross exploding in four directions, white-blue frozen shards. ${STYLE}` },
  { id: 'W33', name: 'Phase Trap',        prompt: `Shimmering purple-cyan phase trap device on the ground, teleportation distortion aura. ${STYLE}` },
  { id: 'W34', name: 'Inferno Trail',     prompt: `Bright orange-red fire trail left on the ground, burning wake behind movement. ${STYLE}` },
  { id: 'W35', name: 'Chakram',           prompt: `Spinning golden-red razor chakram disc flying in circular path, sharp edge glowing. ${STYLE}` },
  { id: 'W36', name: 'EMP Burst',         prompt: `Yellow-white EMP pulse ring with digital glitch distortion, electronics disruption wave. ${STYLE}` },
  { id: 'W37', name: 'Poison Mist',       prompt: `Toxic green-purple mist cloud drifting outward, poisonous vapor with skull particles. ${STYLE}` },
  { id: 'W38', name: 'Slipstream',        prompt: `Blue speed boost energy trail, motion blur streaks showing rapid acceleration. ${STYLE}` },
  { id: 'W39', name: 'Void Coil',         prompt: `Dark purple-black coiling void energy snare, ensnaring tendrils of dark matter. ${STYLE}` },
  { id: 'W40', name: 'Charged Bolt',      prompt: `Bright yellow-white charged lightning bolt arcing between multiple targets. ${STYLE}` },
];

function generateImage(weapon) {
  return new Promise((resolve) => {
    // Skip if already generated
    const existing = fs.readdirSync(OUT_DIR).find(f => f.startsWith(weapon.id + '_'));
    if (existing) {
      console.log(`  ↷ ${weapon.id} ${weapon.name} — already exists (${existing}), skipping`);
      return resolve();
    }

    const body = JSON.stringify({
      contents: [{ parts: [{ text: weapon.prompt }] }],
      generationConfig: { responseModalities: ['IMAGE'] }
    });

    const options = {
      hostname: 'generativelanguage.googleapis.com',
      path: `/v1beta/models/${MODEL}:generateContent`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': API_KEY,
        'Content-Length': Buffer.byteLength(body),
      },
    };

    const req = https.request(options, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        try {
          const data = JSON.parse(Buffer.concat(chunks).toString());
          const parts = data.candidates?.[0]?.content?.parts || [];
          let saved = false;
          for (const p of parts) {
            if (p.inlineData) {
              const ext      = p.inlineData.mimeType.includes('png') ? 'png' : 'jpg';
              const filename = `${weapon.id}_${weapon.name.replace(/[^a-zA-Z0-9]/g, '_')}.${ext}`;
              const filepath = path.join(OUT_DIR, filename);
              fs.writeFileSync(filepath, Buffer.from(p.inlineData.data, 'base64'));
              console.log(`  ✓ ${weapon.id} ${weapon.name} → ${filename}`);
              saved = true;
            }
          }
          if (!saved) {
            const msg = data.error?.message || data.candidates?.[0]?.finishReason || JSON.stringify(data).slice(0, 120);
            console.log(`  ✗ ${weapon.id} ${weapon.name} — ${msg}`);
          }
        } catch (e) {
          console.log(`  ✗ ${weapon.id} parse error: ${e.message}`);
        }
        resolve();
      });
    });

    req.on('error', (e) => {
      console.log(`  ✗ ${weapon.id} request error: ${e.message}`);
      resolve();
    });

    req.write(body);
    req.end();
  });
}

async function main() {
  console.log(`Generating ${WEAPONS.length} weapon sprites with Nano Banana (${MODEL})...\n`);
  console.log(`Output: ${OUT_DIR}\n`);

  const BATCH = 3; // 3 concurrent to stay under rate limits
  for (let i = 0; i < WEAPONS.length; i += BATCH) {
    const batch = WEAPONS.slice(i, i + BATCH);
    process.stdout.write(`Batch ${Math.floor(i / BATCH) + 1}/${Math.ceil(WEAPONS.length / BATCH)}: ${batch.map(w => w.id).join(', ')}\n`);
    await Promise.all(batch.map(generateImage));
    if (i + BATCH < WEAPONS.length) {
      process.stdout.write('  waiting 2s...\n');
      await new Promise(r => setTimeout(r, 2000));
    }
  }

  const files = fs.readdirSync(OUT_DIR).filter(f => f.match(/\.(png|jpg)$/));
  console.log(`\nDone! ${files.length} sprites in ${OUT_DIR}`);
}

main();

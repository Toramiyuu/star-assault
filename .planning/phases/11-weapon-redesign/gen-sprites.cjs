// Star Assault — Weapon Sprite Generator
// Uses Nano Banana 2 (gemini-3.1-flash-image-preview)

const https = require('https');
const fs = require('fs');
const path = require('path');

const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = 'gemini-3.1-flash-image-preview';
const OUT_DIR = path.join(__dirname, 'sprites');

if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

const WEAPONS = [
  { id: 'K01', name: 'Debt Collector',          prompt: 'Glowing gold coins and rising debt numbers orbiting an enemy spaceship in a dark space shooter. Compound interest visual — stacks of gold coins building up above an enemy with a rising percentage counter. Pixel art, vibrant gold and black, space background, 256x256.' },
  { id: 'K02', name: 'Sympathetic Detonator',   prompt: 'Two groups of enemy spaceships in space, one group glowing red with pulsing rings, the other glowing blue with pulsing rings. Chain explosion — red ships detonating in a cascade as one is destroyed. Sci-fi shooter pixel art, dramatic explosion colors, 256x256.' },
  { id: 'K03', name: 'Appetite',                prompt: 'A large glowing green energy orb in space absorbing incoming enemy bullets, growing larger and more dangerous. The orb pulses and expands as it consumes fire, color shifting from green to red. Dark space background, sci-fi shooter pixel art, 256x256.' },
  { id: 'K04', name: 'Turncoat Beam',           prompt: 'A large enemy spaceship with glowing white eyes being converted into a guided missile, rocketing through its own allies. White inversion effect on the ship, leaving a glowing contrail as it plows through enemies. Dramatic space shooter pixel art, 256x256.' },
  { id: 'K05', name: 'Ripcord',                 prompt: 'A glowing energy tether wire connecting a player ship anchor point to the player in a space shooter. Enemy ships being sliced by the wire as the player weaves through formations. Energy line glows cyan, space background, pixel art, 256x256.' },
  { id: 'K06', name: 'Molt',                    prompt: 'A player spaceship shedding its outer hull as an autonomous turret, while a sleek fast inner ship zooms away. The shed shell fires lasers independently while the core ship darts around enemies. Sci-fi space shooter pixel art, dramatic transformation, 256x256.' },
  { id: 'K07', name: 'Afterimage',              prompt: 'A ghostly transparent duplicate spaceship trailing 3 seconds behind the player in a space shooter. The ghost ship fires independently at enemies. Translucent blue ghost with particle trail, dark space background, pixel art, 256x256.' },
  { id: 'K08', name: 'Counterbattery',          prompt: 'Gold magnetic pulse radiating from a player spaceship in a space shooter, intercepting incoming enemy bullets and reversing them as glowing cyan homing missiles back toward the enemies. Dramatic reversal effect, gold and cyan colors, dark space, pixel art, 256x256.' },
  { id: 'C01', name: 'Tidal Lock',              prompt: 'A large enemy spaceship being swung like a wrecking ball on an energy tether by a player ship\'s movement in space. The tethered enemy smashes through a cluster of smaller enemy ships, collision sparks flying. Space shooter pixel art, 256x256.' },
  { id: 'C02', name: 'Parallax Drift',          prompt: 'Enemy spaceships in a space shooter with ghostly translucent afterimage duplicates displaced to the side. The afterimages glow faintly while the real enemies are offset. Targeting the ghost kills the real enemy. Sci-fi pixel art, ethereal blue effect, 256x256.' },
  { id: 'C03', name: 'Echo Chamber',            prompt: 'A glowing resonance zone in space where damage echoes cascade — numbers growing larger with each echo: 10, 11, 12.1, 13.3. Visual feedback loop of amplifying damage ripples. Space shooter pixel art, purple resonance field, 256x256.' },
  { id: 'C04', name: 'Undertow',                prompt: 'An energy river flowing from an anchor point toward a player ship in space, dragging enemy ships along its current. Enemies tumble helplessly in the stream. Player ship at the end creates a whirlpool vortex. Sci-fi space shooter pixel art, blue energy stream, 256x256.' },
  { id: 'C05', name: 'Gravity Stitch',          prompt: 'Two enemy spaceships linked by a glowing energy tether in orbit around each other. One is destroyed, launching the other as a high-speed missile through a cluster of allied ships. Orbital mechanics visualization, space shooter pixel art, 256x256.' },
  { id: 'C06', name: 'Signal Scramble',         prompt: 'Enemy spaceships with scrambled signal indicators firing each other\'s weapons at their own allies in confusion. Visual chaos — enemies armed with copies of the player\'s weapons shooting each other. Space shooter pixel art, glitchy signal distortion effect, 256x256.' },
  { id: 'C07', name: 'Behavioral Override',     prompt: 'An enemy spaceship growing 1.5x larger with a blue team color shift, now an elite ally fighting against its former friends. Chain recruitment — other enemies switching to blue. Final simultaneous self-destruct explosion cloud. Space shooter pixel art, 256x256.' },
  { id: 'C08', name: 'Quarantine Buoy',         prompt: 'A glowing energy barrier buoy in space with enemy ships stuck to it, unable to escape. Three enemies absorbed causes the buoy to become an impassable living wall. Infection spreading to nearby enemies. Space shooter pixel art, containment field visual, 256x256.' },
  { id: 'A01', name: 'Corrosion Index',         prompt: 'A player spaceship leaving a glowing corrosive trail as it moves through space, trail stacking and intensifying where the player revisits. Green acid zones expanding as enemies die on them — Toxic Bloom. Space shooter pixel art, acid green corruption effect, 256x256.' },
  { id: 'A02', name: 'Quantum Tithe',           prompt: 'Golden glowing XP orbs with shrinking collection windows in space. Diamond jackpot orbs worth huge amounts. Inflation event — all orbs growing brighter and more valuable. Urgency and economy visualization. Space shooter pixel art, gold and diamond, 256x256.' },
  { id: 'A03', name: 'Pressure Vessel',         prompt: 'A visible pressure gauge on a player spaceship filling to near 100% in a space shooter. Steam venting as a massive AoE shockwave at the sweet spot. The gauge glowing red at critical pressure. Space shooter pixel art, pressure mechanic visualization, 256x256.' },
  { id: 'A04', name: 'Tripwire Constellation',  prompt: 'Glowing beacon points connected by energy tripwire lines forming a Hexagram constellation pattern imprisoning enemy ships inside. Enemy ships trapped inside the geometric shape taking damage. Space shooter pixel art, constellation star map aesthetic, 256x256.' },
  { id: 'A05', name: 'Pyrrhic Engine',          prompt: 'A player spaceship with three orbiting Ghost Heart turrets — glowing red crystalline hearts that fire at enemies. The ship itself is damaged, HP sacrificed for power. One heart being consumed for healing. FURY mode glowing at 1 HP. Space shooter pixel art, 256x256.' },
  { id: 'A06', name: 'Guillotine Protocol',     prompt: 'Enemy spaceships in a space shooter with glowing red death-zone threshold bars on their HP — at streak 20 the bottom 40% of every enemy HP bar is a guaranteed execute zone. Skull icons appearing on low-HP enemies. Death Sentence activation visual. Pixel art, 256x256.' },
  { id: 'A07', name: 'Harmonic Relay',          prompt: 'A DVR playback visualization in a space shooter — ghostly fast-forward replay of a complex damage sequence hitting a new enemy target at 6x speed. Multiple weapon types replaying in rapid succession. ENCORE text. Space shooter pixel art, 256x256.' },
  { id: 'A08', name: 'Void Gate',               prompt: 'All enemy spaceships in a space shooter rewinding to their positions from 3 seconds ago — ghostly rewind trails showing their reversed movement paths. A time portal gate visual. Temporal manipulation, clock imagery. Space shooter pixel art, 256x256.' },
];

function generateImage(weapon) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      contents: [{ parts: [{ text: weapon.prompt }] }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
    });

    const options = {
      hostname: 'generativelanguage.googleapis.com',
      path: `/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body)
      }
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
              const ext = p.inlineData.mimeType.includes('png') ? 'png' : 'jpg';
              const filename = `${weapon.id}_${weapon.name.replace(/\s+/g, '_')}.${ext}`;
              const filepath = path.join(OUT_DIR, filename);
              fs.writeFileSync(filepath, Buffer.from(p.inlineData.data, 'base64'));
              console.log(`  ✓ ${weapon.id} ${weapon.name} → ${filename}`);
              saved = true;
            }
          }
          if (!saved) {
            const errMsg = data.error?.message || data.candidates?.[0]?.finishReason || 'no image in response';
            console.log(`  ✗ ${weapon.id} ${weapon.name} — ${errMsg}`);
          }
          resolve();
        } catch (e) {
          console.log(`  ✗ ${weapon.id} parse error: ${e.message}`);
          resolve();
        }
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
  console.log(`Generating ${WEAPONS.length} weapon sprites with Nano Banana 2 (${MODEL})...\n`);
  // Run in batches of 4 to avoid rate limits
  const BATCH = 4;
  for (let i = 0; i < WEAPONS.length; i += BATCH) {
    const batch = WEAPONS.slice(i, i + BATCH);
    console.log(`Batch ${Math.floor(i/BATCH)+1}/${Math.ceil(WEAPONS.length/BATCH)}: ${batch.map(w => w.id).join(', ')}`);
    await Promise.all(batch.map(generateImage));
    if (i + BATCH < WEAPONS.length) {
      process.stdout.write('  waiting 3s...\n');
      await new Promise(r => setTimeout(r, 3000));
    }
  }
  console.log('\nDone!');
}

main();

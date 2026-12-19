export function createRuntimeAssetWarmupTasks(scene) {
  // Spread ALL work across frames — never do more than ~8 canvas ops per frame
  const iconIds = [
    'G01', 'G02', 'G03', 'G04', 'G05', 'G06',
    'Gn01', 'Gn02', 'Gn03', 'Gn04', 'Gn05', 'Gn06', 'Gn07', 'Gn08',
    'B01', 'B02', 'B03', 'B04', 'B05', 'B06', 'B07', 'B08',
    'P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08',
    'R01', 'R02', 'R03', 'R04', 'R05', 'R06',
    'Au01', 'Au02', 'Au03', 'Au04',
    'K01', 'K02', 'K03', 'K04', 'K05', 'K06', 'K07', 'K08',
  ];
  // Split icons into batches of 8
  const BATCH = 8;
  const tasks = [];
  tasks.push({ id: 'particles', run: () => generateParticleTextures(scene) });
  for (let start = 0; start < iconIds.length; start += BATCH) {
    const batch = iconIds.slice(start, start + BATCH);
    tasks.push({ id: `icons-${String(start / BATCH + 1).padStart(2, '0')}`, run: () => processUpgradeIconBatch(scene, batch) });
  }
  tasks.push({ id: 'ambient', run: () => generateAmbientTextures(scene) });
  tasks.push({ id: 'totems', run: () => generateTotemTextures(scene) });
  tasks.push({ id: 'ludo-animations', run: () => createLudoAnimations(scene) });
  return Object.freeze(tasks.map((task) => Object.freeze(task)));
}

function processUpgradeIconBatch(scene, ids) {
  const SIZE = 172;
  for (const id of ids) {
    const finalKey = `upgrade_${id}`;
    const srcKey = `upgrade_${id}_src`;
    if (scene.textures.exists(finalKey) || !scene.textures.exists(srcKey)) continue;

    const src = scene.textures.get(srcKey).source[0];
    if (!src || src.width < 32) {
      scene.textures.remove(srcKey);
      continue;
    }

    try {
      const canvas = document.createElement('canvas');
      canvas.width = SIZE;
      canvas.height = SIZE;
      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.beginPath();
      ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 1, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(src.image, 0, 0, SIZE, SIZE);
      ctx.restore();
      scene.textures.addCanvas(finalKey, canvas);
    } catch (e) {
      console.warn(`[upgrade-icons] circle-clip failed for ${id}:`, e.message);
    }

    scene.textures.remove(srcKey);
  }
}

function generateParticleTextures(scene) {
  if (!scene.textures.exists('particle_circle')) {
    const size = 16;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.4, 'rgba(255,255,255,0.8)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    scene.textures.addCanvas('particle_circle', canvas);
  }

  if (!scene.textures.exists('particle_spark')) {
    const size = 8;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(1, 1, size - 2, size - 2);
    scene.textures.addCanvas('particle_spark', canvas);
  }

  if (!scene.textures.exists('particle_soft')) {
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.3, 'rgba(255,255,255,0.6)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.2)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    scene.textures.addCanvas('particle_soft', canvas);
  }

  if (!scene.textures.exists('particle_ring')) {
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
    ctx.stroke();
    scene.textures.addCanvas('particle_ring', canvas);
  }
}

function generateAmbientTextures(scene) {
  if (!scene.textures.exists('nebula_ambient')) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const colors = [
      { r: 60, g: 80, b: 180 },
      { r: 180, g: 60, b: 140 },
      { r: 80, g: 180, b: 180 },
    ];

    for (let i = 0; i < 3; i++) {
      const cx = size * (0.3 + Math.random() * 0.4);
      const cy = size * (0.3 + Math.random() * 0.4);
      const radius = size * (0.18 + Math.random() * 0.2);
      const c = colors[i % colors.length];
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      grad.addColorStop(0, `rgba(${c.r},${c.g},${c.b},0.35)`);
      grad.addColorStop(0.5, `rgba(${c.r},${c.g},${c.b},0.18)`);
      grad.addColorStop(1, `rgba(${c.r},${c.g},${c.b},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }

    scene.textures.addCanvas('nebula_ambient', canvas);
  }

  if (!scene.textures.exists('debris_ambient')) {
    const size = 16;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#806b52';
    ctx.beginPath();
    ctx.moveTo(3, 4);
    ctx.lineTo(11, 2);
    ctx.lineTo(14, 7);
    ctx.lineTo(10, 13);
    ctx.lineTo(4, 12);
    ctx.lineTo(2, 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#403528';
    ctx.lineWidth = 1;
    ctx.stroke();
    scene.textures.addCanvas('debris_ambient', canvas);
  }
}

function generateTotemTextures(scene) {
  if (scene.textures.exists('ludo_totem_ready')) {
    if (!scene.textures.exists('totem_sprite_ready')) {
      scene.textures.addImage('totem_sprite_ready', scene.textures.get('ludo_totem_ready').source[0].image);
    }
    if (!scene.textures.exists('totem_sprite_activating') && scene.textures.exists('ludo_totem_activating')) {
      scene.textures.addImage('totem_sprite_activating', scene.textures.get('ludo_totem_activating').source[0].image);
    }
    if (!scene.textures.exists('totem_sprite_dormant') && scene.textures.exists('ludo_totem_dormant')) {
      scene.textures.addImage('totem_sprite_dormant', scene.textures.get('ludo_totem_dormant').source[0].image);
    }
    return;
  }

  const size = 64;
  const drawTotem = (ctx, baseColor, glowColor, energyColor, isDormant) => {
    const cx = size / 2;
    const cy = size / 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy + 22);
    ctx.lineTo(cx + 14, cy + 22);
    ctx.lineTo(cx + 10, cy - 24);
    ctx.lineTo(cx, cy - 28);
    ctx.lineTo(cx - 10, cy - 24);
    ctx.closePath();
    const bodyGrad = ctx.createLinearGradient(cx, cy + 22, cx, cy - 28);
    bodyGrad.addColorStop(0, baseColor.dark);
    bodyGrad.addColorStop(0.5, baseColor.mid);
    bodyGrad.addColorStop(1, baseColor.light);
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.restore();

    if (isDormant) return;

    const glowGrad = ctx.createRadialGradient(cx, cy - 4, 0, cx, cy - 4, 24);
    glowGrad.addColorStop(0, glowColor.center);
    glowGrad.addColorStop(0.6, glowColor.mid);
    glowGrad.addColorStop(1, glowColor.edge);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'source-over';

    ctx.strokeStyle = energyColor;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.8;

    ctx.beginPath();
    ctx.moveTo(cx - 8, cy + 12);
    ctx.lineTo(cx - 6, cy - 4);
    ctx.lineTo(cx - 4, cy - 16);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + 8, cy + 12);
    ctx.lineTo(cx + 6, cy - 4);
    ctx.lineTo(cx + 4, cy - 16);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx, cy + 14);
    ctx.lineTo(cx, cy - 18);
    ctx.stroke();

    ctx.globalAlpha = 1.0;
    ctx.fillStyle = energyColor;
    for (const [dx, dy] of [[cx - 6, cy + 2], [cx + 6, cy + 2], [cx, cy - 8], [cx - 3, cy - 14]]) {
      ctx.beginPath();
      ctx.arc(dx, dy, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const coreGrad = ctx.createRadialGradient(cx, cy - 10, 0, cx, cy - 10, 8);
    coreGrad.addColorStop(0, 'rgba(255,255,255,0.9)');
    coreGrad.addColorStop(0.4, glowColor.center);
    coreGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = coreGrad;
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1.0;
  };

  if (!scene.textures.exists('totem_sprite_ready')) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    drawTotem(
      ctx,
      { dark: '#0a2a2a', mid: '#1a4a4a', light: '#2a6a5a' },
      { center: 'rgba(0,255,204,0.6)', mid: 'rgba(0,255,204,0.2)', edge: 'rgba(0,255,204,0)' },
      '#00ffcc',
      false,
    );
    scene.textures.addCanvas('totem_sprite_ready', canvas);
  }

  if (!scene.textures.exists('totem_sprite_activating')) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    drawTotem(
      ctx,
      { dark: '#2a1a0a', mid: '#4a3a1a', light: '#6a5a2a' },
      { center: 'rgba(255,170,0,0.7)', mid: 'rgba(255,170,0,0.3)', edge: 'rgba(255,170,0,0)' },
      '#ffcc44',
      false,
    );
    const outerGlow = ctx.createRadialGradient(size / 2, size / 2, 20, size / 2, size / 2, 32);
    outerGlow.addColorStop(0, 'rgba(255,170,0,0)');
    outerGlow.addColorStop(0.5, 'rgba(255,170,0,0.15)');
    outerGlow.addColorStop(1, 'rgba(255,170,0,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = outerGlow;
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'source-over';
    scene.textures.addCanvas('totem_sprite_activating', canvas);
  }

  if (!scene.textures.exists('totem_sprite_dormant')) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.globalAlpha = 0.6;
    drawTotem(
      ctx,
      { dark: '#1a1a1a', mid: '#333333', light: '#444444' },
      {},
      '',
      true,
    );
    ctx.globalAlpha = 1.0;
    scene.textures.addCanvas('totem_sprite_dormant', canvas);
  }
}

function createLudoAnimations(scene) {
  const ensureAnim = (key, textureKey, frameRate, repeat = -1) => {
    if (!scene.textures.exists(textureKey) || scene.anims.exists(key)) return;
    scene.anims.create({
      key,
      frames: scene.anims.generateFrameNumbers(textureKey, { start: 0, end: 15 }),
      frameRate,
      repeat,
    });
  };

  ensureAnim('anim_totem_ready', 'ludo_totem_ready_anim', 8);
  ensureAnim('anim_totem_activating', 'ludo_totem_activating_anim', 10);
  ensureAnim('anim_warp_portal', 'ludo_warp_portal_anim', 12);
  ensureAnim('anim_black_hole', 'ludo_black_hole_anim', 6);
  ensureAnim('anim_shrine_heal', 'ludo_shrine_heal_anim', 8);
  ensureAnim('anim_shrine_speed', 'ludo_shrine_speed_anim', 10);
  ensureAnim('anim_shrine_mystery', 'ludo_shrine_mystery_anim', 8);
  ensureAnim('anim_shrine_cursed', 'ludo_shrine_cursed_anim', 6);
  ensureAnim('anim_gravity_planet', 'ludo_gravity_planet_anim', 4);
  ensureAnim('anim_drone', 'ludo_drone_anim', 8);
  ensureAnim('anim_beacon', 'ludo_beacon_anim', 8);
  ensureAnim('anim_blackbox', 'ludo_blackbox_anim', 10);
  ensureAnim('anim_scan_station', 'ludo_scan_station_anim', 8);
  ensureAnim('anim_figgy_duel_gate', 'ludo_figgy_duel_gate_anim', 8);
  ensureAnim('anim_npc_ship', 'ludo_npc_ship_anim', 6);
  ensureAnim('anim_companion', 'ludo_companion_anim', 8);
}

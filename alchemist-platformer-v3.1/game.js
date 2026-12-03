(() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D context is not available.');
  const W = canvas.width, H = canvas.height;
  const FLOOR = 600;
  const BIOME_LENGTH = 6200;
  const BIOMES = [
    { name: 'Mosswood Trail', short: 'MOSSWOOD', sky: ['#72b9bd', '#b5cfad', '#f4d19b'], far: '#769d91', mid: '#436c59', near: '#244c3f', soil: '#604737', grass: '#75a65e', accent: '#c2d98a', hazard: '#dc6371' },
    { name: 'Crystal Caverns', short: 'CRYSTAL CAVERNS', sky: ['#1f365d', '#3b4c79', '#8798ad'], far: '#4c5f8b', mid: '#34466e', near: '#202b4c', soil: '#403957', grass: '#6876a3', accent: '#98e4e4', hazard: '#bc7bff' },
    { name: 'Ashen Highlands', short: 'ASHEN HIGHLANDS', sky: ['#a94f42', '#e28b5c', '#f4c17a'], far: '#84534b', mid: '#563b45', near: '#352b39', soil: '#4a3032', grass: '#a35a42', accent: '#ffcb80', hazard: '#ff7a47' },
    { name: 'Skybound Ruins', short: 'SKYBOUND RUINS', sky: ['#4e548c', '#9b79a0', '#f2bb8a'], far: '#7d7392', mid: '#5c526f', near: '#39354f', soil: '#51445a', grass: '#9a8c70', accent: '#f0d79c', hazard: '#df9cc8' }
  ];
  const PLAYER_HALF = 19;
  const PLAYER_HEIGHT = 94;
  const SPRITE_SCALE = 0.98;
  const GRAVITY = 1880;
  const WORLD_WIDTH = BIOME_LENGTH * BIOMES.length;
  const MAX_HEALTH_CAP = 8;
  const HERB_REGEN_INTERVAL = 2.35;
  const $ = id => document.getElementById(id);
  const ui = {
    hearts: $('hearts'), vitalityStatus: $('vitality-status'), potion: $('potion-count'), shards: $('shard-count'), coins: $('coin-count'), score: $('score'),
    progress: $('progress-fill'), realm: $('realm-chip'), chapter: $('chapter'), overlay: $('overlay'), title: $('overlay-title'),
    text: $('overlay-text'), button: $('main-btn'), toast: $('toast'), boss: $('boss-wrap'), bossFill: $('boss-fill'),
    shieldCount: $('shield-count'), novaCount: $('nova-count'), sound: $('sound-btn'), music: $('music-btn'), pause: $('pause-btn'), fullscreen: $('fullscreen-btn')
  };
  const sprite = new Image();
  sprite.src = './assets/dwarf.png';
  const spriteData = window.DWARF_DATA || { frames: {}, animations: {} };
  const audio = window.GameAudio ? new window.GameAudio() : null;
  const keys = Object.create(null);
  let game;
  let lastTime = 0;
  let animationFrame = 0;
  let toastTimer = 0;
  let testMode = new URLSearchParams(location.search).has('test');
  let fatalErrorShown = false;
  let lastHudAt = 0;
  let lastCheckpointToastAt = -10;

  const approach = (value, target, amount) => value < target ? Math.min(target, value + amount) : Math.max(target, value - amount);
  const overlaps = (aLeft, aRight, bLeft, bRight) => aRight > bLeft && aLeft < bRight;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const seeded = seed => {
    let n = seed >>> 0;
    return () => { n = (n * 1664525 + 1013904223) >>> 0; return n / 4294967296; };
  };

  function buildLevel() {
    const ground = [], platforms = [], movingPlatforms = [], pits = [], spikes = [], vents = [], coins = [], potions = [], powerups = [], healingItems = [], enemies = [], flags = [], decorations = [];
    const random = seeded(84321);
    for (let biome = 0; biome < BIOMES.length; biome++) {
      const start = biome * BIOME_LENGTH;
      const end = start + BIOME_LENGTH;
      let x = start;
      let part = 0;
      while (x < end - 1) {
        const length = Math.min(535 + ((part * 31 + biome * 19) % 4) * 34, end - x);
        ground.push({ x, y: FLOOR, w: length, h: H - FLOOR + 40, biome });
        const next = x + length;
        if (next >= end - 1) break;
        const gap = 88 + ((part * 17 + biome * 13) % 6) * 9;
        pits.push({ x: next, w: Math.min(gap, end - next), biome });
        x = next + gap;
        part++;
      }
      // A sequence of optional stepping stones gives each realm its own route rhythm.
      const px = [390, 760, 1160, 1570, 2070, 2530, 3040, 3530, 4050, 4520, 5010, 5630];
      const py = [474, 448, 422, 466, 438, 414, 470, 440, 458, 420, 466, 435];
      for (let i = 0; i < px.length; i++) {
        const type = ['wood', 'bounce', 'crumble', 'ice'][((i + biome) % 4)];
        platforms.push({ id: `p-${biome}-${i}`, x: start + px[i], y: py[i], w: 132 + (i % 3) * 12, h: 18, biome, type, active: true, crumble: 0 });
      }
      movingPlatforms.push({ id: `m-${biome}-a`, x: start + 1840, baseX: start + 1840, y: 423, baseY: 423, w: 142, h: 17, range: 64, speed: 0.85 + biome * 0.08, phase: biome * 1.7, biome, active: true, type: 'moving' });
      movingPlatforms.push({ id: `m-${biome}-b`, x: start + 3260, baseX: start + 3260, y: 475, baseY: 475, w: 126, h: 17, range: 45, speed: 1.08, phase: 1.1 + biome, biome, active: true, type: 'moving' });
      movingPlatforms.push({ id: `m-${biome}-c`, x: start + 4920, baseX: start + 4920, y: 430, baseY: 430, w: 138, h: 17, range: 52, speed: 0.78 + biome * 0.05, phase: 2.1 + biome, biome, active: true, type: 'moving' });

      // Hazards are deliberately separated so players have a readable reaction window.
      spikes.push({ x: start + 1050, w: 82, biome, kind: 'spikes' });
      spikes.push({ x: start + 2670, w: 92, biome, kind: 'spikes' });
      spikes.push({ x: start + 4730, w: 88, biome, kind: 'spikes' });
      vents.push({ x: start + 1845, w: 62, biome, phase: biome * 1.3, kind: 'vent' });
      vents.push({ x: start + 3380, w: 72, biome, phase: 1.8 + biome, kind: biome === 2 ? 'lava' : 'poison' });
      vents.push({ x: start + 5510, w: 68, biome, phase: 0.6 + biome * .9, kind: biome === 2 ? 'lava' : 'vent' });

      // Coins follow shallow arcs and reward exploring the upper platforms.
      for (let j = 0; j < 24; j++) {
        const cx = start + 155 + j * 242 + (biome % 2) * 22;
        if (cx > end - 80) continue;
        const cy = (j % 4 === 1 || j % 4 === 2) ? FLOOR - 158 - (j % 2) * 12 : FLOOR - 70 - (j % 3) * 14;
        coins.push({ x: cx, y: cy, got: false, phase: random() * 6.28, value: 1 });
      }
      for (let j = 0; j < 6; j++) {
        const cx = start + 760 + j * 950;
        if (cx < end - 100) potions.push({ x: cx, y: FLOOR - 34, got: false, phase: random() * 6.28 });
      }
      const enemyOffsets = [690, 1470, 2250, 3000, 3780, 4560, 5320, 5940];
      enemyOffsets.forEach((offset, j) => {
        const ex = start + offset;
        if (biome === 3 && ex > 14700) return;
        const type = j === 2 ? 'bat' : (j === 4 && biome > 0 ? 'ember' : 'slime');
        enemies.push({ id: `e-${biome}-${j}`, type, x: ex, y: type === 'bat' ? FLOOR - 160 : FLOOR, baseY: type === 'bat' ? FLOOR - 160 : FLOOR, min: ex - (type === 'bat' ? 145 : 112), max: ex + (type === 'bat' ? 145 : 112), speed: 58 + biome * 10 + j * 3, dir: j % 2 ? -1 : 1, dead: false, phase: random() * 6.28, hitFlash: 0, hp: type === 'ember' ? 2 : 1 });
      });
      decorations.push(...Array.from({ length: 36 }, (_, i) => ({ x: start + 50 + i * 170 + random() * 42, y: FLOOR, biome, type: Math.floor(random() * 5), scale: 0.7 + random() * 0.68, seed: random() * 6.28 })));
      flags.push({ x: start + 90, active: biome === 0, biome });
    }

    // Make the final guardian arena safe and continuous; all previous terrain remains traversable.
    const arenaStart = 21700;
    const finalGround = [];
    for (const segment of ground) {
      if (segment.x >= arenaStart) continue;
      const copy = { ...segment };
      if (copy.x + copy.w > arenaStart) copy.w = arenaStart - copy.x;
      if (copy.w > 0) finalGround.push(copy);
    }
    finalGround.push({ x: arenaStart, y: FLOOR, w: WORLD_WIDTH - arenaStart, h: H - FLOOR + 40, biome: 3 });
    const filteredPits = pits.filter(p => p.x < arenaStart && p.x + p.w <= arenaStart + 1);
    // Every gap has a reachable stepping stone or is narrower than a normal jump.
    for (const pit of filteredPits) {
      if (pit.w > 112) platforms.push({ id: `bridge-${pit.x}`, x: pit.x + 6, y: FLOOR - 78, w: Math.max(80, pit.w - 12), h: 15, biome: pit.biome, type: 'stone', active: true, crumble: 0 });
    }
    // Healing caches are positioned on safe ground between major hazard groups.
    // Each realm offers a basic heart, a direct healing draught, a stored regeneration herb and a golden heart.
    const safeGroundX = (desiredX) => {
      const segment = finalGround.find(s => desiredX > s.x + 48 && desiredX < s.x + s.w - 48);
      if (segment) return desiredX;
      let best = null, distance = Infinity;
      for (const s of finalGround) {
        const candidate = clamp(desiredX, s.x + 55, s.x + s.w - 55);
        const d = Math.abs(candidate - desiredX);
        if (d < distance) { best = candidate; distance = d; }
      }
      return best == null ? desiredX : best;
    };
    for (let biome = 0; biome < BIOMES.length; biome++) {
      const start = biome * BIOME_LENGTH;
      const caches = biome === 3
        ? [ [1700, 'smallHeart'], [2550, 'healingPotion'], [3450, 'mysticHerb'], [5300, 'goldenHeart'] ]
        : [ [1700, 'smallHeart'], [3250, 'healingPotion'], [4300, 'mysticHerb'], [5000, 'goldenHeart'] ];
      for (const [offset, type] of caches) {
        const x = safeGroundX(start + offset);
        healingItems.push({ id: `heal-${biome}-${type}`, x, y: FLOOR - 48, type, got: false, phase: (biome + offset * .001) % 6.28 });
      }
    }
    // Three Ancient Hearts are spaced through the later realms so the full eight-heart capacity can be earned.
    healingItems.push(
      { id: 'heal-ancient-heart-crystal', x: safeGroundX(6200 + 2580), y: FLOOR - 52, type: 'ancientHeart', got: false, phase: 1.35 },
      { id: 'heal-ancient-heart-ashen', x: safeGroundX(12400 + 2510), y: FLOOR - 52, type: 'ancientHeart', got: false, phase: 1.9 },
      { id: 'heal-ancient-heart-sky', x: safeGroundX(18600 + 2350), y: FLOOR - 52, type: 'ancientHeart', got: false, phase: 2.4 }
    );
    powerups.push(
      { x: 5100, y: FLOOR - 112, type: 'double', got: false, phase: 0.3 },
      { x: 7600, y: FLOOR - 112, type: 'shield', got: false, phase: 1.2 },
      { x: 11350, y: FLOOR - 112, type: 'nova', got: false, phase: 2.1 },
      { x: 13800, y: FLOOR - 112, type: 'shield', got: false, phase: 0.8 },
      { x: 17500, y: FLOOR - 112, type: 'nova', got: false, phase: 1.7 },
      { x: 19720, y: FLOOR - 112, type: 'storm', got: false, phase: 2.8 },
      { x: 22100, y: FLOOR - 124, type: 'shield', got: false, phase: 0.5 }
    );
    return { ground: finalGround, platforms, movingPlatforms, pits: filteredPits, spikes, vents, coins, potions, powerups, healingItems, enemies, flags, decorations };
  }

  const level = buildLevel();
  const staticSurfaces = [...level.ground, ...level.platforms];
  const spriteReady = () => sprite.complete && sprite.naturalWidth > 0;

  function newGame() {
    const initialFlags = level.flags.map((flag, i) => ({ ...flag, active: i === 0 }));
    return {
      state: 'title', hp: 5, maxHp: 5, regenRemaining: 0, regenTick: 0, potionCharges: 5, coinsCollected: 0, shards: 0, score: 0,
      camera: 0, time: 0, animTime: 0, damageFlash: 0, shake: 0, worldWidth: WORLD_WIDTH,
      player: { x: 120, y: FLOOR, vx: 0, vy: 0, onGround: true, groundSurface: null, facing: 1, invuln: 0,
        checkpointX: 120, checkpointY: FLOOR, fireCooldown: 0, coyote: 0.12, jumpBuffer: 0, doubleJump: false,
        doubleUsed: false, dashTimer: 0, dashCooldown: 0, shieldTimer: 0, stormTimer: 0, hazardCooldown: 0, landingSpeed: 0 },
      coins: level.coins.map(c => ({ ...c })), potions: level.potions.map(c => ({ ...c })),
      powerups: level.powerups.map(p => ({ ...p })), healingItems: level.healingItems.map(item => ({ ...item })),
      platforms: level.platforms.map(p => ({ ...p, active: true, crumble: 0 })),
      movingPlatforms: level.movingPlatforms.map(p => ({ ...p })),
      enemies: level.enemies.map(e => ({ ...e })),
      spikes: level.spikes.map(s => ({ ...s })), vents: level.vents.map(v => ({ ...v, cooldown: 0 })),
      flags: initialFlags, shots: [], hostileShots: [], particles: [], floatingText: [],
      shieldCharges: 0, novaCharges: 0, boss: { x: 23000, y: FLOOR, hp: 9, maxHp: 9, active: false, dead: false, dir: -1, speed: 48, fireCooldown: 1.4, phase: 0, hitFlash: 0 },
      bossEncountered: false, bossDefeated: false, message: '',
      biome: 0
    };
  }
  game = newGame();
  const SAVE_KEY = 'alchemist-four-realms-save-v1';
  let savedRun = readSavedRun();

  function readSavedRun() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || data.version !== 1 || !Number.isFinite(data.checkpointX)) return null;
      return data;
    } catch (_) { return null; }
  }
  function saveRun() {
    const p = game.player;
    const indexes = items => items.map((item, i) => item.got ? i : -1).filter(i => i >= 0);
    const data = {
      version: 1, checkpointX: p.checkpointX, hp: game.hp, maxHp: game.maxHp, regenRemaining: game.regenRemaining, regenTick: game.regenTick, potionCharges: game.potionCharges,
      score: game.score, shards: game.shards, coinsCollected: game.coinsCollected, coins: indexes(game.coins), potions: indexes(game.potions),
      powerups: indexes(game.powerups), healingItems: indexes(game.healingItems), enemies: indexes(game.enemies), activeFlags: game.flags.map(f => !!f.active),
      doubleJump: p.doubleJump, shieldCharges: game.shieldCharges, novaCharges: game.novaCharges,
      stormTimer: p.stormTimer, bossHp: game.boss.hp, bossEncountered: game.bossEncountered,
      bossDefeated: game.bossDefeated
    };
    savedRun = data;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); return true; }
    catch (error) { console.warn('Could not persist the waystone progress in this browser:', error); return false; }
  }
  function clearSavedRun() {
    savedRun = null;
    try { localStorage.removeItem(SAVE_KEY); } catch (_) {}
  }
  function restoreSavedRun() {
    if (!savedRun) return false;
    const data = savedRun;
    game = newGame();
    game.maxHp = clamp(Number(data.maxHp) || 5, 5, MAX_HEALTH_CAP);
    game.hp = clamp(Number(data.hp) || 1, 1, game.maxHp);
    game.regenRemaining = clamp(Number(data.regenRemaining) || 0, 0, 20);
    game.regenTick = clamp(Number(data.regenTick) || 0, 0, HERB_REGEN_INTERVAL - 0.01);
    game.potionCharges = clamp(data.potionCharges, 0, 12);
    game.score = Math.max(0, data.score | 0);
    game.shards = Math.max(0, data.shards | 0);
    const savedIndexes = value => Array.isArray(value) ? value : [];
    const gotCoins = savedIndexes(data.coins), gotPotions = savedIndexes(data.potions), gotPowerups = savedIndexes(data.powerups), gotHealingItems = savedIndexes(data.healingItems), defeatedEnemies = savedIndexes(data.enemies);
    game.coins.forEach((item, i) => { item.got = gotCoins.includes(i); });
    game.coinsCollected = clamp(Number.isFinite(Number(data.coinsCollected)) ? Math.round(Number(data.coinsCollected)) : gotCoins.filter(i => i < game.coins.length).length, 0, 99999);
    game.potions.forEach((item, i) => { item.got = gotPotions.includes(i); });
    game.powerups.forEach((item, i) => { item.got = gotPowerups.includes(i); });
    game.healingItems.forEach((item, i) => { item.got = gotHealingItems.includes(i); });
    game.enemies.forEach((item, i) => { if (defeatedEnemies.includes(i)) item.dead = true; });
    const savedFlags = savedIndexes(data.activeFlags);
    game.flags.forEach((flag, i) => { flag.active = !!savedFlags[i]; });
    game.player.doubleJump = !!data.doubleJump;
    game.shieldCharges = clamp(data.shieldCharges | 0, 0, 5);
    game.novaCharges = clamp(data.novaCharges | 0, 0, 5);
    game.player.stormTimer = clamp(Number(data.stormTimer) || 0, 0, 16);
    game.player.checkpointX = clamp(data.checkpointX, 100, WORLD_WIDTH - 500);
    game.player.x = game.player.checkpointX;
    game.player.y = FLOOR;
    game.player.invuln = 1.8;
    game.boss.hp = clamp(Number.isFinite(data.bossHp) ? data.bossHp : 8, 0, game.boss.maxHp);
    game.bossEncountered = !!data.bossEncountered;
    game.bossDefeated = !!data.bossDefeated;
    game.boss.active = game.bossEncountered;
    game.boss.dead = game.bossDefeated;
    game.state = 'playing';
    game.camera = clamp(game.player.x - W * .38, 0, WORLD_WIDTH - W);
    return true;
  }

  function currentBiomeAt(x) { return clamp(Math.floor(x / BIOME_LENGTH), 0, BIOMES.length - 1); }
  function updateHud(force = false) {
    const now = performance.now();
    if (!force && now - lastHudAt < 65) return;
    lastHudAt = now;
    ui.hearts.textContent = Array.from({ length: game.maxHp }, (_, i) => i < game.hp ? '♥' : '♡').join(' ');
    if (ui.vitalityStatus) {
      ui.vitalityStatus.textContent = game.regenRemaining > 0
        ? (game.hp >= game.maxHp ? `HERB STORED · ${Math.ceil(game.regenRemaining)}s` : `REGEN · ${Math.ceil(game.regenRemaining)}s`)
        : `MAX ${game.maxHp} HEARTS`;
      ui.vitalityStatus.classList.toggle('regenerating', game.regenRemaining > 0 && game.hp < game.maxHp);
    }
    ui.potion.textContent = `✧ ${game.potionCharges}`;
    ui.shards.textContent = `◇ ${game.shards}`;
    ui.coins.textContent = `◉ ${game.coinsCollected}`;
    ui.score.textContent = `SCORE ${String(game.score).padStart(6, '0')}`;
    ui.progress.style.width = `${clamp(game.player.x / WORLD_WIDTH * 100, 1, 100)}%`;
    const biome = currentBiomeAt(game.player.x);
    game.biome = biome;
    ui.realm.textContent = BIOMES[biome].short;
    ui.chapter.textContent = `Realm ${['I','II','III','IV'][biome]} · ${BIOMES[biome].name}`;
    ui.shieldCount.textContent = String(game.shieldCharges);
    ui.novaCount.textContent = String(game.novaCharges);
    ui.bossFill.style.width = `${Math.max(0, game.boss.hp / game.boss.maxHp * 100)}%`;
    ui.boss.classList.toggle('show', game.boss.active && !game.boss.dead);
    ui.sound.textContent = audio && audio.muted ? '♪̸' : '♫';
    ui.music.textContent = audio && !audio.musicOn ? '♩̸' : '♪';
    ui.sound.setAttribute('aria-label', audio && audio.muted ? 'Turn sound on' : 'Mute sound');
    ui.music.setAttribute('aria-label', audio && !audio.musicOn ? 'Turn music on' : 'Turn music off');
  }

  function showOverlay(title, message, buttonText, kicker = 'A grand alchemical adventure') {
    ui.title.textContent = title;
    ui.text.textContent = message;
    ui.button.textContent = buttonText;
    const kickerNode = document.querySelector('.kicker');
    if (kickerNode) kickerNode.textContent = kicker;
    ui.overlay.classList.remove('hidden');
  }
  function hideOverlay() { ui.overlay.classList.add('hidden'); }
  function showToast(message, duration = 1.8) {
    ui.toast.textContent = message;
    ui.toast.classList.add('show');
    toastTimer = duration;
  }
  function clearKeys() { for (const key in keys) keys[key] = false; }

  function startGame() {
    if (game.state === 'paused') {
      game.state = 'playing'; hideOverlay(); return;
    }
    if (game.state === 'title' || game.state === 'gameover' || game.state === 'won') {
      const restored = game.state !== 'won' && restoreSavedRun();
      if (!restored) game = newGame();
      game.state = 'playing';
      game.player.invuln = Math.max(game.player.invuln, 1.5);
      if (audio) audio.unlock();
      hideOverlay();
      updateHud(true);
      if (restored) showToast('Waystone restored · continue your journey');
    }
  }
  ui.button.addEventListener('click', startGame);
  ui.sound.addEventListener('click', () => { if (audio) { audio.unlock(); audio.setMuted(!audio.muted); updateHud(true); } });
  ui.music.addEventListener('click', () => { if (audio) { audio.unlock(); audio.setMusic(!audio.musicOn); updateHud(true); } });
  ui.pause.addEventListener('click', () => pauseGame());
  ui.fullscreen.addEventListener('click', async () => {
    try {
      if (!document.fullscreenElement) await $('game-wrap').requestFullscreen();
      else await document.exitFullscreen();
    } catch (error) { showToast('Fullscreen is not available in this browser'); }
  });

  function pauseGame() {
    if (game.state !== 'playing') return;
    game.state = 'paused';
    clearKeys();
    showOverlay('Journey paused', 'The realms will wait. Catch your breath, alchemist. Your current realm and checkpoint are safe.', 'RESUME JOURNEY', 'REST AT THE WAYSTONE');
  }
  function requestJump() { if (game.state === 'playing') game.player.jumpBuffer = 0.17; }
  function throwPotion() {
    const p = game.player;
    if (game.state !== 'playing' || p.fireCooldown > 0 || game.potionCharges <= 0 || game.shots.length >= 5) return;
    game.potionCharges--;
    p.fireCooldown = 0.34;
    game.shots.push({ x: p.x + p.facing * 30, y: p.y - 68, vx: p.facing * (p.stormTimer > 0 ? 780 : 660), life: 1.65, spin: 0, damage: p.stormTimer > 0 ? 2 : 1 });
    burst(p.x + p.facing * 23, p.y - 68, '#d5a0ff', 7);
    if (audio) audio.sfx('potion');
    updateHud(true);
  }
  function activateDash() {
    const p = game.player;
    if (game.state !== 'playing' || p.dashCooldown > 0) return;
    p.dashTimer = 0.2;
    p.dashCooldown = 2.1;
    p.invuln = Math.max(p.invuln, 0.3);
    p.vx = p.facing * 860;
    burst(p.x, p.y - 42, '#9fe8dc', 10);
    if (audio) audio.sfx('dash');
  }
  function activateShield() {
    if (game.state !== 'playing' || game.shieldCharges <= 0) return;
    game.shieldCharges--;
    game.player.shieldTimer = 8.5;
    burst(game.player.x, game.player.y - 55, '#8ce9e7', 22);
    showToast('Aether Ward · protected for 8 seconds');
    if (audio) audio.sfx('power');
    updateHud(true);
  }
  function activateNova() {
    if (game.state !== 'playing' || game.novaCharges <= 0) return;
    game.novaCharges--;
    const p = game.player;
    for (const enemy of game.enemies) {
      if (!enemy.dead && Math.abs(enemy.x - p.x) < 430) {
        enemy.hp -= 2;
        enemy.hitFlash = 0.2;
        if (enemy.hp <= 0) { enemy.dead = true; game.score += 260; }
      }
    }
    if (game.boss.active && !game.boss.dead && Math.abs(game.boss.x - p.x) < 520) {
      game.boss.hp = Math.max(0, game.boss.hp - 2);
      game.boss.hitFlash = 0.22;
      if (game.boss.hp === 0) defeatBoss();
    }
    burst(p.x, p.y - 40, '#b9a0ff', 48);
    game.shake = 10;
    showToast('ARCANE NOVA!');
    if (audio) audio.sfx('nova');
    updateHud(true);
  }
  function keyDown(event) {
    const code = event.code;
    if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(code)) event.preventDefault();
    if (keys[code]) return;
    keys[code] = true;
    if (game.state === 'playing') {
      if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') requestJump();
      if (code === 'KeyX' || code === 'KeyK') throwPotion();
      if (code === 'KeyC') activateDash();
      if (code === 'KeyV') activateShield();
      if (code === 'KeyZ') activateNova();
      if (code === 'Escape' || code === 'KeyP') pauseGame();
    } else if ((code === 'Escape' || code === 'KeyP') && game.state === 'paused') {
      startGame();
    } else if (code === 'KeyR' && (game.state === 'gameover' || game.state === 'won')) {
      startGame();
    }
  }
  function keyUp(event) { keys[event.code] = false; }
  window.addEventListener('keydown', keyDown, { passive: false });
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', clearKeys);
  document.querySelectorAll('.touch-btn').forEach(button => {
    const code = button.dataset.key;
    const down = event => {
      event.preventDefault();
      button.classList.add('active');
      if (!keys[code]) {
        keys[code] = true;
        if (code === 'Space') requestJump();
        else if (code === 'KeyX') throwPotion();
        else if (code === 'KeyC') activateDash();
        else if (code === 'KeyV') activateShield();
        else if (code === 'KeyZ') activateNova();
      }
      try { button.setPointerCapture(event.pointerId); } catch (_) {}
    };
    const up = event => { event.preventDefault(); button.classList.remove('active'); keys[code] = false; };
    button.addEventListener('pointerdown', down);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('lostpointercapture', up);
  });

  function burst(x, y, color, count = 8, force = 1) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (35 + Math.random() * 190) * force;
      game.particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 48, life: 0.38 + Math.random() * 0.5, maxLife: 0.88, color, size: 2 + Math.random() * 5 });
    }
  }
  function floatText(x, y, text, color = '#fff0be') {
    game.floatingText.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
  }

  function damage(source = 'hazard') {
    const p = game.player;
    if (p.invuln > 0 || game.state !== 'playing') return false;
    if (p.shieldTimer > 0) {
      p.invuln = Math.max(p.invuln, 0.28);
      burst(p.x, p.y - 46, '#8be8ef', 9);
      showToast('Ward absorbed the strike');
      return false;
    }
    game.hp = Math.max(0, game.hp - 1);
    p.invuln = 1.65;
    p.vy = -360;
    p.vx = -p.facing * 235;
    p.onGround = false;
    game.shake = 11;
    game.damageFlash = 0.32;
    burst(p.x, p.y - 50, '#ff8293', 18);
    floatText(p.x, p.y - 118, source === 'pit' ? 'FALL!' : 'OUCH!', '#ffb0b7');
    if (audio) audio.sfx('hit');
    updateHud(true);
    if (game.hp <= 0) {
      game.state = 'gameover';
      clearKeys();
      if (audio) audio.sfx('lose');
      showOverlay('The realms have claimed you', 'Your vitality is spent, but the waystone remembers your journey. Return stronger, use the Aether Ward before dangerous sections and save your Nova for crowded fights.', 'TRY AGAIN', 'THE JOURNEY IS NOT OVER');
    }
    return true;
  }

  function recoverFromPit() {
    const p = game.player;
    if (game.state !== 'playing') return;
    if (!p.invuln) damage('pit');
    if (game.state !== 'playing') return;
    p.x = p.checkpointX;
    p.y = p.checkpointY;
    p.vx = 0; p.vy = 0; p.onGround = true; p.groundSurface = null;
    p.invuln = 2.0;
    game.camera = clamp(p.x - W * 0.37, 0, WORLD_WIDTH - W);
    game.shake = 5;
    burst(p.x, p.y - 25, '#b9eced', 16);
    showToast('Returned to the last waystone');
    updateHud(true);
  }

  function updateMovingPlatforms(dt) {
    for (const platform of game.movingPlatforms) {
      const oldX = platform.x, oldY = platform.y;
      platform.phase += dt * platform.speed;
      platform.x = platform.baseX + Math.sin(platform.phase) * platform.range;
      platform.y = platform.baseY + Math.sin(platform.phase * 0.83) * 13;
      if (game.player.onGround && game.player.groundSurface && game.player.groundSurface.id === platform.id) {
        game.player.x += platform.x - oldX;
        game.player.y += platform.y - oldY;
      }
    }
  }
  function allSurfaces() {
    const surfaces = [];
    for (const s of level.ground) surfaces.push(s);
    for (const p of game.platforms) if (p.active) surfaces.push(p);
    for (const p of game.movingPlatforms) if (p.active) surfaces.push(p);
    return surfaces;
  }
  function updatePlatforms(dt) {
    for (const platform of game.platforms) {
      if (platform.type === 'crumble' && platform.crumble > 0) {
        platform.crumble -= dt;
        if (platform.crumble <= 0) {
          platform.active = false;
          burst(platform.x + platform.w / 2, platform.y, '#d4b88e', 12);
        }
      }
    }
  }

  function updateHealingRegeneration(dt) {
    if (game.regenRemaining <= 0 || game.hp >= game.maxHp) return;
    game.regenRemaining = Math.max(0, game.regenRemaining - dt);
    game.regenTick += dt;
    let healed = 0;
    while (game.regenTick >= HERB_REGEN_INTERVAL && game.hp < game.maxHp) {
      game.regenTick -= HERB_REGEN_INTERVAL;
      game.hp = Math.min(game.maxHp, game.hp + 1);
      healed++;
    }
    if (healed > 0) {
      burst(game.player.x, game.player.y - 65, '#95e8a7', 13);
      floatText(game.player.x, game.player.y - 118, `+${healed} REGEN`, '#b8ffc5');
      if (audio) audio.sfx('heal');
      updateHud(true);
    }
    if (game.regenRemaining <= 0) game.regenTick = 0;
  }

  function updatePlayer(dt) {
    const p = game.player;
    const left = !!(keys.ArrowLeft || keys.KeyA);
    const right = !!(keys.ArrowRight || keys.KeyD);
    const axis = (right ? 1 : 0) - (left ? 1 : 0);
    const sprint = !!(keys.ShiftLeft || keys.ShiftRight);
    const onIce = p.onGround && p.groundSurface && p.groundSurface.type === 'ice';
    const targetSpeed = (sprint ? 405 : 310) * axis;
    const accel = p.onGround ? (onIce ? 660 : 2350) : 1420;
    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      p.vx = p.facing * 860;
    } else {
      p.vx = axis ? approach(p.vx, targetSpeed, accel * dt) : approach(p.vx, 0, (onIce ? 390 : 2100) * dt);
    }
    if (axis) p.facing = axis;
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.shieldTimer = Math.max(0, p.shieldTimer - dt);
    p.stormTimer = Math.max(0, p.stormTimer - dt);
    p.hazardCooldown = Math.max(0, p.hazardCooldown - dt);
    p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
    if (p.onGround) p.coyote = 0.13;
    else p.coyote = Math.max(0, p.coyote - dt);

    if (p.jumpBuffer > 0) {
      if (p.onGround || p.coyote > 0) {
        p.vy = -770;
        p.onGround = false;
        p.groundSurface = null;
        p.coyote = 0;
        p.jumpBuffer = 0;
        p.doubleUsed = false;
        burst(p.x, p.y - 5, '#e9f5ef', 7);
        if (audio) audio.sfx('jump');
      } else if (p.doubleJump && !p.doubleUsed) {
        p.vy = -690;
        p.doubleUsed = true;
        p.jumpBuffer = 0;
        burst(p.x, p.y - 25, '#b3a4ff', 13);
        if (audio) audio.sfx('double');
      }
    }

    const oldFoot = p.y;
    const oldBottom = p.y;
    p.x = clamp(p.x + p.vx * dt, PLAYER_HALF, WORLD_WIDTH - PLAYER_HALF);
    p.vy = Math.min(1180, p.vy + GRAVITY * dt);
    p.y += p.vy * dt;
    p.onGround = false;
    p.groundSurface = null;
    let landing = null;
    if (p.vy >= 0) {
      for (const surface of allSurfaces()) {
        if (!overlaps(p.x - PLAYER_HALF, p.x + PLAYER_HALF, surface.x, surface.x + surface.w)) continue;
        const crossedTop = oldFoot <= surface.y + 5 && p.y >= surface.y;
        if (crossedTop && (!landing || surface.y < landing.y)) landing = surface;
      }
    }
    if (landing) {
      p.landingSpeed = p.vy;
      p.y = landing.y;
      p.vy = 0;
      p.onGround = true;
      p.groundSurface = landing;
      p.doubleUsed = false;
      if (landing.type === 'bounce') {
        p.vy = -900; p.onGround = false; p.groundSurface = null;
        burst(p.x, p.y, '#8fe5c4', 14);
        if (audio) audio.sfx('double');
      }
      if (landing.type === 'crumble' && landing.crumble === 0) landing.crumble = 0.82;

    }
    if (!p.onGround && oldBottom === p.y) p.landingSpeed = 0;
    if (p.y > H + 145) { recoverFromPit(); return; }

    // Checkpoint waystones restore one heart and set a safe respawn anchor.
    for (const flag of game.flags) {
      if (!flag.active && p.x >= flag.x && p.onGround && Math.abs(p.y - FLOOR) < 3) {
        flag.active = true;
        p.checkpointX = flag.x + 28;
        p.checkpointY = FLOOR;
        const healed = game.hp < game.maxHp;
        if (healed) game.hp = Math.min(game.maxHp, game.hp + 1);
        game.potionCharges = Math.min(9, game.potionCharges + 1);
        game.score += 300;
        burst(flag.x, FLOOR - 82, '#9debd1', 24);
        floatText(flag.x, FLOOR - 115, 'WAYSTONE +300', '#b8f5d6');
        showToast(healed ? 'Waystone lit · +1 vitality · +1 potion' : 'Waystone lit · +1 potion');
        if (audio) audio.sfx('checkpoint');
        saveRun();
        updateHud(true);
      }
    }

    // Spikes, toxic leaks and timed vents are independent hazards with a shared grace timer.
    if (p.hazardCooldown <= 0 && p.invuln <= 0) {
      for (const hazard of game.spikes) {
        if (p.onGround && overlaps(p.x - PLAYER_HALF + 4, p.x + PLAYER_HALF - 4, hazard.x, hazard.x + hazard.w) && p.y >= FLOOR - 2) {
          damage('spikes'); p.hazardCooldown = 0.6; break;
        }
      }
      if (p.hazardCooldown <= 0) {
        for (const vent of game.vents) {
          const phase = (game.time + vent.phase) % 3.2;
          const active = vent.kind === 'lava' ? phase < 1.05 : phase > 1.45 && phase < 2.45;
          if (!active || !p.onGround) continue;
          if (overlaps(p.x - PLAYER_HALF, p.x + PLAYER_HALF, vent.x, vent.x + vent.w) && p.y >= FLOOR - 2) {
            damage(vent.kind === 'poison' ? 'poison' : 'flare'); p.hazardCooldown = 0.75; break;
          }
        }
      }
    }
  }

  function updatePickups() {
    const p = game.player;
    for (const coin of game.coins) {
      if (coin.got) continue;
      if (Math.abs(p.x - coin.x) < 29 && Math.abs((p.y - 60) - coin.y) < 38) {
        coin.got = true; game.coinsCollected++; game.score += 100; game.shards += coin.value;
        burst(coin.x, coin.y, '#ffdc76', 11); if (audio) audio.sfx('coin');
      }
    }
    for (const item of game.potions) {
      if (item.got) continue;
      if (Math.abs(p.x - item.x) < 30 && Math.abs((p.y - 43) - item.y) < 44) {
        item.got = true; game.potionCharges = Math.min(12, game.potionCharges + 2); game.score += 180;
        burst(item.x, item.y, '#dba4ff', 15); floatText(item.x, item.y - 22, '+2 POTIONS', '#e1c1ff');
        showToast('Alchemy flask · +2 potions'); if (audio) audio.sfx('power');
      }
    }
    for (const item of game.healingItems) {
      if (item.got) continue;
      if (Math.abs(p.x - item.x) >= 34 || Math.abs((p.y - 53) - item.y) >= 48) continue;
      let healed = 0;
      let message = '';
      let color = '#ff9eb4';
      if (item.type === 'smallHeart') {
        if (game.hp >= game.maxHp) continue;
        const before = game.hp; game.hp = Math.min(game.maxHp, game.hp + 1); healed = game.hp - before;
        message = `+${healed} HEART`; color = '#ff9eb4';
      } else if (item.type === 'goldenHeart') {
        if (game.hp >= game.maxHp) continue;
        const before = game.hp; game.hp = Math.min(game.maxHp, game.hp + 2); healed = game.hp - before;
        message = `+${healed} GOLDEN HEARTS`; color = '#ffe08a';
      } else if (item.type === 'healingPotion') {
        if (game.hp >= game.maxHp) continue;
        const before = game.hp; game.hp = Math.min(game.maxHp, game.hp + 2); healed = game.hp - before;
        message = `+${healed} HEALTH`; color = '#ffb4a7';
      } else if (item.type === 'mysticHerb') {
        game.regenRemaining = Math.min(20, game.regenRemaining + 12);
        message = 'MYSTIC REGEN · 12s'; color = '#a8f0ad';
      } else if (item.type === 'ancientHeart') {
        if (game.maxHp >= MAX_HEALTH_CAP && game.hp >= game.maxHp) continue;
        if (game.maxHp < MAX_HEALTH_CAP) {
          game.maxHp++;
          game.hp = Math.min(game.maxHp, game.hp + 1);
          healed = 1; message = `MAX VITALITY +1 · ${game.maxHp} HEARTS`; color = '#ffe6a0';
        } else {
          const before = game.hp; game.hp = Math.min(game.maxHp, game.hp + 1); healed = game.hp - before;
          message = `+${healed} ANCIENT HEART`; color = '#ffe6a0';
        }
      }
      item.got = true; game.score += item.type === 'ancientHeart' ? 1200 : 350;
      burst(item.x, item.y, color, item.type === 'ancientHeart' ? 34 : 20);
      floatText(item.x, item.y - 28, message, color);
      showToast(message, 2.2);
      if (audio) audio.sfx(item.type === 'ancientHeart' ? 'maxhealth' : item.type === 'mysticHerb' ? 'power' : 'heal');
      updateHud(true);
    }
    for (const item of game.powerups) {
      if (item.got) continue;
      if (Math.abs(p.x - item.x) < 33 && Math.abs((p.y - 53) - item.y) < 45) {
        item.got = true; game.score += 500; game.shards += 3;
        if (item.type === 'double') { p.doubleJump = true; showToast('Skystep boots · Double jump unlocked'); }
        if (item.type === 'shield') { game.shieldCharges = Math.min(5, game.shieldCharges + 1); showToast('Aether Ward crystal · Press V to activate'); }
        if (item.type === 'nova') { game.novaCharges = Math.min(5, game.novaCharges + 1); showToast('Nova shard · Press Z for an area burst'); }
        if (item.type === 'storm') { p.stormTimer = 16; showToast('Storm infusion · Potion damage doubled'); }
        burst(item.x, item.y, item.type === 'double' ? '#a6e8d4' : '#d3a5ff', 25);
        floatText(item.x, item.y - 30, 'RELIC FOUND', '#ffe4a8'); if (audio) audio.sfx('power');
      }
    }
    updateHud();
  }

  function enemyY(enemy) {
    return enemy.type === 'bat' ? enemy.baseY + Math.sin(game.time * 2.6 + enemy.phase) * 35 : FLOOR;
  }
  function updateEnemies(dt, oldPlayerFoot) {
    const p = game.player;
    for (const enemy of game.enemies) {
      if (enemy.dead) continue;
      enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
      enemy.x += enemy.dir * enemy.speed * dt;
      if (enemy.x < enemy.min) { enemy.x = enemy.min; enemy.dir = 1; }
      if (enemy.x > enemy.max) { enemy.x = enemy.max; enemy.dir = -1; }
      enemy.y = enemyY(enemy);
      const eHalf = enemy.type === 'bat' ? 25 : 24;
      const eTop = enemy.type === 'bat' ? enemy.y - 30 : enemy.y - 34;
      const eBottom = enemy.type === 'bat' ? enemy.y + 18 : enemy.y + 4;
      const hit = overlaps(p.x - PLAYER_HALF + 3, p.x + PLAYER_HALF - 3, enemy.x - eHalf, enemy.x + eHalf) && p.y > eTop && p.y - PLAYER_HEIGHT < eBottom;
      if (!hit) continue;
      const stomping = p.vy > 90 && oldPlayerFoot <= eTop + 18;
      if (stomping || p.dashTimer > 0) {
        enemy.hp -= 1;
        enemy.hitFlash = 0.22;
        if (enemy.hp <= 0) {
          enemy.dead = true; p.vy = -490; p.onGround = false; game.score += 260;
          burst(enemy.x, enemy.y - 10, enemy.type === 'ember' ? '#ff9c6c' : '#a8e99b', 17);
          if (audio) audio.sfx('stomp');
        } else {
          p.vy = -370; p.onGround = false; burst(enemy.x, enemy.y - 10, '#ffcf91', 8);
        }
      } else if (p.invuln <= 0) damage(enemy.type === 'ember' ? 'ember' : 'monster');
    }
  }

  function updateBoss(dt, oldPlayerFoot) {
    const boss = game.boss;
    const p = game.player;
    if (!boss.active && p.x > 22300) {
      boss.active = true; game.bossEncountered = true;
      showToast('THE ANCIENT WARDEN AWAKENS!', 3);
      if (audio) audio.sfx('boss');
    }
    if (!boss.active || boss.dead) return;
    boss.phase += dt * 2.2;
    boss.hitFlash = Math.max(0, boss.hitFlash - dt);
    boss.x += boss.dir * boss.speed * dt;
    if (boss.x < 22820) boss.dir = 1;
    if (boss.x > 23200) boss.dir = -1;
    boss.fireCooldown -= dt;
    if (boss.fireCooldown <= 0) {
      const angle = Math.atan2((p.y - 65) - (boss.y - 88), p.x - boss.x);
      game.hostileShots.push({ x: boss.x - 40, y: boss.y - 92, vx: Math.cos(angle) * 295, vy: Math.sin(angle) * 295, life: 3.1, phase: 0 });
      boss.fireCooldown = 2.2;
    }
    const bossLeft = boss.x - 54, bossRight = boss.x + 54, bossTop = FLOOR - 145;
    const collides = overlaps(p.x - PLAYER_HALF, p.x + PLAYER_HALF, bossLeft, bossRight) && p.y > bossTop && p.y - PLAYER_HEIGHT < FLOOR;
    if (collides) {
      const stomping = p.vy > 80 && oldPlayerFoot <= bossTop + 22;
      if (stomping) {
        boss.hp = Math.max(0, boss.hp - 1); boss.hitFlash = 0.25; p.vy = -560; p.onGround = false;
        burst(boss.x, bossTop + 15, '#e8cb9b', 22); if (audio) audio.sfx('boss');
        if (boss.hp === 0) defeatBoss();
      } else if (p.invuln <= 0) damage('guardian');
    }
  }
  function defeatBoss() {
    const boss = game.boss;
    if (boss.dead) return;
    boss.dead = true; boss.hp = 0; game.bossDefeated = true; game.score += 5000;
    burst(boss.x, boss.y - 80, '#ffe1a0', 70, 1.45);
    floatText(boss.x, boss.y - 175, 'WARDEN DEFEATED!', '#ffe8a9');
    showToast('The guardian falls. The Sky Gate is open!', 3.1);
    saveRun();
    if (audio) audio.sfx('win');
    updateHud(true);
  }

  function updateProjectiles(dt) {
    for (const shot of game.shots) {
      shot.x += shot.vx * dt; shot.life -= dt; shot.spin += dt * 12;
      for (const enemy of game.enemies) {
        if (enemy.dead) continue;
        const y = enemyY(enemy) - (enemy.type === 'bat' ? 3 : 8);
        if (Math.abs(shot.x - enemy.x) < 34 && Math.abs(shot.y - y) < (enemy.type === 'bat' ? 44 : 39)) {
          enemy.hp -= shot.damage; enemy.hitFlash = 0.22; shot.life = 0;
          if (enemy.hp <= 0) { enemy.dead = true; game.score += 260; burst(enemy.x, y, '#c8a1ff', 18); }
          else burst(enemy.x, y, '#ffe3a8', 9);
          break;
        }
      }
      const boss = game.boss;
      if (shot.life > 0 && boss.active && !boss.dead && Math.abs(shot.x - boss.x) < 68 && Math.abs(shot.y - (FLOOR - 88)) < 92) {
        boss.hp = Math.max(0, boss.hp - shot.damage); boss.hitFlash = 0.22; shot.life = 0;
        burst(shot.x, shot.y, '#d5a4ff', 12);
        if (boss.hp <= 0) defeatBoss();
      }
    }
    game.shots = game.shots.filter(s => s.life > 0 && s.x > game.camera - 140 && s.x < game.camera + W + 140);

    for (const shot of game.hostileShots) {
      shot.x += shot.vx * dt; shot.y += shot.vy * dt; shot.life -= dt; shot.phase += dt * 8;
      if (Math.abs(shot.x - game.player.x) < 25 && Math.abs(shot.y - (game.player.y - 52)) < 35) {
        if (game.player.invuln <= 0) damage('warden bolt');
        shot.life = 0;
      }
    }
    game.hostileShots = game.hostileShots.filter(s => s.life > 0 && s.x > game.camera - 200 && s.x < game.camera + W + 200 && s.y > -50 && s.y < H + 50);
  }

  function updateParticles(dt) {
    for (const particle of game.particles) {
      particle.x += particle.vx * dt; particle.y += particle.vy * dt;
      particle.vy += 470 * dt; particle.life -= dt;
    }
    game.particles = game.particles.filter(p => p.life > 0);
    for (const t of game.floatingText) { t.y -= 35 * dt; t.life -= dt; }
    game.floatingText = game.floatingText.filter(t => t.life > 0);
  }

  function update(dt) {
    if (game.state !== 'playing') return;
    game.time += dt; game.animTime += dt;
    const previousFoot = game.player.y;
    updateMovingPlatforms(dt);
    updatePlatforms(dt);
    updatePlayer(dt);
    if (game.state !== 'playing') return;
    updatePickups();
    updateHealingRegeneration(dt);
    updateEnemies(dt, previousFoot);
    updateBoss(dt, previousFoot);
    updateProjectiles(dt);
    updateParticles(dt);

    const targetCamera = clamp(game.player.x - W * 0.38, 0, WORLD_WIDTH - W);
    game.camera += (targetCamera - game.camera) * Math.min(1, dt * 6.8);
    game.camera = clamp(game.camera, 0, WORLD_WIDTH - W);
    game.damageFlash = Math.max(0, game.damageFlash - dt);
    game.shake = Math.max(0, game.shake - dt * 28);
    if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) ui.toast.classList.remove('show'); }

    const goalX = WORLD_WIDTH - 108;
    if (game.player.x >= goalX) {
      if (game.bossDefeated) {
        game.state = 'won';
        const treasureBonus = (game.coins.length - game.coinsCollected) * 15;
        game.score += treasureBonus;
        updateHud(true); clearKeys(); clearSavedRun();
        if (audio) audio.sfx('win');
        showOverlay('The Four Realms are free!', `You crossed all four realms, restored the sky gate and defeated the Ancient Warden. Final score: ${game.score.toLocaleString()}. The alchemist's legend will be remembered.`, 'PLAY AGAIN', 'THE CURSE IS BROKEN');
      } else {
        game.player.x = goalX - 12;
        if (game.time - lastCheckpointToastAt > 2.5) { showToast('The Sky Gate is sealed · Defeat the Warden!', 2.2); lastCheckpointToastAt = game.time; }
      }
    }
    const newBiome = currentBiomeAt(game.player.x);
    if (newBiome !== game.biome) {
      game.biome = newBiome;
      showToast(`REALM ${['I','II','III','IV'][newBiome]} · ${BIOMES[newBiome].name}`, 2.5);
      if (audio) audio.sfx('power');
      updateHud(true);
    }
    updateHud();
  }

  function roundedRect(x, y, w, h, r, fill, stroke) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
  }
  function biomeForWorldX(x) { return BIOMES[currentBiomeAt(x)]; }

  function drawBackground() {
    const biomeIndex = currentBiomeAt(game.camera + W * 0.5);
    const biome = BIOMES[biomeIndex];
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, biome.sky[0]); sky.addColorStop(0.57, biome.sky[1]); sky.addColorStop(1, biome.sky[2]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    const ambient = ctx.createRadialGradient(W * 0.72, H * 0.18, 8, W * 0.72, H * 0.18, W * 0.68);
    ambient.addColorStop(0, biomeIndex === 1 ? '#a7d6ff30' : '#fff4c044'); ambient.addColorStop(1, '#00000000');
    ctx.fillStyle = ambient; ctx.fillRect(0, 0, W, H);

    if (biomeIndex === 1) {
      for (let i = 0; i < 45; i++) {
        const sx = ((i * 97 - game.camera * 0.08) % (W + 50) + W + 50) % (W + 50);
        const sy = 30 + ((i * 53) % 390);
        ctx.globalAlpha = 0.22 + Math.sin(game.time * 2 + i) * 0.08;
        ctx.fillStyle = i % 2 ? '#b7dfff' : '#e6baff'; ctx.beginPath(); ctx.arc(sx, sy, 1.2 + (i % 3), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      const sunX = 980 - (game.camera * 0.035 % 400);
      ctx.fillStyle = biomeIndex === 2 ? '#ffdb9b99' : '#ffe8b6a8';
      ctx.beginPath(); ctx.arc(sunX, 122, 52, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff5d9aa'; ctx.beginPath(); ctx.arc(sunX - 10, 111, 21, 0, Math.PI * 2); ctx.fill();
    }

    // Distant mountains, cave columns or floating ruins create realm-specific silhouettes.
    ctx.fillStyle = biome.far;
    ctx.beginPath(); ctx.moveTo(0, 420);
    for (let x = -110; x <= W + 180; x += 170) {
      const wx = x + game.camera * 0.14;
      const ridge = 320 + Math.sin(wx * 0.006 + biomeIndex) * 34;
      ctx.lineTo(x, ridge); ctx.lineTo(x + 74, ridge - (biomeIndex === 1 ? 110 : 83));
      ctx.lineTo(x + 146, ridge + 12);
    }
    ctx.lineTo(W, 560); ctx.lineTo(0, 560); ctx.closePath(); ctx.fill();
    ctx.fillStyle = biome.mid;
    ctx.beginPath(); ctx.moveTo(0, 490);
    for (let x = -100; x <= W + 130; x += 120) {
      const wx = x + game.camera * 0.25;
      const ridge = 406 + Math.sin(wx * 0.01 + biomeIndex * 1.7) * 22;
      ctx.lineTo(x, ridge); ctx.lineTo(x + 58, ridge - (biomeIndex === 3 ? 60 : 48));
    }
    ctx.lineTo(W, 590); ctx.lineTo(0, 590); ctx.closePath(); ctx.fill();

    // Distant silhouettes and atmospheric bands.
    if (biomeIndex === 0) {
      for (let i = 0; i < 22; i++) {
        const x = ((i * 78 - game.camera * 0.36) % (W + 130) + W + 130) % (W + 130) - 65;
        const h = 95 + (i * 19 % 95);
        ctx.fillStyle = i % 2 ? '#315f4d' : '#3b6d58';
        ctx.fillRect(x - 7, 460 - h * 0.38, 14, h * 0.75);
        ctx.beginPath(); ctx.moveTo(x, 460 - h); ctx.lineTo(x - 44, 460 - h * 0.18); ctx.lineTo(x + 44, 460 - h * 0.18); ctx.closePath(); ctx.fill();
      }
    } else if (biomeIndex === 1) {
      for (let i = 0; i < 14; i++) {
        const x = ((i * 113 - game.camera * 0.32) % (W + 100) + W + 100) % (W + 100) - 50;
        ctx.fillStyle = '#6ca2bb77'; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 22, 145 + (i % 4) * 28); ctx.lineTo(x - 17, 178 + (i % 3) * 24); ctx.closePath(); ctx.fill();
      }
    } else if (biomeIndex === 2) {
      for (let i = 0; i < 12; i++) {
        const x = ((i * 132 - game.camera * 0.29) % (W + 120) + W + 120) % (W + 120) - 60;
        ctx.fillStyle = '#51374488'; ctx.fillRect(x, 360 - (i % 3) * 18, 18, 110);
        ctx.fillStyle = '#ffbf6d55'; ctx.fillRect(x + 5, 365 - (i % 3) * 18, 4, 58);
      }
    } else {
      for (let i = 0; i < 10; i++) {
        const x = ((i * 155 - game.camera * 0.28) % (W + 150) + W + 150) % (W + 150) - 75;
        ctx.fillStyle = '#554b6e99'; ctx.fillRect(x, 344 - (i % 3) * 25, 22, 128);
        ctx.fillStyle = '#b9a98b99'; ctx.fillRect(x - 8, 337 - (i % 3) * 25, 38, 9);
        ctx.fillStyle = '#8f7896'; ctx.fillRect(x - 5, 390 - (i % 3) * 25, 32, 6);
      }
    }

    const mist = ctx.createLinearGradient(0, 470, 0, H);
    mist.addColorStop(0, '#ffffff00'); mist.addColorStop(1, biomeIndex === 2 ? '#ff9d5d18' : '#dff8f033');
    ctx.fillStyle = mist; ctx.fillRect(0, 430, W, H - 430);

    // Subtle realm particles: fireflies, cave motes, drifting embers and sky-ruin dust.
    const moteColors = biomeIndex === 1 ? ['#a8eaff', '#d5b8ff'] : biomeIndex === 2 ? ['#ffc078', '#ff8c5b'] : biomeIndex === 3 ? ['#f7dca5', '#d8b2f0'] : ['#e2f5a4', '#ffe3a0'];
    for (let i = 0; i < 28; i++) {
      const x = ((i * 83 + game.time * (biomeIndex === 2 ? -17 : 9) - game.camera * 0.18) % (W + 80) + W + 80) % (W + 80) - 40;
      const y = 150 + ((i * 67 + Math.sin(game.time * 0.7 + i) * 30) % 360);
      const alpha = 0.22 + (Math.sin(game.time * 2.1 + i * 1.7) + 1) * 0.16;
      ctx.globalAlpha = alpha; ctx.fillStyle = moteColors[i % moteColors.length];
      ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(x, y, 1.3 + (i % 3) * .55, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;
  }

  function drawGround() {
    for (const segment of level.ground) {
      if (segment.x + segment.w < game.camera - 50 || segment.x > game.camera + W + 50) continue;
      const x = segment.x, y = segment.y, b = BIOMES[segment.biome];
      ctx.fillStyle = b.soil; ctx.fillRect(x, y, segment.w, segment.h);
      ctx.fillStyle = b.grass; ctx.fillRect(x, y, segment.w, 17);
      ctx.fillStyle = b.accent; ctx.globalAlpha = 0.6; ctx.fillRect(x, y, segment.w, 3); ctx.globalAlpha = 1;
      for (let px = x + 12; px < x + segment.w - 8; px += 42) {
        ctx.fillStyle = segment.biome === 1 ? '#27304d' : segment.biome === 2 ? '#382b32' : '#76543e';
        ctx.fillRect(px, y + 27, 25, 9); ctx.fillRect(px + 7, y + 45, 22, 11);
        ctx.fillStyle = '#ffffff12'; ctx.fillRect(px + 3, y + 29, 10, 2);
      }
      for (let px = x + 26; px < x + segment.w; px += 83) {
        ctx.fillStyle = b.accent; ctx.globalAlpha = 0.72;
        ctx.fillRect(px, y - 5, 3, 8); ctx.fillRect(px + 8, y - 3, 2, 6); ctx.globalAlpha = 1;
      }
    }
    for (const platform of game.platforms) {
      if (!platform.active || platform.x + platform.w < game.camera - 40 || platform.x > game.camera + W + 40) continue;
      drawPlatform(platform);
    }
    for (const platform of game.movingPlatforms) {
      if (platform.x + platform.w < game.camera - 40 || platform.x > game.camera + W + 40) continue;
      drawPlatform(platform);
    }
    for (const pit of level.pits) {
      if (pit.x + pit.w < game.camera - 40 || pit.x > game.camera + W + 40) continue;
      const biome = BIOMES[pit.biome];
      ctx.fillStyle = pit.biome === 2 ? '#551d25' : pit.biome === 1 ? '#11182f' : pit.biome === 3 ? '#28213a' : '#183c49';
      ctx.fillRect(pit.x, FLOOR, pit.w, H - FLOOR + 40);
      ctx.fillStyle = biome.accent;
      for (let x = pit.x + 5; x < pit.x + pit.w - 3; x += 25) {
        const wave = Math.sin(game.time * 3 + x) * 3;
        ctx.globalAlpha = 0.48; ctx.beginPath(); ctx.ellipse(x, FLOOR + 34 + wave, 10, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      }
    }
  }
  function drawPlatform(p) {
    const biome = BIOMES[p.biome] || BIOMES[0];
    const palette = p.type === 'bounce' ? ['#497e71','#a8e5bf'] : p.type === 'ice' ? ['#547c9e','#b7edf5'] : p.type === 'crumble' ? ['#79624f','#e0c18c'] : p.type === 'moving' ? ['#52617f','#c2b8ed'] : p.type === 'stone' ? ['#5e6673','#c4d0d0'] : [biome.soil, biome.accent];
    roundedRect(p.x, p.y, p.w, p.h, 5, palette[0], '#ffffff22');
    roundedRect(p.x + 2, p.y - 4, p.w - 4, 8, 4, palette[1], '#ffffff44');
    ctx.fillStyle = '#11182744';
    for (let x = p.x + 14; x < p.x + p.w - 12; x += 34) ctx.fillRect(x, p.y + 8, 14, 4);
    if (p.type === 'bounce') {
      ctx.strokeStyle = '#d0f9df'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x + p.w / 2, p.y - 4, 15, Math.PI, 0); ctx.stroke();
    }
    if (p.type === 'ice') { ctx.fillStyle = '#ffffff80'; ctx.fillRect(p.x + 10, p.y + 1, p.w * 0.32, 2); }
    if (p.type === 'crumble' && p.crumble > 0) {
      ctx.strokeStyle = '#ffe1a1'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p.x + p.w * .45, p.y + 2); ctx.lineTo(p.x + p.w * .55, p.y + 15); ctx.lineTo(p.x + p.w * .65, p.y + 5); ctx.stroke();
    }
  }

  function drawDecorations() {
    for (const d of level.decorations) {
      if (d.x < game.camera - 70 || d.x > game.camera + W + 70) continue;
      const b = BIOMES[d.biome];
      const s = d.scale;
      ctx.save(); ctx.translate(d.x, d.y); ctx.scale(s, s);
      if (d.biome === 0) {
        if (d.type === 0 || d.type === 3) {
          ctx.fillStyle = '#654a35'; ctx.fillRect(-5, -55, 10, 55);
          ctx.fillStyle = d.type === 0 ? '#2f6950' : '#3e7755'; ctx.beginPath(); ctx.arc(0, -59, 23, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#75a86a'; ctx.beginPath(); ctx.arc(-8, -68, 11, 0, Math.PI * 2); ctx.fill();
        } else if (d.type === 1) {
          ctx.fillStyle = '#eadfc4'; ctx.fillRect(-3, -17, 6, 17); ctx.fillStyle = '#c66e66'; ctx.beginPath(); ctx.arc(0, -17, 12, Math.PI, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffe6b7'; ctx.fillRect(-5, -22, 3, 3);
        } else { ctx.fillStyle = '#b6cf7a'; ctx.fillRect(-2, -13, 3, 13); ctx.fillRect(5, -9, 2, 9); }
      } else if (d.biome === 1) {
        ctx.fillStyle = '#526485'; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-5, -62 - d.type * 5); ctx.lineTo(8, -20); ctx.lineTo(15, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#a7e8ef'; ctx.globalAlpha = .7; ctx.beginPath(); ctx.moveTo(-4, -25); ctx.lineTo(-5, -58); ctx.lineTo(3, -28); ctx.closePath(); ctx.fill();
      } else if (d.biome === 2) {
        ctx.fillStyle = '#463440'; ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(-13, -14 - d.type * 2); ctx.lineTo(-3, -10); ctx.lineTo(7, -21 - (d.type % 2) * 4); ctx.lineTo(21, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ff9862'; ctx.globalAlpha = .65; ctx.fillRect(-5, -8, 3, 6); ctx.fillRect(10, -13, 3, 7);
      } else {
        ctx.fillStyle = '#796f82'; ctx.fillRect(-8, -42, 16, 42); ctx.fillStyle = '#c2b08e'; ctx.fillRect(-13, -46, 26, 7); ctx.fillStyle = '#50475e'; ctx.fillRect(-11, -22, 22, 5);
        ctx.fillStyle = '#f4d89b'; ctx.globalAlpha = .45; ctx.fillRect(-5, -38, 3, 17);
      }
      ctx.restore();
    }
    for (const flag of game.flags) {
      if (flag.x < game.camera - 80 || flag.x > game.camera + W + 80) continue;
      ctx.fillStyle = '#574b43'; ctx.fillRect(flag.x, FLOOR - 102, 6, 102);
      ctx.fillStyle = flag.active ? '#96f0cd' : '#e4c17c'; ctx.beginPath(); ctx.moveTo(flag.x + 6, FLOOR - 98); ctx.quadraticCurveTo(flag.x + 40, FLOOR - 88, flag.x + 48, FLOOR - 76); ctx.lineTo(flag.x + 6, FLOOR - 63); ctx.closePath(); ctx.fill();
      ctx.shadowColor = flag.active ? '#7ef3c9' : '#f5d899'; ctx.shadowBlur = flag.active ? 18 : 7; ctx.fillStyle = flag.active ? '#a6f3d4' : '#e7cc91'; ctx.beginPath(); ctx.arc(flag.x + 3, FLOOR - 107, 8, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    }
    const goalX = WORLD_WIDTH - 160;
    if (goalX > game.camera - 120 && goalX < game.camera + W + 120) {
      ctx.fillStyle = '#514655'; ctx.fillRect(goalX, FLOOR - 178, 14, 178);
      ctx.fillStyle = game.bossDefeated ? '#ffdc8f' : '#777384'; ctx.beginPath(); ctx.moveTo(goalX + 14, FLOOR - 172); ctx.lineTo(goalX + 120, FLOOR - 145); ctx.lineTo(goalX + 14, FLOOR - 116); ctx.closePath(); ctx.fill();
      ctx.shadowColor = game.bossDefeated ? '#ffdb8e' : '#a9a7be'; ctx.shadowBlur = 18; ctx.fillStyle = game.bossDefeated ? '#fff1b8' : '#a7a6bb'; ctx.beginPath(); ctx.arc(goalX + 7, FLOOR - 183, 12, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      if (!game.bossDefeated) { ctx.fillStyle = '#241c31aa'; ctx.fillRect(goalX + 12, FLOOR - 160, 10, 160); }
    }
  }

  function drawHazards() {
    for (const zone of game.spikes) {
      if (zone.x + zone.w < game.camera - 30 || zone.x > game.camera + W + 30) continue;
      const b = BIOMES[currentBiomeAt(zone.x)];
      for (let x = zone.x; x < zone.x + zone.w; x += 20) {
        ctx.fillStyle = '#202a37'; ctx.beginPath(); ctx.moveTo(x, FLOOR); ctx.lineTo(x + 10, FLOOR - 28); ctx.lineTo(x + 20, FLOOR); ctx.closePath(); ctx.fill();
        ctx.fillStyle = b.accent; ctx.globalAlpha = .7; ctx.fillRect(x + 9, FLOOR - 20, 2, 8); ctx.globalAlpha = 1;
      }
    }
    for (const vent of game.vents) {
      if (vent.x + vent.w < game.camera - 30 || vent.x > game.camera + W + 30) continue;
      const phase = (game.time + vent.phase) % 3.2;
      const active = vent.kind === 'lava' ? phase < 1.05 : phase > 1.45 && phase < 2.45;
      ctx.fillStyle = vent.kind === 'lava' ? '#4e2728' : '#35464c';
      roundedRect(vent.x, FLOOR - 10, vent.w, 12, 5, ctx.fillStyle, '#ffffff22');
      ctx.fillStyle = vent.kind === 'lava' ? '#ff8d52' : '#93d9b9';
      for (let x = vent.x + 10; x < vent.x + vent.w - 5; x += 18) {
        ctx.beginPath(); ctx.arc(x, FLOOR - 7, 3, 0, Math.PI * 2); ctx.fill();
      }
      if (active) {
        ctx.save(); ctx.globalAlpha = .8;
        const beam = ctx.createLinearGradient(0, FLOOR - 150, 0, FLOOR - 9);
        beam.addColorStop(0, '#ffffff00'); beam.addColorStop(.35, vent.kind === 'lava' ? '#ff9a55cc' : '#a8f4dbaa'); beam.addColorStop(1, '#ffffff00');
        ctx.fillStyle = beam; ctx.fillRect(vent.x + 8, FLOOR - (vent.kind === 'lava' ? 150 : 112), vent.w - 16, vent.kind === 'lava' ? 145 : 108);
        ctx.restore();
      }
    }
  }

  function drawCoins() {
    for (const coin of game.coins) {
      if (coin.got || coin.x < game.camera - 30 || coin.x > game.camera + W + 30) continue;
      const y = coin.y + Math.sin(game.time * 4.1 + coin.phase) * 5;
      ctx.save(); ctx.translate(coin.x, y); ctx.scale(.7 + Math.abs(Math.sin(game.time * 5.4 + coin.phase)) * .3, 1);
      ctx.shadowColor = '#ffd76b'; ctx.shadowBlur = 13; ctx.fillStyle = '#a75c23'; ctx.beginPath(); ctx.ellipse(0, 0, 12, 17, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffdc73'; ctx.beginPath(); ctx.ellipse(0, -1, 8, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff2bd'; ctx.fillRect(-3, -9, 3, 8); ctx.fillStyle = '#d28a2f'; ctx.fillRect(2, 3, 3, 5); ctx.restore();
    }
  }
  function drawPotionItems() {
    for (const item of game.potions) {
      if (item.got || item.x < game.camera - 35 || item.x > game.camera + W + 35) continue;
      const y = item.y + Math.sin(game.time * 3 + item.phase) * 5;
      ctx.save(); ctx.translate(item.x, y); ctx.shadowColor = '#cc8fff'; ctx.shadowBlur = 18;
      ctx.fillStyle = '#934fc5'; ctx.beginPath(); ctx.moveTo(-7, -10); ctx.lineTo(-6, -24); ctx.lineTo(6, -24); ctx.lineTo(7, -10); ctx.lineTo(13, 10); ctx.quadraticCurveTo(0, 20, -13, 10); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0; ctx.fillStyle = '#eac7ff'; ctx.fillRect(-5, -28, 10, 6); ctx.fillStyle = '#fff'; ctx.fillRect(-5, -8, 4, 11); ctx.restore();
    }
  }
  function drawPowerups() {
    for (const item of game.powerups) {
      if (item.got || item.x < game.camera - 45 || item.x > game.camera + W + 45) continue;
      const y = item.y + Math.sin(game.time * 2.9 + item.phase) * 8;
      const colors = { double: '#81e3b7', shield: '#7cdeed', nova: '#b99aff', storm: '#ffd37a' };
      const color = colors[item.type] || '#fff';
      ctx.save(); ctx.translate(item.x, y); ctx.rotate(game.time * .55);
      ctx.shadowColor = color; ctx.shadowBlur = 22; ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(19, 0); ctx.lineTo(0, 24); ctx.lineTo(-19, 0); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0; ctx.fillStyle = '#fff9e9'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#fff3d0'; ctx.font = '900 9px system-ui'; ctx.textAlign = 'center'; ctx.fillText(item.type === 'double' ? 'BOOTS' : item.type.toUpperCase(), item.x, y + 40);
    }
  }

  function drawHealingItems() {
    for (const item of game.healingItems) {
      if (item.got || item.x < game.camera - 50 || item.x > game.camera + W + 50) continue;
      const bob = Math.sin(game.time * 3.2 + item.phase) * 5;
      const y = item.y + bob;
      const palettes = {
        smallHeart: { glow: '#ff7f9b', body: '#ec557b', light: '#ffd7e0', label: 'HEART' },
        goldenHeart: { glow: '#ffd66f', body: '#d99b38', light: '#fff0b4', label: 'GOLD HEART' },
        healingPotion: { glow: '#ff927f', body: '#dc584d', light: '#ffe0c7', label: 'HEAL POTION' },
        mysticHerb: { glow: '#8ee7a2', body: '#399b65', light: '#d9ffb9', label: 'MYSTIC HERB' },
        ancientHeart: { glow: '#f7d98c', body: '#b58a48', light: '#fff5ce', label: 'ANCIENT HEART' }
      };
      const palette = palettes[item.type] || palettes.smallHeart;
      ctx.save(); ctx.translate(item.x, y);
      ctx.globalAlpha = .92 + Math.sin(game.time * 5 + item.phase) * .08;
      ctx.shadowColor = palette.glow; ctx.shadowBlur = item.type === 'ancientHeart' ? 28 : 18;
      if (item.type === 'smallHeart' || item.type === 'goldenHeart' || item.type === 'ancientHeart') {
        const scale = item.type === 'ancientHeart' ? 1.2 : item.type === 'goldenHeart' ? 1.05 : .88;
        ctx.scale(scale, scale);
        ctx.beginPath(); ctx.moveTo(0, 16); ctx.bezierCurveTo(-8, 9, -19, 1, -16, -9); ctx.bezierCurveTo(-13, -21, -1, -21, 0, -10); ctx.bezierCurveTo(5, -22, 18, -19, 17, -7); ctx.bezierCurveTo(17, 2, 8, 10, 0, 16); ctx.closePath();
        ctx.fillStyle = palette.body; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = palette.light; ctx.stroke();
        ctx.shadowBlur = 0; ctx.fillStyle = '#ffffffaa'; ctx.beginPath(); ctx.ellipse(-7, -10, 3, 5, -.5, 0, Math.PI * 2); ctx.fill();
        if (item.type === 'ancientHeart') { ctx.strokeStyle = '#fff2bc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -2, 25, 0, Math.PI * 2); ctx.stroke(); }
      } else if (item.type === 'healingPotion') {
        ctx.fillStyle = '#8a3d43'; ctx.fillRect(-6, -21, 12, 9); ctx.fillRect(-9, -13, 18, 7);
        ctx.fillStyle = palette.body; ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(-13, 10); ctx.quadraticCurveTo(0, 22, 13, 10); ctx.lineTo(8, -8); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = palette.light; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = palette.light; ctx.fillRect(-2, -3, 4, 12); ctx.fillRect(-6, 1, 12, 4);
      } else if (item.type === 'mysticHerb') {
        ctx.strokeStyle = '#287b4e'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 17); ctx.quadraticCurveTo(-2, 0, 0, -17); ctx.stroke();
        ctx.fillStyle = palette.body; ctx.beginPath(); ctx.ellipse(-9, 1, 8, 13, -.75, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(9, -9, 8, 13, .75, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = palette.light; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-14, -4); ctx.lineTo(-3, 5); ctx.moveTo(4, -14); ctx.lineTo(14, -3); ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 1; ctx.fillStyle = '#fff4dc'; ctx.font = '900 8px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(palette.label, item.x, y + 34);
    }
  }

  function drawEnemy(enemy) {
    if (enemy.x < game.camera - 90 || enemy.x > game.camera + W + 90) return;
    const y = enemyY(enemy);
    ctx.save(); ctx.translate(enemy.x, y); if (enemy.dir < 0) ctx.scale(-1, 1);
    if (enemy.hitFlash > 0) ctx.globalAlpha = .55 + Math.sin(game.time * 40) * .35;
    if (enemy.type === 'bat') {
      const flap = Math.sin(game.time * 15 + enemy.phase) * 12;
      ctx.fillStyle = '#272b4b'; ctx.beginPath(); ctx.moveTo(-7, -3); ctx.quadraticCurveTo(-40, -26 - flap, -34, 11); ctx.quadraticCurveTo(-17, 4, -5, 13); ctx.lineTo(7, 13); ctx.quadraticCurveTo(19, 3, 34, 11); ctx.quadraticCurveTo(40, -25 + flap, 7, -3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8775b7'; ctx.beginPath(); ctx.ellipse(0, 3, 14, 19, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffdc9b'; ctx.fillRect(-5, -3, 3, 4); ctx.fillRect(4, -3, 3, 4);
    } else if (enemy.type === 'ember') {
      ctx.fillStyle = '#492a36'; ctx.beginPath(); ctx.ellipse(0, 3, 25, 22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#dc6b43'; ctx.beginPath(); ctx.moveTo(-22, 8); ctx.quadraticCurveTo(-34, -18, -8, -30); ctx.quadraticCurveTo(3, -42, 18, -20); ctx.quadraticCurveTo(34, 8, 20, 18); ctx.quadraticCurveTo(0, 27, -22, 8); ctx.fill();
      ctx.fillStyle = '#ffe6a0'; ctx.fillRect(-9, -8, 5, 6); ctx.fillRect(7, -8, 5, 6); ctx.fillStyle = '#532638'; ctx.fillRect(-5, 5, 11, 4);
      ctx.fillStyle = '#ffb66a'; ctx.beginPath(); ctx.moveTo(-12, -28); ctx.lineTo(-16, -42); ctx.lineTo(-4, -34); ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = '#244537'; ctx.beginPath(); ctx.ellipse(0, 22, 23, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = game.biome === 1 ? '#5792ad' : '#4c9b60';
      ctx.beginPath(); ctx.moveTo(-24, 16); ctx.quadraticCurveTo(-30, -5, -12, -18); ctx.quadraticCurveTo(0, -28, 15, -16); ctx.quadraticCurveTo(29, -3, 22, 17); ctx.quadraticCurveTo(0, 29, -24, 16); ctx.fill();
      ctx.fillStyle = '#a8e6a0'; ctx.beginPath(); ctx.ellipse(-8, -9, 8, 5, -.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#193b34'; ctx.fillRect(-9, 1, 4, 7); ctx.fillRect(7, 1, 4, 7); ctx.fillStyle = '#f5f4d5'; ctx.fillRect(-8, 1, 2, 2); ctx.fillRect(8, 1, 2, 2);
    }
    ctx.restore();
  }

  function drawBoss() {
    const boss = game.boss;
    if (!boss.active || boss.dead || boss.x < game.camera - 180 || boss.x > game.camera + W + 180) return;
    ctx.save(); ctx.translate(boss.x, boss.y); if (boss.dir < 0) ctx.scale(-1, 1);
    const glow = ctx.createRadialGradient(0, -85, 12, 0, -85, 120);
    glow.addColorStop(0, '#e9bd8c33'); glow.addColorStop(1, '#e9bd8c00'); ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -85, 120, 0, Math.PI * 2); ctx.fill();
    if (boss.hitFlash > 0) ctx.globalAlpha = .6 + Math.sin(game.time * 55) * .35;
    // Ancient stone guardian body and layered armor.
    ctx.fillStyle = '#292f45'; ctx.beginPath(); ctx.roundRect(-48, -133, 96, 132, 23); ctx.fill();
    ctx.fillStyle = '#777a84'; ctx.beginPath(); ctx.roundRect(-42, -145, 84, 58, 20); ctx.fill();
    ctx.fillStyle = '#aa9b83'; ctx.beginPath(); ctx.moveTo(-42, -128); ctx.lineTo(-58, -111); ctx.lineTo(-50, -80); ctx.lineTo(-35, -92); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(42, -128); ctx.lineTo(58, -111); ctx.lineTo(50, -80); ctx.lineTo(35, -92); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d1b58a'; ctx.beginPath(); ctx.moveTo(-30, -147); ctx.lineTo(-22, -177); ctx.lineTo(-7, -154); ctx.lineTo(9, -181); ctx.lineTo(26, -147); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f5a46f'; ctx.shadowColor = '#ff9d63'; ctx.shadowBlur = 18; ctx.fillRect(-23, -125, 12, 8); ctx.fillRect(12, -125, 12, 8); ctx.shadowBlur = 0;
    ctx.fillStyle = '#42465a'; ctx.fillRect(-35, -58, 25, 58); ctx.fillRect(10, -58, 25, 58);
    ctx.fillStyle = '#b2a184'; ctx.fillRect(-40, -6, 35, 7); ctx.fillRect(5, -6, 35, 7);
    ctx.fillStyle = '#9d8061'; ctx.fillRect(-8, -102, 16, 40); ctx.fillStyle = '#f6d18d'; ctx.fillRect(-4, -94, 8, 23);
    ctx.restore();
  }

  function drawPlayer() {
    const p = game.player;
    const moving = Math.abs(p.vx) > 18;
    const sprinting = Math.abs(p.vx) > 350;
    const direction = p.facing > 0 ? 'E' : 'W';
    const action = !moving || !p.onGround ? 'idle' : (sprinting ? 'run' : 'walk');
    let frames = spriteData.animations[`side_${action}_${direction}`];
    if (!frames || !frames.length) frames = spriteData.animations[`side_idle_${direction}`] || [];
    const frameName = frames.length ? frames[Math.floor(game.animTime * (action === 'run' ? 13 : action === 'walk' ? 9 : 2)) % frames.length] : null;
    const entry = frameName && spriteData.frames[frameName];
    const bob = p.onGround ? 0 : Math.sin(game.animTime * 12) * 1.5;
    ctx.fillStyle = '#101b28a8'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 2, 29, 7, 0, 0, Math.PI * 2); ctx.fill();
    if (p.invuln > 0 && Math.floor(game.time * 17) % 2 === 0) ctx.globalAlpha = .46;
    if (p.shieldTimer > 0) {
      ctx.save(); ctx.globalAlpha = .4 + Math.sin(game.time * 7) * .12; ctx.strokeStyle = '#93e9ed'; ctx.lineWidth = 4; ctx.shadowColor = '#8de2ed'; ctx.shadowBlur = 19;
      ctx.beginPath(); ctx.ellipse(p.x, p.y - 53, 35, 62, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    if (entry && spriteReady()) {
      const frame = entry.frame, source = entry.spriteSourceSize, size = entry.sourceSize, pivot = entry.pivot;
      const originX = p.x - size.w * pivot.x * SPRITE_SCALE;
      const originY = p.y - size.h * pivot.y * SPRITE_SCALE + bob;
      ctx.drawImage(sprite, frame.x, frame.y, frame.w, frame.h,
        originX + source.x * SPRITE_SCALE, originY + source.y * SPRITE_SCALE,
        frame.w * SPRITE_SCALE, frame.h * SPRITE_SCALE);
    } else {
      ctx.fillStyle = '#785a43'; ctx.fillRect(p.x - 16, p.y - 73, 32, 63);
      ctx.fillStyle = '#d3a66c'; ctx.beginPath(); ctx.arc(p.x, p.y - 82, 16, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (p.stormTimer > 0) {
      ctx.strokeStyle = '#f4d58caa'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y - 57, 47 + Math.sin(game.time * 8) * 4, 0, Math.PI * 2); ctx.stroke();
    }
  }
  function drawShots() {
    for (const shot of game.shots) {
      ctx.save(); ctx.translate(shot.x, shot.y); ctx.rotate(shot.spin);
      ctx.shadowColor = '#c37eff'; ctx.shadowBlur = 18; ctx.fillStyle = '#a761dc'; ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0; ctx.fillStyle = '#f7eaff'; ctx.beginPath(); ctx.arc(-4, -4, 4, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    for (const shot of game.hostileShots) {
      ctx.save(); ctx.translate(shot.x, shot.y); ctx.rotate(shot.phase);
      ctx.shadowColor = '#ff925f'; ctx.shadowBlur = 18; ctx.fillStyle = '#fa8156'; ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(10, 0); ctx.lineTo(0, 11); ctx.lineTo(-10, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffe7a8'; ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }
  function drawParticles() {
    for (const particle of game.particles) {
      ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife); ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
    }
    ctx.globalAlpha = 1;
    for (const t of game.floatingText) {
      ctx.globalAlpha = Math.max(0, t.life / t.maxLife); ctx.font = '1000 15px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#101827'; ctx.strokeText(t.text, t.x, t.y); ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = false;
    drawBackground();
    ctx.save();
    if (game.shake > 0) ctx.translate((Math.random() - .5) * game.shake, (Math.random() - .5) * game.shake);
    ctx.translate(-game.camera, 0);
    drawGround(); drawDecorations(); drawHazards(); drawCoins(); drawPotionItems(); drawPowerups(); drawHealingItems();
    for (const enemy of game.enemies) if (!enemy.dead) drawEnemy(enemy);
    drawBoss(); drawShots(); drawPlayer(); drawParticles();
    ctx.restore();

    // Atmospheric vignette and edge lighting keep the playfield readable.
    const vignette = ctx.createRadialGradient(W / 2, H / 2, 180, W / 2, H / 2, 850);
    vignette.addColorStop(0, '#00000000'); vignette.addColorStop(1, '#10162c48');
    ctx.fillStyle = vignette; ctx.fillRect(0, 0, W, H);
    const topGlow = ctx.createLinearGradient(0, 0, 0, 130); topGlow.addColorStop(0, '#07152333'); topGlow.addColorStop(1, '#07152300');
    ctx.fillStyle = topGlow; ctx.fillRect(0, 0, W, 130);
    if (game.damageFlash > 0) { ctx.fillStyle = `rgba(255,65,83,${Math.min(.25, game.damageFlash * .6)})`; ctx.fillRect(0, 0, W, H); }
  }

  function frame(now) {
    const dt = Math.min(.034, Math.max(0, (now - lastTime) / 1000 || 0));
    lastTime = now;
    try {
      update(dt);
      render();
    } catch (error) {
      console.error('Game loop error:', error);
      if (!fatalErrorShown) {
        fatalErrorShown = true; game.state = 'paused'; clearKeys();
        showOverlay('A safe pause was triggered', 'The game detected an unexpected issue. Reload this page to start a clean run. Your browser and save data are safe.', 'RELOAD GAME', 'RECOVERY MODE');
        ui.button.onclick = () => window.location.reload();
      }
    }
    animationFrame = window.requestAnimationFrame(frame);
  }

  // Small, read-only test surface exposed only by opening index.html?test=1.
  if (testMode) {
    window.__GAME_TEST__ = {
      snapshot: () => ({ state: game.state, hp: game.hp, maxHp: game.maxHp, x: game.player.x, y: game.player.y,
        camera: game.camera, onGround: game.player.onGround, groundType: game.player.groundSurface ? game.player.groundSurface.type : 'ground', coins: game.coinsCollected, totalCoins: game.coins.length, potions: game.potionCharges,
        potionItems: game.potions.filter(p => !p.got).length, healingItemsLeft: game.healingItems.filter(item => !item.got).length,
        healingItems: game.healingItems.map(item => ({ id: item.id, type: item.type, x: item.x, got: item.got })),
        regenRemaining: game.regenRemaining, regenTick: game.regenTick, shieldCharges: game.shieldCharges, novaCharges: game.novaCharges,
        doubleJump: game.player.doubleJump, doubleUsed: game.player.doubleUsed, biome: game.biome, worldWidth: WORLD_WIDTH,
        enemies: game.enemies.filter(e => !e.dead).length, shots: game.shots.length, stormTimer: game.player.stormTimer, dashTimer: game.player.dashTimer,
        spikeCount: game.spikes.length, ventCount: game.vents.length, movingPlatformCount: game.movingPlatforms.length, bossHp: game.boss.hp, bossActive: game.boss.active,
        bossDefeated: game.bossDefeated, powerupsLeft: game.powerups.filter(p => !p.got).length, checkpointX: game.player.checkpointX, audioState: audio && audio.ctx ? audio.ctx.state : 'not-created', muted: audio ? audio.muted : true, musicOn: audio ? audio.musicOn : false }),
      start: startGame,
      jump: () => { const p = game.player; if (p.onGround || p.coyote > 0) { p.vy = -770; p.onGround = false; p.groundSurface = null; p.coyote = 0; p.doubleUsed = false; } else if (p.doubleJump && !p.doubleUsed) { p.vy = -690; p.doubleUsed = true; } },
      step: (dt = 1 / 60, frames = 1) => { for (let i = 0; i < Math.max(1, Math.min(120, frames | 0)); i++) update(clamp(dt, 0, 0.034)); },
      teleport: (x, y = FLOOR) => { game.player.x = x; game.player.y = y; game.player.vx = 0; game.player.vy = 0; game.player.onGround = true; game.player.invuln = 0; game.camera = clamp(x - W * .38, 0, WORLD_WIDTH - W); updateHud(true); },
      damage: () => damage('test'),
      setVitals: (hp, maxHp = game.maxHp) => { game.maxHp = clamp(maxHp, 5, MAX_HEALTH_CAP); game.hp = clamp(hp, 0, game.maxHp); updateHud(true); },
      clearRegen: () => { game.regenRemaining = 0; game.regenTick = 0; updateHud(true); },
      setSavedRunForTest: data => { savedRun = data; },
      collect: (type, x = game.player.x, y = game.player.y - 55) => {
        const point = { x, y };
        if (type === 'coin') game.coins.push({ ...point, got: false, phase: 0, value: 1 });
        else if (type === 'potion') game.potions.push({ ...point, got: false, phase: 0 });
        else if (['smallHeart','goldenHeart','healingPotion','mysticHerb','ancientHeart'].includes(type)) game.healingItems.push({ ...point, id: `test-${type}-${game.healingItems.length}`, got: false, phase: 0, type });
        else game.powerups.push({ ...point, got: false, phase: 0, type });
        updatePickups();
      },
      defeatBoss: () => defeatBoss(),
      setBossHp: hp => { game.boss.hp = Math.max(0, hp); game.boss.active = true; game.boss.dead = false; updateHud(true); },
      clearShield: () => { game.player.shieldTimer = 0; },
      save: saveRun,
      restore: restoreSavedRun,
      setState: state => { game.state = state; if (state === 'playing') hideOverlay(); }
    };
  }

  sprite.addEventListener('error', () => console.warn('Character sprite missing; vector fallback is enabled.'));
  window.addEventListener('beforeunload', () => {
    window.cancelAnimationFrame(animationFrame);
    if (audio) audio.dispose();
  });
  if (savedRun) {
    ui.title.textContent = 'Welcome back, alchemist';
    ui.text.textContent = 'A waystone is holding your last safe checkpoint. Continue your journey through the four realms, or finish the quest and return to the title after victory.';
    ui.button.textContent = 'CONTINUE JOURNEY';
    const kickerNode = document.querySelector('.kicker');
    if (kickerNode) kickerNode.textContent = 'YOUR JOURNEY HAS BEEN SAVED';
  }
  updateHud(true);
  lastTime = performance.now();
  animationFrame = window.requestAnimationFrame(frame);
})();

(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const STAR_LAYERS = [
    { count: 110, speed: 18, sizeMin: 0.4, sizeMax: 1.0, alphaMin: 0.25, alphaMax: 0.55 },
    { count: 70, speed: 46, sizeMin: 0.8, sizeMax: 1.5, alphaMin: 0.4, alphaMax: 0.8 },
    { count: 35, speed: 95, sizeMin: 1.3, sizeMax: 2.2, alphaMin: 0.6, alphaMax: 1.0 },
  ];
  let width = 0;
  let height = 0;
  let dpr = 1;
  let stars = [];
  let nebulae = [];
  let galaxies = [];
  let planets = [];
  let lastTime = 0;
  let elapsedTime = 0;
  let isPlaying = false;
  let isPaused = false;

  // Player state (astronaut riding a glowing comet)
  const player = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    targetX: 0,
    targetY: 0,
    angle: 0,
    tilt: 0,
    cometRadius: 22,
    hitboxRadius: 17, // Slightly smaller than visual for fair collisions
    invulnTimer: 0,
    usePointer: false,
  };

  // Phase 7: Obstacles & collision feedback state
  const MAX_OBSTACLES = 5;
  const obstacles = [];
  let obstacleSpawnTimer = 0;
  let screenShake = 0;
  let hitFlash = 0;

  const keys = new Set();
  const joystick = { active: false, pointerId: null, dx: 0, dy: 0 };
  const particles = [];
  const MAX_PARTICLES = 180;
  const cometTrail = [];
  const MAX_TRAIL = 18;
  let particleTimer = 0;

  // Phase 6: Collectible space samples state
  const LEVEL1_SAMPLE_COUNT = 10;
  const SAMPLE_TYPES = [
    { name: "crystal", points: 10, radius: 13, color: "#6ef3ff", glow: "rgba(110, 243, 255, 0.65)", rgb: "110, 243, 255" },
    { name: "orb", points: 20, radius: 12, color: "#ffd86b", glow: "rgba(255, 216, 107, 0.65)", rgb: "255, 216, 107" },
    { name: "star", points: 35, radius: 14, color: "#ff86e2", glow: "rgba(255, 134, 226, 0.7)", rgb: "255, 134, 226" },
  ];
  const samples = [];
  const collectEffects = [];
  const floatingTexts = [];
  let score = 0;
  let collectedCount = 0;
  let level = 1;
  let gameTimer = 0;
  let lastDisplayedSecond = -1;
  let sampleSpawnTimer = 0;

  function createStars() {
    stars = [];
    for (const layer of STAR_LAYERS) {
      for (let i = 0; i < layer.count; i++) {
        stars.push({
          x: Math.random() * width,
          y: Math.random() * height,
          radius: layer.sizeMin + Math.random() * (layer.sizeMax - layer.sizeMin),
          baseAlpha: layer.alphaMin + Math.random() * (layer.alphaMax - layer.alphaMin),
          speed: layer.speed * (0.85 + Math.random() * 0.3),
          twinkleSpeed: Math.random() * 1.6 + 0.5,
          twinklePhase: Math.random() * Math.PI * 2,
          color: Math.random() < 0.16 ? "#b8d4ff" : Math.random() < 0.09 ? "#ffe7c2" : "#ffffff",
        });
      }
    }
  }

  // Phase 12, 13, 14 & 15: Level 2 environment, moving blockers, difficulty & lives state
  const LEVEL2_SAMPLE_COUNT = 12;
  const LEVEL2_TIME_LIMIT = 60;
  const MAX_LIVES = 3;
  const LEVEL2_DEBRIS_COUNT = 7;
  const LEVEL2_MINE_COUNT = 4;
  const spaceDebris = [];
  const plasmaMines = [];
  const movingBlockers = [];
  let lives = MAX_LIVES;

  function getDifficultyMultiplier() {
    if (level < 2) return 1;
    const progress = collectedCount / Math.max(1, LEVEL2_SAMPLE_COUNT);
    return 1.15 + progress * 0.5; // Smoothly scales 1.15x -> 1.65x
  }

  function createNebulae() {
    const palettes =
      level >= 2
        ? [
            ["rgba(190, 56, 88, 0.18)", "rgba(84, 16, 46, 0.06)"],
            ["rgba(214, 108, 42, 0.14)", "rgba(92, 34, 12, 0.05)"],
            ["rgba(148, 48, 178, 0.14)", "rgba(54, 16, 78, 0.05)"],
            ["rgba(220, 74, 126, 0.12)", "rgba(72, 18, 42, 0.04)"],
          ]
        : [
            ["rgba(92, 62, 185, 0.16)", "rgba(38, 18, 92, 0.06)"],
            ["rgba(28, 118, 186, 0.14)", "rgba(12, 48, 96, 0.05)"],
            ["rgba(162, 64, 152, 0.12)", "rgba(56, 18, 72, 0.04)"],
            ["rgba(44, 168, 162, 0.11)", "rgba(14, 58, 68, 0.04)"],
          ];
    nebulae = Array.from({ length: 5 }, (_, i) => {
      const palette = palettes[i % palettes.length];
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        radius: Math.max(width, height) * (0.22 + Math.random() * 0.16),
        speed: 6 + Math.random() * 6,
        colorInner: palette[0],
        colorMid: palette[1],
      };
    });
  }

  function createGalaxies() {
    galaxies = Array.from({ length: 3 }, () => ({
      x: Math.random() * width,
      y: height * (0.12 + Math.random() * 0.76),
      radiusX: 48 + Math.random() * 44,
      radiusY: 16 + Math.random() * 14,
      tilt: (Math.random() - 0.5) * 0.85,
      speed: 3 + Math.random() * 3,
      hue: Math.random() < 0.5 ? "180, 210, 255" : "230, 195, 255",
      alpha: 0.22 + Math.random() * 0.14,
    }));
  }

  function createPlanets() {
    const presets = [
      { radius: 42, c1: "#ffd7a8", c2: "#c26b4a", c3: "#3a1c28", ring: true, ringColor: "rgba(255, 224, 185, 0.38)", speed: 20 },
      { radius: 28, c1: "#9ce8ff", c2: "#2e7ab8", c3: "#0c224a", ring: false, speed: 14 },
      { radius: 60, c1: "#d2b5ff", c2: "#6b43a8", c3: "#1d103b", ring: true, ringColor: "rgba(200, 175, 255, 0.28)", speed: 10 },
    ];
    planets = presets.map((preset, idx) => ({
      ...preset,
      x: width * (0.22 + idx * 0.34),
      y: height * (0.2 + ((idx * 0.29) % 0.62)),
      ringTilt: -0.26 + idx * 0.16,
    }));
  }

  function resizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (player.x === 0 && player.y === 0) {
      player.x = width * 0.38;
      player.y = height * 0.5;
      player.targetX = player.x;
      player.targetY = player.y;
    } else {
      player.x = Math.max(56, Math.min(width - 56, player.x));
      player.y = Math.max(76, Math.min(height - 46, player.y));
    }

    createStars();
    createNebulae();
    createGalaxies();
    createPlanets();
  }

  function spawnCometParticle() {
    if (particles.length >= MAX_PARTICLES) return;
    const spread = (Math.random() - 0.5) * 20;
    const speed = 70 + Math.random() * 110;
    const isCyan = Math.random() < 0.55;
    particles.push({
      x: player.x - 20 + (Math.random() - 0.5) * 8,
      y: player.y + spread * 0.7,
      vx: -speed - Math.max(0, player.vx * 0.15),
      vy: (Math.random() - 0.5) * 45 - player.vy * 0.12,
      radius: Math.random() * 3.8 + 1.2,
      life: 0,
      maxLife: 0.38 + Math.random() * 0.42,
      color: isCyan ? "110, 215, 255" : Math.random() < 0.6 ? "255, 190, 95" : "255, 255, 255",
    });
  }

  function updatePlayer(dt) {
    const accel = 1850;
    const maxSpeed = 520;
    const drag = 5.2;

    let inputX = 0;
    let inputY = 0;

    if (keys.has("ArrowLeft") || keys.has("KeyA")) inputX -= 1;
    if (keys.has("ArrowRight") || keys.has("KeyD")) inputX += 1;
    if (keys.has("ArrowUp") || keys.has("KeyW")) inputY -= 1;
    if (keys.has("ArrowDown") || keys.has("KeyS")) inputY += 1;

    if (joystick.active) {
      inputX += joystick.dx;
      inputY += joystick.dy;
    }

    if (inputX !== 0 || inputY !== 0) {
      const len = Math.hypot(inputX, inputY);
      if (len > 1) {
        inputX /= len;
        inputY /= len;
      }

      // Apply smooth acceleration
      player.vx += inputX * accel * dt;
      player.vy += inputY * accel * dt;
    }

    // Apply smooth space drag (exponential decay)
    const damping = Math.exp(-drag * dt);
    player.vx *= damping;
    player.vy *= damping;

    // Clamp to max speed
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > maxSpeed) {
      const scale = maxSpeed / speed;
      player.vx *= scale;
      player.vy *= scale;
    }

    // Move player
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Smooth boundary clamping with soft velocity stop
    const marginX = 56;
    const marginTop = 76;
    const marginBottom = 46;

    if (player.x < marginX) {
      player.x = marginX;
      player.vx = Math.max(0, player.vx);
    } else if (player.x > width - marginX) {
      player.x = width - marginX;
      player.vx = Math.min(0, player.vx);
    }

    if (player.y < marginTop) {
      player.y = marginTop;
      player.vy = Math.max(0, player.vy);
    } else if (player.y > height - marginBottom) {
      player.y = height - marginBottom;
      player.vy = Math.min(0, player.vy);
    }

    // Subtle banking tilt based on vertical velocity
    const targetTilt = Math.max(-0.28, Math.min(0.28, player.vy * 0.0006));
    player.tilt += (targetTilt - player.tilt) * (1 - Math.exp(-10 * dt));

    // Record glowing comet ribbon trail
    cometTrail.unshift({ x: player.x, y: player.y });
    if (cometTrail.length > MAX_TRAIL) {
      cometTrail.pop();
    }

    // Spawn trailing ember/spark particles
    particleTimer += dt;
    const emitInterval = 0.014;
    while (particleTimer >= emitInterval) {
      particleTimer -= emitInterval;
      spawnCometParticle();
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.radius *= 0.985;
    }
  }

  function updateEnvironment(dt) {
    const speedFactor = isPlaying ? 1.35 : 0.75;

    for (const neb of nebulae) {
      neb.x -= neb.speed * speedFactor * dt;
      if (neb.x + neb.radius < 0) {
        neb.x = width + neb.radius;
        neb.y = Math.random() * height;
      }
    }

    for (const gal of galaxies) {
      gal.x -= gal.speed * speedFactor * dt;
      if (gal.x + gal.radiusX * 1.6 < 0) {
        gal.x = width + gal.radiusX * 1.6;
        gal.y = height * (0.12 + Math.random() * 0.76);
      }
    }

    for (const planet of planets) {
      planet.x -= planet.speed * speedFactor * dt;
      const pad = planet.radius * 2.2;
      if (planet.x + pad < 0) {
        planet.x = width + pad;
        planet.y = height * (0.15 + Math.random() * 0.7);
      }
    }

    for (const star of stars) {
      star.twinklePhase += star.twinkleSpeed * dt;
      star.x -= star.speed * speedFactor * dt;
      if (star.x < -4) {
        star.x = width + 4;
        star.y = Math.random() * height;
      }
    }
  }

  function spawnSample() {
    const type = SAMPLE_TYPES[Math.floor(Math.random() * SAMPLE_TYPES.length)];
    const marginX = 72;
    const marginY = 92;
    let x = marginX + Math.random() * Math.max(40, width - marginX * 2);
    let y = marginY + Math.random() * Math.max(40, height - marginY - 56);

    // Avoid spawning right on top of the player
    if (Math.hypot(x - player.x, y - player.y) < 110) {
      x = player.x < width * 0.5 ? width * 0.72 : width * 0.28;
    }

    samples.push({
      x,
      y,
      baseY: y,
      type,
      phase: Math.random() * Math.PI * 2,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 1.4),
      scale: 0,
    });
  }

  // Phase 9: Web Audio synthesizer for space music & SFX
  const audio = {
    ctx: null,
    masterGain: null,
    musicGain: null,
    musicStarted: false,
    enabled: true,
    volume: 0.5,
  };

  function initAudio() {
    if (audio.ctx) {
      if (audio.ctx.state === "suspended") {
        audio.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    audio.ctx = new AudioCtx();
    audio.masterGain = audio.ctx.createGain();
    audio.masterGain.gain.value = audio.enabled ? audio.volume : 0;
    audio.masterGain.connect(audio.ctx.destination);

    startSpaceMusic();
  }

  function startSpaceMusic() {
    if (!audio.ctx || audio.musicStarted) return;
    audio.musicStarted = true;

    audio.musicGain = audio.ctx.createGain();
    audio.musicGain.gain.value = 0.14;
    audio.musicGain.connect(audio.masterGain);

    // Subtle deep-space ambient drone chord
    const freqs = [65.41, 98.0, 130.81, 196.0];
    freqs.forEach((freq, idx) => {
      const osc = audio.ctx.createOscillator();
      const filter = audio.ctx.createBiquadFilter();
      const gain = audio.ctx.createGain();

      osc.type = idx % 2 === 0 ? "sine" : "triangle";
      osc.frequency.value = freq;

      filter.type = "lowpass";
      filter.frequency.value = 260 + idx * 60;

      gain.gain.value = 0.18 / freqs.length;

      // Slow breathing LFO
      const lfo = audio.ctx.createOscillator();
      const lfoGain = audio.ctx.createGain();
      lfo.frequency.value = 0.08 + idx * 0.03;
      lfoGain.gain.value = 0.03;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      lfo.start();

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(audio.musicGain);
      osc.start();
    });
  }

  function playButtonSound() {
    if (!audio.enabled) return;
    initAudio();
    if (!audio.ctx) return;

    const now = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.07);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(audio.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  function playCollectSound(sampleTypeName) {
    if (!audio.enabled) return;
    initAudio();
    if (!audio.ctx) return;

    const now = audio.ctx.currentTime;
    const baseFreq = sampleTypeName === "star" ? 784 : sampleTypeName === "orb" ? 659 : 523;
    const notes = [baseFreq, baseFreq * 1.25, baseFreq * 1.5];

    notes.forEach((freq, i) => {
      const osc = audio.ctx.createOscillator();
      const gain = audio.ctx.createGain();
      const start = now + i * 0.045;
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);

      osc.connect(gain);
      gain.connect(audio.masterGain);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  function playImpactSound() {
    if (!audio.enabled) return;
    initAudio();
    if (!audio.ctx) return;

    const now = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(audio.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  function playVictorySound() {
    if (!audio.enabled) return;
    initAudio();
    if (!audio.ctx) return;

    const now = audio.ctx.currentTime;
    const fanfare = [523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((freq, i) => {
      const osc = audio.ctx.createOscillator();
      const gain = audio.ctx.createGain();
      const start = now + i * 0.09;
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.2, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);

      osc.connect(gain);
      gain.connect(audio.masterGain);
      osc.start(start);
      osc.stop(start + 0.45);
    });
  }

  function popHudPill(el) {
    const pill = el && el.closest(".hud-pill");
    if (!pill) return;
    pill.classList.remove("pop");
    void pill.offsetWidth;
    pill.classList.add("pop");
  }

  function triggerCollectAnimation(sample) {
    playCollectSound(sample.type.name);
    popHudPill(scoreValue);
    popHudPill(sampleCountValue);
    // Expanding glow ring
    collectEffects.push({
      x: sample.x,
      y: sample.y,
      radius: sample.type.radius,
      maxRadius: sample.type.radius * 4.2,
      life: 0,
      maxLife: 0.42,
      rgb: sample.type.rgb,
    });

    // Burst of glowing sparkles
    for (let i = 0; i < 14; i++) {
      const angle = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.35;
      const speed = 75 + Math.random() * 135;
      particles.push({
        x: sample.x,
        y: sample.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2 + Math.random() * 2.8,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.35,
        color: sample.type.rgb,
      });
    }

    // Floating score popup
    floatingTexts.push({
      x: sample.x,
      y: sample.y - 10,
      text: `+${sample.type.points}`,
      color: sample.type.color,
      life: 0,
      maxLife: 0.75,
    });
  }

  function spawnLevel1Samples() {
    samples.length = 0;
    const layout = [
      [0.24, 0.34, 0],
      [0.36, 0.24, 1],
      [0.50, 0.32, 0],
      [0.64, 0.24, 2],
      [0.78, 0.34, 0],
      [0.26, 0.66, 1],
      [0.42, 0.72, 0],
      [0.56, 0.62, 2],
      [0.70, 0.74, 1],
      [0.82, 0.56, 0],
    ];

    layout.forEach(([nx, ny, typeIdx], idx) => {
      const y = height * ny;
      samples.push({
        x: width * nx,
        y,
        baseY: y,
        type: SAMPLE_TYPES[typeIdx],
        phase: idx * 0.6,
        rotation: idx * 0.4,
        rotSpeed: (idx % 2 === 0 ? 1 : -1) * 1.4,
        scale: 0.2,
      });
    });
  }

  function spawnLevel2Samples() {
    samples.length = 0;
    // Tighter placements woven between blocker lanes for higher skill reward
    const layout = [
      [0.26, 0.24, 0],
      [0.34, 0.50, 2],
      [0.38, 0.78, 1],
      [0.47, 0.30, 1],
      [0.54, 0.50, 2],
      [0.58, 0.72, 0],
      [0.65, 0.26, 0],
      [0.72, 0.44, 1],
      [0.74, 0.76, 2],
      [0.82, 0.30, 1],
      [0.84, 0.54, 0],
      [0.82, 0.72, 2],
    ];

    layout.forEach(([nx, ny, typeIdx], idx) => {
      const y = height * ny;
      samples.push({
        x: width * nx,
        y,
        baseY: y,
        type: SAMPLE_TYPES[typeIdx],
        phase: idx * 0.55,
        rotation: idx * 0.45,
        rotSpeed: (idx % 2 === 0 ? 1 : -1) * 1.9,
        scale: 0.2,
      });
    });
  }

  function updateSamples(dt) {
    for (let i = samples.length - 1; i >= 0; i--) {
      const s = samples[i];
      s.phase += dt * 3.1;
      s.rotation += s.rotSpeed * dt;
      s.y = s.baseY + Math.sin(s.phase) * 7;
      s.scale = Math.min(1, s.scale + dt * 4.5);

      const dist = Math.hypot(player.x - s.x, player.y - s.y);
      if (dist < player.hitboxRadius + s.type.radius + 10) {
        score += s.type.points;
        collectedCount += 1;
        updateHud();
        triggerCollectAnimation(s);
        samples.splice(i, 1);

        const targetCount = level >= 2 ? LEVEL2_SAMPLE_COUNT : LEVEL1_SAMPLE_COUNT;
        if (collectedCount >= targetCount) {
          isPlaying = false;
          player.vx = 0;
          player.vy = 0;
          controlsHint.classList.add("hidden");
          showVictoryScreen();
        }
      }
    }

    for (let i = collectEffects.length - 1; i >= 0; i--) {
      const fx = collectEffects[i];
      fx.life += dt;
      if (fx.life >= fx.maxLife) {
        collectEffects.splice(i, 1);
        continue;
      }
      const t = fx.life / fx.maxLife;
      fx.radius = fx.maxRadius * (1 - Math.pow(1 - t, 3));
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.life += dt;
      if (ft.life >= ft.maxLife) {
        floatingTexts.splice(i, 1);
        continue;
      }
      ft.y -= 48 * dt;
    }
  }

  function drawSamples() {
    for (const s of samples) {
      const pulse = 0.85 + 0.15 * Math.sin(s.phase * 1.8);
      const r = s.type.radius * s.scale;

      ctx.save();
      ctx.translate(s.x, s.y);

      // Outer glowing aura
      const aura = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 2.2 * pulse);
      aura.addColorStop(0, s.type.glow);
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.2 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(s.rotation);
      ctx.fillStyle = s.type.color;
      ctx.shadowColor = s.type.color;
      ctx.shadowBlur = 14;

      if (s.type.name === "crystal") {
        // Diamond crystal shard
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.25);
        ctx.lineTo(r * 0.78, 0);
        ctx.lineTo(0, r * 1.25);
        ctx.lineTo(-r * 0.78, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.7);
        ctx.lineTo(r * 0.32, 0);
        ctx.lineTo(0, r * 0.25);
        ctx.lineTo(-r * 0.32, 0);
        ctx.closePath();
        ctx.fill();
      } else if (s.type.name === "orb") {
        // Glowing solar orb with inner core
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.35, r * 0.45, 0.5, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // 4-point star fragment
        ctx.beginPath();
        for (let p = 0; p < 8; p++) {
          const angle = (Math.PI / 4) * p;
          const dist = p % 2 === 0 ? r * 1.25 : r * 0.45;
          const px = Math.cos(angle) * dist;
          const py = Math.sin(angle) * dist;
          if (p === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function drawCollectEffects() {
    ctx.save();
    for (const fx of collectEffects) {
      const alpha = 1 - fx.life / fx.maxLife;
      ctx.strokeStyle = `rgba(${fx.rgb}, ${alpha * 0.9})`;
      ctx.lineWidth = Math.max(1.5, 4.5 * alpha);
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, fx.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.textAlign = "center";
    ctx.font = "800 18px 'Segoe UI', system-ui, sans-serif";
    for (const ft of floatingTexts) {
      const alpha = 1 - ft.life / ft.maxLife;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function spawnObstacle() {
    const radius = 20 + Math.random() * 18;
    const vertices = [];
    const sides = 8 + Math.floor(Math.random() * 3);
    for (let i = 0; i < sides; i++) {
      const angle = (Math.PI * 2 * i) / sides;
      const variance = 0.8 + Math.random() * 0.28;
      vertices.push({ x: Math.cos(angle) * radius * variance, y: Math.sin(angle) * radius * variance });
    }

    obstacles.push({
      x: width + radius + 30,
      y: 90 + Math.random() * Math.max(80, height - 160),
      radius,
      speed: 130 + Math.random() * 95,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.85),
      vertices,
    });
  }

  function triggerObstacleHit(obs) {
    playImpactSound();
    player.invulnTimer = 1.1;
    screenShake = 10;
    hitFlash = 0.35;

    if (level >= 2) {
      lives = Math.max(0, lives - 1);
      updateHud();
    }

    // Gentle knockback away from obstacle center
    const dx = player.x - obs.x;
    const dy = player.y - obs.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const nx = dx / dist;
    const ny = dy / dist;
    player.vx = nx * 260;
    player.vy = ny * 260;

    // Exact contact point for visual burst
    const contactX = obs.x + nx * obs.radius * 0.85;
    const contactY = obs.y + ny * obs.radius * 0.85;

    collectEffects.push({
      x: contactX,
      y: contactY,
      radius: 10,
      maxRadius: 56,
      life: 0,
      maxLife: 0.36,
      rgb: "255, 105, 95",
    });

    for (let i = 0; i < 16; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 90 + Math.random() * 170;
      particles.push({
        x: contactX,
        y: contactY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2 + Math.random() * 3,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.35,
        color: Math.random() < 0.5 ? "255, 120, 90" : "255, 220, 140",
      });
    }

    floatingTexts.push({
      x: player.x,
      y: player.y - 36,
      text: level >= 2 ? "-1 LIFE" : "IMPACT!",
      color: "#ff8c7a",
      life: 0,
      maxLife: 0.7,
    });

    if (level >= 2 && lives <= 0) {
      isPlaying = false;
      player.vx = 0;
      player.vy = 0;
      showGameOverScreen("OUT OF LIVES");
    }
  }

  function updateObstacles(dt) {
    if (player.invulnTimer > 0) {
      player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    }
    if (screenShake > 0) {
      screenShake = Math.max(0, screenShake - 32 * dt);
    }
    if (hitFlash > 0) {
      hitFlash = Math.max(0, hitFlash - 1.2 * dt);
    }

    obstacleSpawnTimer += dt;
    if (obstacles.length < MAX_OBSTACLES && obstacleSpawnTimer >= 1.45) {
      obstacleSpawnTimer = 0;
      spawnObstacle();
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
      const obs = obstacles[i];
      obs.x -= obs.speed * dt;
      obs.rotation += obs.rotSpeed * dt;

      if (obs.x + obs.radius < -40) {
        obstacles.splice(i, 1);
        continue;
      }

      // Fair circular collision check (slightly forgiving inner radius)
      const dist = Math.hypot(player.x - obs.x, player.y - obs.y);
      const hitDist = player.hitboxRadius + obs.radius * 0.82;
      if (dist < hitDist && player.invulnTimer <= 0) {
        triggerObstacleHit(obs);
      }
    }
  }

  function drawObstacles() {
    for (const obs of obstacles) {
      ctx.save();
      ctx.translate(obs.x, obs.y);
      ctx.rotate(obs.rotation);

      // Subtle rim glow
      ctx.shadowColor = "rgba(255, 130, 100, 0.25)";
      ctx.shadowBlur = 10;

      // Asteroid polygon body
      const grad = ctx.createRadialGradient(-obs.radius * 0.3, -obs.radius * 0.3, 2, 0, 0, obs.radius * 1.1);
      grad.addColorStop(0, "#8f98ad");
      grad.addColorStop(0.55, "#555d72");
      grad.addColorStop(1, "#2a3040");
      ctx.fillStyle = grad;

      ctx.beginPath();
      obs.vertices.forEach((v, idx) => {
        if (idx === 0) ctx.moveTo(v.x, v.y);
        else ctx.lineTo(v.x, v.y);
      });
      ctx.closePath();
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(205, 215, 235, 0.28)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Crater details
      ctx.fillStyle = "rgba(28, 32, 46, 0.5)";
      ctx.beginPath();
      ctx.arc(-obs.radius * 0.28, -obs.radius * 0.12, obs.radius * 0.2, 0, Math.PI * 2);
      ctx.arc(obs.radius * 0.24, obs.radius * 0.22, obs.radius * 0.14, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function spawnLevel2Debris() {
    spaceDebris.length = 0;
    for (let i = 0; i < LEVEL2_DEBRIS_COUNT; i++) {
      spaceDebris.push({
        x: Math.random() * width,
        y: 80 + Math.random() * Math.max(80, height - 160),
        w: 16 + Math.random() * 18,
        h: 6 + Math.random() * 8,
        speed: 145 + Math.random() * 110,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 2.0),
      });
    }
  }

  function spawnLevel2Mines() {
    plasmaMines.length = 0;
    for (let i = 0; i < LEVEL2_MINE_COUNT; i++) {
      const y = height * (0.22 + i * 0.28);
      plasmaMines.push({
        x: width * (0.62 + i * 0.16) + Math.random() * 90,
        y,
        baseY: y,
        radius: 17,
        speed: 75 + Math.random() * 35,
        bobPhase: Math.random() * Math.PI * 2,
        pulsePhase: Math.random() * Math.PI * 2,
      });
    }
  }

  function spawnMovingBlockers() {
    movingBlockers.length = 0;
    const specs = [
      // Vertical patrol blocker
      { x: width * 0.34, y: height * 0.35, w: 24, h: 110, mode: "vertical", speed: 120, range: height * 0.28, phase: 0 },
      // Horizontal patrol blocker
      { x: width * 0.56, y: height * 0.5, w: 120, h: 24, mode: "horizontal", speed: 155, range: width * 0.16, phase: 1.2 },
      // Faster vertical patrol blocker
      { x: width * 0.74, y: height * 0.65, w: 24, h: 96, mode: "vertical", speed: 165, range: height * 0.26, phase: 2.5 },
    ];
    specs.forEach((s) => {
      movingBlockers.push({
        ...s,
        baseX: s.x,
        baseY: s.y,
      });
    });
  }

  function updateLevel2Hazards(dt) {
    const diff = getDifficultyMultiplier();

    // Tumbling space debris
    for (const d of spaceDebris) {
      d.x -= d.speed * diff * dt;
      d.rotation += d.rotSpeed * diff * dt;
      if (d.x < -40) {
        d.x = width + 40;
        d.y = 80 + Math.random() * Math.max(80, height - 160);
      }
      const dist = Math.hypot(player.x - d.x, player.y - d.y);
      if (dist < player.hitboxRadius + Math.max(d.w, d.h) * 0.5 && player.invulnTimer <= 0) {
        triggerObstacleHit({ x: d.x, y: d.y, radius: Math.max(d.w, d.h) * 0.5 });
      }
    }

    // Pulsing plasma energy mines
    for (const m of plasmaMines) {
      m.x -= m.speed * diff * dt;
      m.bobPhase += dt * 2.1 * diff;
      m.pulsePhase += dt * 5.2;
      m.y = m.baseY + Math.sin(m.bobPhase) * 32;
      if (m.x < -50) {
        m.x = width + 60;
        m.baseY = 100 + Math.random() * Math.max(80, height - 200);
      }
      const dist = Math.hypot(player.x - m.x, player.y - m.y);
      if (dist < player.hitboxRadius + m.radius * 0.9 && player.invulnTimer <= 0) {
        triggerObstacleHit({ x: m.x, y: m.y, radius: m.radius });
      }
    }

    // Moving blockers (horizontal & vertical patrol patterns)
    for (const b of movingBlockers) {
      b.phase += ((b.speed * diff) / Math.max(80, b.range)) * dt;
      if (b.mode === "vertical") {
        b.y = b.baseY + Math.sin(b.phase) * b.range;
      } else {
        b.x = b.baseX + Math.sin(b.phase) * b.range;
      }

      // Fair AABB-vs-circle collision check
      const halfW = b.w / 2;
      const halfH = b.h / 2;
      const closestX = Math.max(b.x - halfW, Math.min(player.x, b.x + halfW));
      const closestY = Math.max(b.y - halfH, Math.min(player.y, b.y + halfH));
      const dist = Math.hypot(player.x - closestX, player.y - closestY);
      if (dist < player.hitboxRadius * 0.9 && player.invulnTimer <= 0) {
        triggerObstacleHit({ x: closestX, y: closestY, radius: 14 });
      }
    }
  }

  function drawLevel2Hazards() {
    // Draw tumbling metallic space debris
    for (const d of spaceDebris) {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rotation);
      ctx.fillStyle = "#8a99ad";
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.rect(-d.w / 2, -d.h / 2, d.w, d.h);
      ctx.fill();
      ctx.stroke();

      // Caution stripe
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(-d.w * 0.15, -d.h / 2, d.w * 0.3, d.h);
      ctx.restore();
    }

    // Draw pulsing plasma mines
    for (const m of plasmaMines) {
      const pulse = 0.85 + 0.18 * Math.sin(m.pulsePhase);
      ctx.save();
      ctx.translate(m.x, m.y);

      const aura = ctx.createRadialGradient(0, 0, m.radius * 0.2, 0, 0, m.radius * 2.1 * pulse);
      aura.addColorStop(0, "rgba(255, 72, 92, 0.7)");
      aura.addColorStop(1, "rgba(255, 72, 92, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, m.radius * 2.1 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Outer spikes
      ctx.strokeStyle = "#ff5c77";
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i + elapsedTime * 0.8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * (m.radius * 0.6), Math.sin(angle) * (m.radius * 0.6));
        ctx.lineTo(Math.cos(angle) * (m.radius * 1.25), Math.sin(angle) * (m.radius * 1.25));
        ctx.stroke();
      }

      // Core
      ctx.fillStyle = "#2b0d1b";
      ctx.beginPath();
      ctx.arc(0, 0, m.radius * 0.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 96, 122, ${0.75 + 0.25 * Math.sin(m.pulsePhase)})`;
      ctx.beginPath();
      ctx.arc(0, 0, m.radius * 0.42, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // Draw moving energy blockers
    for (const b of movingBlockers) {
      ctx.save();
      ctx.translate(b.x, b.y);

      const hw = b.w / 2;
      const hh = b.h / 2;
      ctx.shadowColor = "rgba(255, 130, 50, 0.7)";
      ctx.shadowBlur = 16;

      // Glowing barrier body
      const grad = ctx.createLinearGradient(-hw, -hh, hw, hh);
      grad.addColorStop(0, "#ff9f43");
      grad.addColorStop(0.5, "#ff5c5c");
      grad.addColorStop(1, "#ff9f43");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, b.w, b.h, 8);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255, 240, 200, 0.8)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // End caps
      ctx.fillStyle = "#1e293b";
      if (b.mode === "vertical") {
        ctx.fillRect(-hw - 2, -hh, b.w + 4, 12);
        ctx.fillRect(-hw - 2, hh - 12, b.w + 4, 12);
      } else {
        ctx.fillRect(-hw, -hh - 2, 12, b.h + 4);
        ctx.fillRect(hw - 12, -hh - 2, 12, b.h + 4);
      }

      ctx.restore();
    }
  }

  function update(dt) {
    if (isPaused) return;
    elapsedTime += dt;
    updateEnvironment(dt);
    if (isPlaying) {
      updatePlayer(dt);
      updateSamples(dt);
      if (level >= 2) {
        gameTimer += dt;
        const remaining = Math.max(0, LEVEL2_TIME_LIMIT - gameTimer);
        const wholeSeconds = Math.ceil(remaining);
        if (wholeSeconds !== lastDisplayedSecond) {
          lastDisplayedSecond = wholeSeconds;
          updateHud();
        }
        if (remaining <= 0) {
          isPlaying = false;
          player.vx = 0;
          player.vy = 0;
          showGameOverScreen("TIME EXPIRED");
          return;
        }
        updateObstacles(dt);
        updateLevel2Hazards(dt);
      }
    }
  }

  function drawNebulae() {
    ctx.save();
    for (const neb of nebulae) {
      const grad = ctx.createRadialGradient(neb.x, neb.y, neb.radius * 0.08, neb.x, neb.y, neb.radius);
      grad.addColorStop(0, neb.colorInner);
      grad.addColorStop(0.5, neb.colorMid);
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(neb.x, neb.y, neb.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawGalaxies() {
    ctx.save();
    for (const gal of galaxies) {
      ctx.save();
      ctx.translate(gal.x, gal.y);
      ctx.rotate(gal.tilt);

      // Soft galactic disc
      const disc = ctx.createRadialGradient(0, 0, 2, 0, 0, gal.radiusX);
      disc.addColorStop(0, `rgba(255, 250, 240, ${gal.alpha * 1.4})`);
      disc.addColorStop(0.35, `rgba(${gal.hue}, ${gal.alpha})`);
      disc.addColorStop(1, `rgba(${gal.hue}, 0)`);

      ctx.fillStyle = disc;
      ctx.scale(1, gal.radiusY / gal.radiusX);
      ctx.beginPath();
      ctx.arc(0, 0, gal.radiusX, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawPlanets() {
    for (const planet of planets) {
      ctx.save();
      ctx.translate(planet.x, planet.y);

      // Atmospheric halo
      const halo = ctx.createRadialGradient(0, 0, planet.radius * 0.75, 0, 0, planet.radius * 1.42);
      halo.addColorStop(0, "rgba(180, 220, 255, 0.2)");
      halo.addColorStop(1, "rgba(180, 220, 255, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, planet.radius * 1.42, 0, Math.PI * 2);
      ctx.fill();

      // Shaded planet body
      const grad = ctx.createRadialGradient(
        -planet.radius * 0.35,
        -planet.radius * 0.35,
        planet.radius * 0.1,
        0,
        0,
        planet.radius * 1.1
      );
      grad.addColorStop(0, planet.c1);
      grad.addColorStop(0.55, planet.c2);
      grad.addColorStop(1, planet.c3);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, planet.radius, 0, Math.PI * 2);
      ctx.fill();

      // Optional ring
      if (planet.ring) {
        ctx.save();
        ctx.rotate(planet.ringTilt);
        ctx.strokeStyle = planet.ringColor;
        ctx.lineWidth = Math.max(4, planet.radius * 0.14);
        ctx.beginPath();
        ctx.ellipse(0, 0, planet.radius * 1.85, planet.radius * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }
  }

  function drawParticles() {
    ctx.save();
    for (const p of particles) {
      const progress = p.life / p.maxLife;
      const alpha = (1 - progress) * 0.85;
      ctx.fillStyle = `rgba(${p.color}, ${alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.5, p.radius), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCometFlames() {
    const flicker = Math.sin(elapsedTime * 28) * 6 + Math.cos(elapsedTime * 19) * 4;
    const speedBoost = Math.min(48, Math.hypot(player.vx, player.vy) * 0.08);
    const tailLen = 96 + speedBoost + flicker;

    // Outer cyan plasma tail
    const outerGrad = ctx.createLinearGradient(0, 0, -tailLen, 0);
    outerGrad.addColorStop(0, "rgba(110, 220, 255, 0.9)");
    outerGrad.addColorStop(0.45, "rgba(60, 145, 255, 0.5)");
    outerGrad.addColorStop(1, "rgba(30, 80, 220, 0)");

    ctx.fillStyle = outerGrad;
    ctx.beginPath();
    ctx.moveTo(-4, -18);
    ctx.quadraticCurveTo(-tailLen * 0.55, -24 + flicker * 0.4, -tailLen, 0);
    ctx.quadraticCurveTo(-tailLen * 0.55, 24 - flicker * 0.4, -4, 18);
    ctx.closePath();
    ctx.fill();

    // Inner bright warm flame core
    const innerLen = tailLen * 0.62;
    const innerGrad = ctx.createLinearGradient(0, 0, -innerLen, 0);
    innerGrad.addColorStop(0, "rgba(255, 252, 230, 0.98)");
    innerGrad.addColorStop(0.4, "rgba(255, 195, 95, 0.85)");
    innerGrad.addColorStop(1, "rgba(255, 110, 40, 0)");

    ctx.fillStyle = innerGrad;
    ctx.beginPath();
    ctx.moveTo(-2, -10);
    ctx.quadraticCurveTo(-innerLen * 0.55, -11 - flicker * 0.25, -innerLen, 0);
    ctx.quadraticCurveTo(-innerLen * 0.55, 11 + flicker * 0.25, -2, 10);
    ctx.closePath();
    ctx.fill();
  }

  function drawCometBody() {
    const r = player.cometRadius;

    // Soft outer glow halo
    const aura = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 2.5);
    aura.addColorStop(0, "rgba(145, 225, 255, 0.5)");
    aura.addColorStop(0.5, "rgba(70, 155, 255, 0.2)");
    aura.addColorStop(1, "rgba(70, 155, 255, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Glowing comet core sphere
    const bodyGrad = ctx.createRadialGradient(r * 0.35, -r * 0.3, r * 0.15, 0, 0, r * 1.15);
    bodyGrad.addColorStop(0, "#ffffff");
    bodyGrad.addColorStop(0.45, "#a6e1ff");
    bodyGrad.addColorStop(0.82, "#4998f5");
    bodyGrad.addColorStop(1, "#204d9e");

    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle rocky crater highlights
    ctx.fillStyle = "rgba(25, 62, 130, 0.35)";
    ctx.beginPath();
    ctx.ellipse(-6, 5, 5, 3.2, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(5, 7, 3.8, 2.5, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawAstronaut() {
    const bob = Math.sin(elapsedTime * 6) * 2.2;
    const wave = Math.sin(elapsedTime * 11) * 4;
    const lean = Math.max(-0.22, Math.min(0.22, player.vx * 0.00045)) + 0.14;

    ctx.save();
    ctx.translate(2, -player.cometRadius + 2 + bob);
    ctx.rotate(lean);

    // Flowing energy scarf / tether trailing behind
    ctx.strokeStyle = "#62d8ff";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-4, -14);
    ctx.quadraticCurveTo(-18, -14 + wave * 0.7, -30, -10 + wave);
    ctx.stroke();

    // Jetpack
    ctx.fillStyle = "#c8d7ec";
    ctx.beginPath();
    ctx.roundRect(-13, -18, 9, 15, 3);
    ctx.fill();
    ctx.fillStyle = "#3f659e";
    ctx.fillRect(-12, -13, 5, 4);

    // Legs / boots resting on the comet
    ctx.strokeStyle = "#eef4ff";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-3, -4);
    ctx.lineTo(-9, 3);
    ctx.moveTo(3, -4);
    ctx.lineTo(10, 2);
    ctx.stroke();

    // Dark boot tips
    ctx.fillStyle = "#384b6e";
    ctx.beginPath();
    ctx.arc(-9, 3, 2.8, 0, Math.PI * 2);
    ctx.arc(10, 2, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Torso (spacesuit)
    ctx.fillStyle = "#f4f8ff";
    ctx.beginPath();
    ctx.roundRect(-7, -18, 14, 15, 5);
    ctx.fill();

    // Chest control pack
    ctx.fillStyle = "#6fd6ff";
    ctx.beginPath();
    ctx.arc(2, -11, 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Raised balance arm
    ctx.strokeStyle = "#eef4ff";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(4, -14);
    ctx.lineTo(12, -19 + bob * 0.3);
    ctx.stroke();

    // Helmet
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(0, -25, 10.5, 0, Math.PI * 2);
    ctx.fill();

    // Reflective visor
    const visorGrad = ctx.createLinearGradient(-4, -31, 9, -20);
    visorGrad.addColorStop(0, "#7ee8ff");
    visorGrad.addColorStop(0.5, "#194a8d");
    visorGrad.addColorStop(1, "#0b1a36");
    ctx.fillStyle = visorGrad;
    ctx.beginPath();
    ctx.ellipse(2.8, -25, 6.8, 5.4, -0.05, 0, Math.PI * 2);
    ctx.fill();

    // Visor shine highlight
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.beginPath();
    ctx.ellipse(0.6, -27.5, 2.6, 1.4, -0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawCometTrail() {
    if (cometTrail.length < 2) return;
    ctx.save();
    ctx.lineCap = "round";
    for (let i = 0; i < cometTrail.length - 1; i++) {
      const a = cometTrail[i];
      const b = cometTrail[i + 1];
      const t = 1 - i / cometTrail.length;
      ctx.strokeStyle =
        level >= 2
          ? `rgba(255, 165, 110, ${t * 0.28})`
          : `rgba(110, 225, 255, ${t * 0.28})`;
      ctx.lineWidth = Math.max(1.5, t * 22);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlayer() {
    drawCometTrail();
    drawParticles();

    ctx.save();
    // Brief blink feedback during post-hit invulnerability
    if (player.invulnTimer > 0 && Math.floor(elapsedTime * 16) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }
    const idleFloat = Math.sin(elapsedTime * 3.2) * 3;
    ctx.translate(player.x, player.y + idleFloat);
    ctx.rotate(player.tilt);

    drawCometFlames();
    drawCometBody();
    drawAstronaut();

    ctx.restore();
  }

  function render() {
    ctx.save();
    if (screenShake > 0.2) {
      const sx = (Math.random() - 0.5) * screenShake * 1.4;
      const sy = (Math.random() - 0.5) * screenShake * 1.4;
      ctx.translate(sx, sy);
    }

    // Deep space background gradient (different cosmic palette for Level 2)
    const bgGradient = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      0,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.75
    );
    if (level >= 2) {
      bgGradient.addColorStop(0, "#240d21");
      bgGradient.addColorStop(0.55, "#120614");
      bgGradient.addColorStop(1, "#050208");
    } else {
      bgGradient.addColorStop(0, "#0b1124");
      bgGradient.addColorStop(0.55, "#060914");
      bgGradient.addColorStop(1, "#020308");
    }

    ctx.fillStyle = bgGradient;
    ctx.fillRect(-20, -20, width + 40, height + 40);

    drawNebulae();
    drawGalaxies();
    drawPlanets();

    // Draw twinkling parallax stars
    for (const star of stars) {
      const twinkle = 0.75 + 0.25 * Math.sin(star.twinklePhase);
      ctx.globalAlpha = star.baseAlpha * twinkle;
      ctx.fillStyle = star.color;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (isPlaying) {
      drawSamples();
      drawObstacles();
      if (level >= 2) {
        drawLevel2Hazards();
      }
      drawPlayer();
      drawCollectEffects();
    }

    ctx.restore();

    if (hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 70, 60, ${hitFlash * 0.42})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  function gameLoop(timestamp) {
    if (!lastTime) {
      lastTime = timestamp;
    }
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  requestAnimationFrame(gameLoop);

  // Input listeners for keyboard comet movement
  window.addEventListener("keydown", (event) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) {
      event.preventDefault();
    }
    keys.add(event.code);

    if ((event.code === "Escape" || event.code === "KeyP") && isPlaying) {
      if (isPaused) {
        resumeGame();
      } else {
        pauseGame();
      }
    }
  });

  window.addEventListener("keyup", (event) => {
    keys.delete(event.code);
  });

  // Main menu & HUD interactions
  const touchJoystick = document.getElementById("touchJoystick");
  const joystickKnob = document.getElementById("joystickKnob");
  const isTouchDevice = "ontouchstart" in window || navigator.maxTouchPoints > 0;

  function updateJoystickVisual(nx, ny) {
    const maxOffset = 32;
    joystickKnob.style.transform = `translate(calc(-50% + ${nx * maxOffset}px), calc(-50% + ${ny * maxOffset}px))`;
  }

  function handleJoystickMove(clientX, clientY) {
    const rect = touchJoystick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;
    let dx = (clientX - cx) / maxR;
    let dy = (clientY - cy) / maxR;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    joystick.dx = dx;
    joystick.dy = dy;
    updateJoystickVisual(dx, dy);
  }

  function resetJoystick() {
    joystick.active = false;
    joystick.pointerId = null;
    joystick.dx = 0;
    joystick.dy = 0;
    updateJoystickVisual(0, 0);
  }

  touchJoystick.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    joystick.active = true;
    joystick.pointerId = e.pointerId;
    touchJoystick.setPointerCapture(e.pointerId);
    handleJoystickMove(e.clientX, e.clientY);
  });

  touchJoystick.addEventListener("pointermove", (e) => {
    if (!joystick.active || e.pointerId !== joystick.pointerId) return;
    handleJoystickMove(e.clientX, e.clientY);
  });

  touchJoystick.addEventListener("pointerup", resetJoystick);
  touchJoystick.addEventListener("pointercancel", resetJoystick);

  const mainMenu = document.getElementById("mainMenu");
  const gameHud = document.getElementById("gameHud");
  const controlsHint = document.getElementById("controlsHint");
  const timerPill = document.getElementById("timerPill");
  const livesValue = document.getElementById("livesValue");
  const scoreValue = document.getElementById("scoreValue");
  const sampleCountValue = document.getElementById("sampleCountValue");
  const levelValue = document.getElementById("levelValue");
  const timerValue = document.getElementById("timerValue");
  const infoPanel = document.getElementById("infoPanel");
  const infoPanelTitle = document.getElementById("infoPanelTitle");
  const infoPanelBody = document.getElementById("infoPanelBody");
  const playBtn = document.getElementById("playBtn");
  const howToPlayBtn = document.getElementById("howToPlayBtn");
  const levelSelectBtn = document.getElementById("levelSelectBtn");
  const closePanelBtn = document.getElementById("closePanelBtn");
  const victoryScreen = document.getElementById("victoryScreen");
  const victoryTitle = document.getElementById("victoryTitle");
  const victoryStatus = document.getElementById("victoryStatus");
  const victoryScore = document.getElementById("victoryScore");
  const victorySamples = document.getElementById("victorySamples");
  const victoryLives = document.getElementById("victoryLives");
  const nextLevelBtn = document.getElementById("nextLevelBtn");
  const replayLevelBtn = document.getElementById("replayLevelBtn");
  const victoryMenuBtn = document.getElementById("victoryMenuBtn");
  const gameOverScreen = document.getElementById("gameOverScreen");
  const gameOverStatus = document.getElementById("gameOverStatus");
  const gameOverScore = document.getElementById("gameOverScore");
  const gameOverSamples = document.getElementById("gameOverSamples");
  const gameOverLives = document.getElementById("gameOverLives");
  const restartGameOverBtn = document.getElementById("restartGameOverBtn");
  const gameOverMenuBtn = document.getElementById("gameOverMenuBtn");
  const pauseScreen = document.getElementById("pauseScreen");
  const resumeBtn = document.getElementById("resumeBtn");
  const pauseRestartBtn = document.getElementById("pauseRestartBtn");
  const pauseMenuBtn = document.getElementById("pauseMenuBtn");
  const soundToggleBtn = document.getElementById("soundToggleBtn");
  const soundToggleLabel = document.getElementById("soundToggleLabel");
  const volumeSlider = document.getElementById("volumeSlider");

  function syncAudioGain() {
    if (audio.masterGain && audio.ctx) {
      audio.masterGain.gain.setValueAtTime(audio.enabled ? audio.volume : 0, audio.ctx.currentTime);
    }
    soundToggleLabel.textContent = audio.enabled ? "SOUND: ON" : "SOUND: OFF";
    soundToggleBtn.setAttribute("aria-pressed", String(audio.enabled));
    soundToggleBtn.classList.toggle("muted", !audio.enabled);
  }

  soundToggleBtn.addEventListener("click", () => {
    audio.enabled = !audio.enabled;
    if (audio.enabled) {
      initAudio();
      playButtonSound();
    }
    syncAudioGain();
  });

  volumeSlider.addEventListener("input", (event) => {
    audio.volume = Number(event.target.value) / 100;
    if (audio.volume > 0 && !audio.enabled) {
      audio.enabled = true;
    }
    syncAudioGain();
  });

  function formatTimer(totalSeconds) {
    const secs = Math.floor(totalSeconds);
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }

  function updateHud() {
    const targetCount = level >= 2 ? LEVEL2_SAMPLE_COUNT : LEVEL1_SAMPLE_COUNT;
    const remaining = Math.max(0, LEVEL2_TIME_LIMIT - gameTimer);
    scoreValue.textContent = String(score);
    sampleCountValue.textContent = `${collectedCount}/${targetCount}`;
    levelValue.textContent = String(level);
    livesValue.textContent = level >= 2 ? "♥".repeat(lives) + "♡".repeat(Math.max(0, MAX_LIVES - lives)) : "∞";
    timerValue.textContent = level >= 2 ? formatTimer(remaining) : "FREE";
  }

  function openPanel(title, htmlContent) {
    infoPanelTitle.textContent = title;
    infoPanelBody.innerHTML = htmlContent;
    infoPanel.classList.remove("hidden");
  }

  function closePanel() {
    infoPanel.classList.add("hidden");
  }

  function hideGameplayUi() {
    gameHud.classList.add("hidden");
    controlsHint.classList.add("hidden");
    touchJoystick.classList.add("hidden");
    resetJoystick();
  }

  function showVictoryScreen() {
    playVictorySound();
    const targetCount = level >= 2 ? LEVEL2_SAMPLE_COUNT : LEVEL1_SAMPLE_COUNT;
    victoryStatus.textContent = "MISSION COMPLETE";
    victoryTitle.textContent = `Level ${level} Complete!`;
    victoryScore.textContent = String(score);
    victorySamples.textContent = `${collectedCount}/${targetCount}`;
    victoryLives.textContent = level >= 2 ? String(lives) : "∞";
    nextLevelBtn.style.display = level === 1 ? "" : "none";
    touchJoystick.classList.add("hidden");
    resetJoystick();
    victoryScreen.classList.remove("hidden");
  }

  function hideVictoryScreen() {
    victoryScreen.classList.add("hidden");
  }

  function showGameOverScreen(reason) {
    gameOverStatus.textContent = reason || "MISSION FAILED";
    gameOverScore.textContent = String(score);
    gameOverSamples.textContent = `${collectedCount}/${LEVEL2_SAMPLE_COUNT}`;
    gameOverLives.textContent = String(lives);
    touchJoystick.classList.add("hidden");
    resetJoystick();
    gameOverScreen.classList.remove("hidden");
  }

  function hideGameOverScreen() {
    gameOverScreen.classList.add("hidden");
  }

  function pauseGame() {
    isPaused = true;
    pauseScreen.classList.remove("hidden");
  }

  function resumeGame() {
    isPaused = false;
    pauseScreen.classList.add("hidden");
  }

  function startLevel1() {
    closePanel();
    hideVictoryScreen();
    hideGameOverScreen();
    resumeGame();
    mainMenu.classList.add("hidden");
    gameHud.classList.remove("hidden");
    controlsHint.classList.remove("hidden");
    if (isTouchDevice) touchJoystick.classList.remove("hidden");
    isPlaying = true;
    score = 0;
    collectedCount = 0;
    level = 1;
    gameTimer = 0;
    lastDisplayedSecond = -1;
    samples.length = 0;
    obstacles.length = 0;
    obstacleSpawnTimer = 0;
    screenShake = 0;
    hitFlash = 0;
    // Clear trail on level start
    cometTrail.length = 0;
    collectEffects.length = 0;
    floatingTexts.length = 0;
    particles.length = 0;
    spaceDebris.length = 0;
    plasmaMines.length = 0;
    movingBlockers.length = 0;
    createNebulae();
    updateHud();
    player.x = width * 0.14;
    player.y = height * 0.5;
    player.vx = 0;
    player.vy = 0;
    player.invulnTimer = 0;
    spawnLevel1Samples();
  }

  function startLevel2() {
    closePanel();
    hideVictoryScreen();
    hideGameOverScreen();
    resumeGame();
    mainMenu.classList.add("hidden");
    gameHud.classList.remove("hidden");
    controlsHint.classList.add("hidden");
    if (isTouchDevice) touchJoystick.classList.remove("hidden");
    isPlaying = true;
    level = 2;
    lives = MAX_LIVES;
    score = 0;
    collectedCount = 0;
    gameTimer = 0;
    lastDisplayedSecond = -1;
    samples.length = 0;
    obstacles.length = 0;
    obstacleSpawnTimer = 0;
    screenShake = 0;
    hitFlash = 0;
    cometTrail.length = 0;
    collectEffects.length = 0;
    floatingTexts.length = 0;
    particles.length = 0;
    createNebulae();
    updateHud();
    player.x = width * 0.14;
    player.y = height * 0.5;
    player.vx = 0;
    player.vy = 0;
    player.invulnTimer = 0;
    spawnLevel2Samples();
    spawnLevel2Debris();
    spawnLevel2Mines();
    spawnMovingBlockers();
  }

  playBtn.addEventListener("click", () => {
    playButtonSound();
    startLevel1();
  });

  replayLevelBtn.addEventListener("click", () => {
    playButtonSound();
    if (level >= 2) {
      startLevel2();
    } else {
      startLevel1();
    }
  });

  nextLevelBtn.addEventListener("click", () => {
    playButtonSound();
    startLevel2();
  });

  victoryMenuBtn.addEventListener("click", () => {
    playButtonSound();
    hideVictoryScreen();
    hideGameplayUi();
    mainMenu.classList.remove("hidden");
  });

  restartGameOverBtn.addEventListener("click", () => {
    playButtonSound();
    startLevel2();
  });

  gameOverMenuBtn.addEventListener("click", () => {
    playButtonSound();
    hideGameOverScreen();
    hideGameplayUi();
    mainMenu.classList.remove("hidden");
  });

  resumeBtn.addEventListener("click", () => {
    playButtonSound();
    resumeGame();
  });

  pauseRestartBtn.addEventListener("click", () => {
    playButtonSound();
    if (level >= 2) {
      startLevel2();
    } else {
      startLevel1();
    }
  });

  pauseMenuBtn.addEventListener("click", () => {
    playButtonSound();
    isPlaying = false;
    isPaused = false;
    player.vx = 0;
    player.vy = 0;
    pauseScreen.classList.add("hidden");
    hideGameplayUi();
    mainMenu.classList.remove("hidden");
  });

  howToPlayBtn.addEventListener("click", () => {
    playButtonSound();
    openPanel(
      "How to Play",
      `<p><strong>Controls:</strong> Use <strong>Arrow Keys</strong>, <strong>WASD</strong>, or the on-screen <strong>Touch Joystick</strong> to pilot your comet.</p>
       <p><strong>Goal:</strong> Collect all glowing samples in each level (Crystal +10, Orb +20, Star +35).</p>
       <p><strong>Level 1:</strong> Relaxed training with 10 samples and no obstacles.</p>
       <p><strong>Level 2:</strong> 12 samples, 3 lives, 60s timer, asteroids, debris, plasma mines &amp; moving blockers.</p>
       <p><strong>Pause:</strong> Press <strong>Esc</strong> or <strong>P</strong> during gameplay.</p>`
    );
  });

  levelSelectBtn.addEventListener("click", () => {
    playButtonSound();
    openPanel(
      "Level Selection",
      `<p>Choose a level to launch:</p>
       <div class="level-grid">
         <button id="selectLevel1Btn" class="level-chip" type="button">Level 1<br /><small>Training</small></button>
         <button id="selectLevel2Btn" class="level-chip" type="button">Level 2<br /><small>Challenge</small></button>
       </div>`
    );
    document.getElementById("selectLevel1Btn").addEventListener("click", () => {
      playButtonSound();
      startLevel1();
    });
    document.getElementById("selectLevel2Btn").addEventListener("click", () => {
      playButtonSound();
      startLevel2();
    });
  });

  closePanelBtn.addEventListener("click", () => {
    playButtonSound();
    closePanel();
    if (!isPlaying) {
      hideGameplayUi();
      mainMenu.classList.remove("hidden");
    }
  });
  infoPanel.addEventListener("click", (event) => {
    if (event.target === infoPanel) {
      closePanel();
    }
  });
})();

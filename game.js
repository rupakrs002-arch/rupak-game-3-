(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const STAR_COUNT = 180;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let stars = [];
  let lastTime = 0;
  let elapsedTime = 0;
  let isPlaying = false;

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
    usePointer: false,
  };

  const keys = new Set();
  const particles = [];
  let particleTimer = 0;

  function createStars() {
    stars = Array.from({ length: STAR_COUNT }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: Math.random() * 1.6 + 0.4,
      baseAlpha: Math.random() * 0.65 + 0.35,
      twinkleSpeed: Math.random() * 1.5 + 0.5,
      twinklePhase: Math.random() * Math.PI * 2,
      color: Math.random() < 0.15 ? "#b8d4ff" : Math.random() < 0.08 ? "#ffe7c2" : "#ffffff",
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
    }

    createStars();
  }

  function spawnCometParticle() {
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
    const keySpeed = 420;
    let moveX = 0;
    let moveY = 0;

    if (keys.has("ArrowLeft") || keys.has("KeyA")) moveX -= 1;
    if (keys.has("ArrowRight") || keys.has("KeyD")) moveX += 1;
    if (keys.has("ArrowUp") || keys.has("KeyW")) moveY -= 1;
    if (keys.has("ArrowDown") || keys.has("KeyS")) moveY += 1;

    if (moveX !== 0 || moveY !== 0) {
      player.usePointer = false;
      const len = Math.hypot(moveX, moveY);
      player.targetX += (moveX / len) * keySpeed * dt;
      player.targetY += (moveY / len) * keySpeed * dt;
    }

    // Keep target comfortably inside the viewport
    const margin = 52;
    player.targetX = Math.max(margin, Math.min(width - margin, player.targetX));
    player.targetY = Math.max(margin + 20, Math.min(height - margin, player.targetY));

    // Smooth exponential interpolation (frame-rate independent)
    const followStrength = 1 - Math.exp(-8.5 * dt);
    const prevX = player.x;
    const prevY = player.y;
    player.x += (player.targetX - player.x) * followStrength;
    player.y += (player.targetY - player.y) * followStrength;

    player.vx = (player.x - prevX) / Math.max(dt, 0.001);
    player.vy = (player.y - prevY) / Math.max(dt, 0.001);

    // Subtle banking tilt based on vertical velocity
    const targetTilt = Math.max(-0.28, Math.min(0.28, player.vy * 0.00055));
    player.tilt += (targetTilt - player.tilt) * (1 - Math.exp(-10 * dt));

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

  function update(dt) {
    elapsedTime += dt;
    for (const star of stars) {
      star.twinklePhase += star.twinkleSpeed * dt;
    }
    if (isPlaying) {
      updatePlayer(dt);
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

  function drawPlayer() {
    drawParticles();

    ctx.save();
    const idleFloat = Math.sin(elapsedTime * 3.2) * 3;
    ctx.translate(player.x, player.y + idleFloat);
    ctx.rotate(player.tilt);

    drawCometFlames();
    drawCometBody();
    drawAstronaut();

    ctx.restore();
  }

  function render() {
    // Deep space background gradient
    const bgGradient = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      0,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.75
    );
    bgGradient.addColorStop(0, "#0b1124");
    bgGradient.addColorStop(0.55, "#060914");
    bgGradient.addColorStop(1, "#020308");

    ctx.fillStyle = bgGradient;
    ctx.fillRect(0, 0, width, height);

    // Draw twinkling stars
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
      drawPlayer();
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

  // Input listeners for smooth player positioning
  window.addEventListener("pointermove", (event) => {
    if (!isPlaying) return;
    player.usePointer = true;
    player.targetX = event.clientX;
    player.targetY = event.clientY;
  });

  window.addEventListener("keydown", (event) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) {
      event.preventDefault();
    }
    keys.add(event.code);

    if (event.code === "Escape" && isPlaying) {
      isPlaying = false;
      mainMenu.classList.remove("hidden");
    }
  });

  window.addEventListener("keyup", (event) => {
    keys.delete(event.code);
  });

  // Main menu interactions
  const mainMenu = document.getElementById("mainMenu");
  const infoPanel = document.getElementById("infoPanel");
  const infoPanelTitle = document.getElementById("infoPanelTitle");
  const infoPanelBody = document.getElementById("infoPanelBody");
  const playBtn = document.getElementById("playBtn");
  const howToPlayBtn = document.getElementById("howToPlayBtn");
  const levelSelectBtn = document.getElementById("levelSelectBtn");
  const closePanelBtn = document.getElementById("closePanelBtn");

  function openPanel(title, htmlContent) {
    infoPanelTitle.textContent = title;
    infoPanelBody.innerHTML = htmlContent;
    infoPanel.classList.remove("hidden");
  }

  function closePanel() {
    infoPanel.classList.add("hidden");
  }

  playBtn.addEventListener("click", () => {
    closePanel();
    mainMenu.classList.add("hidden");
    isPlaying = true;
    player.x = width * 0.35;
    player.y = height * 0.5;
    player.targetX = player.x;
    player.targetY = player.y;
    particles.length = 0;
  });

  howToPlayBtn.addEventListener("click", () => {
    openPanel(
      "How to Play",
      "<p>Steer your ship through deep space and dodge incoming comets.</p><p>Controls and scoring mechanics will be added in Phase 3.</p>"
    );
  });

  levelSelectBtn.addEventListener("click", () => {
    openPanel(
      "Level Selection",
      `<p>Choose a sector (coming soon):</p>
       <div class="level-grid">
         <button class="level-chip" type="button">Sector 1</button>
         <button class="level-chip" type="button">Sector 2</button>
         <button class="level-chip" type="button">Sector 3</button>
       </div>`
    );
  });

  closePanelBtn.addEventListener("click", closePanel);
  infoPanel.addEventListener("click", (event) => {
    if (event.target === infoPanel) {
      closePanel();
    }
  });
})();

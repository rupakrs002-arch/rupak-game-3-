(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const STAR_COUNT = 180;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let stars = [];
  let lastTime = 0;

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

    createStars();
  }

  function update(dt) {
    for (const star of stars) {
      star.twinklePhase += star.twinkleSpeed * dt;
    }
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

  // Main menu interactions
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
    openPanel(
      "Launch Ready",
      "<p>Gameplay will be added in the next phase.</p><p>Prepare to ride the comets!</p>"
    );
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

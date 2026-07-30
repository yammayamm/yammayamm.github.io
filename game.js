"use strict";

(() => {
  const canvas = document.querySelector("#worm-game");
  const startButton = document.querySelector("#game-start");
  const pauseButton = document.querySelector("#game-pause");
  const status = document.querySelector("#game-status");
  const scoreElement = document.querySelector("#game-score");
  const highScoreElement = document.querySelector("#game-high-score");
  const hud = document.querySelector("#game-hud");
  const joystick = document.querySelector("#joystick");
  const knob = document.querySelector("#joystick-knob");
  if (!canvas || !startButton || !pauseButton || !status || !scoreElement || !highScoreElement || !hud || !joystick || !knob) return;

  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  const enemyCount = 5;
  const cycleMs = 5000;
  const respawnDelayMs = 2000;
  const warningMs = 1500;
  const blastMs = 900;
  const blastRadius = 105;
  const snakeStepMs = 120;
  const directions = {
    up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 }
  };
  let animationId = 0;
  let lastTime = 0;
  let running = false;
  let gameOver = false;
  let paused = false;
  let score = 0;
  let highScore = Number(window.localStorage.getItem("dy-worm-high-score") || 0);
  let snake = [];
  let direction = directions.right;
  let queuedDirection = direction;
  let food = { x: width / 2, y: height / 2 };
  let enemies = [];
  let moveAccumulator = 0;
  let cycleStartedAt = 0;
  let explosionStartedAt = 0;
  let respawnAt = 0;

  const random = (min, max) => min + Math.random() * (max - min);
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  highScoreElement.textContent = String(highScore);

  function setStatus(message) {
    status.textContent = message;
    hud.textContent = message;
  }

  function spawnEnemies(now) {
    enemies = Array.from({ length: enemyCount }, () => {
      let enemy;
      do {
        enemy = { x: random(55, width - 55), y: random(55, height - 55), vx: random(-42, 42), vy: random(-42, 42), radius: 10 };
      } while (distance(enemy, { x: width / 2, y: height / 2 }) < 70);
      return enemy;
    });
    cycleStartedAt = now;
    explosionStartedAt = 0;
    respawnAt = 0;
  }

  function placeFood() {
    food = { x: random(28, width - 28), y: random(28, height - 28) };
  }

  function reset(now) {
    snake = [{ x: width / 2, y: height / 2 }, { x: width / 2 - 14, y: height / 2 }, { x: width / 2 - 28, y: height / 2 }];
    direction = directions.right;
    queuedDirection = direction;
    score = 0;
    moveAccumulator = 0;
    gameOver = false;
    paused = false;
    scoreElement.textContent = "0";
    pauseButton.textContent = "Pause";
    placeFood();
    spawnEnemies(now);
    setStatus("Collect the stars. Watch the warning.");
  }

  function setDirection(next) {
    const candidate = directions[next];
    if (!candidate || (candidate.x === -direction.x && candidate.y === -direction.y)) return;
    queuedDirection = candidate;
  }

  function handleKey(event) {
    const key = event.key.toLowerCase();
    const mapping = { arrowup: "up", w: "up", arrowdown: "down", s: "down", arrowleft: "left", a: "left", arrowright: "right", d: "right" };
    if (mapping[key]) {
      event.preventDefault();
      setDirection(mapping[key]);
    }
    if (key === " " && !running) startGame();
    if ((key === "p" || key === "escape") && running) togglePause();
  }

  function updateEnemies(delta) {
    enemies.forEach((enemy) => {
      enemy.x += enemy.vx * delta;
      enemy.y += enemy.vy * delta;
      if (enemy.x < enemy.radius || enemy.x > width - enemy.radius) enemy.vx *= -1;
      if (enemy.y < enemy.radius || enemy.y > height - enemy.radius) enemy.vy *= -1;
      enemy.x = Math.max(enemy.radius, Math.min(width - enemy.radius, enemy.x));
      enemy.y = Math.max(enemy.radius, Math.min(height - enemy.radius, enemy.y));
    });
  }

  function update(now, delta) {
    if (!running || gameOver || paused) return;
    moveAccumulator += delta * 1000;
    if (!explosionStartedAt) updateEnemies(delta);

    const elapsed = now - cycleStartedAt;
    if (!explosionStartedAt && elapsed >= cycleMs - warningMs) setStatus("Warning: blast in " + Math.ceil((cycleMs - elapsed) / 1000) + "s");
    if (!explosionStartedAt && elapsed >= cycleMs) {
      explosionStartedAt = now;
      setStatus("Blast! Move away from the enemies.");
    }
    if (explosionStartedAt) {
      const blastElapsed = now - explosionStartedAt;
      enemies.forEach((enemy) => { if (distance(head, enemy) < blastRadius) endGame("The blast caught you. Try again."); });
      if (blastElapsed >= blastMs && !respawnAt) {
        enemies = [];
        respawnAt = now + respawnDelayMs;
        setStatus("Enemies respawn in 2s.");
      }
      if (respawnAt && now >= respawnAt) {
        spawnEnemies(now);
        setStatus("Enemies are back. Keep moving.");
      }
    }
    if (moveAccumulator < snakeStepMs) return;
    moveAccumulator %= snakeStepMs;
    direction = queuedDirection;
    const head = { x: snake[0].x + direction.x * 14, y: snake[0].y + direction.y * 14 };
    head.x = (head.x + width) % width;
    head.y = (head.y + height) % height;
    snake.unshift(head);
    if (distance(head, food) < 15) {
      score += 1;
      scoreElement.textContent = String(score);
      placeFood();
    } else {
      snake.pop();
    }
    if (snake.slice(6).some((part) => distance(head, part) < 8)) endGame("You tangled up. Try again.");
    if (!explosionStartedAt && enemies.some((enemy) => distance(head, enemy) < 16)) endGame("You hit an enemy. Try again.");
  }

  function draw(now) {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#1e1a18";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "rgba(247,243,238,0.05)";
    for (let x = 0; x < width; x += 30) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke(); }
    for (let y = 0; y < height; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }
    ctx.fillStyle = "#f7c7a5";
    ctx.beginPath(); ctx.arc(food.x, food.y, 6, 0, Math.PI * 2); ctx.fill();
    snake.forEach((part, index) => { ctx.fillStyle = index === 0 ? "#fff0e4" : "#d39b80"; ctx.beginPath(); ctx.arc(part.x, part.y, index === 0 ? 8 : 6, 0, Math.PI * 2); ctx.fill(); });
    const blastActive = explosionStartedAt && now - explosionStartedAt < blastMs;
    enemies.forEach((enemy) => {
      ctx.fillStyle = blastActive ? "#ff9470" : "#cf6d54";
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2); ctx.fill();
      if (blastActive) { ctx.strokeStyle = "rgba(255,148,112,0.65)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(enemy.x, enemy.y, blastRadius * (now - explosionStartedAt) / blastMs, 0, Math.PI * 2); ctx.stroke(); }
    });
  }

  function frame(now) {
    const delta = Math.min((now - lastTime) / 1000 || 0, 0.05);
    lastTime = now;
    update(now, delta);
    draw(now);
    if (running) animationId = requestAnimationFrame(frame);
  }

  function startGame() {
    cancelAnimationFrame(animationId);
    running = true;
    paused = false;
    pauseButton.disabled = false;
    pauseButton.textContent = "Pause";
    startButton.textContent = "Restart game";
    reset(performance.now());
    lastTime = performance.now();
    animationId = requestAnimationFrame(frame);
  }

  function endGame(message) {
    if (gameOver) return;
    gameOver = true;
    running = false;
    pauseButton.disabled = true;
    if (score > highScore) {
      highScore = score;
      highScoreElement.textContent = String(highScore);
      window.localStorage.setItem("dy-worm-high-score", String(highScore));
    }
    setStatus(message);
    startButton.textContent = "Play again";
    cancelAnimationFrame(animationId);
  }

  function togglePause() {
    if (!running || gameOver) return;
    paused = !paused;
    pauseButton.textContent = paused ? "Resume" : "Pause";
    setStatus(paused ? "Paused. Press Resume or P to continue." : "Back in motion.");
  }

  function updateJoystick(event) {
    const rect = joystick.getBoundingClientRect();
    const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const dx = event.clientX - center.x;
    const dy = event.clientY - center.y;
    const angle = Math.atan2(dy, dx);
    const magnitude = Math.min(Math.hypot(dx, dy), rect.width * 0.28);
    knob.style.transform = `translate(${Math.cos(angle) * magnitude}px, ${Math.sin(angle) * magnitude}px)`;
    if (Math.abs(dx) > Math.abs(dy)) setDirection(dx > 0 ? "right" : "left");
    else if (Math.abs(dy) > 8) setDirection(dy > 0 ? "down" : "up");
  }

  window.addEventListener("keydown", handleKey);
  startButton.addEventListener("click", startGame);
  pauseButton.addEventListener("click", togglePause);
  document.querySelectorAll("[data-direction]").forEach((button) => {
    button.addEventListener("click", () => setDirection(button.dataset.direction));
  });
  joystick.addEventListener("pointerdown", (event) => { joystick.setPointerCapture(event.pointerId); updateJoystick(event); });
  joystick.addEventListener("pointermove", (event) => { if (event.buttons) updateJoystick(event); });
  joystick.addEventListener("pointerup", () => { knob.style.transform = "translate(0, 0)"; });
  joystick.addEventListener("pointercancel", () => { knob.style.transform = "translate(0, 0)"; });
  draw(0);
})();

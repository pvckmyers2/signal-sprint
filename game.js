(() => {
  'use strict';

  const ROUND_SECONDS = 45;
  const START_SPEED = 260;
  const SPEED_INCREASE_PER_SECOND = 7;
  const SPAWN_EVERY_MS = 780;
  const SPAWN_RANDOM_MIN = 0.85;
  const SPAWN_RANDOM_MAX = 1.25;
  const OBSTACLE_CHANCE = 0.42;
  const LANE_SWITCH_MS = 130;
  const INVULNERABLE_SECONDS = 0.9;
  const MAX_FRAME_SECONDS = 0.05;
  const TAU = Math.PI * 2;

  const playfield = document.getElementById('playfield');
  const canvas = document.getElementById('game-canvas');
  const context = canvas.getContext('2d');
  const scoreValue = document.getElementById('score-value');
  const comboValue = document.getElementById('combo-value');
  const timeValue = document.getElementById('time-value');
  const timerTrack = document.querySelector('.timer-track');
  const timerFill = document.getElementById('timer-fill');
  const screen = document.getElementById('screen');
  const screenEyebrow = document.getElementById('screen-eyebrow');
  const screenTitle = document.getElementById('screen-title');
  const screenCopy = document.getElementById('screen-copy');
  const screenPrompt = document.getElementById('screen-prompt');
  const screenHint = document.querySelector('.screen-hint');

  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let stars = [];
  let phase = 'ready';
  let elapsed = 0;
  let lastFrameTime = null;
  let nextSpawnAt = 0;
  let score = 0;
  let combo = 0;
  let packetsCollected = 0;
  let bestCombo = 0;
  let invulnerableFor = 0;
  let laneTarget = 0;
  let courierY = 0;
  let switchFromY = 0;
  let switchToY = 0;
  let switchElapsed = LANE_SWITCH_MS / 1000;
  let objects = [];

  function laneY(lane) {
    return height * (lane === 0 ? 0.34 : 0.68);
  }

  function randomSpawnDelay() {
    const factor = SPAWN_RANDOM_MIN + Math.random() * (SPAWN_RANDOM_MAX - SPAWN_RANDOM_MIN);
    return (SPAWN_EVERY_MS * factor) / 1000;
  }

  function resizeCanvas() {
    const bounds = playfield.getBoundingClientRect();
    const previousWidth = width;
    const previousHeight = height;
    width = Math.max(1, bounds.width);
    height = Math.max(1, bounds.height);
    pixelRatio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    stars = Array.from({ length: Math.round(width * height / 8500) }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 0.45 + Math.random() * 1.1,
      alpha: 0.12 + Math.random() * 0.42,
      phase: Math.random() * TAU
    }));

    if (phase === 'playing' && previousWidth > 0 && previousHeight > 0) {
      const horizontalScale = width / previousWidth;
      const verticalScale = height / previousHeight;
      courierY *= verticalScale;
      switchFromY *= verticalScale;
      switchToY *= verticalScale;
      objects.forEach((object) => {
        object.x *= horizontalScale;
      });
    } else if (phase !== 'playing') {
      courierY = laneY(laneTarget);
      switchFromY = courierY;
      switchToY = courierY;
    }
    draw();
  }

  function updateHud() {
    const secondsLeft = Math.max(0, Math.ceil(ROUND_SECONDS - elapsed));
    scoreValue.textContent = String(score).padStart(5, '0');
    comboValue.textContent = `×${Math.min(combo, 8)}`;
    timeValue.textContent = String(secondsLeft).padStart(2, '0');
    timerTrack.setAttribute('aria-valuenow', String(secondsLeft));
    timerFill.style.transform = `scaleX(${Math.max(0, (ROUND_SECONDS - elapsed) / ROUND_SECONDS)})`;
    timerFill.style.background = elapsed >= ROUND_SECONDS * 0.75
      ? 'linear-gradient(90deg, #ff45cb, #ff806b)'
      : 'linear-gradient(90deg, #39d9fa, #59ffd1)';
  }

  function showStartScreen() {
    screenEyebrow.textContent = 'ONE SIGNAL. TWO LANES.';
    screenTitle.textContent = 'Signal Sprint';
    screenCopy.textContent = 'Catch the cyan packets. Slip past the magenta blocks.';
    screenPrompt.textContent = 'TAP TO START';
    screenHint.textContent = 'Tap anywhere · Space · ↑ / ↓';
    screen.classList.remove('is-hidden');
  }

  function showGameOver() {
    screenEyebrow.textContent = 'SIGNAL ENDED';
    screenTitle.textContent = 'Run complete';
    screenCopy.textContent = `Final score ${score} · ${packetsCollected} packets · best combo ${bestCombo}`;
    screenPrompt.textContent = 'TAP TO PLAY AGAIN';
    screenHint.textContent = 'Tap anywhere · Space · ↑ / ↓';
    screen.classList.remove('is-hidden');
  }

  function startRound() {
    phase = 'playing';
    elapsed = 0;
    nextSpawnAt = randomSpawnDelay();
    score = 0;
    combo = 0;
    packetsCollected = 0;
    bestCombo = 0;
    invulnerableFor = 0;
    laneTarget = 0;
    courierY = laneY(laneTarget);
    switchFromY = courierY;
    switchToY = courierY;
    switchElapsed = LANE_SWITCH_MS / 1000;
    objects = [];
    lastFrameTime = null;
    screen.classList.add('is-hidden');
    updateHud();
    draw();
  }

  function switchLane() {
    if (phase !== 'playing') return;
    switchFromY = courierY;
    laneTarget = 1 - laneTarget;
    switchToY = laneY(laneTarget);
    switchElapsed = 0;
  }

  function handleInput() {
    if (phase === 'ready' || phase === 'over') {
      startRound();
      return;
    }
    switchLane();
  }

  function createObject() {
    const isObstacle = Math.random() < OBSTACLE_CHANCE;
    objects.push({
      type: isObstacle ? 'obstacle' : 'packet',
      lane: Math.random() < 0.5 ? 0 : 1,
      x: width + 38,
      spin: Math.random() * TAU
    });
  }

  function updateCourier(deltaSeconds) {
    if (switchElapsed < LANE_SWITCH_MS / 1000) {
      switchElapsed = Math.min(LANE_SWITCH_MS / 1000, switchElapsed + deltaSeconds);
      const progress = switchElapsed / (LANE_SWITCH_MS / 1000);
      const easeOutCubic = 1 - Math.pow(1 - progress, 3);
      courierY = switchFromY + (switchToY - switchFromY) * easeOutCubic;
    } else {
      courierY = switchToY;
    }
  }

  function updateObjects(deltaSeconds) {
    while (elapsed >= nextSpawnAt) {
      createObject();
      nextSpawnAt += randomSpawnDelay();
    }

    const speed = START_SPEED + elapsed * SPEED_INCREASE_PER_SECOND;
    const courierX = width * 0.18;
    for (let index = objects.length - 1; index >= 0; index -= 1) {
      const object = objects[index];
      const previousX = object.x;
      object.x -= speed * deltaSeconds;
      object.spin += deltaSeconds * 1.8;

      const halfWidth = object.type === 'obstacle' ? 16 : 13;
      const halfHeight = object.type === 'obstacle' ? 19 : 14;
      const crossedCourier = previousX + halfWidth >= courierX - 18 && object.x - halfWidth <= courierX + 18;
      const sharesLane = Math.abs(laneY(object.lane) - courierY) < halfHeight + 13;

      if (crossedCourier && sharesLane) {
        if (object.type === 'packet') {
          combo += 1;
          bestCombo = Math.max(bestCombo, combo);
          packetsCollected += 1;
          score += 10 * Math.min(combo, 8);
        } else if (invulnerableFor <= 0) {
          combo = 0;
          invulnerableFor = INVULNERABLE_SECONDS;
        }
        objects.splice(index, 1);
      } else if (object.x + halfWidth < 0) {
        objects.splice(index, 1);
      }
    }
  }

  function update(deltaSeconds) {
    const nextElapsed = elapsed + deltaSeconds;
    elapsed = ROUND_SECONDS - nextElapsed < 1e-9 ? ROUND_SECONDS : nextElapsed;
    invulnerableFor = Math.max(0, invulnerableFor - deltaSeconds);
    updateCourier(deltaSeconds);
    updateObjects(deltaSeconds);
    updateHud();

    if (elapsed >= ROUND_SECONDS) {
      phase = 'over';
      showGameOver();
    }
  }

  function drawBackground() {
    const background = context.createLinearGradient(0, 0, 0, height);
    background.addColorStop(0, '#080d20');
    background.addColorStop(1, '#0a1028');
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);

    const glow = context.createRadialGradient(width * 0.3, height * 0.48, 0, width * 0.3, height * 0.48, width * 0.62);
    glow.addColorStop(0, 'rgba(27, 73, 113, 0.15)');
    glow.addColorStop(1, 'rgba(7, 11, 28, 0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);

    stars.forEach((star) => {
      const twinkle = 0.72 + Math.sin(elapsed * 1.2 + star.phase) * 0.28;
      context.globalAlpha = star.alpha * twinkle;
      context.fillStyle = '#b7eaff';
      context.beginPath();
      context.arc(star.x, star.y, star.radius, 0, TAU);
      context.fill();
    });
    context.globalAlpha = 1;
  }

  function drawLanes() {
    const left = width * 0.07;
    const right = width * 0.94;
    [0, 1].forEach((lane) => {
      const y = laneY(lane);
      context.setLineDash([3, 10]);
      context.lineWidth = 1;
      context.strokeStyle = 'rgba(115, 164, 203, 0.17)';
      context.beginPath();
      context.moveTo(left, y);
      context.lineTo(right, y);
      context.stroke();
      context.setLineDash([]);
      context.fillStyle = 'rgba(82, 244, 255, 0.3)';
      context.fillRect(left - 2, y - 2, 4, 4);
    });

    context.strokeStyle = 'rgba(124, 151, 196, 0.1)';
    context.beginPath();
    context.moveTo(left, height * 0.51);
    context.lineTo(right, height * 0.51);
    context.stroke();
  }

  function drawPacket(object) {
    const y = laneY(object.lane);
    context.save();
    context.translate(object.x, y);
    context.rotate(Math.PI / 4 + Math.sin(object.spin) * 0.08);
    context.shadowColor = '#52f4ff';
    context.shadowBlur = 22;
    context.fillStyle = '#63f7ff';
    context.fillRect(-9, -9, 18, 18);
    context.shadowBlur = 5;
    context.fillStyle = '#e0ffff';
    context.fillRect(-3, -3, 6, 6);
    context.restore();
  }

  function drawObstacle(object) {
    const y = laneY(object.lane);
    context.save();
    context.translate(object.x, y);
    context.rotate(Math.sin(object.spin) * 0.045);
    context.shadowColor = '#ff45cb';
    context.shadowBlur = 22;
    context.fillStyle = '#f735b8';
    context.fillRect(-13, -16, 26, 32);
    context.shadowBlur = 4;
    context.strokeStyle = '#ffb2ed';
    context.lineWidth = 1;
    context.strokeRect(-9, -12, 18, 24);
    context.restore();
  }

  function drawCourier() {
    const x = width * 0.18;
    const blinking = invulnerableFor > 0 && Math.floor(invulnerableFor * 14) % 2 === 0;
    if (blinking) return;

    context.save();
    context.globalAlpha = 0.48;
    context.shadowColor = '#52f4ff';
    context.shadowBlur = 18;
    context.strokeStyle = '#52f4ff';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(x - 30, courierY);
    context.lineTo(x - 12, courierY);
    context.stroke();
    context.globalAlpha = 1;
    context.translate(x, courierY);
    context.rotate(Math.PI / 4);
    context.shadowColor = '#52f4ff';
    context.shadowBlur = 25;
    context.fillStyle = '#42eafa';
    context.fillRect(-11, -11, 22, 22);
    context.shadowBlur = 6;
    context.fillStyle = '#e2ffff';
    context.fillRect(-4, -4, 8, 8);
    context.restore();
  }

  function draw() {
    if (!context || width <= 0 || height <= 0) return;
    context.clearRect(0, 0, width, height);
    drawBackground();
    drawLanes();
    objects.forEach((object) => {
      if (object.type === 'packet') drawPacket(object);
      else drawObstacle(object);
    });
    drawCourier();
  }

  function frame(timestamp) {
    if (phase === 'playing') {
      if (lastFrameTime === null) {
        lastFrameTime = timestamp;
      } else {
        let remaining = Math.min((timestamp - lastFrameTime) / 1000, ROUND_SECONDS - elapsed);
        lastFrameTime = timestamp;
        while (remaining > 0 && phase === 'playing') {
          const step = Math.min(remaining, MAX_FRAME_SECONDS);
          update(step);
          remaining -= step;
        }
      }
    }
    draw();
    window.requestAnimationFrame(frame);
  }

  document.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    handleInput();
  });

  document.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'ArrowDown') {
      event.preventDefault();
      handleInput();
    }
  });

  if ('ResizeObserver' in window) {
    new ResizeObserver(resizeCanvas).observe(playfield);
  } else {
    window.addEventListener('resize', resizeCanvas);
  }

  updateHud();
  showStartScreen();
  resizeCanvas();
  window.requestAnimationFrame(frame);
})();
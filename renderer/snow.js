'use strict';

const canvas = document.querySelector('canvas');
const context = canvas.getContext('2d');
const flakes = [];
let config;
let surface;
let cursor;
let enabled = false;
let width = 0;
let height = 0;
let pile = new Float32Array(0);
let frameId = null;
let lastFrame;
let nextFrame;
let elapsed = 0;
let spawnBudget = 0;
let scatterBudget = 0;

function randomBetween([min, max]) {
  return min + Math.random() * (max - min);
}

function resizeCanvas() {
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  const scale = Math.min(window.devicePixelRatio, config.maxPixelRatio);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  context.setTransform(scale, 0, 0, scale, 0, 0);
}

function setSurface(next) {
  const previous = surface;
  const previousPile = pile;
  const columnWidth = config.pileColumnWidth;
  surface = next;
  pile = new Float32Array(Math.max(0, Math.ceil((next.right - next.left) / columnWidth)));
  if (previous && previous.ground === next.ground) {
    for (let i = 0; i < pile.length; i++) {
      const oldColumn = Math.floor((next.left + (i + 0.5) * columnWidth - previous.left) / columnWidth);
      pile[i] = previousPile[oldColumn] ?? 0;
    }
  }
  scheduleFrame();
}

function addFlake(x, y, vx = 0, vy = 0) {
  if (flakes.length >= config.flakeLimit) return;
  flakes.push({
    x, y, vx, vy,
    radius: randomBetween(config.radius),
    speed: randomBetween(config.fallSpeed),
    opacity: randomBetween(config.opacity),
    phase: Math.random() * Math.PI * 2,
  });
}

function deposit(column, radius) {
  const spread = config.pileSpreadColumns;
  for (let offset = -spread; offset <= spread; offset++) {
    const index = column + offset;
    if (index < 0 || index >= pile.length) continue;
    const weight = 1 - Math.abs(offset) / (spread + 1);
    const depth = config.pileDeposit * weight * radius / config.radius[1] / (spread + 1);
    pile[index] = Math.min(config.pileMaxHeight, pile[index] + depth);
  }
}

function updatePile(dt) {
  const { left, ground } = surface;
  const { cursorRadius, pileColumnWidth } = config;
  let removed = 0;
  let scatterX;
  let scatterY;

  for (let i = 0; i < pile.length; i++) {
    if (pile[i] === 0) continue;
    const x = left + (i + 0.5) * pileColumnWidth;
    const top = ground - pile[i];
    const distance = cursor ? Math.hypot(cursor.x - x, cursor.y - top) : Infinity;
    if (distance < cursorRadius) {
      const carved = Math.min(pile[i], config.pileCarvePerSecond * (1 - distance / cursorRadius) * dt);
      pile[i] -= carved;
      removed += carved;
      if (Math.random() * removed < carved) {
        scatterX = x;
        scatterY = top;
      }
    }
    pile[i] = Math.max(0, pile[i] - config.meltPerSecond * dt);
  }

  if (removed > 0) {
    scatterBudget += config.scatterPerSecond * dt;
    while (scatterBudget >= 1) {
      const direction = Math.sign(scatterX - cursor.x) || 1;
      addFlake(scatterX, scatterY, direction * config.scatterSpeed, -config.scatterSpeed);
      scatterBudget--;
    }
  } else {
    scatterBudget = 0;
  }
}

function updateFlakes(dt) {
  elapsed += dt;
  const wind = Math.sin(elapsed * 2 * Math.PI / config.windPeriodSeconds) * config.windSpeed;
  const damping = Math.exp(-3 * dt);

  for (let i = flakes.length - 1; i >= 0; i--) {
    const flake = flakes[i];
    flake.vx *= damping;
    flake.vy *= damping;
    if (cursor) {
      const dx = flake.x - cursor.x;
      const dy = flake.y - cursor.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 0 && distance < config.cursorRadius) {
        const impulse = config.cursorPush * (1 - distance / config.cursorRadius) * dt / distance;
        flake.vx += dx * impulse;
        flake.vy += dy * impulse;
      }
    }

    const oldBottom = flake.y + flake.radius;
    const flutter = Math.sin(elapsed * 1.7 + flake.phase) * config.flutterSpeed;
    flake.x += (wind + flutter + flake.vx) * dt;
    flake.y += (flake.speed + flake.vy) * dt;
    const margin = config.radius[1] * 2;
    if (flake.x < -margin) flake.x = width + margin;
    if (flake.x > width + margin) flake.x = -margin;

    const column = Math.floor((flake.x - surface.left) / config.pileColumnWidth);
    const top = surface.ground - (pile[column] ?? 0);
    const bottom = flake.y + flake.radius;
    const crossesPile = oldBottom <= top && bottom >= top;
    const crossesGround = oldBottom <= surface.ground && bottom >= surface.ground;
    const landed = flake.x >= surface.left && flake.x < surface.right && (crossesPile || crossesGround);
    if (landed) deposit(column, flake.radius);
    if (landed || flake.y > height + margin) {
      flakes[i] = flakes[flakes.length - 1];
      flakes.pop();
    }
  }

  spawnBudget += config.spawnPerSecond * dt;
  while (spawnBudget >= 1) {
    addFlake(Math.random() * width, -config.radius[1]);
    spawnBudget--;
  }
}

function drawPile() {
  if (!pile.some((depth) => depth > 0)) return;
  const { left, right, ground } = surface;
  const { pileColumnWidth } = config;
  context.fillStyle = 'rgba(237, 247, 255, 0.87)';
  context.beginPath();
  context.moveTo(left, ground);
  let lastX = left;
  let lastY = ground - pile[0];
  context.lineTo(lastX, lastY);
  for (let i = 0; i < pile.length; i++) {
    const x = Math.min(right, left + (i + 0.5) * pileColumnWidth);
    const y = ground - pile[i];
    context.quadraticCurveTo(lastX, lastY, (lastX + x) / 2, (lastY + y) / 2);
    lastX = x;
    lastY = y;
  }
  context.quadraticCurveTo(lastX, lastY, right, lastY);
  context.lineTo(right, ground);
  context.closePath();
  context.fill();
}

function draw() {
  context.clearRect(0, 0, width, height);
  drawPile();
  context.fillStyle = '#f4faff';
  for (const flake of flakes) {
    context.globalAlpha = flake.opacity;
    context.beginPath();
    context.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
}

function scheduleFrame() {
  if (frameId === null && enabled && surface &&
      (config.spawnPerSecond > 0 || flakes.length || pile.some((depth) => depth > 0))) {
    frameId = requestAnimationFrame(frame);
  }
}

function frame(now) {
  frameId = null;
  const interval = 1000 / Math.min(config.fps, 30);
  if (nextFrame === undefined || now >= nextFrame) {
    const dt = lastFrame === undefined ? interval / 1000 : Math.min(now - lastFrame, interval * 1.5) / 1000;
    nextFrame = nextFrame === undefined ? now + interval : Math.max(nextFrame + interval, now + interval / 2);
    lastFrame = now;
    updatePile(dt);
    updateFlakes(dt);
    draw();
  }
  scheduleFrame();
  if (frameId === null) {
    lastFrame = undefined;
    nextFrame = undefined;
  }
}

window.winter.onConfig((value) => {
  config = value;
  resizeCanvas();
});
window.winter.onSurface(setSurface);
window.winter.onCursor((value) => {
  cursor = value;
});
window.winter.onEnabled((value) => {
  enabled = value;
  if (enabled) {
    scheduleFrame();
  } else {
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    lastFrame = undefined;
    nextFrame = undefined;
    cursor = null;
    context.clearRect(0, 0, width, height);
  }
});
window.winter.onClear(() => {
  flakes.length = 0;
  pile.fill(0);
  spawnBudget = 0;
  scatterBudget = 0;
  context.clearRect(0, 0, width, height);
});
window.addEventListener('resize', () => {
  if (config) resizeCanvas();
  scheduleFrame();
});

'use strict';

const canvas = document.querySelector('canvas');
const context = canvas.getContext('2d');
const flakes = [];
let config;
let quality;
let paused = false;
let surface;
let cursor;
let enabled = false;
let width = 0;
let height = 0;

let frameId = null;
let lastFrame;
let nextFrame;
let elapsed = 0;
let spawnBudget = 0;
let scatterBudget = 1;

function randomBetween([min, max]) {
  return min + Math.random() * (max - min);
}

function canvasScale() {
  return Math.min(surface?.scale ?? window.devicePixelRatio, config.maxPixelRatio);
}

function flakeLimit() {
  return quality?.flakes ?? config.flakeLimit;
}

function spawnRate() {
  return quality?.spawnRate ?? config.spawnPerSecond;
}

function resizeCanvas() {
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  const scale = canvasScale();
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  context.setTransform(scale, 0, 0, scale, 0, 0);
}

function setSurface(next) {
  const previous = surface;
  const columnWidth = config.pileColumnWidth;
  const count = Math.max(0, Math.ceil((next.right - next.left) / columnWidth));
  const columns = new Float32Array(count);
  if (previous?.hasSnow && previous.ground === next.ground) {
    for (let i = 0; i < count; i++) {
      const oldColumn = Math.floor((next.left + (i + 0.5) * columnWidth - previous.left) / columnWidth);
      columns[i] = previous.columns[oldColumn] ?? 0;
    }
  }
  surface = { ...next, count, columns, hasSnow: columns.some((depth) => depth > 0) };
  if (previous?.scale !== next.scale) resizeCanvas();
  if (windowEntries) setWindows(windowEntries);
  layoutTree();
  layoutLights();
  scheduleFrame(true);
}

function addFlake(x, y, vx = 0, vy = 0) {
  if (flakes.length >= flakeLimit()) return;
  flakes.push({
    x, y, vx, vy,
    radius: randomBetween(config.radius),
    speed: randomBetween(config.fallSpeed),
    opacity: randomBetween(config.opacity),
    phase: Math.random() * Math.PI * 2,
  });
}

function deposit(pile, x, radius) {
  const { pileColumnWidth, pileSpreadColumns: spread } = config;
  const column = Math.floor((x - pile.left) / pileColumnWidth);
  const maxHeight = pile.maxHeight ?? (pile.spans ? config.windowPileMaxHeight : config.pileMaxHeight);
  if (pile.columns.length < pile.count) {
    // Grow on demand in chunks so resizing doesn't allocate a new array every poll.
    const columns = new Float32Array(Math.max(pile.count, pile.columns.length * 2));
    columns.set(pile.columns);
    pile.columns = columns;
  }
  for (let offset = -spread; offset <= spread; offset++) {
    const index = column + offset;
    if (index < 0 || index >= pile.count) continue;
    const center = Math.min(pile.right - 0.001, pile.left + (index + 0.5) * pileColumnWidth);
    if (offset !== 0 && !isExposed(pile, center)) continue;
    const weight = 1 - Math.abs(offset) / (spread + 1);
    const depth = config.pileDeposit * weight * radius / config.radius[1] / (spread + 1);
    pile.columns[index] = Math.min(maxHeight, pile.columns[index] + depth);
  }
  pile.hasSnow = true;
}

function meltAndCarve(pile, dt, scatter) {
  if (!pile.hasSnow) return;
  const { left, right, ground, columns } = pile;
  const { cursorRadius, pileColumnWidth } = config;
  const near = cursor && cursor.x > left - cursorRadius && cursor.x < right + cursorRadius &&
    cursor.y > ground - config.pileMaxHeight - cursorRadius && cursor.y < ground + cursorRadius;
  pile.hasSnow = false;
  const count = Math.min(pile.count, columns.length);
  for (let i = 0; i < count; i++) {
    if (columns[i] === 0) continue;
    const top = ground - columns[i];
    if (near) {
      const x = Math.min(right - 0.001, left + (i + 0.5) * pileColumnWidth);
      const distance = Math.hypot(cursor.x - x, cursor.y - top);
      if (distance < cursorRadius && isExposed(pile, x)) {
        const carved = Math.min(columns[i], config.pileCarvePerSecond * (1 - distance / cursorRadius) * dt);
        columns[i] -= carved;
        scatter.removed += carved;
        if (Math.random() * scatter.removed < carved) {
          scatter.x = x;
          scatter.y = top;
        }
      }
    }
    columns[i] = Math.max(0, columns[i] - config.meltPerSecond * dt);
    if (columns[i] > 0) pile.hasSnow = true;
  }
}

function updatePiles(dt) {
  const scatter = { removed: 0 };
  meltAndCarve(surface, dt, scatter);
  for (const pile of windowsById.values()) meltAndCarve(pile, dt, scatter);
  for (const pile of treePiles) meltAndCarve(pile, dt, scatter);

  if (scatter.removed > 0) {
    scatterBudget += config.scatterPerSecond * dt;
    while (scatterBudget >= 1) {
      const direction = Math.sign(scatter.x - cursor.x) || 1;
      addFlake(scatter.x, scatter.y, direction * config.scatterSpeed, -config.scatterSpeed);
      scatterBudget--;
    }
  } else {
    scatterBudget = 1;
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

    const bottom = flake.y + flake.radius;
    const column = Math.floor((flake.x - surface.left) / config.pileColumnWidth);
    const top = surface.ground - (surface.columns[column] ?? 0);
    const groundContact = oldBottom <= top ? top : surface.ground;
    const groundHit = flake.x >= surface.left && flake.x < surface.right &&
      oldBottom <= surface.ground && bottom >= groundContact;
    const pileHit = bottom > oldBottom &&
      pileLanding(flake.x, oldBottom, groundHit ? groundContact : bottom);
    const landed = pileHit || (groundHit && surface);
    if (landed) deposit(landed, flake.x, flake.radius);
    if (landed || flake.y > height + margin) {
      flakes[i] = flakes[flakes.length - 1];
      flakes.pop();
    }
  }

  const reserve = windowPiles.length ? Math.min(config.windowReleaseLimit, Math.floor(flakeLimit() / 10)) : 0;
  spawnBudget += spawnRate() * dt;
  while (spawnBudget >= 1) {
    if (flakes.length < flakeLimit() - reserve) {
      addFlake(Math.random() * width, -config.radius[1]);
    }
    spawnBudget--;
  }
}

function drawSpan(pile, left, right) {
  const { ground, columns } = pile;
  const { pileColumnWidth } = config;
  const first = Math.max(0, Math.floor((left - pile.left) / pileColumnWidth));
  const end = Math.min(pile.count, Math.ceil((right - pile.left) / pileColumnWidth));
  context.moveTo(left, ground);
  let lastX = left;
  let lastY = ground - (columns[first] ?? 0);
  context.lineTo(lastX, lastY);
  for (let i = first; i < end; i++) {
    const x = Math.max(left, Math.min(right, pile.left + (i + 0.5) * pileColumnWidth));
    const y = ground - (columns[i] ?? 0);
    context.quadraticCurveTo(lastX, lastY, (lastX + x) / 2, (lastY + y) / 2);
    lastX = x;
    lastY = y;
  }
  context.quadraticCurveTo(lastX, lastY, right, lastY);
  context.lineTo(right, ground);
  context.closePath();
}

function drawPile(pile) {
  if (!pile.hasSnow) return;
  context.beginPath();
  if (pile.spans) {
    for (const [left, right] of pile.spans) {
      drawSpan(pile, left, right);
    }
  } else {
    drawSpan(pile, pile.left, pile.right);
  }
  context.fill();
}

function draw(dt) {
  context.clearRect(0, 0, width, height);
  context.save();
  context.beginPath();
  context.rect(surface.left, surface.top, surface.right - surface.left, height - surface.top);
  context.clip();
  context.fillStyle = 'rgba(237, 247, 255, 0.87)';
  if (enabled) {
    drawPile(surface);
    for (let i = windowPiles.length - 1; i >= 0; i--) drawPile(windowPiles[i]);
  }
  drawTree(dt);
  drawLights(dt);
  if (enabled) {
    context.fillStyle = 'rgba(237, 247, 255, 0.87)';
    context.fillStyle = '#f4faff';
    for (const flake of flakes) {
      context.globalAlpha = flake.opacity;
      context.beginPath();
      context.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.restore();
}

function snowAnimating() {
  return enabled && (spawnRate() > 0 || flakes.length || surface.hasSnow ||
    windowPiles.some((pile) => pile.hasSnow) || treePiles.some((pile) => pile.hasSnow));
}

function scheduleFrame(redraw = false) {
  if (!paused && frameId === null && surface && (redraw || tree?.mask || lightsAnimating() || snowAnimating())) {
    frameId = requestAnimationFrame(frame);
  }
}

function frame(now) {
  frameId = null;
  const cap = quality?.fps ?? config.fps;
  const decorationFps = Math.max(tree?.mask ? effectiveTreeFps() : 0, lightsAnimating() ? config.lightsFps : 0);
  const fps = snowAnimating() || !decorationFps ? cap : Math.min(cap, decorationFps);
  const interval = 1000 / Math.min(fps, 30);
  if (nextFrame === undefined || now >= nextFrame) {
    const dt = lastFrame === undefined ? interval / 1000 : Math.min(now - lastFrame, interval * 1.5) / 1000;
    nextFrame = nextFrame === undefined ? now + interval : Math.max(nextFrame + interval, now + interval / 2);
    lastFrame = now;
    positionTree();
    if (enabled) {
      updatePiles(dt);
      updateFlakes(dt);
    }
    draw(dt);
  } else {
    scheduleFrame(true);
  }
  scheduleFrame();
  if (frameId === null) {
    lastFrame = undefined;
    nextFrame = undefined;
  }
}

window.winter.onQuality((value) => {
  const previous = quality;
  quality = value;
  if (flakes.length > flakeLimit()) flakes.length = flakeLimit();
  if (lights && (previous?.fairy !== value.fairy || previous?.staticLights !== value.staticLights)) {
    layoutLights();
  }
  scheduleFrame(true);
});
window.winter.onPaused((value) => {
  paused = value;
  if (paused) {
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    lastFrame = undefined;
    nextFrame = undefined;
    cursor = null;
    context.clearRect(0, 0, width, height);
  } else {
    scheduleFrame(true);
  }
});
window.winter.onConfig((value) => {
  config = value;
  resizeCanvas();
});
window.winter.onSurface(setSurface);
window.winter.onWindows(setWindows);
window.winter.onCursor((value) => {
  cursor = value;
});
window.winter.onEnabled((value) => {
  enabled = value;
  if (!enabled) cursor = null;
  scheduleFrame(true);
});
window.winter.onTreeEnabled((value) => {
  treeEnabled = value;
  layoutTree();
  scheduleFrame(true);
});
window.winter.onDesktopWindows((value) => {
  setDesktopWindows(value);
  refreshLightsMask();
});
window.winter.onTreeRotation((value) => {
  treeRotation = value;
});
window.winter.onLightsEnabled((value) => {
  lightsEnabled = value;
  layoutLights();
  scheduleFrame(true);
});
window.winter.onLightMode((value) => {
  lightMode = value;
  if (lights) lights.nextPaint = lights.time;
  scheduleFrame(true);
});
window.winter.onReplayIntro(() => {
  replayTree();
  replayLights();
});
window.winter.onClear(() => {
  flakes.length = 0;
  for (const pile of [surface, ...windowsById.values(), ...(tree?.branches ?? [])]) {
    if (!pile) continue;
    pile.columns.fill(0);
    pile.hasSnow = false;
  }
  spawnBudget = 0;
  scatterBudget = 1;
  scheduleFrame(true);
});
window.addEventListener('resize', () => {
  if (config) {
    resizeCanvas();
    layoutTree();
    layoutLights();
  }
  scheduleFrame(true);
});

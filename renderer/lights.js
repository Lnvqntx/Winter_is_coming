'use strict';

const automaticLightModes = ['twinkle', 'chase', 'sparkle'];
let lightsEnabled = false;
let lightMode = 'auto';
let lights;

function createBulbSprites(color, size, scale) {
  const radius = size * 3;
  const side = Math.ceil(radius * 2);
  const spill = treeCanvas(side, side, scale);
  radialSprite(spill.ctx, side / 2, side / 2, radius, color);
  const states = [0.14, 0.73, 1].map((brightness) => {
    const sprite = treeCanvas(side, side, scale);
    const { ctx } = sprite;
    const middle = side / 2;
    radialSprite(ctx, middle, middle, size * 1.55, color, Math.max(0, brightness - 0.15));
    ctx.fillStyle = '#69786b';
    ctx.fillRect(middle - size * 0.26, middle - size * 0.91, size * 0.52, size * 0.48);
    ctx.fillStyle = '#202e28';
    ctx.beginPath();
    ctx.ellipse(middle, middle, size * 0.47, size * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = brightness;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(middle, middle, size * 0.43, size * 0.63, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6de';
    ctx.beginPath();
    ctx.ellipse(middle - size * 0.12, middle - size * 0.18, size * 0.11, size * 0.22, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    return sprite;
  });
  return { spill, states };
}

function layoutLights() {
  const previous = lights;
  lights = undefined;
  if (!lightsEnabled || !surface || width <= 0) return;
  const { left, right, top } = surface;
  const w = right - left;
  if (w <= 0) return;
  const size = Math.max(1, config.lightsBulbSize);
  const offset = Math.max(top + 4, config.lightsTopOffset) - top;
  const sag = Math.max(0, config.lightsSag);
  const sway = Math.abs(config.lightsSway);
  const h = Math.ceil(offset + sag + size * 4 + sway + 4);
  const scale = Math.min(window.devicePixelRatio, config.maxPixelRatio);
  const wire = treeCanvas(w, h, scale);
  const frame = treeCanvas(w, h, scale);
  const colors = config.lightsColors.map((color) => createBulbSprites(color, size, scale));
  const swags = Math.max(1, Math.min(Math.round(config.lightsSwags), Math.ceil(w / 90)));
  const span = w / swags;
  const wireY = (x) => offset + sag * Math.sin(Math.PI * (x % span) / span);
  const ctx = wire.ctx;
  ctx.beginPath();
  ctx.moveTo(0, offset);
  for (let x = 4; x < w; x += 4) ctx.lineTo(x, wireY(x));
  ctx.lineTo(w, offset);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = 'rgba(13, 30, 23, 0.9)';
  ctx.stroke();
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = 'rgba(116, 148, 110, 0.88)';
  ctx.stroke();

  const count = Math.max(1, Math.round(config.lightsBulbCount || w / Math.max(1, config.lightsBulbSpacing)));
  const bulbs = Array.from({ length: count }, (_, index) => {
    const fraction = (index + 0.5) / count;
    const x = fraction * w;
    return { x, y: wireY(x) + size * 0.91, fraction, sprites: colors[index % colors.length] };
  });
  lights = {
    width: w, height: h, left, top, wire, frame, bulbs,
    bounds: { left, top, right, bottom: Math.min(height, top + h) },
    time: previous?.time ?? 0, nextPaint: 0,
  };
  refreshLightsMask();
}

function refreshLightsMask() {
  if (lights) lights.mask = desktopOnlyMask(lights.bounds, desktopWindows);
  scheduleFrame(true);
}

function replayLights() {
  if (!lights) return;
  lights.time = 0;
  lights.nextPaint = 0;
  scheduleFrame(true);
}

function bulbPattern(mode, time, bulb, index) {
  const phase = index * 2.39;
  if (mode === 'chase') {
    const head = time / Math.max(0.1, config.lightsChaseSeconds);
    const offset = Math.abs(bulb.fraction - head % 1);
    return 0.35 + 0.63 * Math.max(0, 1 - Math.min(offset, 1 - offset) * 6);
  }
  if (mode === 'sparkle') {
    const clock = time * (0.9 + index % 5 * 0.12) + phase;
    const cycle = Math.floor(clock);
    const noise = Math.sin(cycle * 78.233 + phase * 12.9898) * 43758.5453;
    const pulse = noise - Math.floor(noise) > 0.70 ? Math.sin((clock - cycle) * Math.PI) ** 6 : 0;
    return 0.36 + pulse * 0.64;
  }
  return 0.66 + 0.26 * Math.sin(time * (0.9 + index % 7 * 0.11) + phase);
}

function drawLightSprite(ctx, sprite, x, y) {
  ctx.drawImage(sprite.image, x - sprite.w / 2, y - sprite.h / 2, sprite.w, sprite.h);
}

function renderLights() {
  const { frame, wire, time, bulbs } = lights;
  const { ctx } = frame;
  const sway = Math.sin(time * 0.72) * config.lightsSway;
  const duration = Math.max(1, config.lightsModeSeconds);
  const modeIndex = Math.floor(time / duration) % automaticLightModes.length;
  const mode = lightMode === 'auto' ? automaticLightModes[modeIndex] : lightMode;
  const next = automaticLightModes[(modeIndex + 1) % automaticLightModes.length];
  const blend = lightMode === 'auto' ? Math.max(0, 1 - (duration - time % duration) / 2) : 0;
  const intro = Math.max(0.01, config.lightsIntroSeconds);
  ctx.clearRect(0, 0, frame.w, frame.h);
  ctx.drawImage(wire.image, 0, sway, wire.w, wire.h);

  for (let i = 0; i < bulbs.length; i++) {
    const bulb = bulbs[i];
    const on = Math.max(0, Math.min(1, (time / intro - bulb.fraction * 0.85) / 0.15));
    const pattern = bulbPattern(mode, time, bulb, i);
    bulb.power = on * (blend ? pattern * (1 - blend) + bulbPattern(next, time, bulb, i) * blend : pattern);
    bulb.drawX = bulb.x + Math.sin(time * 0.77 + i * 0.13) * config.lightsSway;
    bulb.drawY = bulb.y + sway;
  }

  ctx.globalCompositeOperation = 'lighter';
  for (const bulb of bulbs) {
    if (bulb.power <= 0) continue;
    ctx.globalAlpha = config.lightsSpill * bulb.power;
    drawLightSprite(ctx, bulb.sprites.spill, bulb.drawX, bulb.drawY);
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const bulb of bulbs) {
    const { power, sprites, drawX, drawY } = bulb;
    const blendPower = Math.min(2, power * 2);
    const index = Math.floor(blendPower);
    const fraction = blendPower - index;
    ctx.globalAlpha = 1;
    drawLightSprite(ctx, sprites.states[index], drawX, drawY);
    if (fraction > 0) {
      ctx.globalAlpha = fraction;
      drawLightSprite(ctx, sprites.states[index + 1], drawX, drawY);
    }
  }
  ctx.globalAlpha = 1;
}

function drawLights(dt) {
  if (!lights?.mask) return;
  lights.time += dt;
  if (lights.time + 0.0001 >= lights.nextPaint) {
    renderLights();
    lights.nextPaint = Math.max(lights.nextPaint + 1 / config.lightsFps, lights.time);
  }
  context.save();
  context.clip(lights.mask.path, 'evenodd');
  context.drawImage(lights.frame.image, lights.left, lights.top, lights.width, lights.height);
  context.restore();
}

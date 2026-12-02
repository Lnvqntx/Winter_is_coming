'use strict';

const automaticLightModes = ['twinkle', 'chase', 'sparkle', 'wave'];
let lightsEnabled = false;
let lightMode = 'auto';
let lights;

function easeLight(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

function createBulbSprites(color, size, scale) {
  const states = [0.19, 0.63, 1].map((brightness) => {
    const sprite = treeCanvas(size * 1.25, size * 1.65, scale);
    const { ctx } = sprite;
    ctx.translate(sprite.w / 2, 0);
    ctx.beginPath();
    ctx.moveTo(-size * 0.25, size * 0.12);
    ctx.bezierCurveTo(-size * 0.26, size * 0.36, -size * 0.59, size * 0.51, -size * 0.54, size * 0.89);
    ctx.bezierCurveTo(-size * 0.50, size * 1.19, -size * 0.21, size * 1.45, 0, size * 1.52);
    ctx.bezierCurveTo(size * 0.21, size * 1.45, size * 0.50, size * 1.19, size * 0.54, size * 0.89);
    ctx.bezierCurveTo(size * 0.59, size * 0.51, size * 0.26, size * 0.36, size * 0.25, size * 0.12);
    ctx.closePath();
    ctx.fillStyle = '#26312b';
    ctx.fill();

    const glass = ctx.createRadialGradient(-size * 0.14, size * 0.64, 0, 0, size * 0.81, size * 0.68);
    glass.addColorStop(0, '#fffdf5');
    glass.addColorStop(0.27, '#fff4d9');
    glass.addColorStop(0.62, color);
    glass.addColorStop(1, color);
    ctx.globalAlpha = brightness;
    ctx.fillStyle = glass;
    ctx.fill();
    ctx.globalAlpha = 0.42 + brightness * 0.32;
    ctx.strokeStyle = '#fff9e9';
    ctx.lineWidth = size * 0.058;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-size * 0.29, size * 0.51);
    ctx.quadraticCurveTo(-size * 0.4, size * 0.68, -size * 0.36, size * 0.84);
    ctx.stroke();
    return sprite;
  });

  const halos = [2.12, 3.32].map((factor) => {
    const radius = size * factor;
    const sprite = treeCanvas(radius * 2, radius * 2, scale);
    radialSprite(sprite.ctx, radius, radius, radius, color);
    sprite.ctx.save();
    sprite.ctx.translate(radius, radius * 1.22);
    sprite.ctx.scale(0.97, 0.75);
    radialSprite(sprite.ctx, 0, 0, radius, color, 0.28);
    sprite.ctx.restore();
    return sprite;
  });
  return { states, halos };
}

function makeLightSpark(size, scale) {
  const sprite = treeCanvas(size * 2.1, size * 2.1, scale);
  const { ctx } = sprite;
  const center = sprite.w / 2;
  radialSprite(ctx, center, center, center, '#fff1c0', 0.64);
  ctx.fillStyle = '#fffbed';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    const radius = i % 2 ? size * 0.17 : size * (i % 4 ? 0.89 : 0.64);
    ctx.lineTo(center + Math.cos(angle) * radius, center + Math.sin(angle) * radius);
  }
  ctx.closePath();
  ctx.fill();
  return sprite;
}

function swagDrop(t, { depth, skew }) {
  // A parabola with a small skew term. Both ends stay fixed at their hooks.
  return 4 * depth * t * (1 - t) * (1 + skew * (2 * t - 1));
}

function paintFairyStrand(ctx, swags, span, offset, sag) {
  const depth = sag * 0.32;
  const top = offset + 11;
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(140, 143, 111, 0.5)';
  ctx.lineWidth = 1;
  for (let i = 0; i < swags - 1; i++) {
    const left = (i + 0.5) * span;
    ctx.moveTo(left, top);
    ctx.quadraticCurveTo(left + span / 2, top + 2 * depth, left + span, top);
  }
  ctx.stroke();
  for (let i = 0; i < swags - 1; i++) {
    for (let t = 0.09; t < 1; t += 0.16) {
      const x = (i + 0.5 + t) * span;
      const y = top + 4 * depth * t * (1 - t) + 2;
      radialSprite(ctx, x, y, 7, '#ffe4a8', 0.36);
      ctx.fillStyle = '#fff2cc';
      ctx.beginPath();
      ctx.arc(x, y, 1.65, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function paintLightCable(ctx, profiles, span, offset) {
  ctx.beginPath();
  for (let i = 0; i < profiles.length; i++) {
    ctx.moveTo(i * span, offset);
    for (let step = 1; step <= 28; step++) {
      const t = step / 28;
      ctx.lineTo((i + t) * span, offset + swagDrop(t, profiles[i]));
    }
  }
  ctx.lineCap = 'round';
  ctx.save();
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = '#233e34';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.stroke();
  ctx.restore();
  ctx.lineWidth = 0.85;
  ctx.strokeStyle = '#788b72';
  ctx.stroke();

  for (let i = 0; i <= profiles.length; i++) {
    const x = Math.max(3, Math.min(profiles.length * span - 3, i * span));
    ctx.fillStyle = '#343f37';
    ctx.fillRect(x - 2.8, offset - 4.5, 5.6, 8);
    ctx.fillStyle = '#a0a895';
    ctx.fillRect(x - 1.7, offset - 3.8, 2.1, 5.8);
  }
}

function paintLightSocket(ctx, bulb, size) {
  ctx.save();
  ctx.translate(bulb.x, bulb.y);
  ctx.rotate(bulb.tilt);
  ctx.strokeStyle = '#293b31';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-size * 0.12, size * 0.15, 0, bulb.drop);
  ctx.stroke();
  ctx.fillStyle = '#3d4a46';
  ctx.fillRect(-size * 0.27, bulb.drop - size * 0.09, size * 0.54, size * 0.35);
  ctx.fillStyle = '#a3aba0';
  ctx.fillRect(-size * 0.17, bulb.drop + size * 0.02, size * 0.31, size * 0.055);
  ctx.fillRect(-size * 0.17, bulb.drop + size * 0.13, size * 0.31, size * 0.055);
  ctx.restore();
}

function layoutLights() {
  const previous = lights;
  if (previous) {
    for (const layer of [previous.wire, previous.frame, previous.glow]) layer.image.width = 0;
  }
  lights = undefined;
  if (!lightsEnabled || !surface || width <= 0) return;
  const { left, top } = surface;
  const usable = surface.right - left;
  const right = surface.right - Math.max(0, Math.min(config.lightsRightMargin, usable * 0.25));
  const w = right - left;
  if (w <= 0) return;
  const size = Math.max(1, config.lightsBulbSize);
  const sway = Math.abs(config.lightsSway);
  const offset = Math.max(top + 6 + sway, config.lightsTopOffset) - top;
  const sag = Math.max(0, config.lightsSag) * w / 1440;
  const h = Math.ceil(offset + sag * 1.18 + size * 4.85 + sway + 4);
  const scale = canvasScale();
  const wire = treeCanvas(w, h, scale);
  const frame = treeCanvas(w, h, scale);
  // Bloom is soft by design, so blend it at a lower pixel density.
  const glow = treeCanvas(w, h, Math.min(scale, 0.5));
  const colors = config.lightsColors.map((color) => createBulbSprites(color, size, scale));
  const swags = Math.max(1, Math.min(Math.round(config.lightsSwags), Math.ceil(w / 90)));
  const span = w / swags;
  const shape = previous?.shape.length === swags ? previous.shape : Array.from({ length: swags }, (_, i) => ({
    depth: 0.87 + Math.random() * 0.27,
    skew: i % 3 ? (Math.random() - 0.5) * 0.33 : 0,
  }));
  const profiles = shape.map(({ depth, skew }) => ({ depth: depth * sag, skew }));
  const count = Math.max(1, Math.round(config.lightsBulbCount || w / Math.max(1, config.lightsBulbSpacing)));
  const bulbs = Array.from({ length: count }, (_, index) => {
    const fraction = (index + 0.5) / count;
    const x = fraction * w;
    const position = x / span;
    const t = position % 1;
    const profile = profiles[Math.floor(position)];
    const tangent = (swagDrop(t + 0.001, profile) - swagDrop(t - 0.001, profile)) / (span * 0.002);
    const tilt = Math.atan(tangent) * 0.34 + Math.sin(index * 2.39) * 0.09;
    const y = offset + swagDrop(t, profile);
    const drop = size * 0.31;
    return {
      x, y, tilt, drop, fraction, power: 0, sprites: colors[index % colors.length],
      socketX: x - Math.sin(tilt) * drop, socketY: y + Math.cos(tilt) * drop,
    };
  });
  if (quality?.fairy ?? config.fairyLayer) paintFairyStrand(wire.ctx, swags, span, offset, sag);
  paintLightCable(wire.ctx, profiles, span, offset);
  for (const bulb of bulbs) paintLightSocket(wire.ctx, bulb, size);
  lights = {
    width: w, height: h, left, top, wire, frame, glow, bulbs, shape, size,
    sparkle: makeLightSpark(size, scale),
    bounds: { left, top, right, bottom: Math.min(height, top + h) },
    time: previous?.time ?? 0, nextPaint: 0, lastPaint: previous?.time ?? 0, staticPainted: false,
  };
  refreshLightsMask();
}

function refreshLightsMask() {
  if (lights) lights.mask = desktopOnlyMask(lights.bounds, desktopWindows);
  scheduleFrame(true);
}

function replayLights() {
  if (!lights || quality?.staticLights) return;
  lights.time = 0;
  lights.nextPaint = 0;
  lights.lastPaint = 0;
  for (const bulb of lights.bulbs) bulb.power = 0;
  scheduleFrame(true);
}

function lightNoise(value) {
  const noise = Math.sin(value * 78.233) * 43758.5453;
  return noise - Math.floor(noise);
}

function bulbPattern(mode, time, bulb, index) {
  const phase = index * 2.39;
  if (mode === 'wave') {
    const ripple = Math.sin((bulb.fraction * 2.1 - time / Math.max(0.1, config.lightsWaveSeconds)) * Math.PI * 2);
    return 0.27 + 0.73 * easeLight((ripple + 1) / 2);
  }
  if (mode === 'chase') {
    const head = time / Math.max(0.1, config.lightsChaseSeconds);
    const offset = Math.abs(bulb.fraction - head % 1);
    return 0.35 + 0.63 * easeLight(1 - Math.min(offset, 1 - offset) * 6);
  }
  if (mode === 'sparkle') {
    const clock = time * (0.9 + index % 5 * 0.12) + phase;
    const cycle = Math.floor(clock);
    const pulse = lightNoise(cycle + phase) > 0.70 ? Math.sin((clock - cycle) * Math.PI) ** 6 : 0;
    return 0.36 + pulse * 0.64;
  }
  return 0.66 + 0.26 * Math.sin(time * (0.9 + index % 7 * 0.11) + phase);
}

function drawLightSprite(ctx, sprite, x, y) {
  ctx.drawImage(sprite.image, x - sprite.w / 2, y - sprite.h / 2, sprite.w, sprite.h);
}

function renderLights() {
  const { frame, wire, glow, time, bulbs, size, sparkle } = lights;
  const { ctx } = frame;
  const still = quality?.staticLights;
  const sway = still ? 0 : Math.sin(time * 0.72) * config.lightsSway;
  const duration = Math.max(1, config.lightsModeSeconds);
  const modeIndex = Math.floor(time / duration) % automaticLightModes.length;
  const mode = lightMode === 'auto' ? automaticLightModes[modeIndex] : lightMode;
  const next = automaticLightModes[(modeIndex + 1) % automaticLightModes.length];
  const blend = lightMode === 'auto' ? easeLight(1 - (duration - time % duration) / 2) : 0;
  const intro = Math.max(0.01, config.lightsIntroSeconds);
  const response = 1 - Math.exp(-(time - lights.lastPaint) * 14);
  lights.lastPaint = time;
  ctx.clearRect(0, 0, frame.w, frame.h);
  ctx.drawImage(wire.image, 0, sway, wire.w, wire.h);

  for (let i = 0; i < bulbs.length; i++) {
    const bulb = bulbs[i];
    const on = easeLight((time / intro - bulb.fraction * 0.85) / 0.15);
    const pattern = bulbPattern(mode, time, bulb, i);
    const target = on * (blend ? pattern * (1 - blend) + bulbPattern(next, time, bulb, i) * blend : pattern);
    bulb.power = still ? 0.7 : bulb.power + (target - bulb.power) * response;
    bulb.angle = still ? bulb.tilt : bulb.tilt + Math.sin(time * (0.81 + i % 5 * 0.09) + i * 1.77) * config.lightsSway * 0.17;
    bulb.drawX = bulb.socketX - Math.sin(bulb.angle) * size * 0.79;
    bulb.drawY = bulb.socketY + sway + Math.cos(bulb.angle) * size * 0.79;
  }

  const glowCtx = glow.ctx;
  glowCtx.clearRect(0, 0, glow.w, glow.h);
  glowCtx.globalCompositeOperation = 'lighter';
  for (const bulb of bulbs) {
    if (bulb.power <= 0) continue;
    glowCtx.globalAlpha = config.lightsSpill * bulb.power;
    drawLightSprite(glowCtx, bulb.sprites.halos[0], bulb.drawX, bulb.drawY);
    if (bulb.power > 0.7) {
      glowCtx.globalAlpha = config.lightsSpill * 0.48 * easeLight((bulb.power - 0.7) / 0.3);
      drawLightSprite(glowCtx, bulb.sprites.halos[1], bulb.drawX, bulb.drawY + size * 0.24);
    }
  }

  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(glow.image, 0, 0, glow.w, glow.h);
  ctx.globalCompositeOperation = 'source-over';
  const scale = frame.scale;
  for (const bulb of bulbs) {
    const { power, sprites } = bulb;
    const state = Math.min(2, power * 2);
    const index = Math.floor(state);
    const mix = easeLight(state - index);
    ctx.translate(bulb.socketX, bulb.socketY + sway);
    ctx.rotate(bulb.angle);
    ctx.globalAlpha = 1;
    const body = sprites.states[index];
    ctx.drawImage(body.image, -body.w / 2, 0, body.w, body.h);
    if (mix > 0) {
      ctx.globalAlpha = mix;
      const brighter = sprites.states[index + 1];
      ctx.drawImage(brighter.image, -brighter.w / 2, 0, brighter.w, brighter.h);
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }
  ctx.globalCompositeOperation = 'lighter';
  const cycle = Math.floor(time / 1.65);
  const phase = time / 1.65 - cycle;
  for (let i = 0; i < 2 && !still && phase < 0.35; i++) {
    const bulb = bulbs[Math.floor(lightNoise(cycle * 2 + i + 1) * bulbs.length)];
    ctx.globalAlpha = bulb.power * Math.sin(phase / 0.35 * Math.PI) ** 3;
    drawLightSprite(ctx, sparkle, bulb.drawX - size * 0.25, bulb.drawY - size * 0.28);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

function lightsAnimating() {
  return lights?.mask && (!quality?.staticLights || !lights.staticPainted);
}

function drawLights(dt) {
  if (!lights?.mask) return;
  if (!quality?.staticLights) lights.time += dt;
  if (quality?.staticLights ? !lights.staticPainted : lights.time + 0.0001 >= lights.nextPaint) {
    renderLights();
    lights.staticPainted = true;
    lights.nextPaint = Math.max(lights.nextPaint + 1 / config.lightsFps, lights.time);
  }
  context.save();
  context.clip(lights.mask.path, 'evenodd');
  context.drawImage(lights.frame.image, lights.left, lights.top, lights.width, lights.height);
  context.restore();
}

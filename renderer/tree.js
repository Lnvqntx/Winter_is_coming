'use strict';

const greens = ['#3ca965', '#56c47a', '#77d991', '#a3e9a0'];
const ornaments = ['#ff626e', '#ffd36e', '#82bfff', '#fff5e5'];
let treeEnabled = false;
let tree;
let treeTime = 0;
let treePiles = [];

// All text and shadow blur happen here, when a sprite is created.
function treeCanvas(w, h, scale) {
  const image = document.createElement('canvas');
  image.width = Math.ceil(w * scale);
  image.height = Math.ceil(h * scale);
  const ctx = image.getContext('2d');
  ctx.scale(scale, scale);
  return { image, ctx, w, h };
}

function glyphSprite(character, color, size, scale) {
  const box = Math.ceil(size * 1.65);
  const sprite = treeCanvas(box, box, scale);
  const { ctx } = sprite;
  ctx.font = `bold ${size}px Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = size * scale * 0.23;
  ctx.fillText(character, box / 2, box / 2);
  return sprite;
}

function drawSprite(ctx, sprite, x, y) {
  ctx.drawImage(sprite.image, x - sprite.w / 2, y - sprite.h / 2, sprite.w, sprite.h);
}

function treeGlow(ctx, x, y, radius, color) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, color);
  glow.addColorStop(1, 'rgba(83, 195, 111, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function treeStar(ctx, x, y, radius) {
  ctx.save();
  ctx.fillStyle = '#ffdf80';
  ctx.shadowColor = '#ffc751';
  ctx.shadowBlur = radius;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI / 5 - Math.PI / 2;
    const length = i % 2 ? radius * 0.44 : radius;
    ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function layoutTree() {
  tree = undefined;
  treePiles = [];
  if (!treeEnabled || !surface || width === 0 || height === 0) return;
  const { left, right, top, ground } = surface;
  const bottom = ground - config.treeBottomGap;
  const availableWidth = right - left;
  const treeHeight = Math.min(height * config.treeHeightRatio, bottom - top - config.pileMaxHeight,
    availableWidth / 0.83);
  if (treeHeight < 60) return;
  const size = treeHeight / 30;
  const stepX = size * 0.76;
  const treeWidth = Math.ceil(30 * stepX + 2 * size);
  const x = left + Math.max(0, Math.min(config.treeX, availableWidth - treeWidth));
  const y = bottom - treeHeight;
  const center = treeWidth / 2;
  const starY = size * 1.25;
  const scale = Math.min(window.devicePixelRatio, config.maxPixelRatio);
  const greenSprites = greens.map((color) => glyphSprite('$', color, size, scale));
  const brown = glyphSprite('$', '#bb8455', size, scale);
  const ornamentSprites = ornaments.map((color) => glyphSprite('h', color, size * 1.1, scale));
  const glyphs = [];
  const lights = [];
  const rows = [];
  const branches = [];

  function addGlyph(sprite, gx, gy) {
    glyphs.push({
      sprite, x: gx, y: gy, delay: Math.random() * 0.4,
      duration: 0.39 + Math.random() * 0.07,
      drift: (Math.random() - 0.5) * treeWidth * 1.8,
      rotation: (Math.random() - 0.5) * 1.3,
    });
  }

  for (let tier = 0; tier < 4; tier++) {
    for (let row = 0; row < 6; row++) {
      const rowIndex = tier * 6 + row;
      const half = tier + Math.round(row * (5 + tier * 2) / 5);
      const gy = size * (3 + rowIndex);
      rows.push(half * stepX + size / 2);
      for (let col = -half; col <= half; col++) {
        const shade = (rowIndex * 3 + Math.abs(col) + (col > 0 ? 1 : 0)) % greens.length;
        addGlyph(greenSprites[shade], center + col * stepX, gy);
      }
      if (row === 2 || row === 4 || row === 5) {
        for (const fraction of row === 5 ? [-0.81, 0, 0.81] : [-0.55, 0.64]) {
          lights.push({ x: center + Math.round(half * fraction) * stepX, y: gy });
        }
      }
      if (row === 5 && config.treeBranchSnow) {
        for (const side of [-1, 1]) {
          const tip = x + center + side * half * stepX;
          const branchLeft = tip - stepX / 2;
          branches.push({
            left: branchLeft, right: branchLeft + stepX, offset: gy - size * 0.43,
            count: Math.ceil(stepX / config.pileColumnWidth), columns: new Float32Array(0),
            maxHeight: config.treeBranchPileMaxHeight, hasSnow: false,
          });
        }
      }
    }
  }
  for (let row = 0; row < 3; row++) {
    for (let col = -1; col <= 1; col++) addGlyph(brown, center + col * stepX, size * (27 + row));
  }

  const body = treeCanvas(treeWidth, treeHeight, scale);
  const composite = treeCanvas(treeWidth, treeHeight, scale);
  body.ctx.save();
  body.ctx.translate(center, treeHeight - size * 1.5);
  body.ctx.scale(2.2, 1);
  treeGlow(body.ctx, 0, 0, size * 1.5, 'rgba(97, 205, 125, 0.30)');
  body.ctx.restore();
  for (const glyph of glyphs) drawSprite(body.ctx, glyph.sprite, glyph.x, glyph.y);
  treeStar(body.ctx, center, starY, size * 0.79);
  tree = {
    x, y, baseY: y, w: treeWidth, h: treeHeight, size, center, starY, rows, glyphs, lights,
    ornamentSprites, body, composite, branches, idleFrame: -1,
  };
  positionTree();
  updateTreePiles();
}

function positionTree() {
  if (!tree) return;
  let depth = 0;
  if (enabled && surface.hasSnow) {
    const center = tree.x + tree.center - surface.left;
    const first = Math.floor((center - tree.size * 1.5) / config.pileColumnWidth);
    const last = Math.floor((center + tree.size * 1.5) / config.pileColumnWidth);
    for (let column = first; column <= last; column++) {
      depth = Math.max(depth, surface.columns[column] ?? 0);
    }
  }
  tree.y = tree.baseY - depth;
  for (const branch of tree.branches) branch.ground = tree.y + branch.offset;
}

function updateTreePiles() {
  treePiles = tree && config.treeBranchSnow && treeTime >= config.treeIntroSeconds * 0.86
    ? tree.branches : [];
}

function treeHalfWidth(y) {
  if (!tree) return 0;
  const row = Math.round((y - tree.y) / tree.size - 3);
  return tree.rows[row] ?? (row >= 24 && row <= 26 ? tree.size * 1.4 : 0);
}

function treeContains(x, y) {
  const half = treeHalfWidth(y);
  return half > 0 && Math.abs(x - tree.x - tree.center) < half;
}

function replayTree() {
  treeTime = 0;
  if (!tree) layoutTree();
  if (tree) {
    tree.idleFrame = -1;
    for (const branch of tree.branches) {
      branch.columns.fill(0);
      branch.hasSnow = false;
    }
  }
  updateTreePiles();
  scheduleFrame(true);
}

function treeAnimating() {
  return Boolean(tree && treeTime < config.treeIntroSeconds);
}

function drawTree(dt) {
  if (!tree) return;
  const { x, y, w, h, size, center, starY, glyphs, lights, ornamentSprites, body, composite } = tree;
  treeTime += dt;
  const phase = treeTime / config.treeIntroSeconds;
  if (phase < 0.86) {
    for (const glyph of glyphs) {
      const t = (phase - glyph.delay) / glyph.duration;
      if (t <= 0) continue;
      if (t >= 1) {
        drawSprite(context, glyph.sprite, x + glyph.x, y + glyph.y);
        continue;
      }
      const drop = t < 0.82 ? (t / 0.82) ** 2 : 1 - 0.022 * Math.sin((t - 0.82) / 0.18 * Math.PI);
      const gy = -glyph.sprite.h + drop * (y + glyph.y + glyph.sprite.h);
      context.save();
      context.translate(x + glyph.x + (1 - t) * glyph.drift, gy);
      context.rotate((1 - t) * glyph.rotation);
      drawSprite(context, glyph.sprite, 0, 0);
      context.restore();
    }
    return;
  }

  if (tree.idleFrame === -1) updateTreePiles();
  const idleFrame = Math.floor(treeTime * config.treeIdleFps);
  if (idleFrame !== tree.idleFrame) {
    tree.idleFrame = idleFrame;
    const ctx = composite.ctx;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(body.image, 0, 0, w, h);
    for (let i = 0; i < lights.length; i++) {
      const light = lights[i];
      const cycle = treeTime * 0.24 + i * 1.71;
      const color = Math.floor(cycle) % ornamentSprites.length;
      const mix = cycle % 1;
      const brightness = 0.66 + 0.34 * Math.sin(treeTime * (1.4 + i % 5 * 0.16) + i * 2.4);
      ctx.globalAlpha = (1 - mix) * brightness;
      drawSprite(ctx, ornamentSprites[color], light.x, light.y);
      ctx.globalAlpha = mix * brightness;
      drawSprite(ctx, ornamentSprites[(color + 1) % ornamentSprites.length], light.x, light.y);
    }
    ctx.globalAlpha = 0.18;
    for (let i = 0; i < 6; i++) {
      const glyph = glyphs[(idleFrame + i * 47) % glyphs.length];
      drawSprite(ctx, glyph.sprite, glyph.x, glyph.y);
    }
    ctx.globalAlpha = 1;
  }
  context.drawImage(composite.image, x, y, w, h);
  if (phase < 1) {
    const pulse = Math.sin((phase - 0.86) / 0.14 * Math.PI);
    treeGlow(context, x + center, y + starY, size * 4, `rgba(255, 221, 131, ${pulse * 0.36})`);
  }
}

'use strict';

function treeCanvas(w, h, scale) {
  const image = document.createElement('canvas');
  image.width = Math.ceil(w * scale);
  image.height = Math.ceil(h * scale);
  const ctx = image.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  return { image, ctx, w, h, scale };
}

function radialSprite(ctx, x, y, radius, color, strength = 1) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, color);
  glow.addColorStop(1, 'transparent');
  ctx.globalAlpha = strength;
  ctx.fillStyle = glow;
  ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  ctx.globalAlpha = 1;
}

function buildTreeAtlas(size, scale) {
  const chars = [...new Set(['$', ...config.treeCharset])];
  const colors = [...config.treeColors, ...config.treeTrunkColors, ...config.treeGarlandColors];
  const buckets = [0.75, 1, 1.25];
  const cell = Math.ceil(size * scale * 3.6);
  const cols = 16;
  const count = chars.length * colors.length * buckets.length +
    config.treeBaubleColors.length + config.treeFairyColors.length + 1;
  const image = document.createElement('canvas');
  image.width = cols * cell;
  image.height = Math.ceil(count / cols) * cell;
  const ctx = image.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let index = 0;

  function tile(paint) {
    const sx = index % cols * cell;
    const sy = Math.floor(index++ / cols) * cell;
    ctx.save();
    ctx.translate(sx + cell / 2, sy + cell / 2);
    ctx.scale(scale, scale);
    paint();
    ctx.restore();
    return { sx, sy };
  }

  const glyph = chars.map((char) => colors.map((color) => buckets.map((bucket) => tile(() => {
    ctx.font = `bold ${size * bucket}px Menlo, monospace`;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = size * scale * (color === colors[0] ? 0.13 : 0.26);
    ctx.fillText(char, 0, 0);
  }))));

  const bauble = config.treeBaubleColors.map((color, i) => tile(() => {
    radialSprite(ctx, 0, 0, size * 1.6, color, 0.65);
    radialSprite(ctx, 0, 0, size * 0.78, color);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `bold ${size * 0.85}px Menlo, monospace`;
    ctx.fillStyle = '#fff6e8';
    ctx.fillText('hco$*'[i % 5], 0, 0);
    ctx.beginPath();
    ctx.arc(-size * 0.22, -size * 0.25, size * 0.13, 0, Math.PI * 2);
    ctx.fill();
  }));

  const fairy = config.treeFairyColors.map((color) => tile(() => {
    radialSprite(ctx, 0, 0, size * 0.81, color, 0.82);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }));

  const star = tile(() => {
    const radius = size * 1.12;
    radialSprite(ctx, 0, 0, size * 1.78, config.treeStarColor, 0.67);
    ctx.strokeStyle = config.treeStarColor;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = size * 0.07;
    ctx.beginPath();
    ctx.moveTo(-size * 1.66, 0);
    ctx.lineTo(size * 1.66, 0);
    ctx.moveTo(0, -size * 1.66);
    ctx.lineTo(0, size * 1.66);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = config.treeStarColor;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const angle = i * Math.PI / 5 - Math.PI / 2;
      const length = i % 2 ? radius * 0.4 : radius;
      ctx.lineTo(Math.cos(angle) * length, Math.sin(angle) * length);
    }
    ctx.closePath();
    ctx.fill();
  });

  return { image, cell, unit: cell / scale, chars, glyph, bauble, fairy, star };
}

function blitTreeSprite(ctx, atlas, tile, x, y, size = 1) {
  const side = atlas.unit * size;
  ctx.drawImage(atlas.image, tile.sx, tile.sy, atlas.cell, atlas.cell,
    x - side / 2, y - side / 2, side, side);
}

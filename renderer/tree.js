'use strict';

const turn = Math.PI * 2;
let treeEnabled = false;
let treeRotation = false;
let desktopWindows = null;
let tree;
let treePiles = [];

function buildTreeModel(atlas) {
  const foliage = [];
  const accents = [];
  const trunk = [];
  const count = Math.max(1, Math.round(config.treeGlyphCount));
  const tiers = Math.max(2, Math.round(config.treeTierCount));
  const arms = Array.from({ length: tiers }, (_, tier) =>
    Array.from({ length: 10 + tier }, (_, arm) =>
      (arm / (10 + tier) + tier * 0.137 + (Math.random() - 0.5) * 0.025) * turn));

  function branch(tier, arm, fraction, jitter) {
    const level = tier / (tiers - 1);
    const angle = arms[tier][arm] + fraction * 0.39;
    const radius = (0.069 + level * 0.303) * fraction;
    const spread = jitter * (0.45 + level * 0.55);
    return {
      x: Math.cos(angle) * radius + (Math.random() - 0.5) * spread,
      y: 0.12 + 0.673 * level + 0.082 * fraction ** 2 + (Math.random() - 0.5) * spread * 1.8,
      z: Math.sin(angle) * radius + (Math.random() - 0.5) * spread,
    };
  }

  function add(list, point, kind, char = 0, color = 0) {
    list.push({
      ...point, kind, char, color,
      phase: Math.random() * turn, rate: 0.7 + Math.random() * 3.1,
      shadeVariation: (Math.random() - 0.5) * 0.14,
      delay: Math.random() * 0.39, duration: 0.35 + Math.random() * 0.09,
      drift: (Math.random() - 0.5) * 0.75,
    });
  }

  const trunkCount = Math.min(count, Math.max(1, Math.round(count * 0.047)));
  for (let i = 0; i < count - trunkCount; i++) {
    const tier = Math.min(tiers - 1, Math.floor(Math.random() ** 0.69 * tiers));
    const arm = Math.floor(Math.random() * arms[tier].length);
    const fraction = 0.055 + Math.random() ** 0.62 * 0.945;
    const char = atlas.chars.length === 1 || Math.random() < config.treeDollarWeight ? 0 :
      1 + Math.floor(Math.random() * (atlas.chars.length - 1));
    add(foliage, branch(tier, arm, fraction, 0.088), 'foliage', char);
  }

  for (let i = 0; i < trunkCount; i++) {
    const angle = Math.random() * turn;
    const radius = Math.sqrt(Math.random()) * 0.042;
    add(trunk, { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius, y: 0.816 + Math.random() * 0.174 }, 'trunk');
  }

  for (let strand = 0; strand < config.treeGarlandCount; strand++) {
    for (let i = 0; i < 100; i++) {
      const t = i / 99;
      const angle = t * turn * 2.15 + strand * turn / config.treeGarlandCount;
      const radius = 0.089 + (0.288 * t) + 0.011 * Math.sin(t * turn * 6);
      add(accents, {
        x: Math.cos(angle) * radius, z: Math.sin(angle) * radius,
        y: 0.209 + t * 0.638 + 0.012 * Math.sin(angle * 2),
      }, 'garland', i % 4 ? 0 : i % atlas.chars.length, strand % config.treeGarlandColors.length);
    }
  }

  for (let i = 0; i < config.treeOrnamentCount; i++) {
    const tier = 1 + i % (tiers - 1);
    const arm = Math.floor(i / (tiers - 1) * 2.63 + tier) % arms[tier].length;
    add(accents, branch(tier, arm, 0.94, 0.01), 'bauble', 0, i % config.treeBaubleColors.length);
  }
  for (let i = 0; i < config.treeLightCount; i++) {
    const tier = Math.min(tiers - 1, Math.floor(Math.random() ** 0.72 * tiers));
    add(accents, branch(tier, Math.floor(Math.random() * arms[tier].length), 0.44 + Math.random() * 0.55, 0.049),
      'fairy', 0, i % config.treeFairyColors.length);
  }

  return { foliage, trunk, accents, projected: [] };
}

function layoutTree() {
  const previous = tree;
  if (previous) {
    for (const layer of [previous.layer, previous.glow, previous.atlas]) layer.image.width = 0;
  }
  tree = undefined;
  treePiles = [];
  if (treeEnabled && surface && width && height) {
    const { left, right, top, ground } = surface;
    const bottom = ground - config.treeBottomGap;
    const space = right - left;
    const h = Math.min(height * config.treeHeightRatio, bottom - top - config.pileMaxHeight,
      (space - 1) / config.treeWidthRatio);
    if (h >= 60) {
      const w = Math.ceil(h * config.treeWidthRatio);
      const x = left + Math.max(0, Math.min(config.treeX, space - w));
      const scale = canvasScale();
      const layer = treeCanvas(w, bottom - top, scale);
      const atlas = buildTreeAtlas(h * config.treeGlyphSize, scale);
      const model = previous?.model ?? buildTreeModel(atlas);
      const glow = treeCanvas(w, h, scale);
      glow.ctx.save();
      glow.ctx.translate(w / 2, h * 0.974);
      glow.ctx.scale(3.8, 0.29);
      radialSprite(glow.ctx, 0, 0, h * 0.083, config.treeGarlandColors[0], 0.31);
      glow.ctx.restore();
      glow.ctx.save();
      glow.ctx.translate(w / 2, h * 0.53);
      glow.ctx.scale(0.77, 1.15);
      radialSprite(glow.ctx, 0, 0, h * 0.4, config.treeGarlandColors[0], 0.11);
      glow.ctx.restore();
      tree = {
        x, w, h, top, bottom, y: bottom - h, layer, atlas, glow, model,
        time: previous?.time ?? 0, angle: previous?.angle ?? 0, nextPaint: 0,
        glyphCount: previous?.glyphCount ?? config.treeGlyphCount,
        fps: previous?.fps ?? config.treeFps, cost: 0, samples: 0,
      };
      const branches = [];
      if (config.treeBranchSnow) {
        for (let tier = 0; tier < config.treeTierCount; tier++) {
          const level = tier / Math.max(1, config.treeTierCount - 1);
          const radius = (0.069 + level * 0.303) * w / 0.83;
          for (const side of [-1, 1]) {
            const branchLeft = x + w / 2 + side * radius - h * 0.012;
            const branchWidth = h * 0.024;
            branches.push({
              left: branchLeft, right: branchLeft + branchWidth, offset: h * (0.186 + 0.673 * level),
              count: Math.ceil(branchWidth / config.pileColumnWidth), columns: new Float32Array(0),
              maxHeight: config.treeBranchPileMaxHeight, hasSnow: false,
            });
          }
        }
      }
      tree.branches = branches;
      positionTree();
    }
  }
  refreshTreeMask(true);
}

function treeAnimating() {
  return tree && tree.time < config.treeIntroSeconds;
}

function refreshTreeMask(reportBounds = false) {
  if (tree) {
    const top = treeAnimating() ? tree.top :
      Math.max(tree.top, tree.bottom - tree.h - config.pileMaxHeight - tree.h * 0.03);
    tree.bounds = { left: tree.x, right: tree.x + tree.w, top, bottom: tree.bottom };
    tree.mask = desktopOnlyMask(tree.bounds, desktopWindows);
  }
  if (reportBounds) window.winter.setTreeBounds(tree?.bounds ?? null);
  treePiles = tree?.mask && !treeAnimating() ? tree.branches : [];
  scheduleFrame(true);
}

function setDesktopWindows(value) {
  desktopWindows = value;
  refreshTreeMask();
}

function positionTree() {
  if (!tree) return;
  let depth = 0;
  if (enabled && surface.hasSnow) {
    const center = tree.x + tree.w / 2 - surface.left;
    const radius = tree.h * 0.064;
    const first = Math.floor((center - radius) / config.pileColumnWidth);
    const last = Math.floor((center + radius) / config.pileColumnWidth);
    for (let column = first; column <= last; column++) {
      depth = Math.max(depth, surface.columns[column] ?? 0);
    }
  }
  tree.y = tree.bottom - tree.h - depth;
  for (const branch of tree.branches) branch.ground = tree.y + branch.offset;
}

function replayTree() {
  if (!tree) return;
  tree.time = 0;
  tree.angle = 0;
  tree.nextPaint = 0;
  for (const branch of tree.branches) {
    branch.columns.fill(0);
    branch.hasSnow = false;
  }
  refreshTreeMask(true);
}

function projectTreePoint(point, cosine, sine, phase) {
  const { h, w, y, top } = tree;
  const x = point.x * cosine - point.z * sine;
  const z = point.x * sine + point.z * cosine;
  const perspective = 1 / (1 - z * 0.56);
  point.px = w / 2 + x * perspective * w / 0.83;
  point.py = y - top + (0.87 + (point.y - 0.87 + z * 0.055) * perspective) * h;
  point.depth = z;
  point.shade = Math.max(0, Math.min(0.999, 0.49 + z * 1.03 - x * 0.62 + point.shadeVariation));
  point.bucket = z < -0.095 ? 0 : z > 0.115 ? 2 : 1;
  point.perspective = perspective;
  if (phase < 0.84 && (point.kind === 'foliage' || point.kind === 'trunk')) {
    const t = (phase - point.delay) / point.duration;
    if (t <= 0) return false;
    if (t < 1) {
      const drop = t < 0.82 ? (t / 0.82) ** 2 : 1 - 0.026 * Math.sin((t - 0.82) / 0.18 * Math.PI);
      point.px += w * point.drift * (1 - t) ** 2;
      point.py = -h * 0.08 + drop * (point.py + h * 0.08);
    }
  }
  return true;
}

function paintTreePoint(ctx, point, fade) {
  const { atlas, time } = tree;
  const depth = Math.max(0.24, 0.75 + point.depth * 0.72);
  let tile;
  let size = 1;
  if (point.kind === 'foliage' || point.kind === 'trunk') {
    const trunk = point.kind === 'trunk';
    const colors = trunk ? config.treeTrunkColors.length : config.treeColors.length;
    const offset = trunk ? config.treeColors.length : 0;
    tile = atlas.glyph[point.char][offset + Math.floor(point.shade * colors)][point.bucket];
    ctx.globalAlpha = depth;
  } else {
    ctx.globalAlpha = depth * fade * (0.66 + 0.34 * Math.sin(time * point.rate + point.phase));
    if (point.kind === 'bauble') {
      const cycle = time * 0.09 + point.phase / turn;
      const step = Math.floor(cycle);
      const color = (point.color + step) % atlas.bauble.length;
      const mix = Math.max(0, (cycle - step - 0.75) * 4);
      tile = atlas.bauble[color];
      size = 1.16 * point.perspective;
      if (mix > 0) {
        const alpha = ctx.globalAlpha;
        ctx.globalAlpha = alpha * mix;
        blitTreeSprite(ctx, atlas, atlas.bauble[(color + 1) % atlas.bauble.length], point.px, point.py, size);
        ctx.globalAlpha = alpha * (1 - mix);
      }
    } else if (point.kind === 'fairy') {
      tile = atlas.fairy[point.color];
      size = point.perspective;
    } else {
      const color = config.treeColors.length + config.treeTrunkColors.length + point.color;
      tile = atlas.glyph[point.char][color][point.bucket];
      size = 1.22;
    }
  }
  blitTreeSprite(ctx, atlas, tile, point.px, point.py, size);
}

function renderTreeLayer(phase) {
  const { atlas, model, layer, glow, y, top, h, w } = tree;
  const { ctx } = layer;
  const cosine = Math.cos(tree.angle);
  const sine = Math.sin(tree.angle);
  const fade = Math.max(0, Math.min(1, (phase - 0.79) / 0.21));
  const points = model.projected;
  points.length = 0;
  for (let i = 0; i < Math.min(Math.min(tree.glyphCount, quality?.treeGlyphs ?? tree.glyphCount) - model.trunk.length, model.foliage.length); i++) {
    const point = model.foliage[i];
    if (projectTreePoint(point, cosine, sine, phase)) points.push(point);
  }
  for (const point of model.trunk) {
    if (projectTreePoint(point, cosine, sine, phase)) points.push(point);
  }
  if (fade > 0) {
    for (const point of model.accents) {
      if (projectTreePoint(point, cosine, sine, phase)) points.push(point);
    }
  }
  points.sort((a, b) => a.depth - b.depth);
  ctx.clearRect(0, 0, layer.w, layer.h);
  ctx.globalAlpha = fade;
  ctx.drawImage(glow.image, 0, y - top, w, h);
  for (const point of points) paintTreePoint(ctx, point, fade);
  ctx.globalAlpha = fade * (0.89 + 0.11 * Math.sin(tree.time * 2.4));
  const pulse = phase > 0.82 && phase < 1 ? Math.sin((phase - 0.82) / 0.18 * Math.PI) : 0;
  blitTreeSprite(ctx, atlas, atlas.star, w / 2, y - top + h * 0.078, 2.2 + pulse * 0.8);
  if (pulse > 0) {
    ctx.globalAlpha = pulse * 0.52;
    ctx.drawImage(glow.image, 0, y - top, w, h);
  }
  ctx.globalAlpha = 1;
}

function tuneTreePerformance(cost) {
  tree.cost = tree.samples ? tree.cost * 0.85 + cost * 0.15 : cost;
  if (++tree.samples < 15 || tree.cost <= config.treeFrameBudgetMs) return;
  const minGlyphs = Math.min(config.treeGlyphCount, config.treeMinGlyphCount);
  const minFps = Math.min(config.treeFps, config.treeMinFps);
  tree.glyphCount = Math.max(minGlyphs, Math.floor(tree.glyphCount * 0.8));
  tree.fps = Math.max(minFps, Math.floor(tree.fps * 0.85));
  tree.samples = 0;
}

function effectiveTreeFps() {
  return Math.min(tree.fps, quality?.treeFps ?? tree.fps);
}

function drawTree(dt) {
  if (!tree?.mask) return;
  const intro = treeAnimating();
  tree.time += dt;
  if (intro && !treeAnimating()) refreshTreeMask(true);
  if (!tree.mask) return;
  if (treeRotation && !intro) tree.angle = (tree.angle + dt * turn / config.treeRotationSeconds) % turn;

  const fps = effectiveTreeFps();
  const treeSetsCadence = !snowAnimating() && (!lightsAnimating() || fps >= config.lightsFps);
  if (treeSetsCadence || tree.time + 0.0001 >= tree.nextPaint) {
    const start = performance.now();
    renderTreeLayer(tree.time / config.treeIntroSeconds);
    if (!quality || (quality.treeGlyphs === config.treeGlyphCount && quality.treeFps === config.treeFps)) {
      tuneTreePerformance(performance.now() - start);
    }
    tree.nextPaint = Math.max(tree.nextPaint + 1 / fps, tree.time);
  }

  context.save();
  context.clip(tree.mask.path, 'evenodd');
  const { layer, bounds, top, x } = tree;
  const start = Math.max(0, Math.floor((bounds.top - top) * layer.scale));
  const pixels = layer.image.height - start;
  context.drawImage(layer.image, 0, start, layer.image.width, pixels,
    x, top + start / layer.scale, layer.w, pixels / layer.scale);
  if (enabled) {
    context.fillStyle = 'rgba(237, 247, 255, 0.87)';
    for (const branch of treePiles) drawPile(branch);
  }
  context.restore();
}

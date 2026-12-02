'use strict';

let windowEntries = null;
let windowPiles = [];
let windowsById = new Map();

function exposedSpans(entry, frontWindows) {
  const { top, left, right, ground } = surface;
  const gap = config.windowSnowMinTopGap;
  const spanLeft = Math.max(left, entry.x);
  const spanRight = Math.min(right, entry.x + entry.w);
  if (spanLeft >= spanRight || entry.y < top + gap || entry.y >= ground) return [];

  let spans = [[spanLeft, spanRight]];
  for (const front of frontWindows) {
    // A foreground window can block the approach even if it ends above this edge.
    if (front.y > entry.y || front.y + front.h <= entry.y - gap) continue;
    const right = front.x + front.w;
    spans = spans.flatMap(([start, end]) => {
      if (right <= start || front.x >= end) return [[start, end]];
      const remaining = [];
      if (front.x > start) remaining.push([start, front.x]);
      if (right < end) remaining.push([right, end]);
      return remaining;
    });
    if (!spans.length) break;
  }
  return spans;
}

function releaseColumns(pile, first, budget) {
  if (!pile.hasSnow || budget === 0) return 0;
  let released = 0;
  let depth = 0;
  let candidateX;
  const end = pile.count;
  for (let i = first; i < end && released < budget; i++) {
    if (!pile.columns[i]) continue;
    const x = Math.min(pile.right - 0.001, pile.left + (i + 0.5) * config.pileColumnWidth);
    if (x < 0 || x >= width || !isExposed(pile, x)) continue;
    candidateX = x;
    depth += pile.columns[i];
    if (depth >= config.pileDeposit) {
      addFlake(x, pile.ground - config.radius[1]);
      released++;
      depth = 0;
    }
  }
  if (!released && candidateX !== undefined) {
    addFlake(candidateX, pile.ground - config.radius[1]);
    released++;
  }
  return released;
}

function setWindows(entries) {
  windowEntries = entries;
  if (entries === null) {
    windowPiles = [];
    windowsById.clear();
    scheduleFrame(true);
    return;
  }

  if (!surface) return;
  const active = new Map();
  const frontWindows = [];
  const { top, left, right, ground } = surface;
  const maximizedRatio = Math.min(1, config.windowSnowMaximizedRatio);
  let budget = Math.min(config.windowReleaseLimit, config.flakeLimit - flakes.length);
  for (const entry of entries) {
    const visibleWidth = Math.min(right, entry.x + entry.w) - Math.max(left, entry.x);
    const visibleHeight = Math.min(ground, entry.y + entry.h) - Math.max(top, entry.y);
    const coversWorkArea = visibleWidth >= (right - left) * maximizedRatio &&
      visibleHeight >= (ground - top) * maximizedRatio;
    const spans = coversWorkArea ? [] : exposedSpans(entry, frontWindows);
    // Even windows without a pile can block the approach to windows behind them.
    frontWindows.push(entry);
    if (!spans.length) continue;

    const count = Math.ceil(entry.w / config.pileColumnWidth);
    // Each poll coalesces drag events. Keep the original columns at the new origin.
    const previous = windowsById.get(entry.id);
    const pile = previous ?? { columns: new Float32Array(0), hasSnow: false };
    if (previous && count < previous.count) {
      budget -= releaseColumns(previous, count, budget);
      pile.columns.fill(0, count);
    }
    Object.assign(pile, {
      left: entry.x, right: entry.x + entry.w, ground: entry.y, count, spans,
    });
    active.set(entry.id, pile);
  }

  for (const [id, pile] of windowsById) {
    if (!active.has(id)) budget -= releaseColumns(pile, 0, budget);
  }
  windowsById = active;
  windowPiles = [...active.values()];
  scheduleFrame(true);
}

function isExposed(pile, x) {
  return !pile.spans || pile.spans.some(([left, right]) => x >= left && x < right);
}

function pileLanding(x, oldBottom, bottom) {
  let landing;
  let earliest = Infinity;
  // Iterate in front-to-back order so the foreground wins ties.
  for (let i = 0; i < windowPiles.length + treePiles.length; i++) {
    const windowPile = i < windowPiles.length;
    const pile = windowPile ? windowPiles[i] : treePiles[i - windowPiles.length];
    const maxHeight = pile.maxHeight ?? config.windowPileMaxHeight;
    if (pile.ground < 0 || oldBottom > pile.ground || bottom < pile.ground - maxHeight ||
        x < pile.left || x >= pile.right) continue;
    const column = Math.floor((x - pile.left) / config.pileColumnWidth);
    const top = pile.ground - (pile.columns[column] ?? 0);
    const hit = oldBottom <= top ? top : pile.ground;
    if (bottom >= hit && hit < earliest && isExposed(pile, x) &&
        (windowPile || tree.mask.contains(x, pile.ground))) {
      earliest = hit;
      landing = pile;
    }
  }
  return landing;
}

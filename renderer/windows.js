'use strict';

let windowPiles = [];
let windowsById = new Map();

function exposedSpans(entry, frontWindows) {
  let spans = [[entry.x, entry.x + entry.w]];
  for (const front of frontWindows) {
    if (front.y > entry.y || front.y + front.h <= entry.y) continue;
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
  if (entries === null) {
    windowPiles = [];
    windowsById.clear();
    scheduleFrame(true);
    return;
  }

  const active = new Map();
  const frontWindows = [];
  let budget = Math.min(config.windowReleaseLimit, config.flakeLimit - flakes.length);
  for (const entry of entries) {
    const count = Math.ceil(entry.w / config.pileColumnWidth);
    const spans = exposedSpans(entry, frontWindows);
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
    frontWindows.push(entry);
  }

  for (const [id, pile] of windowsById) {
    if (!active.has(id)) budget -= releaseColumns(pile, 0, budget);
  }
  windowsById = active;
  windowPiles = [...active.values()].filter((pile) => pile.spans.length);
  scheduleFrame(true);
}

function isExposed(pile, x) {
  return !pile.spans || pile.spans.some(([left, right]) => x >= left && x < right);
}

function windowLanding(x, oldBottom, bottom) {
  let landing;
  let earliest = Infinity;
  // Iterate in front-to-back order so the foreground wins ties.
  for (const pile of windowPiles) {
    if (pile.ground < 0 || oldBottom > pile.ground || bottom < pile.ground - config.windowPileMaxHeight ||
        x < pile.left || x >= pile.right) continue;
    const column = Math.floor((x - pile.left) / config.pileColumnWidth);
    const top = pile.ground - (pile.columns[column] ?? 0);
    const hit = oldBottom <= top ? top : pile.ground;
    if (bottom >= hit && hit < earliest && isExposed(pile, x)) {
      earliest = hit;
      landing = pile;
    }
  }
  return landing;
}

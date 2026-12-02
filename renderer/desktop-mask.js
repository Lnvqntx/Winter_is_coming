'use strict';

// Subtract each occupied rectangle from the remaining desktop. The disjoint
// result keeps overlapping app windows masked and can be cached between polls.
function desktopOnlyMask(bounds, snapshot) {
  if (!snapshot || snapshot.fullScreen) return null;
  let visible = [bounds];
  for (const { x, y, w, h } of snapshot.windows) {
    const next = [];
    for (const region of visible) {
      const left = Math.max(region.left, x);
      const top = Math.max(region.top, y);
      const right = Math.min(region.right, x + w);
      const bottom = Math.min(region.bottom, y + h);
      if (left >= right || top >= bottom) {
        next.push(region);
        continue;
      }
      if (region.top < top) next.push({ ...region, bottom: top });
      if (region.bottom > bottom) next.push({ ...region, top: bottom });
      if (region.left < left) next.push({ left: region.left, top, right: left, bottom });
      if (region.right > right) next.push({ left: right, top, right: region.right, bottom });
    }
    visible = next;
    if (!visible.length) return null;
  }

  const path = new Path2D();
  for (const { left, top, right, bottom } of visible) {
    path.rect(left, top, right - left, bottom - top);
  }
  return {
    path,
    contains: (x, y) => visible.some(({ left, top, right, bottom }) =>
      x >= left && x < right && y >= top && y < bottom),
  };
}

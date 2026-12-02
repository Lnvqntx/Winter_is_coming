'use strict';

ObjC.import('CoreGraphics');
ObjC.import('Foundation');

function run() {
  // kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements
  const list = $.CGWindowListCopyWindowInfo(1 | 16, 0);
  const windows = ObjC.deepUnwrap(ObjC.castRefToObject(list));
  if (!Array.isArray(windows)) return 'null';
  return JSON.stringify(windows.flatMap((entry, z) => {
    const bounds = entry && entry.kCGWindowBounds;
    if (!bounds || entry.kCGWindowLayer !== 0) return [];
    return [{
      id: entry.kCGWindowNumber,
      pid: entry.kCGWindowOwnerPID,
      owner: entry.kCGWindowOwnerName || '',
      name: entry.kCGWindowName || '',
      x: bounds.X,
      y: bounds.Y,
      w: bounds.Width,
      h: bounds.Height,
      layer: entry.kCGWindowLayer,
      z,
    }];
  }));
}

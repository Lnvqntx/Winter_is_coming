'use strict';

const path = require('node:path');
const { app, BrowserWindow, Menu, nativeImage, powerMonitor, screen, Tray } = require('electron');
const config = require('./config');

let overlay;
let tray;
let cursorTimer;
let displayTimer;
let geometry;
let snowEnabled = true;
let rendererReady = false;

function send(channel, value) {
  if (rendererReady && overlay && !overlay.isDestroyed()) {
    overlay.webContents.send(channel, value);
  }
}

function equalBounds(a, b) {
  return a && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

function updateDisplay() {
  const { bounds, workArea } = screen.getPrimaryDisplay();
  const next = {
    left: Math.max(0, workArea.x - bounds.x),
    right: Math.min(bounds.width, workArea.x + workArea.width - bounds.x),
    ground: Math.min(bounds.height, workArea.y + workArea.height - bounds.y),
  };

  if (!equalBounds(geometry?.bounds, bounds)) {
    overlay.setBounds(bounds);
  }
  if (!geometry || !equalBounds(geometry.bounds, bounds) ||
      next.left !== geometry.left || next.right !== geometry.right || next.ground !== geometry.ground) {
    geometry = { bounds, ...next };
    send('snow:surface', next);
  }
}

function pollCursor() {
  const point = screen.getCursorScreenPoint();
  const { bounds } = geometry;
  const x = point.x - bounds.x;
  const y = point.y - bounds.y;
  send('snow:cursor', x >= 0 && x < bounds.width && y >= 0 && y < bounds.height ? { x, y } : null);
}

function setSnowEnabled(enabled) {
  snowEnabled = enabled;
  clearInterval(cursorTimer);
  clearInterval(displayTimer);
  send('snow:enabled', enabled);
  if (enabled) {
    updateDisplay();
    pollCursor();
    cursorTimer = setInterval(pollCursor, 1000 / config.cursorHz);
    displayTimer = setInterval(updateDisplay, config.displayCheckMs);
  }
}

function createTray() {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18"><path d="M9 1v16M2 5l14 8M2 13l14-8M6 2l3 3 3-3M6 16l3-3 3 3M2 8l4-1-1-4M16 10l-4 1 1 4M5 15l1-4-4-1M13 3l-1 4 4 1" fill="none" stroke="black" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const icon = nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip('Winter_is_coming');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Toggle snow', type: 'checkbox', checked: snowEnabled, click: (item) => setSnowEnabled(item.checked) },
    { label: 'Clear snow', click: () => send('snow:clear') },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]));
}

app.whenReady().then(() => {
  app.dock?.hide();
  overlay = new BrowserWindow({
    ...screen.getPrimaryDisplay().bounds,
    show: false,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    focusable: false,
    hasShadow: false,
    resizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    enableLargerThanScreen: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  overlay.setAlwaysOnTop(true, 'screen-saver');
  overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlay.setIgnoreMouseEvents(true, { forward: true });
  // AppKit can constrain the initial window position to the work area.
  overlay.setPosition(screen.getPrimaryDisplay().bounds.x, screen.getPrimaryDisplay().bounds.y);
  overlay.webContents.on('did-finish-load', () => {
    rendererReady = true;
    geometry = undefined;
    send('snow:config', config);
    setSnowEnabled(snowEnabled);
    overlay.showInactive();
  });

  for (const event of ['display-metrics-changed', 'display-added', 'display-removed']) {
    screen.on(event, () => {
      if (rendererReady) updateDisplay();
    });
  }
  powerMonitor.on('resume', () => {
    if (rendererReady && snowEnabled) {
      updateDisplay();
      pollCursor();
    }
  });

  createTray();
  return overlay.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}).catch((error) => {
  console.error(error);
  app.quit();
});

app.on('before-quit', () => {
  rendererReady = false;
  clearInterval(cursorTimer);
  clearInterval(displayTimer);
});
app.on('window-all-closed', () => app.quit());

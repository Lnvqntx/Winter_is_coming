'use strict';

const { execFile } = require('node:child_process');
const path = require('node:path');
const { app, BrowserWindow, Menu, ipcMain, nativeImage, powerMonitor, screen, Tray } = require('electron');
const config = require('./config');

let overlay;
let tray;
let cursorTimer;
let displayTimer;
let windowTimer;
let windowProcess;
let windowGeneration = 0;
let lastWindowSnapshot;
let lastDesktopSnapshot;
let desktopWindows = null;
let treeBounds;
let windowPollRate;
let treeRotation = config.treeRotationEnabled;
let windowSnowEnabled = config.windowSnowEnabled;
let geometry;
let snowEnabled = true;
let treeEnabled = config.treeEnabled;
let lightsEnabled = config.lightsEnabled;
const lightModes = ['Auto', 'Twinkle', 'Chase', 'Sparkle', 'Wave'];
let lightMode = lightModes.some((mode) => mode.toLowerCase() === config.lightMode) ? config.lightMode : 'auto';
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
    top: Math.max(0, workArea.y - bounds.y),
    left: Math.max(0, workArea.x - bounds.x),
    right: Math.min(bounds.width, workArea.x + workArea.width - bounds.x),
    ground: Math.min(bounds.height, workArea.y + workArea.height - bounds.y),
  };

  if (!equalBounds(geometry?.bounds, bounds)) {
    overlay.setBounds(bounds);
    windowGeneration++;
    publishWindowSnapshot(null);
  }
  if (!geometry || !equalBounds(geometry.bounds, bounds) ||
      next.top !== geometry.top || next.left !== geometry.left ||
      next.right !== geometry.right || next.ground !== geometry.ground) {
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

function publishWindows(windows) {
  const snapshot = JSON.stringify(windows);
  if (snapshot !== lastWindowSnapshot) {
    lastWindowSnapshot = snapshot;
    send('snow:windows', windows);
  }
}

function readWindows(stdout) {
  const windows = JSON.parse(stdout);
  const { bounds } = geometry;
  // CG and Electron use top-left global coordinates in points on macOS.
  return windows.filter(({ id, pid, owner, x, y, w, h, layer, z }) =>
    [id, pid, x, y, w, h, layer, z].every(Number.isFinite) &&
    pid !== process.pid && owner && owner !== 'Window Server' && owner !== 'SystemUIServer' &&
    owner !== 'Control Center' && owner !== 'Dock' && layer === 0 &&
    w > 0 && h > 0 &&
    x < bounds.x + bounds.width && x + w > bounds.x &&
    y < bounds.y + bounds.height && y + h > bounds.y
  ).sort((a, b) => a.z - b.z).map(({ pid, x, y, ...entry }) => ({
    ...entry,
    x: x - bounds.x,
    y: y - bounds.y,
  }));
}

function publishWindowSnapshot(windows) {
  desktopWindows = windows;
  const snowWindows = snowEnabled && windowSnowEnabled && windows
    ? windows.filter(({ w, h }) => w >= config.windowMinWidth && h >= config.windowMinHeight)
    : null;
  publishWindows(snowWindows);

  const bounds = geometry?.bounds;
  // A native full-screen Space exposes a window covering the display bounds,
  // while a zoomed window ordinarily covers only the work area.
  const fullScreen = Boolean(windows?.some(({ x, y, w, h }) =>
    x <= 2 && y <= 2 && x + w >= bounds.width - 2 && y + h >= bounds.height - 2));
  const desktop = (treeEnabled || lightsEnabled) && windows ? { windows, fullScreen } : null;
  const snapshot = JSON.stringify(desktop);
  if (snapshot !== lastDesktopSnapshot) {
    lastDesktopSnapshot = snapshot;
    send('desktop:windows', desktop);
  }
}

function adjustWindowPollRate() {
  const needed = rendererReady && process.platform === 'darwin' &&
    (treeEnabled || lightsEnabled || (snowEnabled && windowSnowEnabled));
  const overlap = treeEnabled && treeBounds && desktopWindows?.some(({ x, y, w, h }) =>
    x < treeBounds.right && x + w > treeBounds.left &&
    y < treeBounds.bottom && y + h > treeBounds.top);
  const rate = needed ? (overlap ? config.treeWindowPollMs : config.windowPollMs) : undefined;
  if (rate === windowPollRate) return;
  windowPollRate = rate;
  clearInterval(windowTimer);
  if (rate !== undefined) windowTimer = setInterval(pollWindows, rate);
}

function pollWindows() {
  if (windowProcess) return;
  const generation = windowGeneration;
  windowProcess = execFile('/usr/bin/osascript', [
    '-l', 'JavaScript', path.join(__dirname, 'window-list.jxa.js'),
  ], { timeout: config.windowPollTimeoutMs, killSignal: 'SIGKILL' }, (error, stdout) => {
    windowProcess = undefined;
    if (generation !== windowGeneration) return;
    let windows = null;
    if (!error && stdout.trim()) {
      try {
        windows = readWindows(stdout);
      } catch {
        // A missing or malformed snapshot leaves ground snow active.
      }
    }
    publishWindowSnapshot(windows);
    adjustWindowPollRate();
  });
}

function updateWindowPolling() {
  windowGeneration++;
  adjustWindowPollRate();
  publishWindowSnapshot(windowPollRate === undefined ? null : desktopWindows);
  if (windowPollRate !== undefined) pollWindows();
}

function updateDisplayPolling() {
  clearInterval(displayTimer);
  updateDisplay();
  if (snowEnabled || treeEnabled || lightsEnabled) {
    displayTimer = setInterval(updateDisplay, config.displayCheckMs);
  }
}

function setSnowEnabled(enabled) {
  snowEnabled = enabled;
  clearInterval(cursorTimer);
  updateDisplayPolling();
  send('snow:enabled', enabled);
  if (enabled) {
    pollCursor();
    cursorTimer = setInterval(pollCursor, 1000 / config.cursorHz);
  }
  updateWindowPolling();
}

function createTray() {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18"><path d="M9 1v16M2 5l14 8M2 13l14-8M6 2l3 3 3-3M6 16l3-3 3 3M2 8l4-1-1-4M16 10l-4 1 1 4M5 15l1-4-4-1M13 3l-1 4 4 1" fill="none" stroke="black" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const icon = nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip('Winter_is_coming');
  const menu = Menu.buildFromTemplate([
    { label: 'Toggle snow', type: 'checkbox', checked: snowEnabled, click: (item) => setSnowEnabled(item.checked) },
    {
      label: 'Snow on windows', type: 'checkbox', checked: windowSnowEnabled,
      click: (item) => {
        windowSnowEnabled = item.checked;
        updateWindowPolling();
      },
    },
    {
      label: 'Show tree', type: 'checkbox', checked: treeEnabled,
      click: (item) => {
        treeEnabled = item.checked;
        menu.getMenuItemById('replay-intro').enabled = treeEnabled || lightsEnabled;
        updateDisplayPolling();
        send('tree:enabled', treeEnabled);
        updateWindowPolling();
      },
    },
    {
      id: 'replay-intro', label: 'Replay intro', enabled: treeEnabled || lightsEnabled,
      click: () => send('decorations:replay'),
    },
    {
      label: 'Tree rotation', type: 'checkbox', checked: treeRotation,
      click: (item) => {
        treeRotation = item.checked;
        send('tree:rotation', treeRotation);
      },
    },
    {
      label: 'Show lights', type: 'checkbox', checked: lightsEnabled,
      click: (item) => {
        lightsEnabled = item.checked;
        menu.getMenuItemById('replay-intro').enabled = treeEnabled || lightsEnabled;
        updateDisplayPolling();
        send('lights:enabled', lightsEnabled);
        updateWindowPolling();
      },
    },
    {
      label: 'Light mode',
      submenu: lightModes.map((label) => ({
        label, type: 'radio', checked: label.toLowerCase() === lightMode,
        click: () => {
          lightMode = label.toLowerCase();
          send('lights:mode', lightMode);
        },
      })),
    },
    { label: 'Clear snow', click: () => send('snow:clear') },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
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
    lastWindowSnapshot = undefined;
    lastDesktopSnapshot = undefined;
    treeBounds = undefined;
    send('snow:config', config);
    setSnowEnabled(snowEnabled);
    send('tree:rotation', treeRotation);
    send('tree:enabled', treeEnabled);
    send('lights:mode', lightMode);
    send('lights:enabled', lightsEnabled);
    overlay.showInactive();
  });

  for (const event of ['display-metrics-changed', 'display-added', 'display-removed']) {
    screen.on(event, () => {
      if (rendererReady) updateDisplay();
    });
  }
  powerMonitor.on('resume', () => {
    if (rendererReady && (snowEnabled || treeEnabled || lightsEnabled)) {
      updateDisplay();
      if (snowEnabled) pollCursor();
      updateWindowPolling();
    }
  });

  ipcMain.on('tree:bounds', (event, bounds) => {
    if (event.sender !== overlay.webContents) return;
    if (bounds !== null && (!bounds ||
        ![bounds.left, bounds.top, bounds.right, bounds.bottom].every(Number.isFinite))) return;
    treeBounds = bounds;
    adjustWindowPollRate();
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
  updateWindowPolling();
  windowProcess?.kill('SIGKILL');
});
app.on('window-all-closed', () => app.quit());

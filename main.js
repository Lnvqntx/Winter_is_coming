'use strict';

const { execFile } = require('node:child_process');
const path = require('node:path');
const { app, BrowserWindow, Menu, ipcMain, nativeImage, powerMonitor, screen, Tray } = require('electron');
const config = require('./config');
const { qualityFor, watchPower } = require('./power');
const { loadSettings, saveSettings, setLogin } = require('./settings');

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
let geometry;
let rendererReady = false;
let running = false;
let quitting = false;
let manualPause = false;
let recoveryTimer;
let recoveryDelay = config.overlayRecoveryMs;
let stableTimer;
let stopPowerWatch;
let powerState = { onBattery: false, percent: null, lowPower: false, paused: false };
let quality;
let settings;
let settingsFile;
const sentState = new Map();
const lightModes = ['Auto', 'Twinkle', 'Chase', 'Sparkle', 'Wave'];
const powerModes = ['Auto', 'Full', 'Saver'];
const choices = {
  lightMode: lightModes.map((label) => label.toLowerCase()),
  powerMode: powerModes.map((label) => label.toLowerCase()),
};
const defaults = {
  snow: true,
  windowSnow: config.windowSnowEnabled,
  tree: config.treeEnabled,
  rotation: config.treeRotationEnabled,
  lights: config.lightsEnabled,
  lightMode: choices.lightMode.includes(config.lightMode) ? config.lightMode : 'auto',
  powerMode: choices.powerMode.includes(config.powerMode) ? config.powerMode : 'auto',
  launchAtLogin: config.launchAtLogin,
};

function treeVisible() {
  return Boolean(settings?.tree && !quality?.hideTree);
}

function send(channel, value) {
  if (rendererReady && overlay && !overlay.isDestroyed()) {
    overlay.webContents.send(channel, value);
  }
}

function equalBounds(a, b) {
  return a && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

function updateDisplay() {
  const { bounds, workArea, scaleFactor, id } = screen.getPrimaryDisplay();
  const next = {
    scale: scaleFactor,
    top: Math.max(0, workArea.y - bounds.y),
    left: Math.max(0, workArea.x - bounds.x),
    right: Math.min(bounds.width, workArea.x + workArea.width - bounds.x),
    ground: Math.min(bounds.height, workArea.y + workArea.height - bounds.y),
  };

  const changedDisplay = !equalBounds(geometry?.bounds, bounds) || geometry.id !== id;
  if (changedDisplay) {
    overlay.setBounds(bounds);
    windowGeneration++;
    publishWindowSnapshot(null);
  }
  if (changedDisplay || next.scale !== geometry.scale ||
      next.top !== geometry.top || next.left !== geometry.left ||
      next.right !== geometry.right || next.ground !== geometry.ground) {
    geometry = { bounds, id, ...next };
    send('snow:surface', next);
    if (changedDisplay && windowPollRate !== undefined) pollWindows();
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
  const snowWindows = settings.snow && settings.windowSnow && windows
    ? windows.filter(({ w, h }) => w >= config.windowMinWidth && h >= config.windowMinHeight)
    : null;
  publishWindows(snowWindows);

  const bounds = geometry?.bounds;
  // A native full-screen Space exposes a window covering the display bounds,
  // while a zoomed window ordinarily covers only the work area.
  const fullScreen = Boolean(windows?.some(({ x, y, w, h }) =>
    x <= 2 && y <= 2 && x + w >= bounds.width - 2 && y + h >= bounds.height - 2));
  const desktop = (treeVisible() || settings.lights) && windows ? { windows, fullScreen } : null;
  const snapshot = JSON.stringify(desktop);
  if (snapshot !== lastDesktopSnapshot) {
    lastDesktopSnapshot = snapshot;
    send('desktop:windows', desktop);
  }
}

function adjustWindowPollRate() {
  const needed = running && process.platform === 'darwin' &&
    (treeVisible() || settings.lights || (settings.snow && settings.windowSnow));
  const overlap = needed && treeVisible() && treeBounds && desktopWindows?.some(({ x, y, w, h }) =>
    x < treeBounds.right && x + w > treeBounds.left &&
    y < treeBounds.bottom && y + h > treeBounds.top);
  const rate = needed ? (overlap ? config.treeWindowPollMs : config.windowPollMs) : undefined;
  if (rate === windowPollRate) return;
  windowPollRate = rate;
  clearInterval(windowTimer);
  if (rate !== undefined) windowTimer = setInterval(pollWindows, rate);
}

function pollWindows() {
  if (!running || windowProcess) return;
  const generation = windowGeneration;
  windowProcess = execFile('/usr/bin/osascript', [
    '-l', 'JavaScript', path.join(__dirname, 'window-list.jxa.js'),
  ], { timeout: config.windowPollTimeoutMs, killSignal: 'SIGKILL' }, (error, stdout) => {
    windowProcess = undefined;
    if (generation !== windowGeneration) return;
    let windows = null;
    if (!error && stdout?.trim()) {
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

function stopRendering() {
  running = false;
  clearInterval(cursorTimer);
  cursorTimer = undefined;
  clearInterval(displayTimer);
  displayTimer = undefined;
  adjustWindowPollRate();
  windowGeneration++;
  windowProcess?.kill('SIGKILL');
  desktopWindows = null;
  lastDesktopSnapshot = undefined;
}

function syncState(channel, value) {
  const serialized = JSON.stringify(value);
  if (sentState.get(channel) === serialized) return;
  sentState.set(channel, serialized);
  send(channel, value);
}

function applyRuntime() {
  quality = qualityFor(settings.powerMode, powerState, config);
  if (!rendererReady) return;
  const active = !manualPause && !powerState.paused && (settings.snow || treeVisible() || settings.lights);
  if (!active && running) {
    stopRendering();
    overlay.hide();
    send('desktop:windows', null);
  }
  syncState('runtime:quality', quality);
  syncState('snow:enabled', settings.snow);
  syncState('tree:enabled', treeVisible());
  syncState('tree:rotation', settings.rotation && quality.rotateTree);
  syncState('lights:enabled', settings.lights);
  syncState('lights:mode', settings.lightMode);
  syncState('runtime:paused', !active);
  if (!active) return;

  const starting = !running;
  running = true;
  updateDisplay();
  if (settings.snow && !cursorTimer) {
    pollCursor();
    cursorTimer = setInterval(pollCursor, 1000 / config.cursorHz);
  } else if (!settings.snow && cursorTimer) {
    clearInterval(cursorTimer);
    cursorTimer = undefined;
  }
  if (!displayTimer) displayTimer = setInterval(updateDisplay, config.displayCheckMs);
  adjustWindowPollRate();
  publishWindowSnapshot(desktopWindows);
  if (starting) {
    if (windowPollRate !== undefined) pollWindows();
    overlay.showInactive();
  }
}

function changeSetting(key, value) {
  const previous = settings[key];
  try {
    if (key === 'launchAtLogin') setLogin(app, value);
    saveSettings(settingsFile, { ...settings, [key]: value });
  } catch (error) {
    if (key === 'launchAtLogin') {
      try { setLogin(app, previous); } catch { /* Keep the last saved preference. */ }
    }
    console.warn('Winter could not save the preference:', error.message);
    return previous;
  }
  settings[key] = value;
  applyRuntime();
  return value;
}

function createTray() {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18"><path d="M9 1v16M2 5l14 8M2 13l14-8M6 2l3 3 3-3M6 16l3-3 3 3M2 8l4-1-1-4M16 10l-4 1 1 4M5 15l1-4-4-1M13 3l-1 4 4 1" fill="none" stroke="black" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const icon = nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip('Winter_is_coming');
  const checkbox = (label, key) => ({
    label, type: 'checkbox', checked: settings[key],
    click: (item) => { item.checked = changeSetting(key, item.checked); },
  });
  const radio = (items, key) => items.map((label) => ({
    label, type: 'radio', checked: settings[key] === label.toLowerCase(),
    click: () => {
      const actual = changeSetting(key, label.toLowerCase());
      if (actual !== label.toLowerCase()) createTrayMenu();
    },
  }));
  function createTrayMenu() {
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Snow', submenu: [checkbox('Show snow', 'snow'), checkbox('Snow on windows', 'windowSnow')] },
      { label: 'Tree', submenu: [checkbox('Show tree', 'tree'), checkbox('Tree rotation', 'rotation')] },
      { label: 'Lights', submenu: [
        checkbox('Show lights', 'lights'), { label: 'Light mode', submenu: radio(lightModes, 'lightMode') },
      ] },
      { label: 'Power mode', submenu: radio(powerModes, 'powerMode') },
      checkbox('Launch at login', 'launchAtLogin'),
      { type: 'separator' },
      { label: 'Replay intro', click: () => send('decorations:replay') },
      { label: 'Clear snow', click: () => send('snow:clear') },
      {
        label: 'Pause all', type: 'checkbox', checked: manualPause,
        click: (item) => {
          manualPause = item.checked;
          applyRuntime();
        },
      },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() },
    ]));
  }
  createTrayMenu();
}

function recoverOverlay(window) {
  if (quitting || window !== overlay || recoveryTimer) return;
  rendererReady = false;
  stopRendering();
  clearTimeout(stableTimer);
  overlay = undefined;
  if (!window.isDestroyed()) window.destroy();
  recoveryTimer = setTimeout(() => {
    recoveryTimer = undefined;
    if (!quitting) createOverlay();
  }, recoveryDelay);
  recoveryDelay = Math.min(config.overlayRecoveryMaxMs, recoveryDelay * 2);
}

function createOverlay() {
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
  const window = overlay;
  window.webContents.on('render-process-gone', () => recoverOverlay(window));
  window.on('closed', () => recoverOverlay(window));
  window.webContents.on('did-finish-load', () => {
    if (overlay !== window) return;
    rendererReady = true;
    geometry = undefined;
    lastWindowSnapshot = undefined;
    lastDesktopSnapshot = undefined;
    treeBounds = undefined;
    sentState.clear();
    send('snow:config', config);
    updateDisplay();
    applyRuntime();
    clearTimeout(stableTimer);
    stableTimer = setTimeout(() => { recoveryDelay = config.overlayRecoveryMs; }, config.overlayRecoveryMaxMs);
  });
  window.loadFile(path.join(__dirname, 'renderer', 'index.html')).catch(() => recoverOverlay(window));
}

if (app.requestSingleInstanceLock()) {
  app.whenReady().then(() => {
    app.dock?.hide();
    settingsFile = path.join(app.getPath('userData'), 'settings.json');
    settings = loadSettings(settingsFile, defaults, choices);
    if (settings.launchAtLogin) {
      try { setLogin(app, true); } catch (error) {
        console.warn('Winter could not restore Launch at login:', error.message);
      }
    }
    stopPowerWatch = watchPower(powerMonitor, config, (state) => {
      const changed = JSON.stringify(state) !== JSON.stringify(powerState);
      powerState = { ...state };
      if (changed) applyRuntime();
    });

    for (const event of ['display-metrics-changed', 'display-added', 'display-removed']) {
      screen.on(event, () => {
        if (rendererReady) updateDisplay();
      });
    }
    ipcMain.on('tree:bounds', (event, bounds) => {
      if (event.sender !== overlay?.webContents) return;
      if (bounds !== null && (!bounds ||
          ![bounds.left, bounds.top, bounds.right, bounds.bottom].every(Number.isFinite))) return;
      treeBounds = bounds;
      adjustWindowPollRate();
    });
    app.on('child-process-gone', (_event, details) => {
      if (overlay && details.type === 'GPU' && details.reason !== 'clean-exit') {
        recoverOverlay(overlay);
      }
    });

    createTray();
    createOverlay();
  }).catch((error) => {
    console.error(error);
    app.quit();
  });
} else {
  app.quit();
}

app.on('before-quit', () => {
  quitting = true;
  rendererReady = false;
  clearTimeout(recoveryTimer);
  clearTimeout(stableTimer);
  stopPowerWatch?.();
  stopRendering();
});
// The tray stays alive while the overlay is being recreated.
app.on('window-all-closed', () => {});

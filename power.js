'use strict';

const { execFile } = require('node:child_process');

function qualityFor(mode, state, config) {
  const low = state.onBattery && (state.lowPower ||
    (state.percent !== null && state.percent <= config.lowBatteryPercent));
  const profile = mode === 'full' ? {} : low ? config.lowBatteryProfile :
    (mode === 'saver' || state.onBattery) ? config.batteryProfile : {};
  return {
    fps: Math.min(30, config.fps, profile.fps ?? 30),
    flakes: Math.min(config.flakeLimit, profile.flakes ?? config.flakeLimit),
    spawnRate: config.spawnPerSecond * (profile.spawnRatio ?? 1),
    treeGlyphs: Math.min(config.treeGlyphCount, profile.treeGlyphs ?? config.treeGlyphCount),
    treeFps: Math.min(config.treeFps, profile.treeFps ?? config.treeFps),
    hideTree: Boolean(profile.hideTree),
    rotateTree: profile.rotateTree !== false,
    staticLights: Boolean(profile.staticLights),
    fairy: config.fairyLayer && profile.fairy !== false,
  };
}

function query(file, args, timeout) {
  return new Promise((resolve) => {
    execFile(file, args, { timeout, killSignal: 'SIGKILL' },
      (error, stdout) => resolve(error ? '' : stdout));
  });
}

function watchPower(monitor, config, onChange) {
  const state = { onBattery: monitor.isOnBatteryPower(), percent: null, lowPower: false, paused: false };
  let stopped = false;
  let suspended = false;
  let locked = false;
  let inactive = false;
  let displayAsleep = false;
  let checkingDisplay = false;
  let checkingBattery = false;
  let nextBatteryCheck = 0;
  let batteryGeneration = 0;
  let displayGeneration = 0;
  const listeners = [];
  const idleThreshold = Math.max(1, config.idlePauseSeconds);

  function update() {
    if (stopped) return;
    const idle = monitor.getSystemIdleState(idleThreshold);
    state.paused = suspended || locked || inactive || displayAsleep || idle === 'locked' ||
      (config.idlePauseSeconds > 0 && idle === 'idle');
    const onBattery = monitor.isOnBatteryPower();
    if (onBattery !== state.onBattery) {
      state.onBattery = onBattery;
      batteryGeneration++;
      state.percent = null;
      state.lowPower = false;
      nextBatteryCheck = 0;
    }
    onChange(state);
  }

  async function checkBattery() {
    if (checkingBattery || suspended || !state.onBattery || Date.now() < nextBatteryCheck) return;
    checkingBattery = true;
    const generation = batteryGeneration;
    nextBatteryCheck = Date.now() + config.batteryCheckMs;
    const [battery, settings] = await Promise.all([
      query('/usr/bin/pmset', ['-g', 'batt'], config.powerQueryTimeoutMs),
      query('/usr/bin/pmset', ['-g'], config.powerQueryTimeoutMs),
    ]);
    checkingBattery = false;
    if (stopped || generation !== batteryGeneration || !monitor.isOnBatteryPower()) return;
    const percent = battery.match(/(\d+)\s*%/);
    const lowPower = settings.match(/^\s*lowpowermode\s+(\d+)/im);
    if (percent) state.percent = Number(percent[1]);
    if (lowPower) state.lowPower = Number(lowPower[1]) === 1;
    update();
  }

  async function checkDisplay() {
    if (checkingDisplay || suspended || locked || inactive) return;
    checkingDisplay = true;
    const generation = displayGeneration;
    const output = await query('/usr/sbin/ioreg', ['-r', '-n', 'IODisplayWrangler', '-d', '1'],
      config.powerQueryTimeoutMs);
    checkingDisplay = false;
    if (stopped || suspended || locked || inactive) return;
    if (generation !== displayGeneration) {
      checkDisplay();
      return;
    }
    const display = output.match(/"CurrentPowerState"\s*=\s*(\d+)/);
    if (display) displayAsleep = Number(display[1]) <= config.displaySleepPowerState;
    update();
  }

  function listen(event, handle) {
    monitor.on(event, handle);
    listeners.push([event, handle]);
  }
  function wake() {
    nextBatteryCheck = 0;
    update();
    if (process.platform === 'darwin') {
      checkDisplay();
      checkBattery();
    }
  }
  listen('suspend', () => { suspended = true; update(); });
  function resumeDisplay() {
    displayGeneration++;
    displayAsleep = false;
    wake();
  }
  listen('resume', () => { suspended = false; resumeDisplay(); });
  listen('lock-screen', () => { locked = true; update(); });
  listen('unlock-screen', () => { locked = false; resumeDisplay(); });
  listen('user-did-resign-active', () => { inactive = true; update(); });
  listen('user-did-become-active', () => { inactive = false; resumeDisplay(); });
  listen('on-ac', wake);
  listen('on-battery', wake);

  const idleTimer = setInterval(() => {
    update();
    if (process.platform !== 'darwin') return;
    checkBattery();
    if (displayAsleep && monitor.getSystemIdleTime() <= Math.ceil(config.idleCheckMs / 1000) + 1) {
      checkDisplay();
    }
  }, config.idleCheckMs);
  const displayTimer = process.platform === 'darwin' ? setInterval(checkDisplay, config.displaySleepCheckMs) : null;
  wake();
  return () => {
    stopped = true;
    clearInterval(idleTimer);
    clearInterval(displayTimer);
    for (const [event, handle] of listeners) monitor.removeListener(event, handle);
  };
}

module.exports = { qualityFor, watchPower };

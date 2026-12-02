'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function receive(channel, callback) {
  ipcRenderer.on(channel, (_event, value) => callback(value));
}

contextBridge.exposeInMainWorld('winter', {
  onQuality: (callback) => receive('runtime:quality', callback),
  onPaused: (callback) => receive('runtime:paused', callback),
  onConfig: (callback) => receive('snow:config', callback),
  onSurface: (callback) => receive('snow:surface', callback),
  onWindows: (callback) => receive('snow:windows', callback),
  onCursor: (callback) => receive('snow:cursor', callback),
  onEnabled: (callback) => receive('snow:enabled', callback),
  onTreeEnabled: (callback) => receive('tree:enabled', callback),
  onDesktopWindows: (callback) => receive('desktop:windows', callback),
  onTreeRotation: (callback) => receive('tree:rotation', callback),
  setTreeBounds: (bounds) => ipcRenderer.send('tree:bounds', bounds),
  onReplayIntro: (callback) => receive('decorations:replay', callback),
  onLightsEnabled: (callback) => receive('lights:enabled', callback),
  onLightMode: (callback) => receive('lights:mode', callback),
  onClear: (callback) => receive('snow:clear', callback),
});

'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function receive(channel, callback) {
  ipcRenderer.on(channel, (_event, value) => callback(value));
}

contextBridge.exposeInMainWorld('winter', {
  onConfig: (callback) => receive('snow:config', callback),
  onSurface: (callback) => receive('snow:surface', callback),
  onWindows: (callback) => receive('snow:windows', callback),
  onCursor: (callback) => receive('snow:cursor', callback),
  onEnabled: (callback) => receive('snow:enabled', callback),
  onClear: (callback) => receive('snow:clear', callback),
});

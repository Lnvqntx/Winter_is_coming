'use strict';

const fs = require('node:fs');
const path = require('node:path');

function loadSettings(file, defaults, choices) {
  let saved;
  try {
    saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return { ...defaults };
  }
  const result = { ...defaults };
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = saved?.[key];
    if (choices[key]?.includes(value) || (typeof fallback === 'boolean' && typeof value === 'boolean')) {
      result[key] = value;
    }
  }
  return result;
}

function writeAtomic(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = file + '.tmp';
  try {
    fs.writeFileSync(temporary, content, { mode: 0o600 });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

function saveSettings(file, settings) {
  writeAtomic(file, JSON.stringify(settings, null, 2) + '\n');
}

module.exports = { loadSettings, saveSettings };

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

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

function setLogin(app, enabled) {
  if (process.platform !== 'darwin') return;
  if (!process.defaultApp) {
    app.setLoginItemSettings({ openAtLogin: enabled });
    return;
  }
  // Monterey registers the running bundle, and ignores login arguments on macOS.
  // The ZIP uses stock Electron, so launch the project's entry point explicitly.
  const label = 'com.lnvqntx.winter-is-coming';
  const file = path.join(os.homedir(), 'Library', 'LaunchAgents', label + '.plist');
  if (!enabled) {
    fs.rmSync(file, { force: true });
    return;
  }
  const escape = (value) => value.replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]);
  writeAtomic(file, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${label}</string>
<key>RunAtLoad</key><true/>
<key>ProgramArguments</key><array>
<string>${escape(process.execPath)}</string>
<string>${escape(app.getAppPath())}</string>
</array>
</dict></plist>
`);
}

module.exports = { loadSettings, saveSettings, setLogin };

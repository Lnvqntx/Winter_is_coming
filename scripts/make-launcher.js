'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { checkedPaths, label } = require('./autostart');

const identifier = label + '.launcher';

function system(file, args) {
  return execFileSync(file, args, { encoding: 'utf8', timeout: 30000 });
}

function shellQuote(value) {
  return "'" + value.replace(/'/g, "'\\''") + "'";
}

function appleString(value) {
  return '"' + value.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}

function launcherSource(paths) {
  const q = shellQuote;
  const shell = [
    'job=' + q(paths.service) + ';',
    'plist=' + q(paths.plist) + ';',
    'if state=$(/bin/launchctl print "$job" 2>/dev/null); then',
    'if printf "%s\\n" "$state" | /usr/bin/grep -Eq "^[[:space:]]*(state = running|pid = [0-9]+)[[:space:]]*$"; then',
    q(paths.electron) + ' ' + q(paths.project) + ' </dev/null >/dev/null 2>&1 &',
    'else /bin/launchctl kickstart -k "$job"; fi;',
    'else',
    'if [ ! -f "$plist" ]; then printf "%s\\n" "Install auto-start from the project first with npm run autostart:install." >&2; exit 1; fi;',
    '/bin/launchctl bootstrap ' + q(paths.domain) + ' "$plist" || /bin/launchctl load "$plist";',
    'fi',
  ].join(' ');
  return `on run
  try
    do shell script ${appleString(shell)}
  on error errorText
    display alert "Winter is coming" message errorText as warning
  end try
end run
`;
}

function editInfo(info, key, type, value) {
  try {
    system('/usr/bin/plutil', ['-replace', key, type, value, info]);
  } catch {
    system('/usr/bin/plutil', ['-insert', key, type, value, info]);
  }
}

function makeLauncher() {
  const paths = checkedPaths();
  const directory = path.join(os.homedir(), 'Applications');
  fs.mkdirSync(directory, { recursive: true });
  const name = 'Winter is coming.app';
  const destination = path.join(directory, name);
  const exists = fs.existsSync(destination);
  if (exists) {
    let current;
    try {
      current = system('/usr/bin/plutil', [
        '-extract', 'CFBundleIdentifier', 'raw', '-o', '-', path.join(destination, 'Contents', 'Info.plist'),
      ]).trim();
    } catch { /* An unrelated bundle may have invalid or missing metadata. */ }
    if (current !== identifier) throw new Error(`There is already an unrelated app at ${destination}. Move it somewhere else first.`);
  }

  const temporary = fs.mkdtempSync(path.join(directory, '.winter-launcher-'));
  const bundle = path.join(temporary, name);
  const previous = path.join(temporary, 'previous.app');
  const source = path.join(temporary, 'launcher.applescript');
  try {
    fs.writeFileSync(source, launcherSource(paths));
    system('/usr/bin/osacompile', ['-o', bundle, source]);
    const info = path.join(bundle, 'Contents', 'Info.plist');
    editInfo(info, 'CFBundleIdentifier', '-string', identifier);
    editInfo(info, 'LSUIElement', '-bool', 'true');
    system('/usr/bin/codesign', ['--force', '--sign', '-', bundle]);
    if (exists) fs.renameSync(destination, previous);
    try {
      fs.renameSync(bundle, destination);
    } catch (error) {
      if (exists) fs.renameSync(previous, destination);
      throw error;
    }
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
  console.log(`Created ${destination}. Open it from Finder or Spotlight, or drag it to the Dock.`);
}

try {
  makeLauncher();
} catch (error) {
  console.error(error.stderr?.trim() || error.message);
  process.exitCode = 1;
}

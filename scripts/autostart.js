'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const run = promisify(execFile);
const label = 'com.lnvqntx.winter-is-coming';
const logDirectory = path.join(os.homedir(), 'Library', 'Logs', 'WinterIsComing');
const logFile = path.join(logDirectory, 'winter.log');
const logLimit = 1024 * 1024;
const projectDirectory = path.resolve(__dirname, '..');

function requireMac() {
  if (process.platform !== 'darwin') throw new Error('Auto-start and the Finder launcher require macOS.');
}

function agentPaths(project = projectDirectory) {
  const domain = `gui/${process.getuid()}`;
  return {
    domain, service: `${domain}/${label}`,
    project,
    electron: path.join(project, 'node_modules', 'electron', 'dist', 'Electron.app', 'Contents', 'MacOS', 'Electron'),
    plist: path.join(os.homedir(), 'Library', 'LaunchAgents', `${label}.plist`),
  };
}

function permanentProject(project) {
  const absolute = path.resolve(project);
  const real = fs.realpathSync(absolute);
  for (const candidate of [absolute, real]) {
    const parts = candidate.toLowerCase().split(path.sep);
    if (parts.some((part) => ['downloads', 'trash', '.trash', '.trashes', 'tmp', 'temp'].includes(part)) ||
        candidate === os.tmpdir() || candidate.startsWith(os.tmpdir() + path.sep) ||
        /^\/(?:private\/)?var\/folders(?:\/|$)/.test(candidate)) {
      throw new Error('Move Winter_is_coming out of Downloads, Trash, or temporary storage first. Use a permanent folder such as ~/Winter_is_coming, then try again.');
    }
  }
  return real;
}

function checkedPaths(project) {
  requireMac();
  const paths = agentPaths(permanentProject(project ?? projectDirectory));
  try {
    fs.accessSync(paths.electron, fs.constants.X_OK);
  } catch {
    throw new Error('Electron is missing. Run npm install in the project folder before setting up auto-start.');
  }
  return paths;
}

function plistContents(paths) {
  const xml = (value) => value.replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${label}</string>
  <key>ProgramArguments</key>
  <array><string>${xml(paths.electron)}</string><string>${xml(paths.project)}</string></array>
  <key>WorkingDirectory</key><string>${xml(paths.project)}</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>ProcessType</key><string>Interactive</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <key>WINTER_LAUNCHD</key><string>1</string>
  </dict>
  <key>StandardOutPath</key><string>${xml(logFile)}</string>
  <key>StandardErrorPath</key><string>${xml(logFile)}</string>
</dict>
</plist>
`;
}

function prepareLogs() {
  fs.mkdirSync(logDirectory, { recursive: true });
  return logDirectory;
}

function rotateLog(limit = logLimit) {
  prepareLogs();
  if (!fs.existsSync(logFile) || fs.statSync(logFile).size < limit) return;
  const fd = fs.openSync(logFile, 'r+');
  try {
    const size = fs.fstatSync(fd).size;
    if (size < limit) return;
    const tail = Buffer.alloc(limit);
    const count = fs.readSync(fd, tail, 0, limit, size - limit);
    fs.writeFileSync(logFile + '.1', tail.subarray(0, count), { mode: 0o600 });
    // Keep the inode open so launchd's stdout and stderr continue using this file.
    fs.ftruncateSync(fd, 0);
  } finally {
    fs.closeSync(fd);
  }
}

function recordLog(message) {
  try {
    rotateLog();
    fs.appendFileSync(logFile, `${new Date().toISOString()} ${message}\n`, { mode: 0o600 });
  } catch { /* Logging must not prevent an overlay from opening. */ }
}

function launchctl(...args) {
  return run('/bin/launchctl', args, { timeout: 10000, encoding: 'utf8' });
}

async function agentStatus(paths) {
  requireMac();
  paths ??= agentPaths();
  const installed = fs.existsSync(paths.plist);
  try {
    const { stdout } = await launchctl('print', paths.service);
    return { installed, loaded: true, running: /^\s*(?:state = running|pid = \d+)\s*$/m.test(stdout) };
  } catch {
    try {
      const { stdout } = await launchctl('list', label);
      return { installed, loaded: true, running: /^\s*"?PID"?\s*=\s*\d+/m.test(stdout) };
    } catch {
      return { installed, loaded: false, running: false };
    }
  }
}

function writePlist(file, contents) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporary, contents, { mode: 0o600 });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

async function loadAgent(paths) {
  try {
    await launchctl('bootstrap', paths.domain, paths.plist);
  } catch (bootstrapError) {
    if ((await agentStatus(paths)).loaded) return;
    try {
      await launchctl('load', paths.plist);
    } catch {
      throw new Error(`Could not start the login agent. Sign in to the macOS desktop as this user and try again. ${bootstrapError.stderr?.trim() ?? bootstrapError.message}`);
    }
  }
}

async function unloadAgent(paths, legacyFile = paths.plist) {
  try {
    await launchctl('bootout', paths.service);
  } catch (error) {
    if (!(await agentStatus(paths)).loaded) return;
    await launchctl('unload', legacyFile).catch(() => { throw error; });
  }
}

async function installAutostart(project) {
  const paths = checkedPaths(project);
  rotateLog();
  const desired = plistContents(paths);
  const current = await agentStatus(paths);
  const previous = current.installed ? fs.readFileSync(paths.plist, 'utf8') : null;
  if (current.loaded && previous === desired) {
    if (!current.running) await launchctl('kickstart', paths.service);
    return agentStatus(paths);
  }
  if (current.loaded) await unloadAgent(paths);
  try {
    writePlist(paths.plist, desired);
    await loadAgent(paths);
  } catch (error) {
    if (previous === null) {
      fs.rmSync(paths.plist, { force: true });
    } else {
      writePlist(paths.plist, previous);
      if (current.loaded) await loadAgent(paths).catch(() => {});
    }
    throw error;
  }
  return agentStatus(paths);
}

async function uninstallAutostart() {
  requireMac();
  const paths = agentPaths();
  const current = await agentStatus(paths);
  const previous = current.installed ? fs.readFileSync(paths.plist, 'utf8') : null;
  if (!current.loaded) {
    fs.rmSync(paths.plist, { force: true });
    return agentStatus(paths);
  }
  // A tray uninstall can terminate this process. Remove the login record first.
  // Preserve an XML copy outside LaunchAgents for legacy unload.
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'winter-unload-'));
  const legacy = path.join(directory, `${label}.plist`);
  try {
    if (previous !== null) fs.writeFileSync(legacy, previous, { mode: 0o600 });
    fs.rmSync(paths.plist, { force: true });
    await unloadAgent(paths, legacy);
  } catch (error) {
    if (previous !== null) writePlist(paths.plist, previous);
    throw error;
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
  return agentStatus(paths);
}

module.exports = {
  label, projectDirectory, logFile, prepareLogs, rotateLog, recordLog, checkedPaths,
  agentStatus, installAutostart, uninstallAutostart,
};

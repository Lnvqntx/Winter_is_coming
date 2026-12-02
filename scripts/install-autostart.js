'use strict';

const { agentStatus, installAutostart, uninstallAutostart } = require('./autostart');

async function main() {
  const action = process.argv[2] ?? 'install';
  const commands = { install: installAutostart, uninstall: uninstallAutostart, status: agentStatus };
  if (!Object.hasOwn(commands, action)) {
    throw new Error('Use install, uninstall, or status.');
  }
  const { installed, loaded, running } = await commands[action]();
  console.log(`Login agent: ${installed ? 'installed' : 'not installed'}, ${loaded ? 'loaded' : 'unloaded'}, ${running ? 'running' : 'stopped'}.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

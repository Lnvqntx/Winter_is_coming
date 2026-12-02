<div align="center">
  <h1>Winter is coming</h1>
  <p>A cozy, click-through Christmas overlay for your Mac desktop: falling snow that piles on your windows, a rotating glyph Christmas tree, and twinkling lights.</p>
  <p>
    <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-228855"></a>
    <img alt="macOS 12 or later" src="https://img.shields.io/badge/macOS-12%2B-555555">
    <img alt="Electron 39.8.10" src="https://img.shields.io/badge/Electron-39.8.10-427582">
    <img alt="Node.js 20" src="https://img.shields.io/badge/Node.js-20-339933">
    <img alt="Made with Codex" src="https://img.shields.io/badge/made%20with-Codex-111111">
  </p>
  <p><em>Demo GIF and screenshots are awaiting real captures.</em></p>
  <!-- <img src="docs/demo.gif" alt="Winter is coming desktop demo"> -->
</div>

<!--
![Full winter desktop](docs/hero.png)
![Rotating glyph tree](docs/tree.png)
![Glowing light string](docs/lights.png)
-->

The four media slots are `docs/demo.gif`, `docs/hero.png`, `docs/tree.png`, and `docs/lights.png`. See the [capture notes](docs/README.md).

## Features

- ❄️ Drifting snow responds to the pointer and scatters when you sweep through a pile.
- 🪟 Snow collects on exposed window edges and above the Dock, then falls again when a window shrinks or closes.
- 🎄 A rotating 3D tree uses `$ l n v o c h a n d r i` glyphs, with garlands, baubles, and a gold star.
- 💡 Warm, colorful lights hang in swags with Twinkle, Chase, Sparkle, and Wave patterns.
- 🖥️ The desktop mask keeps the tree and lights behind app windows while snow falls in front.
- 🔋 Battery profiles reduce density and refresh rates. Sleep, inactivity, and screen lock pause the scene.
- 🎛️ A menu-bar snowflake controls effects, replay, power, and startup.

## How it works

The main process keeps one transparent, click-through overlay on the primary display. The Quartz poller supplies window rectangles for snow piles and the desktop mask. Canvas renders the snow and composites cached procedural sprites.

```text
macOS display, cursor and power state
                 |
          Electron main + tray
           |                 |
   osascript Quartz poll     |
           |                 |
       window bounds --------+
                 |
     transparent overlay window
                 |
       canvas layers
       +-- desktop-masked tree and lights
       +-- falling flakes and snow piles
```

## Requirements

- macOS Monterey 12.7.6 or later. Intel and Apple Silicon Electron builds are available.
- Node.js 20 with npm. On Intel, `node -p process.arch` should report `x64`. Xcode, Command Line Tools, and Git are unnecessary.
- A few hundred MB of free space for the prebuilt Electron runtime and download caches.

Electron is pinned to **39.8.10**, whose documented minimum is Monterey. [Compatibility notes](https://github.com/electron/electron/blob/v39.8.10/docs/breaking-changes.md#removed-macos-11-support) · [Electron release](https://github.com/electron/electron/releases/tag/v39.8.10)

## Quick start without Git

1. Install the [Node.js 20 macOS package](https://nodejs.org/dist/v20.20.2/node-v20.20.2.pkg), then open a new Terminal window and check `node -v`.
2. Use **Code → Download ZIP** on GitHub, or [download the main branch ZIP](https://github.com/Lnvqntx/Winter_is_coming/archive/refs/heads/main.zip). Extract it, then move and rename the folder to `~/Winter_is_coming`.
3. In Terminal, run:

   ```sh
   cd ~/Winter_is_coming
   npm install
   npm start
   ```

Look for the snowflake in the menu bar. **Quit** there closes the overlay. The first install downloads Electron. The scene runs offline after installation.

## Run at login

Keep the project in a permanent folder. Auto-start refuses projects in Downloads, Trash, or temporary storage. From the project folder, run:

| Command | What it does |
| --- | --- |
| `npm run autostart:install` | Install the per-user launch agent and start it in the current session |
| `npm run autostart:status` | Report whether the agent is installed, loaded, and running |
| `npm run launcher:create` | Create **Winter is coming.app** in `~/Applications` |
| `npm run autostart:uninstall` | Unload the agent and remove its login file |

After installation, the overlay starts at login without a Terminal window. **Quit** exits cleanly, so launchd leaves it stopped until the next login or an explicit start. The launcher opens from Finder or Spotlight, and you can drag it from `~/Applications` to the Dock. Opening it again reveals an existing overlay. If you move the project, rerun the install and launcher commands from its new location.

The tray’s **Launch at login** control manages the same agent. If you enabled login startup in an earlier version, run the install command once to update the agent. Turning it off stops the overlay if the agent launched it. Output goes to `~/Library/Logs/WinterIsComing/winter.log`. The running app rotates logs in place around 1 MiB and keeps one backup.

### Verify on Monterey

1. Quit any manually started overlay. Run `npm run autostart:install` and `npm run launcher:create`, then check status and look for the tray snowflake.
2. Log out and back in or reboot. Confirm the overlay appears without opening Terminal.
3. Choose **Quit** from the tray. Wait a minute and confirm the snowflake stays gone. Status should show the agent installed and stopped.
4. Open **Winter is coming.app** from Spotlight or Finder. Hide the scene and open the launcher again. Confirm the original scene returns with just one tray icon.
5. Run `npm run autostart:uninstall`. Confirm status shows uninstalled and unloaded and that the next login leaves it off.

## Menu-bar controls

| Control | What it does |
| --- | --- |
| **Snow → Show snow** | Toggle falling flakes and piles |
| **Snow → Snow on windows** | Toggle window-edge piles |
| **Tree → Show tree** | Toggle the glyph tree |
| **Tree → Tree rotation** | Stop or resume the spin |
| **Lights → Show lights** | Toggle the string lights |
| **Lights → Light mode** | Choose Auto, Twinkle, Chase, Sparkle, or Wave |
| **Power mode** | Choose Auto, Full, or Saver |
| **Launch at login** | Install or remove the per-user launch agent |
| **Replay intro** | Replay the visible tree and animated lights |
| **Clear snow** | Clear flakes and piles |
| **Hide / Show everything** | Hide and pause the scene, or resume it |
| **Open logs folder** | Show the logs in Finder |
| **Open project folder** | Show the extracted project in Finder |
| **Quit** | Close the overlay and remove its menu item for this session |

Effect and power preferences are saved in Electron’s user-data `settings.json`. Hiding everything is session-only. The login checkbox follows the installed agent.

## Configuration

Edit `config.js`, then quit and restart. Saved tray preferences take precedence over their corresponding defaults.

<details>
<summary>Key settings and defaults</summary>

| Option | Default | Purpose |
| --- | --- | --- |
| `fps`, `flakeLimit`, `spawnPerSecond` | `30`, `200`, `19` | Frame cap, maximum flakes, and spawn rate |
| `pileMaxHeight`, `windowPileMaxHeight` | `55`, `18` | Ground and window pile caps in pixels |
| `windowSnowMinTopGap`, `windowSnowMaximizedRatio` | `40`, `0.9` | Clearance and maximized-window cutoff |
| `windowPollMs`, `treeWindowPollMs` | `400`, `175` | Normal window polling and polling while a window crosses the tree |
| `treeGlyphCount`, `treeTierCount`, `treeFps` | `1500`, `7`, `20` | Tree density, shape, and layer rate |
| `treeX`, `treeHeightRatio`, `treeRotationSeconds` | `26`, `0.68`, `50` | Tree offset, relative height, and rotation period |
| `treeBranchSnow` | `false` | Allow light snow on branch tips |
| `lightsSwags`, `lightsSag`, `lightsBulbSize` | `5`, `90`, `18` | Cable shape, sag at 1440 px, and bulb size |
| `lightsFps`, `lightsRightMargin`, `fairyLayer` | `15`, `104`, `true` | Lights refresh rate, icon margin, and fairy strand |
| `lightMode`, `lightsModeSeconds` | `auto`, `25` | Initial light mode and Auto interval |
| `powerMode`, `lowBatteryPercent`, `idlePauseSeconds` | `auto`, `20`, `300` | Initial power mode, minimal-mode threshold, and idle pause |
| `batteryProfile`, `lowBatteryProfile` | 20 FPS Saver, 12 FPS minimal | Density, frame, and decoration limits on battery |

</details>

## Performance and battery

The 2015 Intel MacBook Air on Monterey is the reference machine for the project. The scene caps rendering at 30 FPS, caches glyphs and bulbs, and reduces tree detail when its render budget is exceeded. Only the primary display is rendered.

**Auto** uses full quality on AC. On battery it drops to 20 FPS with fewer flakes and glyphs and no fairy strand. At 20% or below, or with macOS Low Power Mode active on battery, it uses lighter snow and static main lights and hides the tree. **Full** keeps full quality, and **Saver** applies the battery profile on AC too.

For a Monterey spot check, compare Activity Monitor on battery and AC. Lock and wake the Mac, move or auto-hide the Dock, and switch Spaces or enter full screen. To test the minimal profile without draining the battery, temporarily set `lowBatteryPercent` to `100`, restart, and unplug.

## Troubleshooting

<details>
<summary>Graphics, permissions, displays, and startup</summary>

- **EGL Driver message** can appear in Chromium's startup log. If the scene opens and runs normally, the message is harmless. If startup fails, inspect the log via **Open logs folder**.
- **I don't see the menu-bar icon.** Look for the `❄` title on the primary display or exit full screen if macOS is hiding the menu bar. Check `~/Library/Logs/WinterIsComing/winter.log` for `Tray: icon and title` or `Tray: title fallback`. Keep both `assets/iconTemplate.png` and `assets/iconTemplate@2x.png` in the project. After updating files in place, restart a loaded LaunchAgent with `launchctl kickstart -k "gui/$(id -u)/com.lnvqntx.winter-is-coming"`. If it is unloaded, run `npm run autostart:install` from the project folder.
- **Gatekeeper** can flag a downloaded runtime. Install Node and Electron from the sources above. If you trust the files and macOS blocks the app, review **System Preferences → Security & Privacy → General** for the option to open it.
- **Permissions**. Snow and window masking use cursor position and Quartz window rectangles. Accessibility and Screen Recording permissions are unnecessary.
- **Full screen**. The tree and lights hide by design. Falling snow remains enabled if **Snow → Show snow** is on. Check **Hide / Show everything**, battery mode, and whether the Mac is idle if the overlay disappears.
- **Multiple monitors**. The overlay follows the primary display. Check display arrangement if it appears on a different screen than expected.
- **Startup state**. Run `npm run autostart:status` from the project. If the folder moved, reinstall the agent and recreate the Finder launcher using the new location.

</details>

## Uninstall

1. From the project folder, run `npm run autostart:uninstall`.
2. Quit any manually started overlay from the menu-bar snowflake.
3. Move **Winter is coming.app** out of `~/Applications` and remove the project folder. You can also remove `~/Library/Logs/WinterIsComing` and the app’s user-data folder if you want to delete logs and saved preferences.

## Roadmap

- More than one display
- Snow on desktop icons
- Alternative seasonal themes

## Credits

Created by Lochan with Codex. Built with [Electron](https://www.electronjs.org/) and macOS Quartz window metadata.

## License

[MIT](LICENSE). See [Contributing](CONTRIBUTING.md) for development notes.

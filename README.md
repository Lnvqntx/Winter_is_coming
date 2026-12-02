# Winter_is_coming

Winter_is_coming puts falling snow over the primary display on macOS. The pointer pushes flakes aside and scatters the snow that collects on window tops and above the Dock. A Christmas tree made of dollar signs animates in on the left. Use the menu-bar snowflake to control snow, show or replay the tree, or quit.

## Install on an Intel Mac with macOS Monterey 12.7.6

1. Download the **macOS installer** for [Node.js 20.20.2](https://nodejs.org/dist/v20.20.2/node-v20.20.2.pkg), which includes npm. Open the installer, then open a new Terminal window. Run `node -v` and `node -p process.arch`. Expect `v20.20.2` (or another `v20.x`) and `x64`.
2. Download the source ZIP from the branch you want to run (GitHub **Code → Download ZIP**), then double-click it in Finder to extract it.
3. In Terminal, type `cd ` with a trailing space, drag the extracted folder onto the Terminal window, and press Return. Run:

   ```sh
   npm install && npm start
   ```

Git, Xcode, Command Line Tools, and a compiler are unnecessary. The first install downloads Electron's prebuilt Intel binary. Its ZIP is about 118 MB, and npm may retain downloads in a cache alongside the installed runtime, so allow several hundred MB of free space. Once installed, subsequent starts use `npm start` and the overlay runs offline.

Electron is pinned to **39.8.10**. Its versioned documentation lists macOS 12 as the minimum, and the release provides a Darwin x64 build. [Electron compatibility notes](https://github.com/electron/electron/blob/v39.8.10/docs/breaking-changes.md#removed-macos-11-support) · [Electron 39.8.10 release](https://github.com/electron/electron/releases/tag/v39.8.10)

## Test Milestone 1 on Monterey

1. Start the app. Look for a snowflake in the menu bar and drifting flakes across the primary display. The app should have no Dock icon.
2. Click and drag in Finder or another app beneath falling flakes. The underlying app should receive your clicks and keep keyboard focus. Move the pointer through a group of flakes and watch them deflect.
3. Leave the pointer away from the bottom for a minute or two. Look for shallow mounds along the top of a visible bottom Dock. Enable Dock auto-hide in **System Preferences → Dock & Menu Bar** and check that new snow lands at the bottom of the display. With a left or right Dock, the floor stays at the bottom and stops at the Dock's side. The overlay checks for work-area changes twice a second by default.
4. Sweep the pointer over an accumulated mound. Look for a trough and flakes kicked back into the air.
5. From the snowflake menu, choose **Toggle snow**. The picture should disappear and the animation and cursor polling should stop. Toggle it back on to resume. **Clear snow** immediately removes the current flakes and accumulation. Fresh flakes start falling again while enabled. **Quit** closes the overlay and removes its menu icon.
6. Switch Spaces and try a full-screen app. Check that the overlay remains visible and click-through. For a performance check, compare Activity Monitor with snow enabled and disabled.

## Test Milestone 2 on Monterey

1. Open Terminal and Chrome in the same Space. Leave part of Terminal's top edge visible behind Chrome. Keep the pointer away from both title bars for a minute or two. Snow should collect on exposed edges, with a thinner layer than the ground pile. The covered section should have no visible pile, and airborne flakes should still be visible over both apps.
2. Drag a window by its title bar. The pile should follow with up to about one polling interval of lag (400 ms by default). Sweep the pointer over the pile to scatter it, then resize the window from the right and check that snow beyond the shortened edge falls.
3. Let a pile build up and close or minimize the window. Some of its snow should fall onto the next exposed window or down to the ground.
4. Switch to another Space. After the next snapshot, piles should follow the windows visible in that Space. Try an empty Space and look for ground and Dock snow.
5. In the snowflake menu, uncheck **Snow on windows**. Window piles should disappear while ground snow continues. Recheck it to resume accumulation. **Clear snow** clears both kinds of pile.

### Check maximized and full-screen windows

1. Maximize Chrome so its top edge sits just below the menu bar. Wait for falling snow. Chrome's top edge and tab strip should remain free of snow piles, and flakes should stay below the menu bar.
2. Restore and shrink Chrome. Move it down until there is at least 40 px of open space above it, then wait for a thin pile. Move another window in front so it leaves less than 40 px of space above part of Chrome's edge. Only the remaining exposed segments should collect snow.
3. Maximize Chrome again with a pile visible. The old pile should break into falling flakes. Use the green button to enter macOS full screen and check for ground snow without a window pile. With a left or right Dock, check that flakes stay out of the reserved Dock strip.

## Test Milestone 3 on Monterey

1. Start the app. Watch the green dollar signs fall into four tiers with a short brown trunk. The intro should take about 3.6 seconds, ending with a gold star and a soft pulse. Look for gently twinkling `h` ornaments once the tree settles.
2. Click and drag in Finder beneath the tree. The underlying app should receive clicks. Move the Dock between bottom, left, and right in **System Preferences → Dock & Menu Bar** and check that the tree stays inside the usable area.
3. Use **Show tree** to hide and show it, and **Replay tree intro** to start the fall again. Turn off **Toggle snow** to see the tree on its own. **Clear snow** clears snow without restarting the tree.
4. Check that snow passes through the tree and that window snow stays outside its silhouette. To try light accumulation at the branch tips, set `treeBranchSnow` to `true`, restart, and let snow fall for a minute or two.

## Configuration

Edit `config.js`, then quit and restart the app.

| Settings | What they control |
| --- | --- |
| `fps`, `cursorHz`, `displayCheckMs`, `maxPixelRatio` | Draw rate (capped at 30 FPS), pointer and display polling, and canvas resolution |
| `windowSnowEnabled` | Initial **Snow on windows** setting |
| `windowPollMs`, `windowPollTimeoutMs`, `windowMinWidth`, `windowMinHeight` | macOS window polling interval, timeout, and minimum app-window size in points |
| `windowSnowMinTopGap` | Free space required above a window edge, in logical pixels (default 40) |
| `windowSnowMaximizedRatio` | Fraction of both work-area dimensions a window must cover before window snow is suppressed (default 0.9) |
| `windowPileMaxHeight`, `windowReleaseLimit` | Maximum window pile height and number of flakes released per changed window snapshot |
| `treeEnabled`, `treeX`, `treeHeightRatio`, `treeBottomGap` | Initial **Show tree** setting, offset from the usable area's left edge, fraction of screen height (default 0.6), and gap above the ground pile or Dock |
| `treeIntroSeconds`, `treeIdleFps` | Intro duration (default 3.6 seconds) and ornament refresh rate (default 12 FPS) |
| `treeBranchSnow`, `treeBranchPileMaxHeight` | Optional branch-tip accumulation (off by default) and its height cap in pixels (default 5) |
| `flakeLimit`, `spawnPerSecond`, `radius`, `fallSpeed`, `opacity` | Particle count, spawn rate, and per-flake variation |
| `windSpeed`, `windPeriodSeconds`, `flutterSpeed` | Slow wind changes and individual flake drift |
| `pileColumnWidth`, `pileMaxHeight`, `pileDeposit`, `pileSpreadColumns`, `meltPerSecond` | Ground resolution, mound height, settling, and melting |
| `cursorRadius`, `cursorPush`, `pileCarvePerSecond`, `scatterPerSecond`, `scatterSpeed` | Pointer interaction with flakes and mounds |

## Troubleshooting

- Screen Recording and Accessibility permissions are unnecessary. The app reads window geometry through Quartz and accepts missing window titles. [Apple’s explanation of window metadata permissions](https://developer.apple.com/videos/play/wwdc2019/701/?time=930)
- If window piles never appear, make sure **Snow on windows** is checked and the app window is visible on the primary display. From the project folder, run `/usr/bin/osascript -l JavaScript window-list.jxa.js` to check whether macOS returns any window bounds. If the query fails or returns no windows, ground and Dock snow keep running.
- If `npm` or `node` is missing, reopen Terminal after installing Node 20. Run the commands from the extracted folder containing `package.json`.
- If installation runs out of space or the download is interrupted, free some disk space, then rerun `npm install` before starting.
- If you need to stop the app from Terminal, press **Control-C** in the window where you ran `npm start`.

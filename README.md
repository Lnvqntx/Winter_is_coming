# Winter_is_coming

Winter_is_coming puts falling snow over the primary display on macOS. The pointer pushes flakes aside and scatters the snow that collects on window tops and above the Dock. A glowing 3D glyph tree animates in on the left and stays behind app windows, along with a string of lights under the menu bar. Use the menu-bar snowflake to control snow, show or replay the tree, or quit.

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

## Test the 3D tree on Monterey

1. Start the app. Watch the glyphs rain into place over about four seconds, followed by the garlands, baubles, fairy lights, and a gold star. The tree should then rotate slowly. Try **Tree rotation**, **Show tree**, and **Replay intro** from the menu-bar snowflake.
2. Move Chrome over the tree. The covered regions should disappear while snow still falls over Chrome. Overlap a second app, then drag both away and check that the tree is revealed without showing through the overlap.
3. Enter macOS full screen using Chrome’s green window button. The tree should be hidden while snow continues. Leave full screen and check that the tree returns. Turn off **Snow on windows** or **Toggle snow** and repeat the drag to check that tree masking works independently.
4. Open Activity Monitor and compare CPU use with the tree exposed, covered, and toggled off. The tree caches glyphs and glow sprites, refreshes its own canvas at up to 20 FPS by default, saves work when fully covered, and reduces density and refresh rate if rendering repeatedly exceeds its time budget. The overlay stays capped at 30 FPS.

Window masking uses the same local Quartz metadata poll as window snow. It checks every 400 ms normally and every 175 ms while an app window overlaps the tree. Visibility updates after the next successful poll. If window metadata is unavailable, the tree stays hidden and ground snow can still run.

## Test the top lights on Monterey

1. Start the app and watch the bulbs switch on from left to right. Check that the wire sags in swags just below the menu bar. Look for deep loops, top clips, larger teardrop bulbs, and light spill that stays out of the bar.
2. Try **Show lights** and **Light mode → Twinkle**, **Chase**, **Sparkle**, and **Wave**. Select **Auto** and wait about 25 seconds for the next pattern. Choose **Replay intro** to replay both enabled decorations.
3. Drag Chrome over part of the string. Covered bulbs and their glow should disappear while snow still falls over Chrome. Enter macOS full screen and switch Spaces. The lights should hide in full screen and stay anchored to the top of the primary display when you return.
4. Turn off snow and the tree, leaving only the lights. Then switch off the lights and compare CPU use in Activity Monitor. The wire, sockets, fairy strand, and bulb sprites are cached. Bloom is blended at half resolution, and the lights layer refreshes at up to 15 FPS by default. Set `fairyLayer` to `false` and restart to show only the main string.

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
| `treeEnabled`, `treeX`, `treeHeightRatio`, `treeWidthRatio`, `treeBottomGap` | Initial visibility, left offset, height as a fraction of screen height (default 0.68), width relative to height, and gap above the ground pile or Dock |
| `treeGlyphCount`, `treeGlyphSize`, `treeTierCount`, `treeCharset`, `treeDollarWeight` | Point count (default 1,500), font size relative to tree height, tiers, alternate glyphs, and dollar-sign share |
| `treeColors`, `treeTrunkColors`, `treeGarlandColors`, `treeBaubleColors`, `treeFairyColors`, `treeStarColor` | Procedural sprite palettes |
| `treeGarlandCount`, `treeOrnamentCount`, `treeLightCount` | Counts for garlands, baubles, and fairy lights |
| `treeIntroSeconds`, `treeRotationEnabled`, `treeRotationSeconds` | Intro duration (4 seconds), initial rotation state, and seconds per revolution (50) |
| `treeFps`, `treeMinFps`, `treeMinGlyphCount`, `treeFrameBudgetMs` | Tree layer refresh rate and adaptive rendering budget |
| `treeWindowPollMs` | Window poll interval while the tree is covered or partly covered (default 175 ms) |
| `treeBranchSnow`, `treeBranchPileMaxHeight` | Optional branch-tip accumulation (off by default) and its height cap in pixels (default 5) |
| `lightsEnabled`, `lightMode` | Initial visibility and mode (`auto`, `twinkle`, `chase`, `sparkle`, or `wave`) |
| `lightsTopOffset`, `lightsSwags`, `lightsSag` | Wire offset from the display top (30 px by default, clamped below the menu bar), swag count (5), and reference sag depth (90 px at 1440 px wide, scaled to usable width) |
| `lightsBulbCount`, `lightsBulbSpacing`, `lightsBulbSize`, `lightsColors` | Bulb layout, size (18 px), and palette. Set the count to 0 to use spacing |
| `lightsFps`, `lightsModeSeconds`, `lightsChaseSeconds`, `lightsIntroSeconds` | Lights refresh cap, Auto cycle interval, chase travel time, and startup length |
| `lightsSway`, `lightsSpill`, `lightsWaveSeconds` | Motion in pixels, coloured light spill opacity, and Wave cycle time |
| `fairyLayer` | Enable the cached warm-white fairy strand (on by default) |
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

# DevTools validation — Browser 0.8.0 / App 0.7.0

Feature validation completed on Windows on 23 October 2026; package and installation checks resumed on 4 November 2026. This report describes checks actually performed, not a guarantee against every failure.

## Automated and desktop checks

- `npm run check`: passed TypeScript checking.
- `npm test`: **72 passed, 0 failed, 0 skipped**, including real embedded Chromium, connected Chrome, Monaco editing, process lifecycle, authentication boundaries and installer/distribution checks.
- New DevTools cases cover real console messages and uncaught exceptions; main-world globals versus isolated evaluation; top-level `await`; POST status, headers and cached bodies without replay; redirects and network failures; bounded logs and tab-scoped request IDs; clearing stale IDs; cancellation/timeouts preserving the tab; responsive diagnostics during a long command; and AI pause.
- The App panel test executes a command, renders HTML-looking logs as text, loads a captured response body, and verifies layouts at 1,000 px and 390 px without horizontal overflow. Local test screenshots are development artifacts and are excluded from packages.
- Connected Chrome receives Network events in auxiliary CDP sessions and resumes console/network collection after manual debugger release. No Chrome helper code or permissions were added.
- Actual desktop host checks passed in **Antigravity IDE 1.107.0** and **VS Code 1.137.0** using disposable profiles. Both discovered 20 MCP tools, evaluated `21 * 2` in the main-world console, read the emitted console message and queried network history; ordinary tabs, pause, screenshots and shutdown also passed.
- After the interruption in release work, **6/6 installer/distribution tests** passed again on 4 November. No browser runtime change was made after the 72-test run. The maintenance script now tolerates a missing legacy IDE schema file while still validating one when present.

The Chrome for Testing fixture used the official Playwright download. Its Windows AppContainer read/execute ACL needed repair in the test-runtime directory. The browser sandbox stayed enabled; no personal Chrome profile or system security policy was changed.

## Packages and local upgrade

`npm run release` built Browser 0.8.0, App 0.7.0 and Connect 0.3.0. Archive checks passed for all three, including DevTools documentation, the App's 20-tool manifest, stable compatibility IDs, licenses and exclusion of private development files. `release/tabyra-beta-0.8.0/SHA256SUMS.txt` records artifact hashes.

The Browser 0.8.0 VSIX and App 0.7.0 were installed locally on 4 November. Installed runtime and panel files match the reviewed build. Three configuration files were compared with pre-upgrade fingerprints: approval rules and unrelated settings were preserved; the IDE MCP path and four new eager tool declarations were updated only in Tabyra's entry. The App upgrade created a backup of the previous plugin. Existing profiles and pairing data were not removed. Reload the editor/App and refresh MCP discovery to activate the new runtime in an already-open session.

## Practical limits

The [GitHub release](https://github.com/MadrasLe/tabyra/releases/tag/v0.8.0-beta.1) is available. Public VSIX and App ZIP downloads matched local SHA-256 hashes. [GitHub source checks](https://github.com/MadrasLe/tabyra/actions/runs/41847573306) passed for feature commit `41a0571f51d639520ee83938c27270b2edf647ec`. Open VSX accepted the upload and showed Reviewing; its anonymous 0.8.0 API returned 404 at the post-submission check. Public registry activation is therefore not yet confirmed.

- This is Console and Network, not the full Chrome DevTools. Breakpoints, Sources, an interactive Elements tree, profiling and HAR export are not provided.
- Capture is limited to observed traffic in the tracked target. It does not promise every worker or out-of-process iframe, or events before connection.
- Histories are memory-only and bounded: 250 console entries and 200 requests per tab. CDP response buffers request 1 MiB total / 128 KiB per resource. Old, large, redirected or incomplete bodies can be unavailable.
- Main-world console execution can modify the page. Unlike isolated automation, its asynchronous side effects do not receive managed cleanup; interruption does not undo requests already sent.
- Logs, headers, bodies and JS values may contain secrets and may reach the configured AI provider when requested. The panel renders site-provided diagnostics as text. Request details never replay captured requests.

See [DEVTOOLS.md](../DEVTOOLS.md), [privacy](../PRIVACY.md) and [security](../SECURITY.md).

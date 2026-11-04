# Tabyra DevTools — Browser 0.8.0 / App 0.7.0

Open **</> DevTools** beside the address bar for **Console** and **Rede** (Network) in the same tabs you and your AI share.

- Read console messages and uncaught JavaScript errors, filter and clear the per-tab history.
- Inspect network methods, status codes, timing, failures and available headers. Retrieve cached request/response bodies on demand without replaying a request.
- Execute JavaScript in the site's main context, including its globals/functions and top-level `await`. The existing isolated `browser_evaluate` remains separate.
- Four new MCP tools bring the total to **20**: `browser_console`, `browser_network`, `browser_network_request` and `browser_console_evaluate`.
- Histories are bounded, held in session memory and released with the tab/debugger session. No browsing log is written to disk. The Chrome helper's code and permissions remain at **0.3.0**.

Console timeouts and **Interromper** preserve the tab. Main-world console commands can change the site; their asynchronous side effects are not managed like isolated automation and may continue after interruption. Old/large response bodies may be unavailable in the browser buffer. This release includes Console and Network, not Chrome's full DevTools: breakpoints, Sources, an interactive Elements tree and profiling are not included.

Install Browser **0.8.0** or App **0.7.0**, then reload the editor/App and refresh its MCP server so it discovers the new tools. Existing profiles, saved pairing and approval rules remain compatible. The App ZIP includes `node install.mjs` and creates an upgrade backup. Existing Connect **0.3.0** users do not need to reinstall the Chrome helper.

Read the [DevTools guide](https://github.com/MadrasLe/tabyra/blob/main/DEVTOOLS.md), [privacy policy](https://github.com/MadrasLe/tabyra/blob/main/PRIVACY.md) and [validation report](https://github.com/MadrasLe/tabyra/blob/main/store-assets/devtools-verification.md). Logs, headers, bodies and JavaScript results may contain private data and can reach your configured AI provider when requested.

Windows beta; macOS/Linux remain experimental. Support: **abrakasfrosken@gmail.com**. Verify downloads against `SHA256SUMS.txt`.

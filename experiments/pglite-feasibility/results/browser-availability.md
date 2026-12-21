# Browser availability · 21 December 2026

- Installed Google Chrome 159.0.8154.108 ran through playwright-core 1.66.1. See [desktop](chrome/representative.json) and [simulated mobile viewport](chrome/narrow.json).
- No Firefox app or Playwright-managed Firefox/WebKit executable was found. See [environment](chrome/environment.json). No browsers were installed.
- `safaridriver --version` returned `Included with Safari 26.6 (21624.4.5.11.5)`. A fresh Safari WebDriver session failed before navigation. An initial request timed out at 10 seconds. A second attempt with [the local probe](../tests/safari.mjs) and 25 seconds produced the output below and exited 1. No Safari compatibility conclusion. No settings changed.
- No physical mobile device was connected for testing.

```text
Starting WebDriver session
TimeoutError: The operation was aborted due to timeout
```

<div align="center"><a href="../README.md"><img src="./assets/readme/document-strip.svg" width="680" alt="efem360 Google Master Hub"></a></div>

# Architecture

[English](../README.md) · [Türkçe](../README.TR.md)

---

| Layer | Responsibility |
|---|---|
| manifest.chrome.json / manifest.firefox.json | MV3 browser-specific entry points |
| src/panel.js · src/panel.css | Original adapted interface |
| src/bridge.js | Native message boundary |
| src/background.js | Storage and fixed HTTPS requests |
| src/options.* | Preferences and optional consent |
| scripts/build.py | Deterministic build with upstream blob verification |
| tests/ | Controlled security and browser evidence |

Exact origins only; no remote executable code; no development server required. See [migration](./MIGRATION.md) for technical decisions.

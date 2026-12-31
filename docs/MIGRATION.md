<div align="center"><img src="./assets/readme/document-strip.svg" width="680" alt="efem360 Google Master Hub"></div>

# Native migration plan · 0.1.0 Dev.1

[English](../README.md) · [Türkçe](../README.TR.md)

---


Pinned upstream blob ba54d6d2cec2c3d8f9a1e94c51bacaef180d6f57 (Google Control Panel 4.2.0, greasyfork-stable). Build hashes the exact original source using Git blob format before deterministic adaptation. Project provenance: Gülşen Kalender originally created the project, and Kemal Kalender continued its development with her permission. Both contribution rights are preserved. The exact 4.2.0 archived source retains its historical author/copyright fields unmodified. See AUTHORS.md. Reference architecture: YouTube Master Hub main commit 9b33aebd3ade041766672c02c1ce0d2e0138e37345563fdb158c1acf63b53c70; only architectural inspiration, not merged product features.

- MV3 manifests / native action / content entry / background messaging / private storage / per-browser build / CI gate.
- Preserve markup and style; extract unmodified CSS to a bundled file; eliminate one inline event handler in favor of an event listener.
- Preserve all 12 user-facing modules first. Dev.1 retains the upstream behavior kernel as a deterministic adapter to avoid replacing the existing UI. Later atomic module extraction and module-manager lifecycle can be done incrementally without changing UI.
- Exact allowed Google origins, no subframes, no CAPTCHA pages, duplicate-root protection, browser action toggles existing panel. No page script injection.
- Local preferences via storage.local, tab state via storage.session and onRemoved cleanup. Storage validation and remote URL allowlist; no external data on initialization.
- Browser matrix: native install, open/close/tab/keyboard, all 12 modules, controlled consent refusal/acceptance, language catalog with no personal state, session restore and cleanup, CSP, mobile, and packaging lint. Actual store submissions use signed platform-specific packages only after approved baseline tests. Chrome paid account not authorized.
- Other Google userscript candidates: Gmail DateTime Formatter, Google Images Quick View Button, Search Gmail History. Separate product scopes and permissions; not included in Dev.1.
- Transition: preserve exact upstream file, license and commit history in source archive; verify native extension against baseline, then review original publication withdrawal/removal separately. Do not delete or withdraw a functioning old distribution before verified migration.

Official API references: https://developer.chrome.com/docs/extensions/develop/concepts/network-requests ; https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/session ; https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/


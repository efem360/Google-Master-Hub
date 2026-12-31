# ✦ Google Master Hub

**Native browser extension · v0.1.0 Dev.1 baseline**
[Gülşen Kalender](https://github.com/gulsenkalender) (original creator) · [Kemal Kalender / efem360](https://github.com/efem360) (continued development) · [Official portfolio](https://efem360.github.io/) · [Türkçe](README.TR.md)

Google Master Hub is the independent successor to efem360 Google Control Panel 4.2.0. The original project was created by Gülşen Kalender; Kemal Kalender continued development with her permission. Both contributors’ rights are preserved; see [AUTHORS](AUTHORS.md). The original floating Google interface, colors, tabs, language system and behavior are preserved in the native migration. The code is in development; this repository is not a claim of store availability.

## 12 modules
| Module | Purpose |
|---|---|
| Advanced Google Search | Visual operator/logic query builder |
| Advanced Filters | Domain, path, file format, date, country, language and results |
| Discover | Curated research shortcuts |
| Football | Google search shortcuts for football |
| AI Center | Explicit links to AI services |
| Translation | Optional user-confirmed text translation |
| Currency | Optional public rates or a direct Google conversion search |
| Flight | Google Travel flight query |
| Hotel | Google Travel hotel query |
| System | Local device/browser information; optional public-IP lookup |
| History | Tab-session records and explicit export |
| Google Tools | Explicit app/account links |

## Development status
- Chromium MV3 service worker manifest and Firefox MV3 background script manifest.
- Chrome, Edge and Opera use the Chromium package; Firefox uses its own package. Native/browser-store acceptance must be tested independently. No browser store release announced yet.
- Extensions use no Tampermonkey API, no analytics, no tracking beacon and no remotely loaded executable code.
- Translation text and public IP are requested only after feature consent; Firefox users also enable optional permissions in extension preferences. Public FX data transmits no amount/history. No migration of private userscript history.
- Google Search scope is the exact existing two domains, www.google.com and www.google.com.tr. CAPTCHA and sorry paths excluded.
- The original userscript remains available until independent install/functional verification and safe transition.

## Build & test

    python3 scripts/build.py
    npm run check
    npm test
    npm install
    npx playwright install chromium
    npm run test:browser

Load dist/chrome as unpacked via Chrome/Edge/Opera extension developer mode; Firefox temporary install via about:debugging → This Firefox → Load Temporary Add-on → dist/firefox/manifest.json. Disable the old userscript on the same page to avoid duplicate UI; enabling both intentionally prevents duplicate root injection but is not supported as a parallel install.

See [migration plan](docs/MIGRATION.md), [privacy](PRIVACY.md), and [test status](docs/TEST-STATUS.md). GPL-3.0-only; full license in LICENSE. Source provenance pinned in vendor/google-control-panel-4.2.0.js.

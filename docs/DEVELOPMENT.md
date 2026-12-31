<div align="center"><a href="../README.md"><img src="./assets/readme/document-strip.svg" width="680" alt="efem360 Google Master Hub"></a></div>

# Development and testing

[English](../README.md) · [Türkçe](../README.TR.md)

---

## Build and test

```bash
python3 scripts/build.py
npm run check
npm test
npm install
npx playwright install chromium
npm run test:browser
```

Use the browser-specific output under dist/chrome or dist/firefox. Disable the old userscript on the same page. Open the allowed Google Search origin and toggle the panel. A fixture test is not a full live acceptance or a store signing result. Record exact commit, artifact SHA, browser, steps and result.

[Test status](./TEST-STATUS.md) · [CI](https://github.com/efem360/Google-Master-Hub/actions)

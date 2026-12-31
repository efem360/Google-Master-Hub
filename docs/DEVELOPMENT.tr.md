<div align="center"><a href="../README.TR.md"><img src="./assets/readme/document-strip.svg" width="680" alt="efem360 Google Master Hub"></a></div>

# Geliştirme ve test

[English](../README.md) · [Türkçe](../README.TR.md)

---

## Derleme ve test

```bash
python3 scripts/build.py
npm run check
npm test
npm install
npx playwright install chromium
npm run test:browser
```

dist/chrome veya dist/firefox tarayıcı çıktısını kullanın. Aynı sayfada eski userscript'i kapatın. İzinli Google Arama sayfasını açıp paneli açıp kapatın. Kontrollü test tam canlı kabul veya mağaza imzası değildir. Commit, paket SHA, tarayıcı, adımlar ve sonucu kaydedin.

[Test durumu](./TEST-STATUS.md) · [CI](https://github.com/efem360/Google-Master-Hub/actions)

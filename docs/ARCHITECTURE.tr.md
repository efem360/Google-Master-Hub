<div align="center"><a href="../README.TR.md"><img src="./assets/readme/document-strip.svg" width="680" alt="efem360 Google Master Hub"></a></div>

# Mimari

[English](../README.md) · [Türkçe](../README.TR.md)

---

| Katman | Sorumluluk |
|---|---|
| manifest.chrome.json / manifest.firefox.json | Tarayıcıya özel MV3 girişleri |
| src/panel.js · src/panel.css | Özgün uyarlanan arayüz |
| src/bridge.js | Yerel mesaj sınırı |
| src/background.js | Depolama ve sabit HTTPS istekleri |
| src/options.* | Tercihler ve isteğe bağlı onay |
| scripts/build.py | Kaynak blob doğrulamalı deterministik derleme |
| tests/ | Kontrollü güvenlik ve tarayıcı kanıtı |

Yalnız kesin alanlar; uzaktan yürütülen kod ve geliştirme sunucusu yok. Teknik kararlar için [taşıma](./MIGRATION.md).

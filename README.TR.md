# ✦ Google Master Hub

**Yerel tarayıcı eklentisi · v0.1.0 Dev.1 temel sürüm**
[Gülşen Kalender](https://github.com/gulsenkalender) (ilk geliştirici) · [Kemal Kalender / efem360](https://github.com/efem360) (devam eden geliştirme) · [Resmî portföy](https://efem360.github.io/) · [English](README.md)

Google Master Hub, efem360 Google Control Panel 4.2.0'ın bağımsız tarayıcı eklentisine taşınmasıdır. İlk projeyi Gülşen Kalender oluşturdu; Kemal Kalender onun izniyle geliştirmeyi sürdürdü. Her iki katkı sahibinin hakları korunur; [AUTHORS](AUTHORS.md) kaydına bakın. Mevcut kayan panelin görünümü, renkleri, sekmeleri, dil sistemi ve işlevleri korunur. Bu bir geliştirme sürümüdür; mağazalarda yayınlandığı anlamına gelmez.

## 12 modül
| Modül | İşlev |
|---|---|
| Gelişmiş Google Arama | Operatör ve mantık ile sorgu oluşturma |
| Gelişmiş Filtreler | Alan adı, adres, dosya türü, tarih, ülke, dil ve sonuç |
| Keşfet | Araştırma kısayolları |
| Futbol | Futbol arama kısayolları |
| Yapay Zekâ Merkezi | AI servislerine açık yönlendirmeler |
| Çeviri | Kullanıcının onayıyla isteğe bağlı çeviri |
| Döviz | İsteğe bağlı genel kur verisi veya Google dönüşümü |
| Uçak Bileti | Google Travel uçuş sorguları |
| Otel | Google Travel konaklama sorguları |
| Sistem | Yerel tarayıcı/cihaz bilgisi, isteğe bağlı genel IP |
| Geçmiş | Sekme oturumu kayıtları ve açık dışa aktarma |
| Google Araçları | Uygulama ve hesap bağlantıları |

## Durum ve gizlilik
Chrome, Edge ve Opera Chromium MV3 paketini; Firefox ayrı MV3 paketini kullanır. Mağaza kabulü ve gerçek tarayıcı testleri ayrı doğrulanacaktır. Analitik, izleme, uzaktan yürütülen kod yoktur. Çeviri ve IP isteği kullanıcının onayı ile yapılır; Firefox isteğe bağlı izinleri ayrıca eklenti tercihlerinden açar. Genel kur isteğinde tutar veya geçmiş gönderilmez. Gizli geçmiş otomatik taşınmaz.

## Geliştirme

    python3 scripts/build.py
    npm run check
    npm test
    npm install
    npx playwright install chromium
    npm run test:browser

Chrome/Edge/Opera geliştirici modunda dist/chrome klasörünü yükleyin. Firefox about:debugging → Bu Firefox → Geçici eklenti yükle → dist/firefox/manifest.json. Aynı sayfada eski userscript'i devre dışı bırakın. Eski yayımlanmış betik güvenli geçiş tamamlanana dek korunur.

[Taşıma planı](docs/MIGRATION.md) · [Gizlilik](PRIVACY.md) · [Test durumu](docs/TEST-STATUS.md) · GPL-3.0-only.

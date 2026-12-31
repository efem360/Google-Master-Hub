<div align="center">

<img src="./docs/assets/readme/hero.tr.svg" width="1040" alt="Google Master Hub — Aramanız. Araçlarınız. Tek panel.">

# efem360 Google Master Hub

[![English](./docs/assets/readme/lang-en.svg)](./README.md) [![Türkçe](./docs/assets/readme/lang-tr.svg)](./README.TR.md)

### Google Arama çalışma biçiminize uyum sağlasın.

**Arama · Araştırma · Yapay zekâ kısayolları · Günlük araçlar**

[![Development baseline](https://img.shields.io/badge/Version-0.1.0%20Dev.1-67E8F9?style=for-the-badge)](https://github.com/efem360/Google-Master-Hub/actions) [![GPL-3.0-only](https://img.shields.io/badge/License-GPL--3.0--only-7C3AED?style=for-the-badge)](./LICENSE)

[![firefox](./docs/assets/readme/browser-firefox.tr.svg)](#installation) [![edge](./docs/assets/readme/browser-edge.tr.svg)](#installation) [![opera](./docs/assets/readme/browser-opera.tr.svg)](#installation) [![chrome](./docs/assets/readme/browser-chrome.tr.svg)](#installation)

[![Tarayıcı mağazaları](./docs/assets/readme/nav-stores.tr.svg)](#installation) [![Geliştirici paketi](./docs/assets/readme/nav-chrome.tr.svg)](#installation) [![Özellikler](./docs/assets/readme/nav-features.tr.svg)](#modules) [![Yardım](./docs/assets/readme/nav-help.tr.svg)](#troubleshooting)

[![Kurulum](./docs/assets/readme/nav-installation.tr.svg)](#installation) [![Ekran görüntüleri](./docs/assets/readme/nav-screenshots.tr.svg)](#screenshots) [![Gizlilik](./docs/assets/readme/nav-privacy.tr.svg)](./PRIVACY.tr.md) [![Geliştirici kitaplığı](./docs/assets/readme/nav-library.tr.svg)](#library)

[![Hata bildir](./docs/assets/readme/nav-bug.tr.svg)](https://github.com/efem360/Google-Master-Hub/issues/new?title=%5BBug%5D%20) [![Özellik öner](./docs/assets/readme/nav-feature.tr.svg)](https://github.com/efem360/Google-Master-Hub/issues/new?title=%5BFeature%5D%20) [![Projeye yıldız ver](./docs/assets/readme/nav-star.tr.svg)](https://github.com/efem360/Google-Master-Hub)

</div>

---

<a id="purpose"></a>

## Tek panel, kendi Google Arama deneyiminiz

Google Master Hub, araştırma ve günlük işler için on iki aracı ücretsiz, bağımsız ve açık kaynaklı tek bir yerel tarayıcı eklentisinde birleştirir. Google Control Panel 4.2.0'ın devamıdır; özgün kayan paneli, renkleri, sekmeleri ve dil sistemini korur. İlk oluşturucu [Gülşen Kalender](https://github.com/gulsenkalender); onun izniyle geliştirmeyi sürdüren ve yerel eklentiye taşıyan [Kemal Kalender / efem360](https://github.com/efem360). Her iki katkı sahibinin hakları [AUTHORS](./AUTHORS.md) kaydında korunur.

<a id="installation"></a>

## 🚀 Hemen başlayın

| Tarayıcı | Kurulum ve yayın durumu |
|---|---|
| **Firefox 140+** | Ayrı MV3 paketi; yerel kabul ve mağaza durumu bekleniyor. |
| **Microsoft Edge** | Chromium paketi; ayrı yerel kabul ve mağaza hazırlığı. |
| **Opera** | Chromium paketi; ayrı yerel kabul ve mağaza hazırlığı. |
| **Chrome** | Kontrollü ortamda yerel Chromium kurulumu doğrulandı; Chrome mağaza yayını doğrulanmadı. |

Dev.1 geliştirme temelidir; kararlı veya yayımlanmış mağaza sürümü değildir. Doğrulanmış paketleri varsa [GitHub Actions](https://github.com/efem360/Google-Master-Hub/actions) üzerinden indirin veya kaynaktan oluşturun. Yalnız yayımlanmış mağaza bağlantıları burada gösterilir.

<table><tr><td align="center" width="33%"><img src="./docs/assets/readme/search.svg" width="32" alt=""><br><strong>Tek panel</strong><br>Arayın ve keşfedin.</td><td align="center" width="33%"><img src="./docs/assets/readme/filters.svg" width="32" alt=""><br><strong>Sorgularınız</strong><br>Operatörlerle daraltın.</td><td align="center" width="33%"><img src="./docs/assets/readme/history.svg" width="32" alt=""><br><strong>Yerel kontrol</strong><br>Ayrı onay ve oturum geçmişi.</td></tr></table>

1. www.google.com veya www.google.com.tr adresini açın.
2. Kayan paneli açmak veya kapatmak için eklenti araç çubuğuna tıklayın.
3. Sekme ve modül seçin. İsteğe bağlı dış servisler onay ister.

Chromium: ZIP'i çıkarın, tarayıcı eklentileri sayfasını açın, geliştirici modunu açıp manifest.json içeren klasörü yükleyin. Firefox: about:debugging → Bu Firefox → Geçici eklenti yükle → dist/firefox/manifest.json. Aynı sayfada eski userscript'i devre dışı bırakın. Geçici/imzasız kurulumu mağaza yayını olarak değerlendirmeyin.

[Kaynaktan oluşturma](./docs/DEVELOPMENT.tr.md)

<a id="modules"></a>

## 🎨 Kendi çalışma biçiminize uyarlayın

<table>
<tr><td width="50%" valign="top"><img src="./docs/assets/readme/search.svg" width="48" height="48" alt=""><h3>01 · Gelişmiş Google Arama</h3><p>Operatör ve mantık ile görsel sorgu oluşturun.</p></td><td width="50%" valign="top"><img src="./docs/assets/readme/filters.svg" width="48" height="48" alt=""><h3>02 · Gelişmiş filtreler</h3><p>Alan adı, yol, dosya türü, tarih, ülke ve dil.</p></td></tr>
<tr><td width="50%" valign="top"><img src="./docs/assets/readme/discover.svg" width="48" height="48" alt=""><h3>03 · Keşfet</h3><p>Araştırma kısayolları.</p></td><td width="50%" valign="top"><img src="./docs/assets/readme/football.svg" width="48" height="48" alt=""><h3>04 · Futbol</h3><p>Futbol arama kısayolları.</p></td></tr>
<tr><td width="50%" valign="top"><img src="./docs/assets/readme/ai.svg" width="48" height="48" alt=""><h3>05 · Yapay Zekâ Merkezi</h3><p>AI hizmetlerini açık bağlantılarla açın.</p></td><td width="50%" valign="top"><img src="./docs/assets/readme/translation.svg" width="48" height="48" alt=""><h3>06 · Çeviri</h3><p>Onayla çalışan isteğe bağlı çeviri.</p></td></tr>
<tr><td width="50%" valign="top"><img src="./docs/assets/readme/currency.svg" width="48" height="48" alt=""><h3>07 · Döviz</h3><p>İsteğe bağlı genel kurlar veya Google dönüşümü.</p></td><td width="50%" valign="top"><img src="./docs/assets/readme/flight.svg" width="48" height="48" alt=""><h3>08 · Uçak bileti</h3><p>Google Travel uçuş sorguları oluşturun.</p></td></tr>
<tr><td width="50%" valign="top"><img src="./docs/assets/readme/hotel.svg" width="48" height="48" alt=""><h3>09 · Otel</h3><p>Google Travel konaklama sorguları.</p></td><td width="50%" valign="top"><img src="./docs/assets/readme/system.svg" width="48" height="48" alt=""><h3>10 · Sistem</h3><p>Yerel cihaz bilgisi, isteğe bağlı genel IP.</p></td></tr>
<tr><td width="50%" valign="top"><img src="./docs/assets/readme/history.svg" width="48" height="48" alt=""><h3>11 · Geçmiş</h3><p>Sekme oturumu kayıtları ve açık dışa aktarım.</p></td><td width="50%" valign="top"><img src="./docs/assets/readme/tools.svg" width="48" height="48" alt=""><h3>12 · Google Araçları</h3><p>Açık uygulama ve hesap bağlantıları.</p></td></tr>
</table>

Panel iki kesin Google Arama alanıyla sınırlıdır. Bağlantılar üçüncü taraf servislerini açabilir; eklenti ücretli hizmetlere erişim sağlamaz veya kullanılabilirlik garantisi vermez. Gizlilik ve izin rehberine bakın.

<a id="screenshots"></a>

## Ekran görüntüleri ve arayüz

Özgün arayüz korunur. Yukarıdaki banner kavramsal çizimdir, ekran görüntüsü değildir. Gerçek tarayıcı ekranları doğrulanmış yerel test çıktılarından bağlanır; simüle mağaza görselleri kanıt olarak gösterilmez.

[Yerel test kanıtları ve CI çıktıları](https://github.com/efem360/Google-Master-Hub/actions/runs/53034899252)

## Gizlilik ve kullanıcı kontrolü

Analitik, takip sinyali, geliştirici veri sunucusu veya uzaktan yürütülen kod yoktur. Dil tercihleri eklentinin yerel alanında; sekme girdileri ve geçmiş geçici oturumda kalır. Çeviri ve genel IP ayrı izin ister; Firefox isteğe bağlı izinleri geri alınabilir. Genel kur sorgusu tutar veya geçmiş göndermez. Üçüncü taraf hizmetlerin kendi koşulları geçerlidir.

[Gizlilik politikası](./PRIVACY.tr.md) · [Mimari](./docs/ARCHITECTURE.tr.md)

<a id="testing"></a>

## 🛡️ Güvenilirlik ve geliştirme

| Kanıt | Durum |
|---|---|
| Kontrollü yerel Chromium CI | **19/19** · 0b6cb588 doğrulandı; canlı Google kabulü değildir |
| Arka plan güvenlik ve depolama | **10/10** · doğrulandı |
| Kontrollü köprü ile uyarlanmış arayüz | **9/9** · yerel eklenti kabulü değildir |
| Firefox, Edge, Opera / mağaza yayını | Bağımsız kanıt bekleniyor; güncel CI'ya bakın |

[Doğrulama durumu](./docs/TEST-STATUS.md) · [CI](https://github.com/efem360/Google-Master-Hub/actions) · [Sürüm geçmişi](./CHANGELOG.tr.md)

<a id="library"></a>

## 📚 Rehberler ve geliştirici kitaplığı

**Teknoloji yığını:** JavaScript · HTML/CSS · WebExtensions MV3 · Python · Node.js

| Kullanıcılar için | Geliştiriciler için |
|---|---|
| [Özellikler ve modüller](./docs/MODULES.tr.md) | [Mimari](./docs/ARCHITECTURE.tr.md) · [Geliştirme](./docs/DEVELOPMENT.tr.md) |
| [Gizlilik](./PRIVACY.tr.md) | [Taşıma](./docs/MIGRATION.md) · [Test durumu](./docs/TEST-STATUS.md) |
| [Sürüm geçmişi](./CHANGELOG.tr.md) | [Katkı](./CONTRIBUTING.md) · [Güvenlik](./SECURITY.md) |
| [Yazarlar ve haklar](./AUTHORS.md) | [Lisans](./LICENSE) · [Üçüncü taraf bildirimleri](./THIRD-PARTY-NOTICES.md) |

<a id="troubleshooting"></a>

## Sorun giderme ve sık sorulan sorular

| Sorun | Önerilen işlem |
|---|---|
| Panel açılmıyor | Eklentiyi etkinleştirin, izinli Google Arama sayfasını yenileyip araç çubuğuna tıklayın. |
| Çift panel | Eski userscript'i devre dışı bırakıp sekmeyi yenileyin. |
| Çeviri/IP kullanılamıyor | Özellik onayı ve Firefox isteğe bağlı izinlerini kontrol edin. Dış servis kullanılamıyor olabilir. |
| Geçici Firefox kurulumu kayboldu | Geçici paketi tekrar yükleyin; imzalı kalıcı mağaza kurulumu değildir. |

## Destek ve katkılar

[Davranış kuralları](./CODE_OF_CONDUCT.md) · [Katkı](./CONTRIBUTING.md) · [Güvenlik](./SECURITY.md) · [Sorunlar](https://github.com/efem360/Google-Master-Hub/issues)

Tarayıcı/sürüm, modül, beklenen ve gerçekleşen davranış ile tekrar adımlarını ekleyin. Paylaşmadan önce kişisel verileri kaldırın. Güvenlik bildirimleri güvenlik rehberine göre yapılır.

## Lisans ve yazarlar

[GNU General Public License v3.0 — GPL-3.0-only](./LICENSE). İlk oluşturucu: Gülşen Kalender. Devam geliştirme: Gülşen'in izniyle Kemal Kalender (efem360). Her iki hak ve tarihsel kaynak bildirimi korunur. Google ile resmî bağlılık iddia edilmez; marka hakları ayrıdır. [AUTHORS](./AUTHORS.md)

---

<div align="center">

**[Gülşen Kalender](https://github.com/gulsenkalender) · [Kemal Kalender / efem360](https://github.com/efem360)**

[Resmî portföy](https://efem360.github.io/) · [GitHub](https://github.com/efem360/Google-Master-Hub) · [YouTube Master Hub](https://github.com/efem360/YouTube-Master-Hub)

</div>

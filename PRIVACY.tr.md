<div align="center"><a href="./README.TR.md"><img src="./docs/assets/readme/document-strip.svg" width="680" alt="efem360 Google Master Hub"></a></div>

# Gizlilik ve kullanıcı kontrolü

[English](./README.md) · [Türkçe](./README.TR.md)

---

Google Master Hub arama geçmişi, çeviri geçmişi, tanımlayıcılar, telemetri veya cihaz verilerini otomatik göndermez. Dil paketleri ve tercihler extension storage.local alanında; sekme girdileri ve geçmiş storage.session alanında sekme veya tarayıcı kapanana dek kalır. Panel Google sayfasının DOM'unda gösterilir; özel bilgi girmeyin. Eski Tampermonkey geçmişi aktarılmaz.

Kullanıcı işlemi ile Google ve diğer servisler açılabilir; kendi gizlilik politikaları geçerlidir. İsteğe bağlı çeviri, açıkça girilen metni ve kaynak/hedef dilleri veya statik arayüz metinlerini iletir. Genel kur sorgusunda tutar ve geçmiş gönderilmez. Genel IP sağlayıcısı bağlantının IP adresini doğal olarak görür; açık kullanıcı işlemi gerekir. Geliştiriciye ait veri sunucusu yoktur.

Arka plan yalnız HTTPS sabit uç noktalarını, anonim kimlik bilgilerini, yönlendirme reddini ve sınırlı zaman aşımını kullanır. Firefox 140+ websiteContent/locationInfo isteğe bağlı izinleri eklenti tercihlerinden kontrol edilir. İzin reddedilirse yerel işlevler çalışmaya devam eder. Her dış özellik yalnız ilgili açık kullanıcı işlemiyle çalışır. Dış sağlayıcılar istekleri kendi koşullarına göre saklayabilir; gayriresmî çeviri uç noktası erişilemez olabilir. Hata halinde uydurma çeviri veya kur verilmez.

[English privacy policy](./PRIVACY.md)

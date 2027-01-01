# Google Master Hub — sonraki sürümlerin otomatik mağaza dağıtımı

**Korumalı dağıtım altyapısı.** İlk Microsoft Edge mağaza yayını doğrulandı; Firefox ve Opera incelemeleri sürüyor. Mevcut paketler ve hesap anahtarları değiştirilmez. Geliştirme paketi, otomatik olarak kararlı üretim yayını sayılmaz.

- **Mozilla Firefox:** resmî AMO v5; mevcut onaylı ve herkese açık eklenti GUID/sürüm/lisans doğrulaması, yazar yetkisi için salt okunur JWT GET, listed paket yükleme, doğrulama sorguları, mevcut eklentiye yeni sürüm + kaynak ZIP gönderimi. Mağaza onayı ayrıca doğrulanır.
- **Microsoft Edge:** resmî v1.1; yalnız mevcut yayımlanmış Google Master Hub ürününün GUID `d609af73-824d-4089-a5d3-d1b5741ab1ff` altında güncelleme. Paket yükleme, işlem durumu, sertifikasyona gönderme ve durum takibi. [Resmî Microsoft Edge Add-ons mağaza sayfası](https://microsoftedge.microsoft.com/addons/detail/google-master-hub/ddppenlcdmkjojmkmgdhlnoohjgogmnh) yayında; bu durum gelecekteki API işlemleri için ayrı erişim doğrulamasının yerini tutmaz.
- **Opera:** resmî yayınlama API'si doğrulanamadı. Tam doğrulanmış ZIP + checksum teslimi, yalnız GMH #311832 (extension ID lhikdjmlkamhkfjibbhjgaohfhcaihac) resmî geliştirici panelinde kullanıcı onaylı yükleme. Oturum çerezi, gizli endpoint, tarayıcı tokenı alınmaz.
- **Chrome:** geliştirici ZIP paketi. Resmî Chrome Web Store v2 API için mevcut ücretli kayıtlı geliştirici hesabı, ilk manuel onaylı ürün ve ayrı OAuth gerekli. Yeni hesap, giriş veya ödeme yapılmaz.

Her sürüm için gerçek native Chromium/Firefox, Edge/Opera ilgili hedef testleri, lisans/atıf, kullanıcı verisi ve güvenlik, performans ve canlı kabul kayıtları incelenir. Korumalı main ve stable tag; kesin SHA/sürüm, ayrı GitHub Environment reviewer; mevcut mağaza sürümünden kesin yüksek sayısal sürüm; taze 30 dakikalık mağaza durumu; hiçbir bekleyen/taslak gönderim olmaması. Test sonucu, gönderim ve gerçek mağaza yayını farklıdır.

GitHub Settings → Environments: gmh-firefox-store, gmh-edge-store, gmh-opera-store. Anahtarları kullanıcı doğrudan korumalı Environment Secrets alanlarına girer: AMO_JWT_ISSUER, AMO_JWT_SECRET, EDGE_CLIENT_ID, EDGE_API_KEY. Diğer repo anahtarları kopyalanmaz; gerçek değerlere erişilmez. Opera için anahtar yok. Her bir ortam için gerekli reviewer, exact GMH_APPROVED_SHA, GMH_APPROVED_TAG, GMH_RELEASE_CONFIRMATION, GMH_TEST_EVIDENCE, GMH_STORE_STATE ve geçici repo enable flag ayarlanır. Alanların tam şeması [İngilizce teknik kurulum](STORE-DELIVERY.md) içindedir; otomatik yayın bayrakları başlangıçta **kapalı** kalır.

Salt okunur yetki doğrulaması için gmh-firefox-probe / gmh-edge-probe ayrı korumalı main ortamları, exact onay SHA ve manuel probe seçimi gerekir. Mozilla, isteğe bağlı kesin AMO_STATUS_VERSION ile daha önce gönderilmiş sürümün durumunu salt okunur sorgular ve public yanıtı bağımsız herkese açık sürümle doğrular. Edge yalnız gerçek mevcut GMH işleminin durumunu GET ile okuyabilir; mağaza metadata sorgusu veya yeni işlem üretimi yoktur. Hiçbir POST otomatik tekrar edilmez; zaman aşımı/başarısızlıkta resmi panelden gerçek durum kontrol edilir. GitHub Actions dry-run PR ve development dalında yalnız test/ZIP oluşturur; vendor anahtarı yoktur.

Resmî belgeler ve ayrıntılı güvenlik/sürüm kapısı: [STORE-DELIVERY.md](STORE-DELIVERY.md).

Mozilla sabit eklenti kimliği: `3193636`; ilk gönderim sürüm kimliği `6962316` ayrı bir kayıttır. İlk mağaza incelemesi tamamlanmadan otomasyon yayın yapmaz.

## Yerel tarayıcı testleri ve sürümden türetilen paketler

CI paketlerinin adı kesin kaynak SHA ile oluşturulur. ZIP dosya adı sayısal sürümden türetilir; her iki manifest bu sürümle eşleşmelidir. Gerçek Chromium, Firefox ve Edge işleri kesin adayı test eder; Firefox ve Edge SHA-256 doğrulanmış CI paketini kullanır. Edge izole WebDriver ve yalnızca test için paketlenmiş CRX ile sentetik Google sayfalarını kullanır; mağaza/gerçek hesap kullanılmaz. Yayın kapısı aynı kesin korumalı ana dal CI çalışmasındaki üç isimli işin başarılı olduğunu doğrular, eksik/atlanan/başka çalışmaya ait işi reddeder. Daha önce gönderilmiş 0.1.0 tekrar teslim edilemez. Opera belgelenmiş manuel teslim olarak kalır; kontrollü yerel testler gerçek saha ve performans kabulünün yerine geçmez veya mağaza yayınına yetki vermez.

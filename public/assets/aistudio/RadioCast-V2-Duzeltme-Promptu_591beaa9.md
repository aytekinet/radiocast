# RadioCast • İkinci denetim ve uygulama promptu

Mevcut RadioCast reposunda ses oynatma, mobil UX, veri mühendisliği ve test sorumluluğunu üstlen. 28 Aralık 2026 tarihinde radiocastlive.vercel.app üzerinde sunulan index-CDcVRVaI.js sürümünde aşağıdaki bulguları elde ettik. Önce mevcut dal ve dağıtımla karşılaştır. Kaynak dosyaları düzelt. Derlenmiş dosyayı elle yamalama. Çalışan kod, regresyon testleri ve doğrulanmış sonuçları teslim et. Kullanıcı favorileri, indirmeler, listeler, geçmiş ve ilerleme kayıtları korunsun. Ayrı önizleme dağıtımında doğrula. Canlı dağıtımı ayrıca onay almadan yapma.

## 1. P0 • Önce Vercel servislerini ayağa kaldır

Aşağıdaki isteklerin test anında verdiği hataları yeniden üret. Gövde bir JSON nesnesi yerine düz metin olabiliyor. İstemci yedek veriye geçtiği için ekranın dolu olması servis sağlığını göstermiyor.

| İşlem | Gözlem |
|---|---|
| /api/podcasts/catalog?limit=50&offset=0&category=all&q= | HTTP 500, FUNCTION_INVOCATION_FAILED |
| Aynı katalogda teknoloji, spor, haber, evrim agaci, yapay zeka | Beş isteğin tamamı 500 |
| /api/podcasts/feed üzerinden https://feeds.megaphone.fm/PFC3270786384 | 500, aynı RSS doğrudan 200 |
| /api/radio/stations?country=DE&page=1 | 500 |
| /api/radio/search?page=1&q=SWR3&country=DE | 500 |
| /api/radio/proxy ile kayıtlı Power FM, /api/radio/stream/ ve /api/radio/resolve-station/ ile Slow Türk kimliği | Üçünde de 500 |

- Vercel function loglarında ilgili dağıtımın ilk istisnasını ve istek kimliğini incele. Ortak bağımlılık, paketlemeye girmemiş veri dosyası, ESM/CJS, runtime ve ortam değişkenleri birer olasılıktır. Log olmadan birini kesin neden kabul etme. Gizli değerleri loglama. Yerelde aynı üretim derlemesi ve önizlemede aynı testleri çalıştır.
- Başarısız sağlayıcıyı boş sonuçtan ayır. UI’da en son başarılı veri, güncellenme zamanı ve yeniden deneme sun. JSON parse etmeden durum ve içerik tipini kontrol et. Liste ve arama birbirinin verisini bozmamalı. Cihaz dışındaki servislerde süre aşımı, iptal ve sınırlı deneme uygula.
- Vercel üzerinde uzun süreli ses aktarımının sürdürülebilirliğini ölç. Mümkünse yayıncıdan doğrudan uyumlu HTTPS akışı kullan. Herkese açık üçüncü taraf proxy’lere bağımlılığı kaldır. Yalnızca izin verilmiş katalog kaynaklarını sunucu üzerinden taşı. HLS alt liste, segment ve yönlendirmelerini ayrı doğrula. Yayıncı erişim kısıtlarını aşma.
- Başarı testi: TR → DE → SWR3 → TR sırasında DE kataloğu ve arama aynı istasyon kimliğini bulsun. Kullanıcı ülke değiştirince çalan kaynak ve sırası korunsun. Yeni ülke altında eski liste bir an bile gösterilmesin. Almanya yüklenmezse doğrudan bu ülkenin hatasını sun.

## 2. P0 • Bozuk yayınlar ve yedekler

RadioCast-Yayin-Adaylari.json inceleme verisidir. Otomatik yüklenen bir ayar dosyası değildir. Önce stationuuid ve önceki adres eşleşmesini doğrula. Birden fazla katalog, elle atanmış popüler ilk 20, önbellek ve sunucu çözümlemesinde aynı kayıtları izle. Her adayda yayıncı, istasyon kimliği, coğrafi uygunluk ve kullanım şartlarını yeniden kontrol et.

| İstasyon | Test edilen eski adresler | Önerilen işlem |
|---|---|---|
| Slow Türk | Ana ve yedek 404 | https://stream.radyotvonline.net/hls/play/slowturk.m3u8 ile doğrula |
| Power FM | Ana ve yedek 404, canlı uygulamada manifestLoadError | https://live.powerapp.com.tr/powerfmadver/abr/playlist.m3u8 ile doğrula |
| Radyo D | Ana 503, yedek üst liste 200, alt liste 501 | https://moondigitaledge2.radyotvonline.net/radyod/playlist.m3u8 ile doğrula |
| PowerTürk | Üst liste 200, seçilen alt liste 403 | Mevcut https://listen.powerapp.com.tr/powerturk/mpeg/icecast.audio yedeğini doğrudan AAC olarak kullan. Tek bir 403 ile ana yayını kalıcı kapatma. |
| Kral Pop, Alem FM, Show Radyo | Ana akışlardan ses verisi geldi, yedeklerin en az bir aşaması 404 döndü | Çalışan ana adresi koru, yedeği değiştir veya geçici olarak pasifleştir. |

İlk üç yeni HLS adresinde ana liste, seçili alt liste ve segment 200 döndü. Segmentlerde ffprobe AAC tespit etti. PowerTürk yedeğinde de AAC doğrulandı. Bu kısa test, sürekli erişimi veya yayın kimliğini kulakla doğrulamaz. Geçici HLS oturumlu alt adresleri kaydetme.

- İstemcide aday nesneleri oluşturulduktan sonra yalnız URL dizisine indirgeniyor. Bu sırada kaynağa özgü tür ve öncelik kayboluyor. Her aday kendi url, transport, codec, source ve priority bilgisini taşısın. İstasyon genelindeki HLS bayrağını AAC yedeğine uygulama. Taşıma yöntemi ile ses codec’i farklı alanlardır. URL’si .m3u8 içermeyen proxy yanıtlarını da doğru ayır.
- url_resolved, playUrl, streamUrl ve url alanları eski adrese işaret ediyorsa tek asıl kaynaktan güncelle. Eski çalışır akış önbelleğini yalnız değişen istasyonlarda geçersiz kıl. Politikaya göre aynı son URL’ye giden tekrarları kaldır.
- 620 TR kaydı içinde 588 farklı ana URL var. 26 aynı-URL grubunda 58 kayıt bulunuyor. Örneğin Kıyı Müzik, KIYI Muzik ve Kıyı Radyo. Ortak akışların kimliğini incele. Farklı yayıncıları yalnız URL benzerliğine göre otomatik birleştirme. 129 ana adres HTTP. 589 kayıtta sabit yedek yok. Bu sayıların hiçbiri bozuk istasyon sayısı değildir.
- Sahibi olduğun ya da erişimine izin verilen yayınlar için düşük sıklıkta, alan adına göre sınırlı sağlık denetimi çalıştır. HLS için en az bir alt akış ve güncel segmenti, diğerleri için kısa ses örneğini kontrol et. Geçici 5xx, kalıcı 404, 403, TLS, biçim, CORS ve ağ kaybını ayrı tut. Gerçek kullanıcı tıklama sayacı testlerden etkilenmesin.
- İlk 20 istasyonu canlı önizlemede tek tek başlat, currentTime ilerlemesini ve en az 30 saniye kararlılığı denetle. İki farklı ağda örnekle. Çalışmayan istasyonu otomatik olarak başka bir istasyonla değiştirme.

## 3. P0 • Araç, Bluetooth ve kesinti

Yerel kontrollü testte yayın playing → waiting → offline → online sırasından yaklaşık 15 saniye sonra hâlâ Bağlanıyor durumunda kaldı. Yeni kaynak ataması görülmedi. Radyo ended olunca “Bölüm bitti” gösterildi. Media Session pause → play denemesinde oynatma çağrısı gelmesine rağmen arayüz duraklatılmış kaldı. Bu simülasyonda fiziksel Bluetooth veya ses donanımı kullanılmadı.

- Web paketinde startup watchdog 5.500 ms, HLS istek zaman aşımı 4.500 ms ve hata sonrası tekrar aralıkları 1/2/4 saniye. playing veya canplay ile ilk sayaç temizleniyor. waiting/stalled yalnızca buffering yapıyor. İlk bağlantı ve yayın sırasında takılma için ayrı denetim kur.
- Tek oynatıcı kullan. Media Session, mini çalar, geniş çalar, liste ve araç komutları aynı play/resume/pause/stop işlevlerini çağırsın. Sistem play işleyicisi doğrudan audio.play çağırarak intentionalStop bayrağını açık bırakabiliyor. Kullanıcı veya araç açıkça oynat dediğinde bu bayrağı tek yerden temizle. Sistem oynatma durumunu medya olayı doğrulanınca güncelle. Her aday değişiminde güncel oturum ve deneme kimliğini kontrol et. Eski oynatma reddi veya HLS hatası yeni kaynağı atlatmasın.
- desiredPlayback ile gerçek çalma durumunu ayır. Manuel durdurma, uyku zamanlayıcısı, çıkış cihazı kaybı ve yeni istasyon seçiminde eski tekrarları iptal et. Canlı radyoda beklenmeyen ended bir kopmadır. Podcastte doğal bitiş ilerlemeyi tamamlar.
- Önerilen başlangıç ayarı: Çalma niyeti sürüyorsa yaklaşık 6–8 saniye boyunca medya zamanı ilerlemiyor ve arabellek tüketildiyse aynı istasyonun canlı noktasına yeniden bağlan. Yeni denemeler arasında küçük rastgele sapmayla 1/2/4/8/15 sn bekle. Ağ yokken deneme bütçesini tüketme. Ağ döndüğünde tek denemeyi hemen başlat. 20 saniye kesintisiz oynatmadan sonra hata sayacını sıfırla. Toplam sınır ve görünür “Tekrar dene” eylemi kullan. Uygulama arka plandan döndüğünde gerçek geçen süreyi kontrol et.
- Radyo canlı noktadan, podcast son doğrulanmış saniyeden döner. Bir cihaz bağlanınca tür ve içerik değişmesin. Araç bağlantısı kesildiğinde sesin telefon hoparlöründen aniden devam etmesini mümkün olan platformlarda önle. Çağrı/navigasyon kesintisi ile kullanıcı durdurmasını ayır. Ses odağını işletim sistemine bırak.
- Ayarlara “Araçta devam et” seçeneği koy. Yalnızca destek ve kullanıcı tercihi varsa, araç oynat sinyali verdiğinde veya izin verilen kesinti bittiğinde son etkin kaynağı sürdür. Tarayıcı Bluetooth bağlantısını güvenilir biçimde tanımıyorsa bağlantı varmış gibi davranma. Otomatik oynatma engellendiğinde tek büyük “Son radyoyu aç” düğmesi sun. Kapatılmış bir web uygulamasının araç yaklaştığında her cihazda uyanacağını vaat etme. Tam araç entegrasyonu gerekiyorsa Android Media3/MediaSessionService ve iOS AVAudioSession/MPRemoteCommandCenter için ayrı yerel uygulama işi planla.
- Araç ekranı isteğe bağlı olsun. Çalan istasyon büyük, önceki/oynat/sonraki sabit ve geniş, favorilere erişim tek dokunuşla. Hareket sırasında ayar ve yazı girişi gerektiren akış oluşturma.

## 4. P0 • Mobil ülke menüsü

Kaynakta soldaki kısa TR düğmesinin paneli absolute right-0, w-72, max-w-[90vw] ile düğmenin sağ kenarına hizalanıyor. 390×844 yerel Chromium ölçümünde Keşfet x=-188,67 ve Radyolar x=-58,94. Panel 288×374 px. 320, 360, 390 ve 412 genişliklerde soldan kesildi. 667×375 yatay ekranda da alt sınır taştı. 667 px ve üstünde Radyolar’da iki ülke düğmesi bulundu.

- Tek ülke bileşeni kullan. Mobilde document.body portalında alt panel veya tam ekran seçim aç. Görünür pencereye göre boyutlandır. Arama sabit, liste min-height:0 ve overflow-y:auto olsun. Klavye açılınca visualViewport yüksekliği ve offsetTop değişimini izle. Alt güvenli alanı hesaba kat. Gerekirse odaklanmayı kullanıcı seçimine bırak.
- Masaüstünde pencerenin dört kenarını ölçerek paneli kaydır veya yukarı çevir. Tetikleyicide aria-haspopup=dialog ile gerçek rolü eşleştir. Seçili ülke, son kullanılanlar, kod veya adla arama, bulunan sonuç sayısı, temizleme, Esc, kapatma, odağın geri dönmesi ve ekran okuyucu davranışı test edilsin.
- Panel açılırken radyo durmasın. Seçim yapılmadan kapanırsa ülke değişmesin. Önceki ülke isteği geç dönerse yeni kayıtları ezmesin. Podcast sayfasında radyo ülkesi düğmesi görünmesin.
- 320×568, 360×640, 390×844, 412×915, 390×395 daralmış yükseklik, 667×375, 844×390, 1024×768 ve 1366×768 test et. Panelin sol, sağ, üst ve alt kenarları görünür alan içinde kalmalı. İlk ve son ülkeye dokunulabilmeli.

## 5. P1 • Keşfet ve radyo kategorileri

- Ana sayfadan “Kaldığın yerden devam et” podcast kutusunu her durumda kaldır. Araç, kulaklık, hoparlör, cihaz bağlantısı veya eski kayıt bunu yeniden görünür yapmasın. Geçmişi silme. Kitaplık → Yarım kalanlar ve ilgili seri içinde devam eylemi kalsın. Gerçekten çalan bölümün mini çalarını koru.
- Eski oturumda 7:43 olarak ölçülen Evrim Ağacı bölümü yeni Keşfet ekranında 0:39 / 30:00 gösterdi. Eski veride süre kaynağı belli değilse süreyi yeniden doğrula. Konumu koru. Süre doğrulanana kadar kalan zaman ve yanlış yüzde üretme.
- Radyolar ekranında uzun düz kategori yazılarını kaldır. Üstte tek ülke ve istasyon araması, altında kategori alanı, sonra istasyon listesi. Mobilde iki sütunlu 6 sık kullanılan kategori, “Tüm kategoriler” ile tamamı. Masaüstünde 4–5 sütun. Her kategoriye aynı çizgi ailesinden anlamlı simge, kısa ad, gerçek filtreli adet ve belirgin seçili durum ver. Tipografi, seçili işareti ve kontrastla birlikte çalışsın.
- Haber ve Spor ayrı hedef olsun. Rock ve Rap, Dans/Caz/Klasik, Kampüs ve Çocuk bağımsız seçimlerle bulunabilsin. Özgün etiketi sakla ve kontrollü kategori eşlemeleri kullan. Yabancı ülkelerde tüm pop istasyonlarını Türkçe Pop’a atama. Boş kategorileri sakla. Sayılar mükerrer satırlarla şişmesin.
- İstasyon satırında gerçek logo ya da tutarlı monogram, ad, şehir veya ülke, tek baskın tür, favori ve ayrı dinle düğmesi olsun. Basit satır ve eylemler iki defa Tab sırasına girmesin. Aktif satır ve mini çalar aynı bağlantı durumunu bildirsin.

## 6. P1 • Güncel podcast sıralaması

- Keşfet’te Aposto Altı Otuz 6 Eylül 2026 gösterdi. Aynı RSS’te 28 Aralık 2026 tarihli bölüm vardı. Keşfet gömülü diziyi yayın tarihine göre sıralayıp ilk sekizini boş bağımlılıklı useMemo ile alıyor. Yalnız sayfayı yenilemek bu veriyi güncellemez. Gömülü veri sadece ilk yükleme veya çevrimdışı yedeği olsun. Yeni veri geldiğinde Keşfet, Podcastler, arama ve seri başlığı aynı kaynaktan güncellensin.
- RSS’i sunucu tarafında zamanlayıcıyla yenile. ETag/Last-Modified, kademeli yenileme, son başarılı güncelleme, hata sayacı ve son doğrulanmış bölüm tarihini ayrı sakla. Sık yayımlanan seriler için başlangıç hedefi 15–30 dakika. Az yayımlananları daha seyrek tara. Geçersiz ve ileri tarihli bölümleri yanlışlıkla ilk sıraya çıkarma.
- Seri sıralaması o serinin oynatılabilir en yeni bölümünün gerçek pubDate değerine dayansın. “En yeni bölümler” tekil bölümleri tarihe göre göstersin. Katalog güncelleme tarihi veya son tarama saati yayın tarihi değildir. Tarihi eksik olanlar sona. Eşitlikte kararlı kimlik kullan. Önce tüm dizinde filtrele ve sırala, sonra sayfala. Yalnız yüklenen 50 kaydı sıralama. Popüler seçeneğini ölçülebilir veri yoksa kaldır veya Editör seçkisi olarak gerçek bir liste oluştur.
- Şu an istemci yedeğinde metin sorgusu varken kategori koşulu atlanabiliyor. İngilizce etiketleri Türkçe kategori kodlarına açıkça eşleştir. Technology, Science, Sports, Business, Daily News gibi kaynak kategorilerini anlamlı karşılıklarına bağla. Türkçe başlık ve açıklama tek başına kesin dil kanıtı değildir. Filtre ve arama birlikte çalışsın. Son istek kazanmalı. Geç gelen cevaplar, loading ve toplam değerlerini değiştirmesin.

## 7. P1 • Bölüm ve seri araması

Şu an ana arama filtresinde Tümü, Radyolar ve Podcastler var. Ayrı bölüm araması ekle. Aynı kutuyla dört sekme sun: Tümü, Radyolar, Podcast serileri, Bölümler. Dar ekranda sekmelerin tamamına kolayca ulaşılsın.

- Serileri ad, yayıncı ve açıklamadan ara. Bölümleri başlık, bölüm açıklaması, konu ve varsa izinli transkript üzerinden ayrı indeksle. Bir bölümün bulunması için seri adında aranan kelime bulunması gerekmesin. Arama sırasında yüzlerce RSS kaynağını tek tek çağırma.
- Tekil bölümün kalıcı anahtarı seri kimliği ve RSS GUID olsun. GUID yoksa kararlı ses adresi ve yayın bilgilerini kullan. İmzalı geçici adres parametrelerini kimlik yapma. Eski GUID ve ilerleme kayıtlarını taşı.
- “Yapay zekâ”, “deprem”, “enflasyon”, “uyku”, “S-400” ve “Aposto Altı Otuz” ile test et. S-400 sorgusunda Aposto adı yazılmadan 28 Aralık tarihli “S-400 bilmecesi, Hizbullah suikastı” bölümü, kayıt dizindeyse görünmeli. Bu kaydı üretim koduna sabitleme. Türkçe karakter, yazım ve noktalama varyantlarını kapsa.
- Tam radyo veya seri adını üst sıraya al. Konu sorgusunda en ilgili bölümleri öne çıkar. Sonuçta bölüm başlığı, seri, gerçek tarih, süre, ilgili kısa açıklama ve tek dokunuşla oynat sun. Ayrı “Seriye git” eylemi oynatmayı değiştirmesin. “İlgili”, “En yeni”, süre, tarih, dil ve kategori filtreleri olsun. Sayıları her sonuç türünün kendi toplamından türet.
- Sorgu, sekme, ülke, filtre, sıralama, kaydırma ve geri dönüş korunmalı. Aramayı temizleyince URL de temizlensin. Kaynak hatasında “Bölüm araması şu anda kullanılamıyor” göster. Başarısız isteği sıfır sonuç sayma.

## 8. Teslim kapısı

Önce servisler, sonra çalar ve küçük ekran hataları, ardından güncellik ve bölüm araması. Birim testleri, gerçek API sözleşme testleri, medya simülasyonu ve gerçek cihaz testlerini ayrı raporla. Araç park halindeyken iOS Safari, iOS ana ekran uygulaması, Android Chrome ve Android kurulu web uygulamasında aşağıdakileri dene.

1. Telefon hoparlörü → kulaklık → araç, araç kontağını kapatıp açma, kulaklığın ayrılması, araçtan play/pause/next/previous, uzun kilit ekranı.
2. Wi-Fi → mobil veri → 30 saniye kapsama kaybı → yeniden erişim. Bağlantı kesikken kullanıcı Durdur derse internet dönünce ses başlamaz.
3. Beklenmeyen radyo ended, hata dönmeyen stalled, 404, 403, süre aşımı, çalışmayan ilk HLS varyantı, ilerlemeyen ses, seçili kaynak değişimi ve uyku zamanlayıcısı.
4. Radyo → seri aç → bölüm çal → ana sayfa → cihaz değişimi → Kitaplık. Devam kutusu Keşfet’te görünmez. Konum, süre ve favoriler kaybolmaz.
5. Hızlı kategori değişimi, ters sıralı API yanıtları, ilk 50 dışındaki yeni bölüm, Türkçe arama, bölümden seriye gidip geri dönme ve ikinci sayfa.
6. Gerçek ortam erişimi yoksa “test edilmedi” yaz. Üretim hatasının kök nedenini ancak log veya tekrar üretimle doğrulayınca bildirebilirsin. Değişen dosyaları, ölçümleri ve geri alma adımlarını ver.

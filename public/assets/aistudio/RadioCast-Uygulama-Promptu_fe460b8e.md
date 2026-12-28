# RadioCast | Uygulama ve kabul testi promptu

RadioCast’in mevcut reposunda kıdemli ürün tasarımcısı, frontend geliştiricisi ve web ses oynatma mühendisi olarak çalış. Canlı referans https://radiocastlive.vercel.app/ . Hedef, ilk kez gelenin istediği yayını tek aramayla bulması ve dinleyenin sayfa değiştirirken kontrolü kaybetmemesi. Türkçe arayüzü ve mevcut işlevleri koru. Bu görevi çalışan kod, otomatik testler ve tarayıcı doğrulamasıyla tamamla. Sadece plan, maket veya CSS değişikliğiyle bitirme. Üretime dağıtım yapma.

## 1. Önce mevcut davranışı kaydet

Projeyi kendi paket yöneticisiyle çalıştır. Rotayı, veri sağlayıcılarını, yerel katalogları, önbellek ve varsa service worker katmanını, ses motorunu, kalıcı kayıtları ve tüm oynatıcı görünümlerini bul. Aşağıdaki canlı masaüstü Chrome gözlemlerini yeniden üret. Kök nedeni kod ve çalışma zamanı üzerinden doğrula. Tarih ve sayıları sabit kodlama. Değişen dış kataloglar için kontrollü test verisi oluştur. Önce hatayı gösteren testi yaz, sonra düzelt.

| Öncelik | Yeniden üretim ve gözlem | Kabul koşulu |
|---|---|---|
| P0 | Türkiye → kral → Enter → Radyolar → Kral Pop → Almanya → Keşfet → Radyolar. Almanya altında önce beş Kral sonucu göründü, sonra 276 istasyon geldi. | Tek bir karede bile yeni ülke başlığı altında eski ülkenin sonuçları veya sayıları görünmez. Mevcut yayın kesilmez. |
| P0 | Almanya listesinde SWR3 vardı. Üst aramada önerilmedi. Enter ile 0 radyo, 3 podcast geldi. Almanca başlıklı içerikler Türkçe Podcastler altında sunuldu. | Listede görülen istasyon aynı ülkede tam adla hem öneride hem sonuçta bulunur. Dil bilgisi doğrulanmadığında nötr başlık kullanılır. |
| P0 | Kral Pop seçildiğinde alt çalar Bağlanıyor ve Oynat gösterirken kart YAYINDA gösterdi. | Tüm yüzeylerde aynı kaynak, durum ve uygun eylem gösterilir. Bağlanırken iptal edilebilir. |
| P0 | Podcastler → evrim agaci → Evrim Ağacı ile Bilime Dair Her Şey! Kartta son bölüm 27 Kasım 2026, detayda 26 Kasım 2019. Seri rotası #podcasts/1477467491. | Aynı seri, aynı kaynak ve aynı son bölüm ölçütü kullanılır. Çelişkili veriye kesin güncellik etiketi konmaz. |
| P0 | Ateşin Kontrolü İnsanın Evrimine Nasıl Yön Verdi? listede 30 dk, çalarda 7:43. 0:33 konumunda devam kutusu 0 dk, %2 ve 29 dk kalan gösterdi. | Önce ses dosyası ile bölümün eşleştiğini kontrol et. 463 saniye doğrulanırsa 0:33 / 7:43, %7 ve 7:10 kalan göster. |
| P1 | Radyolar filtresi seçiliyken adres type=all kaldı. Kafa Radyo araması temizlenince kutular boşaldı, adreste q=Kafa%20Radyo kaldı. | Sekme, sorgu, ülke, adres, geri/ileri ve yenileme uyumlu kalır. |
| P1 | kral önerisinde 1 podcast, tam sonuçta 7 podcast vardı. Kafa Radyo tam eşleşmesi aynı adlı podcastin altında kaldı. Podcast sayfasında üst kutuda SWR3 dururken yerel kutuda evrim agaci yazıyordu. | Kapsamlar açık olur. Önizleme sayısı toplam gibi sunulmaz. Tam isim eşleşmesi ilk ekrandadır. |
| P1 | Büyük Ekran saat ve ses kontrollerini açtı. Süre, hız ve iki yönlü sarma için kapak görseline basmak gerekti. | Birincil oynatıcı görünür biçimde açılır. Sunum modu ayrı ve ikincildir. |

Çalışan davranışları koru. Kral Pop → Sonraki ile Kral FM seçilebildi. Seri açıldığında mevcut radyo seçili kaldı. “evrim agaci” Türkçe karakterli seriyi buldu. Ayrıntılı çalarda duraklatılmış 0:18 → +30 → 0:48 → −15 → 0:33 çalıştı. 1,2× ve devam konumu korundu. Sonuçsuz aramadan önerilen Kafa Radyo ile yeni sonuç alınabildi.

## 2. Kullanıcının neyi değiştirdiğini açık hale getir

- Gezinme, arama ve ses oturumunu ayrı tut. Ülke seçimi yalnızca radyo kataloğunu belirlesin. Arayüz dili, podcast dili ve çalan kaynak değişmesin. Seçiciyi “Radyo ülkesi · Almanya” diye adlandır. Podcast sayfasında radyo seçicisini kaldır. Podcast için sağlayıcının gerçekten desteklediği dil veya pazar filtresini açıkça adlandır. Pazar ile dili birbirine eşitleme.
- Üst seçim ve “Ülke Değiştir (232+)” aynı listeyi ve seçimi kullansın. Aranabilir ülke listesi, son seçilenler, ülke adı ve kodu sun. Bayrağa bağımlı olma. Desteklenmeyen toplamları kaldır.
- Ülke değişince sorgu ve arama türünü koru. Sayfalama ve ülkeye özgü geçersiz tür/şehir filtrelerini sıfırla. Ülkeye ait önbellek varsa onu göster, yoksa satır boyutunda yükleme alanı göster. İstekler yarışırsa yalnızca güncel anahtara ait yanıtı işle. Anahtara ülke, kaynak, sorgu, tür, filtre, sıralama ve sayfayı dahil et. Geç kalan hata veya finally de yeni görünümü bozamaz.
- Seçili ülke yüklenemezse “Almanya radyoları yüklenemedi” ve “Tekrar dene” sun. Türkiye listesini sessizce ikame etme. Çevrimdışı veri varsa ülke ve son güncelleme zamanını belirt.
- Aktif oynatma sırası, yayının başlatıldığı listenin kimliklerini ve sırasını korusun. Başka ülkeye göz atmak sırayı değiştirmesin. Sıranın kaynağını “Kral araması · Türkiye” gibi göster. Yeni listeden bilinçli oynatma yeni bağlamı kurar. Favoriler ve geçmiş ülke değişiminde kaybolmaz. İstasyonun kendi ülkesini göster.

## 3. Aramayı tek bir akışta çöz

Masaüstünde tek görünür arama kutusu kullan. Sonuç ekranında ikinci kutu oluşturma. Podcastler içinden aramayı “Podcastlerde ara” kapsamıyla aynı bileşende aç. Kapsamı tek dokunuşla değiştirebilmek mümkün olsun. Yazılan taslağı ve onaylanan sorguyu ayır. Sonuç ekranında temizleme sorguyu, önerileri, sayfayı ve URL’yi birlikte sıfırlasın. Başka ekranda eski arama metnini yeni arama gibi gösterme.

- Örnek adres #search?q=SWR3&type=radio&country=DE. Mevcut bağlantıları geriye uyumlu oku. Adresteki açık seçim kayıtlı tercihten önce gelir. Her tuşta tarayıcı geçmişi üretme. Enter ve bilinçli filtre değişimi gezilebilir olsun. Geri dönüşte sorgu, sonuç, kaydırma ve odak geri gelsin.
- Öneriler ve sonuçlar aynı katalog erişimini, normalizasyonu ve puanlamayı kullansın. Görünen ülke listesindeki kayıtları anında ara, uzak sonuçlarla birleştir. Türkçe büyük/küçük harfleri, I/İ/ı/i, ş/s, ğ/g, ü/u, ö/o, ç/c, boşluk, noktalama ve bitişik yazımı test et. Özgün adı ekranda koru. Tam eşleşme, ad başlangıcı, kelime, yayıncı ve etiket sırasıyla değerlendir. Popülerlik tam adı geçmesin.
- Aynı istasyonun doğrulanmış alternatif akışlarını tek satırda topla. Yalnızca ad benzerliğiyle farklı şehirleri veya bölgesel yayınları birleştirme. Kararlı kimlik kullan. Arayüzde UNKNOWN, bozuk büyük harfler ve teknik akış kodları yerine anlamlı tür ve şehir göster. AAC tek başına kalite garantisi değildir.
- Yaklaşık 200 ms gecikme, istek iptali ve son sorgu denetimi uygula. Enter beklemeyi atlar. Ok tuşları öneriyi seçer, Enter seçili öğeyi açar, seçim yoksa sonuçlara gider. Esc önce öneriyi kapatır. Yazarken Space, M ve oklar çaları tetiklemez. Ekran okuyucuya seçili öneriyi ve sonuç sayısını bildir.
- Tümü görünümünde en iyi eşleşmeyi bir kez göster. Ardından ilgili radyo, seri ve destekleniyorsa bölüm sonuçlarını grupla. Tam radyo eşleşmesinde görünür “Dinle”, seride “Bölümler”, bölümde “Oynat” sun. Bir kaynağın gecikmesi diğerini saklamasın. Beklerken sıfır yazma. Eksik, hatalı ve gerçekten boş sonuçları ayır. “Almanya’da eşleşme yok” yanında açıkça “Tüm ülkelerde ara” sun. Kapsamı otomatik genişletme.

## 4. Tek ses oturumu kur

Uygulama kökünde tek etkin ses sahibi ve tek oynatma durumu olsun. Mini çalar, geniş çalar, sunum ekranı, sonuç satırı, geçmiş ve varsa Media Session aynı komutları ve durumu kullansın. Rota, tema veya modal değişimi ses öğesini yeniden kurmasın.

- Durumlar boş, bağlanıyor, çalıyor, tamponlanıyor, duraklatıldı/durduruldu, sona erdi ve hata. Seçim yapılması tek başına çalma kanıtı değildir. play() reddini işle. playing, waiting, stalled, pause, ended, error ve zaman ilerlemesini doğru oturumla ilişkilendir. Kullanıcının durdurması yeniden bağlanmayı iptal etsin.
- A → B → C hızlı seçiminde yalnızca C etkin kalsın. Eski dinleyicileri, HLS örneğini, zamanlayıcıları ve istekleri temizle. Eski promise veya medya olayı C’yi değiştirmesin. Aynı anda iki kaynak duyulmasın. Geçmişe yalnızca başarıyla başlamış içeriği yaz.
- Canlı radyoda belirgin Dinle/Durdur, önceki/sonraki, favori, ses ve sıra sun. Tekrar başlatma canlı noktaya gider. DVR yoksa süre çubuğu, hız ve anlamsız tekrar kontrolleri gösterme. Akış tipini cihaz desteğine göre seç. Yerel HLS, uygun HLS kitaplığı, MP3/AAC ve doğrulanmış alternatifleri dene. Sonsuz bağlantı animasyonu bırakma. Sınırlı süre ve deneme bütçesi uygula. Başka istasyona izinsiz geçme.
- Bağlantı, erişim, desteklenmeyen biçim ve tarayıcının kullanıcı etkileşimi istemesini ayır. Nedeni kesin değilse “Yayına bağlanılamadı” yaz. Tekrar dene ve varsa alternatif yayın sun. Çalınamayan seçimde önceki kaynağa kolay dönüş sağla. Yetkisiz akış vekili kurma.
- Podcastte bölüm başlığı, seri, geçen/toplam süre, sürüklenebilir çizgi, −15, oynat/duraklat, +30 ve hız görünür olsun. Bölüm sona erdiğinde açık otomatik oynatma tercihini ve sıra sonunu uygula. Podcast hızı canlı radyoya taşınmasın. Kullanıcının ses ve sessiz tercihlerini koru. Uyku zamanlayıcısı bitince yeniden bağlanma başlamasın.

## 5. Podcast verisini ve devam etmeyi düzelt

- Seri kartı ayrıntıya gider, sesi değiştirmez. Açık bir bölüm oynatma eylemi sesi değiştirir. Seri sayfasında kapak, yayıncı, kısa gerçek açıklama, takip/favori ve varsa “Devam et · 00:33” birincil eylemi olsun. Son bölüm ikincil kalır. İlerleme yoksa en yeni oynatılabilir bölümü öne al. Örnek metinlerden türetilmiş “X - Music serisi” açıklamalarını kaldır.
- Katalog kimliği, RSS adresi, bölüm GUID’si, yayın tarihi ve ses bağlantısını karşılaştır. Seri güncelleme tarihini bölüm tarihi gibi kullanma. Tarihleri doğrula, sırala ve aynı bölümün tekrarlarını ayıkla. Sınırlı veya eski RSS verisinde “Erişilebilen son bölüm” de. Boş akış, yükleme ve kaynak hatası ayrı görünsün.
- Süreyi saniyeye normalize et. RSS süre biçimlerini ve milisaniye alanlarını ayrı işle. Geçerli, sonlu medya süresi geldikten sonra liste, detay, geçmiş ve ilerleme hesabını aynı değerle güncelle. Süre bilinmiyorsa uydurma varsayılan kullanma. Kısa sürelerde saniyeyi göster. Geçersiz sürelerde yüzde hesaplama.
- İlerlemeyi seri ve kararlı bölüm kimliğiyle sakla. Düzenli aralıklarla, duraklatma, sarma, kaynak değiştirme ve sayfa gizlenmesinde kaydet. Yükleme sırasında sıfırla ezme. Yenilemede kendiliğinden ses başlatma. Devam seçilince medya hazır olduğunda kayıtlı konuma git. Tamamlanmış, yarım ve dinlenmemiş durumları ayrı tut. Mevcut favori ve geçmiş verilerini geriye uyumlu taşı.

## 6. Görsel tasarım yönü

RadioCast’i günlük kullanılan bir radyo rehberi gibi tasarla. İlk bakışta üç soru cevap bulsun. Ne dinleyebilirim? Şu anda ne çalıyor? Nasıl durdururum?

- Masaüstünde marka ile gezinmeyi aynı sol eksene, arama ile içeriği aynı ana eksene hizala. Mevcut üst aramanın sol menü hizasına taşan başlangıcını düzelt. Yaklaşık 200–220 px sol menü, 24–32 px içerik boşluğu, 64 px üst bar başlangıç ölçüsü olabilir. 1366×936 görünümde yayınlar ve podcast kapakları aynı anda okunabilsin.
- İlk ziyarette büyük boş çaları kaldır. İlk seçimden sonra sabit çalar aç. Tekrar gelen kullanıcıya tek, kompakt kaldığın yer satırı göster. Keşfet’te solda numaralı popüler istasyonlar, sağda son dinlenenler ve güncel podcastler kullan. Veri yoksa boş kişisel panel bırakma. İlk 20 başlığı altında 10 öğe varsa “İlk 10” ve “20 istasyonu gör” şeklinde açık yaz.
- Radyo satırları 56–64 px, ince ayraç, 40–44 px gerçek logo veya özenli harf simgesi, ad, şehir/tür, favori ve her zaman görünür oynatma düğmesi kullansın. Aynı istasyon farklı sayfalarda aynı kimlikle görünsün. Rastgele mikrofon veya konser fotoğraflarını kaldır. Podcastlerde gerçek kapakları öne al. Uzun başlıkları iki satıra aç, tam ad erişilebilir olsun.
- Sıcak kırık beyaz zemin, koyu mürekkep metin ve mevcut markadan derin petrol yeşili vurgu kullan. Örnek başlangıç renkleri #F8F8F5, #19221F, #006B54. Karanlık temayı ayrıca test et. Türkçe glifleri düzgün tek yazı ailesi, 15–16 px gövde, 13–14 px ikincil bilgi, hizalı süre rakamları. Aşırı sıkışık başlıkları düzelt. Bir ikon ailesi ve tutarlı çizgi kalınlığı kullan.
- İç içe kartlar, her metni kapsüle alma, dekoratif gradyan, cam paneller, parlama, sahte dalga animasyonu, dev slogan ve gereksiz rozet kullanma. “ARAMA MERKEZİ”, “Canlı Apple Podcast Ağı” ve uzun tanıtım paragraflarını sadeleştir. İstatistik ve Wrapped özelliklerini kitaplık içinde ikincil konuma taşı. Metinler kısa, tutarlı ve doğrudan olsun.
- Masaüstü çalar solda yayın bilgisi, ortada taşıma kontrolleri, sağda ses ve ek işlemlerle hizalansın. “Çaları genişlet” adında görünür bir düğme ekle. Büyük Ekran işlevini “Sunum modu” olarak ek menüye taşı. Modal açıldığında odak içeride kalsın, Esc kapatsın ve odak açan düğmeye dönsün.
- Mobilde tek sütun, Keşfet / Ara / Kitaplık alt gezinmesi, radyo ve podcast için açık geçişler kullan. Mini çalar gezinmenin üstünde, güvenli alan payıyla yerleşsin. Ayrıntılı çalar tam ekran açılsın. Klavye açıldığında arama ve sonuçlar görünür kalsın. Son satır çaların altında kalmasın. Dokunma hedefleri en az 44×44 px olsun. Hover zorunluluğu, iç içe düğmeler ve yalnızca renkle anlatılan durumlar olmasın. Her düğme “Kral Pop’u dinle” gibi bağlama özgü erişilebilir ad alsın.

## 7. Teslim öncesi doğrulama

Yukarıdaki tablonun her satırını regresyon testi yap. Ek olarak aşağıdakileri çalıştır.

1. Türkiye → Almanya → ABD → Türkiye. Yanıtları ters sırada döndür. Eski ülke, kategori veya hata görünmesin. Aynı testi aktif arama ve podcast çalarken tekrarla.
2. kral, Kral FM, Kafa Radyo, SWR3, PowerTurk, PowerTürk, joyturk, İSTANBUL, evrim agaci, boşluk, tek harf ve zzqq998877. Hızlı yaz/sil, Enter, oklar, Esc, geri, ileri, yenile, doğrudan bağlantı ve boş filtre kontrolü yap.
3. Radyo → seri aç → bölüm oynat → radyo → aynı bölüme dön. Önceki/sonraki, çift tıklama, bağlanırken durdurma, ses, sessiz, favori, sıra, zamanlayıcı, tema ve ekran kilidi kontrollerini dene. Geçmiş ve favori düğmeleri yanlışlıkla oynatma başlatmasın.
4. Yavaş ağ, çevrimdışı, zaman aşımı, 404, bozuk akış, eksik kapak, başarısız RSS, izin reddi, bilinmeyen süre ve arka plandan dönüşü kontrollü testlerle simüle et. Gerçek yayın testini simülasyondan ayrı raporla.
5. 360×800, 390×844, 768×1024, 1366×936 ve 1440×900 boyutlarında açık/koyu görünümü incele. Klavye, yüzde 200 yakınlaştırma ve azaltılmış hareketi doğrula. Chromium, Firefox ve WebKit’te dene. Erişilebiliyorsa gerçek iOS Safari ve Android Chrome’da medya geçişlerini ayrıca kontrol et.
6. Başarıyı yalnızca ikonla ölçme. Medya olaylarını, zaman ilerlemesini, doğru kaynak kimliğini ve tek etkin ses oturumunu doğrula. Gerçek ses çıkışı dinlenmediyse bunu belirt.

Mevcut lint, tip kontrolü, test ve üretim derlemesini çalıştır. Teslimde değişen dosyaları, doğrulanmış kök nedenleri, önce/sonra ekran görüntülerini, test komutlarını ve sonuçlarını paylaş. Çalıştırılamayan cihazları ve sağlayıcı engellerini açıkça yaz. Kritik testler geçmeden tamamlandı deme.

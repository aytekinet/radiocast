# RadioCast • Radyo kataloğu güncelleme talimatı

V2 promptundaki oynatıcı, araç, mobil, arama ve podcast işlerini koru. Yalnızca istasyon URL kararlarında eski CSV ve dört adaylık JSON yerine RadioCast-V3-Yayinlar.json kullan. RadioCast-V3-620.csv bunun insan tarafından okunacak özetidir. Bu dosyalar birleştirilecek üç farklı katalog değildir.

## Veriyi güvenle işle

1. Önce mevcut kataloğu yedekle ve fark raporu üret. JSON içindeki stations listesini stationuuid ile eşleştir. 620 benzersiz kimliği doğrula. Sıra, isim ya da ortak URL üzerinden toplu güncelleme yapma. Aynı URL birden çok istasyonda geçebilir. Kullanıcı favorileri, geçmişi, kategorisi ve kimliği değişmesin.
2. original.url ve originalFallback önceki katalog değerleridir. Uygulamada bu değerlerden biri değiştiyse üzerine yazma, çakışmayı bildir. originalFallback içinde noktalı virgülü yalnızca hemen ardından http:// veya https:// geliyorsa ayraç say. “/;stream.mp3” tek URL'dir.
3. review.playUrl ve review.fallbackUrls inceleme önerisidir. null ve boş liste silme talimatı değildir. alternatives içindeki başarısız, ölçülmemiş veya adı farklı akışları otomatik olarak ekleme. Önceki ölçümü priorEvidence, Radio Browser'ın aynı tam URL için son olumlu kaydını directoryLastOK alanında bulabilirsin. Bunlar tek başına yayına alma kanıtı değildir. RB ad yalnızca ad eşleşmesidir. RB UUID dizin kimliğini ifade eder.
4. Önce ana adresi doğrudan uygulamanın kullanıldığı ağda tekrar dene. Geçici hata, zaman aşımı, erişim engeli, yönlendirme, yalın HLS listesi veya 403 yüzünden çalışan yayını silme. Kaynak değişimini yayıncı sayfası, istasyon anonsu ya da ICY bilgisiyle teyit et. Özellikle ortak adlar, farklı şehirler ve 256 yerine 128 akışları için kimliği ve gerçek bit hızını kontrol et.
5. Anons ve kanal teyidinden sonra, ana URL gerçekten başarısızsa HTTPS ses veren uygun adayı öne al. Ana URL çalışıyorsa gereksiz değiştirme. En fazla iki farklı çalışan yedek kullan. Aynı bağlantının tekrarlarını yedek sayma. HTTP bağlantısını HTTPS sayfada çalışıyor varsayma. Geçici imzalı URL'leri, HLS parçalarını ve oturuma özel adresleri kalıcı kaydetme.
6. Kimlik veya URL kontrolü etiketlilerini elle incele. Mega Ask FM ve Radyo Ender için chat_sound.mp3 hiçbir koşulda yayın değildir. Bağlantıyı oynatma, önce resmi yayınla eşleştir. FULL FM → Power Dance, Cantürk Radyo → CNN Türk, Göl Radyo → Süper FM ve Vokal Tr → Doksanlar yollarında ad uyuşmazlığını doğrula. Tezene ve Ostim Radyo URL biçimini kontrol et. TRT Diyanet Çocuk için TV ve radyo ayrımını doğrula.
7. Son değişiklikten önce tek tek ilgili kanalı masaüstü Chrome, Android Chrome ve iOS Safari'de gerçek oynatıcıyla kontrol et. Kullanıcı dokunuşuyla başlayan ses, en az 30 saniye ilerleme, HLS segmentleri ve gerekiyorsa CORS, canlı yayın gecikmesi, ana kaynaktan yedeğe geçiş, kullanıcı durdurduğunda tekrar başlamama, ekran kilidi ve araç medya kontrollerini dene. Fiziksel test yapılmadıysa açıkça belirt.
8. Yeni kataloğu sadece teyitli değişikliklerden kur. Değişen UUID, eski ve yeni URL, yedek, doğrulama kanıtı, bekleyenler ve geri alma dosyasını teslim et. Üretime otomatik dağıtma.

## Ölçümün kapsamı • 28 Aralık 2026

Aynı URL için ağ sonucu birden çok satırda kullanıldı. İlk turda kısa ses örnekleri ffprobe ile incelendi. HLS için uygun olduğunda ilk varyant ve medya parçası izlendi. Son 105 farklı ana adreste yükü azaltmak için tek istek ve en fazla 16 KiB kullanıldı. Bu grupta yönlendirme ve alt liste izlenmedi. “HLS manifest” yalnızca oynatma listesi alındığını gösterir. “Ses saptanmadı” yanıt içinde yeterli ses kanıtı alınamadığı anlamına gelir. Test ağı engeli, yayıncının tüm dinleyicileri engellediği anlamına gelmez.

Ses algılama, kısa örnekte codec tanınmasıdır. Testler insan kulağıyla kanal kimliğini, kesintisiz çalmayı veya Türkiye'deki mobil cihaz uyumluluğunu kanıtlamaz. Bazı adaylar yayıncı web sayfalarından, Radio Browser TR dizininden, Canlı Radyolar'dan, 2022 Radyo Delisi listesinden ve aynı sağlayıcıdaki kanal yollarından türetildi. Test edilmeyen adresler yalnızca araştırma ipucudur.

## Kontrol özeti

620 kimlik ve 588 farklı ana URL incelendi. 245 ana kayıtta kısa ses örneği bulundu. Bu kayıtların üçünde kimlik ya da adres sorunu nedeniyle URL önerisi geri tutuldu. Sonuç grupları 242 ana akış, 79 yalnız alternatif akış, 9 elle inceleme ve 290 ses doğrulanamayan kayıttan oluşur. 57 satırda ek yedek adayı, bunların 11'inde iki yedek adayı var. Ana adreslerdeki 150 zaman aşımı ve 88 test ağı engeli yayıncının kapandığına kanıt değildir.

Otomatik onay denetimi, üçüncü taraf sunuculara yük riski nedeniyle yüksek eşzamanlı toplu kontrolü, toplu tekrarları ve bazı alternatif testlerini durdurdu. Kalan ana adresler düşük yükle tek tek kontrol edildi. Virgin Radio Türkiye ve Radyo D'nin eski yedekleri bu turda ölçülemedi. Slow Türk ve Radyo D için önceki olumlu adaylar bu turda teyit edilemedi. Power FM için bu turda MP3 saptandı. Önceki HLS ölçümünden ayrı değerlendir.

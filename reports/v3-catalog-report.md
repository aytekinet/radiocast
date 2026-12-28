# RadioCast V3 Katalog Güncelleme Raporu

- Tarih: 2026-12-28T20:12:28.738Z
- Toplam istasyon / benzersiz UUID: **620 / 620** (silinen: **0**)
- Çakışma (conflict): **0**
- Ana yayın adresi güncellenen: **48**
- Sadece yedek (fallback) listesi güncellenen: **114**
- `chat_sound.mp3` engellenen (istasyon silinmedi): **2**
- ICY kimlik uyuşmazlığı nedeniyle geri tutulan: **17**
- Bu ortamda ana akışı doğrulanan: **217**
- V3 raporuyla doğrulanan (bu ortamda ayrıca taranmayan): **232**
- Doğrulanmış alternatife yükseltilen: **48**
- Hâlâ çözülemeyen / elle inceleme bekleyen: **123**
- Geri alma (rollback) yedeği: `backups/pre-v3-catalog/`

## 9 "Kimlik veya URL kontrolü" İstasyonu

- **Tezene** (`86f7abc5-a65e-43ac-817f-e3b87f734fa1`) — [Süreli bağlantı] → updated: 2021 süreli/bozuk HTTP token bağlantısı resmi Radyoland HTTPS HLS ile değiştirildi (`https://stream.radyotvonline.net/hls/play/radyoland_tezene.m3u8`)
- **TRT Diyanet Çocuk** (`1bcee7d4-7c70-4f26-b56d-e2f9095d0e3e`) — [TV akışı olabilir] → held_for_manual_official_source_verification (`https://tv-trtdiyanetcocuk.medya.trt.com.tr/master_720.m3u8`)
- **Cantürk Radyo** (`800b985f-aed5-4ab6-adb9-854f774af2c3`) — [CNN Türk yolu] → held_for_manual_official_source_verification (`https://moondigitaledge2.radyotvonline.net/cnnturk/playlist.m3u8?listeningSessionID=669e367246737fe5_6249184_Zq120UIn__0000001w2Bs&downloadSessionID=0`)
- **Göl Radyo** (`a2d61d9a-9ddd-4838-8d4a-ed950c48d861`) — [Süper FM yolu] → held_for_manual_official_source_verification (`https://28553.live.streamtheworld.com/SUPER_FM_ITUNES.mp3`)
- **Vokal Tr** (`ff876840-a4d3-49a6-ab6e-b879a22bd88c`) — [Doksanlar yolu, Ortak URL] → held_for_manual_official_source_verification (`https://moondigitaledge.radyotvonline.net/radyolanddoksanlar/playlist.m3u8`)
- **Ostim Radyo** (`6555e142-e9f5-4f1e-be0a-fef1eb908478`) — [URL sonunda %22] → updated: URL sonundaki %22 temizlendi; ICY doğrulandı (Ostim Radyo, 128kbps AAC+) (`https://stream.netradyom.com/radio/8010/radio.mp3`)
- **Mio Radio** (`501a9eb4-023c-4fc2-befa-baa1e358b971`) — [HTTPS] → updated: nocache oturum parametreli URL temizlendi; ICY doğrulandı (Mio Radio - It's Your Radio!, 192kbps MP3) (`https://s2.myradiostream.com:13662/;`)
- **FULL FM** (`90e5e9cb-7670-41cd-866a-1a60790a6d16`) — [Power Dance yolu] → held_for_manual_official_source_verification (`https://listen.powerapp.com.tr/powerdance/abr/playlist.m3u8`)
- **Mega Ask FM** (`dc8dcd60-8c02-49ab-b2bc-47a4599ae624`) — `chat_sound.mp3` kaldırıldı ve engellendi; resmi yayın adresi bekleniyor.
- **Radyo Ender** (`6399eac6-3a5c-4ce0-9f66-d50762f1543f`) — `chat_sound.mp3` kaldırıldı ve engellendi; resmi yayın adresi bekleniyor.

## ICY Kimlik Uyuşmazlığı Nedeniyle Atlanan Adaylar

- **Radyo Ender** (`6399eac6-3a5c-4ce0-9f66-d50762f1543f`): `https://sonicpanel.radiotvhosting.com:7022/stream` → ICY: "Dersim FM" — Kaynak siteden gelen alternatif Dersim FM yayınlıyor; otomatik değiştirilmedi.
- **Radyo Megasite** (`e211532e-a87f-42d9-907c-f2fa08898348`): `http://mega.netradyom.com:7900/;` → ICY: "Ask FM" — Backup adayı ICY adı uyuşmazlığı nedeniyle atlandı (Ask FM).
- **Radyo Megasite** (`e211532e-a87f-42d9-907c-f2fa08898348`): `http://yayin.netradyom.com:7900/;` → ICY: "Ask FM" — Backup adayı ICY adı uyuşmazlığı nedeniyle atlandı (Ask FM).
- **Radyo Megasite** (`e211532e-a87f-42d9-907c-f2fa08898348`): `http://mega.netradyom.com:7900/radio.mp3` → ICY: "Ask FM" — Backup adayı ICY adı uyuşmazlığı nedeniyle atlandı (Ask FM).
- **Radyo Megasite** (`e211532e-a87f-42d9-907c-f2fa08898348`): `http://mega.netradyom.com:7900/radio.mp3` → ICY: "Ask FM" — Backup adayı ICY adı uyuşmazlığı nedeniyle atlandı (Ask FM).
- **Radyo Megasite** (`e211532e-a87f-42d9-907c-f2fa08898348`): `http://mega.netradyom.com:7900/;` → ICY: "Ask FM" — Backup adayı ICY adı uyuşmazlığı nedeniyle atlandı (Ask FM).
- **Radyo Megasite** (`e211532e-a87f-42d9-907c-f2fa08898348`): `http://yayin.netradyom.com:7900/;` → ICY: "Ask FM" — Backup adayı ICY adı uyuşmazlığı nedeniyle atlandı (Ask FM).
- **MEGASITE** (`0cdba7d5-d9e5-4de7-818a-17572270cbaf`): `http://yayin.netradyom.com:7900/;` → ICY: "Ask FM" — Ana yayın adayı ICY adı uyuşmazlığı nedeniyle atlandı (Ask FM).
- **MEGASITE** (`0cdba7d5-d9e5-4de7-818a-17572270cbaf`): `http://yayin.netradyom.com:7900/;` → ICY: "Ask FM" — Backup adayı ICY adı uyuşmazlığı nedeniyle atlandı (Ask FM).
- **MEGASITE** (`0cdba7d5-d9e5-4de7-818a-17572270cbaf`): `http://yayin.netradyom.com:7900/;` → ICY: "Ask FM" — Backup adayı ICY adı uyuşmazlığı nedeniyle atlandı (Ask FM).
- **Radyo Nida** (`1020f3df-3507-476a-85ca-152e03cb75ff`): `https://radyo1.radyo-dinle.tc/8106/stream` → ICY: "Royalty Radio" — Backup adayı ICY adı uyuşmazlığı nedeniyle atlandı (Royalty Radio).
- **Radyo Nida** (`1020f3df-3507-476a-85ca-152e03cb75ff`): `https://radyo1.radyo-dinle.tc/8106/stream` → ICY: "Royalty Radio" — Backup adayı ICY adı uyuşmazlığı nedeniyle atlandı (Royalty Radio).
- **radio megasite** (`4c58f80e-f4fa-4233-b336-17164cf934b9`): `http://yayin.netradyom.com:7900/;stream.mp3` → ICY: "Ask FM" — Backup adayı ICY adı uyuşmazlığı nedeniyle atlandı (Ask FM).
- **RADYO MEGA** (`73e22b2e-7d9e-4f69-a9fd-4d8675579aea`): `https://radyo.yayin.com.tr:4052/stream` → ICY: "Avrupa MÃ¼zik" — Ana yayın adayı ICY adı uyuşmazlığı nedeniyle atlandı (Avrupa MÃ¼zik).
- **RADYO MEGA** (`73e22b2e-7d9e-4f69-a9fd-4d8675579aea`): `https://radyo.yayin.com.tr:4052/stream` → ICY: "Avrupa MÃ¼zik" — Ana yayın adayı ICY adı uyuşmazlığı nedeniyle atlandı (Avrupa MÃ¼zik).
- **RADYO MEGA** (`73e22b2e-7d9e-4f69-a9fd-4d8675579aea`): `https://radyo.yayin.com.tr:4052/stream` → ICY: "Avrupa MÃ¼zik" — Backup adayı ICY adı uyuşmazlığı nedeniyle atlandı (Avrupa MÃ¼zik).
- **RADYO MEGA** (`73e22b2e-7d9e-4f69-a9fd-4d8675579aea`): `https://radyo.yayin.com.tr:4052/stream` → ICY: "Avrupa MÃ¼zik" — Backup adayı ICY adı uyuşmazlığı nedeniyle atlandı (Avrupa MÃ¼zik).

## Ana Yayın Adresi Güncellenen İstasyonlar

| İstasyon | UUID | Eski Ana URL | Yeni Ana URL | Yedekler | Kanıt |
|---|---|---|---|---|---|
| Slow Türk | `97f3bb39-24a0-461d-b282-b0ccae5a12c4` | `https://radyo.duhnet.tv/ak_dtvh_slowturk` | `https://stream.radyotvonline.net/hls/play/slowturk.m3u8` | - | Ana adres hatası (UND_ERR_SOCKET) → doğrulanan alternatif (https://www.slowturk.com.tr/) |
| Power FM | `v-power-fm` | `https://live.powerapp.com.tr/powerfm/abr/powerfm/128/playlist.m3u8` | `https://live.powerapp.com.tr/powerfmadver/mpeg/icecast.audio` | - | Ana adres hatası (http_404) → doğrulanan alternatif (v3_review_playUrl) |
| Radyo D | `v-radyo-d` | `https://ssldyg.radyotvonline.com/radyod/radyod.stream/playlist.m3u8` | `https://moondigitaledge2.radyotvonline.net/radyod/playlist.m3u8` | `https://radyo.duhnet.tv/radyod` | Ana adres hatası (http_404) → doğrulanan alternatif (https://www.radyod.com/) |
| Borusan Klasik | `ccfd28c8-9f0a-11e9-a787-52543be04c81` | `http://27783.live.streamtheworld.com:3690/BORUSAN_KLASIKAAC_SC` | `http://23543.live.streamtheworld.com/BORUSAN_KLASIKAAC_SC` | - | Ana adres hatası (http_403) → doğrulanan alternatif (v3_review_playUrl, ICY: BORUSAN_KLASIK) |
| Radyo Viva | `v-radyo-viva` | `https://showradyo.radyotvonline.net/radyoviva/playlist.m3u8` | `https://radyoviva.radyotvonline.net/radyovivaaac` | - | Ana adres hatası (http_404) → doğrulanan alternatif (v3_review_playUrl, ICY: Radyo Viva) |
| İstanbul FM | `4dd16726-deed-45ed-afd5-c5c296a5dded` | `http://stream.istanbulfm.com.tr:8000/;` | `https://yayin.istanbulfm.com.tr/istanbulfm/playlist.m3u8` | - | Ana adres hatası (fetch failed) → doğrulanan alternatif (v3_review_playUrl) |
| Kıyı Türkçe | `c1b41b98-7a4a-4b2f-8d68-3322fdd428e1` | `https://kiyiturk.radioca.st/stream` | `https://kiyiturk.radioca.st/` | - | Ana adres hatası (timeout) → doğrulanan alternatif (v3_review_playUrl, ICY: Kiyi Muzik Stream) |
| X Radio | `6f5d171b-91a2-4fce-81ff-b7581b7bde32` | `http://yayin.radyomadyo.com:8770/` | `https://stream.xradio.com.tr:8770/stream` | `http://stream.xradio.com.tr:8770/` | Ana adres hatası (http_421) → doğrulanan alternatif (v3_review_playUrl, ICY: X Radio) |
| Radyo Banko | `306970f9-8063-481d-9f6b-00b99833d206` | `http://yayin.netradyom.com:9910/RADYOBANKO` | `https://stream.netradyom.com/listen/radyobanko/radio.mp3` | - | Ana adres hatası (timeout) → doğrulanan alternatif (v3_review_playUrl) |
| Yeniköy FM | `d4d626b7-5342-4a79-9d88-9d3620568e4a` | `https://anadolu.liderhost.com.tr:10924/stream` | `https://anadolu.liderhost.com.tr:10924/;` | - | Ana adres hatası (timeout) → doğrulanan alternatif (v3_review_playUrl, ICY: AutoDJ Stream) |
| Romantik Türk | `f39f52d9-2c9f-4f31-8f46-68ade8bdc2e6` | `http://stream.romantikturk.com.tr:8032/;` | `https://radyo.yayin.com.tr:6042/` | - | Ana adres hatası (fetch failed) → doğrulanan alternatif (v3_review_playUrl, ICY: Romantik TÃ¼rk) |
| Damar FM | `v-damar-fm` | `http://stream.damarfm.com:8010/;` | `https://yayin.damarfm.com:8080/;` | - | Ana adres hatası (fetch failed) → doğrulanan alternatif (Radyo Delisi 2022, ICY: DAMAR FM) |
| Radyo Spor | `c1e42f7b-b285-477f-b225-0b070b561822` | `https://edge1.radyotvonline.net/shoutcast/play/radyospor` | `https://moondigitaledge.radyotvonline.net/radyospor/playlist.m3u8` | - | Ana adres hatası (http_404) → doğrulanan alternatif (RB UUID) |
| Radyo Eksen | `123cba9a-ec7c-41d9-bd13-a678451dd1ac` | `https://dygedge2.radyotvonline.net/radyoeksen/playlist.m3u8` | `http://eksenwmp.radyotvonline.com/;` | - | Ana adres hatası (timeout) → doğrulanan alternatif (v3_review_playUrl, ICY: RADYO EKSEN) |
| Joy FM | `c7dadc87-3c43-46f5-aa24-91e0fa9a7643` | `http://28993.live.streamtheworld.com:3690/JOY_FMAAC_SC` | `https://playerservices.streamtheworld.com/api/livestream-redirect/JOY_FMAAC_SC` | - | Ana adres hatası (timeout) → doğrulanan alternatif (https://canliradyolar.com/joy-fm, ICY: JOY_FM) |
| Pal FM | `f4121c74-9b1a-4051-8864-9db00eab2848` | `https://shoutcast.palmedya.com.tr/palfm/stream` | `https://ssl4.radyotvonline.com/radyohome/palfmhome.stream/playlist.m3u8` | `https://ssl4.radyotvonline.com/radyohome/palfmhome.stream_aac/playlist.m3u` | Ana adres hatası (fetch failed) → doğrulanan alternatif (v3_review_playUrl) |
| Pal Station | `0edc51ea-fc6b-4ab8-a687-8dde4730007b` | `https://shoutcast.palmedya.com.tr/palstation/stream` | `https://moondigitaledge.radyotvonline.net/palstation/playlist.m3u8` | - | Ana adres hatası (fetch failed) → doğrulanan alternatif (v3_review_playUrl) |
| Radyo Trafik İstanbul | `32c900dc-1027-486b-8397-efd57ad5c2fb` | `https://edge1.radyotvonline.net/shoutcast/play/radyotrafik` | `http://37.247.100.118/stream/157/` | - | Ana adres hatası (http_404) → doğrulanan alternatif (v3_review_playUrl) |
| A Haber Radyo | `acc68151-1a3c-4e82-8fb7-4f050b02a292` | `https://turkmedya.radyotvonline.net/ahaberaac` | `https://trkvz-radyolar.ercdn.net/ahaberradyo/playlist.m3u8` | - | Ana adres hatası (timeout) → doğrulanan alternatif (https://canliradyolar.com/a-haber-radyo) |
| HOUSELAND TURKEY | `fbe7634c-4e4d-4533-9a5d-6602f6a6cf41` | `https://moondigitaledge.radyotvonline.net/houseland/playlist.m3u8` | `https://stream.radyotvonline.net/hls/play/radyoland_houseland.m3u8` | - | Ana adres hatası (hls_child_http_501) → doğrulanan alternatif (https://www.kafaradyo.com) |
| Power FM Türkiye | `dd307ed2-052d-4373-85c6-24f15f96d89c` | `https://listen.powerapp.com.tr/powerfm/256/chunks.m3u8` | `https://live.powerapp.com.tr/powerfmadver/mpeg/icecast.audio` | - | Ana adres hatası (http_404) → doğrulanan alternatif (v3_review_playUrl) |
| Danceland turkey | `12151b64-b476-4516-b7db-c1263ae422db` | `https://moondigitaledge.radyotvonline.net/danceland/playlist.m3u8` | `https://likeradiostream.com/danceland` | `https://stream.radyotvonline.net/hls/play/radyoland_danceland.m3u8` | Ana adres hatası (hls_child_http_501) → doğrulanan alternatif (https://canliradyolar.com/danceland, ICY: DanceLand) |
| CLASSICLAND TURKEY | `2e29c25c-0ec4-42a4-be7f-6fe22911cf31` | `https://moondigitaledge.radyotvonline.net/classicland/playlist.m3u8` | `https://stream.radyotvonline.net/hls/play/radyoland_classicland.m3u8` | - | Ana adres hatası (hls_child_http_501) → doğrulanan alternatif (https://www.kafaradyo.com) |
| Tezene | `86f7abc5-a65e-43ac-817f-e3b87f734fa1` | `http://37.247.98.8/stream/22/.mp3?%26token=Bsx3vK2u28-xMp98IZDV2Q%26expires=1618686860%27%20type=%27audio/mp3%27&rd2=%27https://radyo.vip/stream` | `https://stream.radyotvonline.net/hls/play/radyoland_tezene.m3u8` | - | 2021 süreli/bozuk HTTP token bağlantısı resmi Radyoland HTTPS HLS ile değiştirildi |
| BABYLAND TURKEY | `6ba9a7e3-fec1-4d8e-9e58-a363fcccef86` | `https://moondigitaledge.radyotvonline.net/babyland/playlist.m3u8` | `https://stream.radyotvonline.net/hls/play/radyoland_babyland.m3u8` | - | Ana adres hatası (hls_child_http_501) → doğrulanan alternatif (https://www.kafaradyo.com) |
| Hemdem Radyo | `81510d4f-cd42-433e-b1ef-77d2b309fa5a` | `https://radyoserver3.okeylisans.com:8040/stream` | `http://yayin.hemdemradyo.com/` | - | Ana adres hatası (fetch failed) → doğrulanan alternatif (v3_review_playUrl, ICY: Hemdem Pop Radyo) |
| 90 lar Pop | `f297888e-220b-4345-bf03-8cb094e78ce0` | `https://moondigitaledge.radyotvonline.net/radyolanddoksanlar/playlist.m3u8` | `https://stream.radyotvonline.net/hls/play/radyoland_90_lar.m3u8` | - | Ana adres hatası (hls_child_http_501) → doğrulanan alternatif (https://www.kafaradyo.com) |
| GREEKLAND | `7a608b80-4e46-4e7f-8210-2c231e5f4de4` | `https://moondigitaledge.radyotvonline.net/greekland/playlist.m3u8` | `https://stream.radyotvonline.net/hls/play/radyoland_greekland.m3u8` | - | Ana adres hatası (hls_child_http_501) → doğrulanan alternatif (https://www.kafaradyo.com) |
| FENOMEN AKUSTIK | `7eb696ea-60e3-4d9d-b18e-213fcae88b8d` | `https://live.radyofenomen.com/fenomenakustik/abr/fenomenakustik/128/chunks.m3u8` | `https://live.radyofenomen.com/fenomenakustik/128/icecast.audio` | - | Ana adres hatası (hls_child_timeout) → doğrulanan alternatif (Fenomen • kanal kodu) |
| Danceland | `87d4f034-07d0-4d80-b185-1e29fc0ce445` | `https://moondigitaledge.radyotvonline.net/danceland/playlist.m3u8` | `https://likeradiostream.com/danceland` | `https://stream.radyotvonline.net/hls/play/radyoland_danceland.m3u8` | Ana adres hatası (hls_child_http_501) → doğrulanan alternatif (RB ad, ICY: DanceLand) |
| POP LAND | `c5cd0f2d-a8ee-42c6-82b6-df54f04460b8` | `https://moondigitaledge.radyotvonline.net/popland/playlist.m3u8` | `https://stream.radyotvonline.net/hls/play/radyoland_popland.m3u8` | - | Ana adres hatası (hls_child_http_501) → doğrulanan alternatif (https://www.kafaradyo.com) |
| Diyarbakır Çağrı FM | `58424e47-51db-41e6-9042-efcbdc9c1a2d` | `https://live.cagrifm.com.tr/cagrifm` | `https://anadolu.liderhost.com.tr/8002/stream?/;stream.mp3` | - | Ana adres hatası (timeout) → doğrulanan alternatif (https://canliradyolar.com/diyarbakir-cagri-fm, ICY: ÇAÐRI FM) |
| Radyo Göktürk | `38233bd5-104c-420e-af33-7af24b90ec67` | `https://ip231.ozelip.com:8004/;stream.mp3` | `https://yayin.radyogokturk.com:8004/;stream.mp3` | - | Ana adres hatası (ERR_TLS_CERT_ALTNAME_INVALID) → doğrulanan alternatif (v3_review_playUrl, ICY: Radyo GÃ¶ktÃ¼rk) |
| Easyland | `721cef53-e6ec-44b0-a900-feed23601518` | `https://moondigitaledge.radyotvonline.net/easyland/playlist.m3u8` | `https://stream.radyotvonline.net/hls/play/radyoland_easyland.m3u8` | - | Ana adres hatası (hls_child_http_501) → doğrulanan alternatif (https://www.kafaradyo.com) |
| KIYI Turkce | `c0f5e413-4c6a-4146-90d9-774ef452ee4b` | `https://kiyiturk.radioca.st/stream` | `https://kiyiturk.radioca.st/` | - | Ana adres hatası (timeout) → doğrulanan alternatif (v3_review_playUrl, ICY: Kiyi Muzik Stream) |
| Ostim Radyo | `6555e142-e9f5-4f1e-be0a-fef1eb908478` | `https://stream.netradyom.com/radio/8010/radio.mp3%22` | `https://stream.netradyom.com/radio/8010/radio.mp3` | - | URL sonundaki %22 temizlendi; ICY doğrulandı (Ostim Radyo, 128kbps AAC+) |
| Mio Radio | `501a9eb4-023c-4fc2-befa-baa1e358b971` | `https://s2.myradiostream.com/13662/;?type=http&nocache=1769756485?0.283950275860107` | `https://s2.myradiostream.com:13662/;` | - | nocache oturum parametreli URL temizlendi; ICY doğrulandı (Mio Radio - It's Your Radio!, 192kbps MP3) |
| RADYO GÜNEŞ | `268c3674-cf72-4b55-b1c0-1571808cd6ec` | `https://sssx.radyosfer.com/radyogunes/stream` | `https://stream.turkiyeradyolari.com:9390/stream` | - | Ana adres hatası (ERR_SSL_TLSV1_UNRECOGNIZED_NAME) → doğrulanan alternatif (https://www.radyogunes.com/, ICY: RADYO GÃNEÅ) |
| Radyo Nostaljinin Sesi | `1acd6cf8-b847-455e-82fc-ae914199ed40` | `http://eu8.fastcast4u.com/proxy/eskininadami/stream` | `https://usa3.fastcast4u.com/proxy/nostaljininsesi?mp=/stream` | - | Ana adres hatası (http_502) → doğrulanan alternatif (https://radyonostaljininsesi.blogspot.com/, ICY: Radyo Nostaljinin Sesi) |
| RADYO DOKSANLAR | `d1200755-0a89-4c2d-be25-cab6be56b56a` | `https://moondigitaledge.radyotvonline.net/radyolanddoksanlar/playlist.m3u8` | `https://stream.radyotvonline.net/hls/play/radyoland_90_lar.m3u8` | - | Ana adres hatası (hls_child_http_501) → doğrulanan alternatif (https://www.kafaradyo.com) |
| GURBETCİ FM | `2819a537-4bb1-4ace-9e46-6d878293facf` | `https://sssx.radyosfer.com/gurbetcifm/` | `https://live.radyositesihazir.com/8062/stream` | - | Ana adres hatası (timeout) → doğrulanan alternatif (RB ad) |
| RADYO MÜZEYYEN | `ff4ee809-d9c0-4819-9046-22b949f5c9c4` | `https://moondigitaledge.radyotvonline.net/muzeyyen/playlist.m3u8` | `https://stream.radyotvonline.net/hls/play/radyoland_muzeyyen.m3u8` | - | Ana adres hatası (hls_child_http_501) → doğrulanan alternatif (https://www.kafaradyo.com) |
| SOFT RADYO | `4ecde206-b5bd-48df-afeb-c13224ed05fd` | `https://radyo.softradyo.com/1140/stream` | `https://radyo.softradyo.com:1140/;` | - | Ana adres hatası (timeout) → doğrulanan alternatif (v3_review_playUrl, ICY: Soft Radyo) |
| Şafak Radyo | `d9eb277b-f0d6-4c02-aeaa-273521944bec` | `http://safakradyo.com:2626/;` | `https://yayin2.canliyayin.org:10970/;` | - | Ana adres hatası (timeout) → doğrulanan alternatif (v3_review_playUrl, ICY: www.safakradyo.net) |
| BARIŞ FM | `086c79c1-5887-4d0e-9a96-7b5f0b96978a` | `https://sslyayin.netyayin.net:10990/` | `https://yayin2.canliyayin.org:9350/stream?/;stream.mp3` | - | Ana adres hatası (timeout) → doğrulanan alternatif (v3_review_playUrl, ICY: Baris Radyo) |
| WORLD HİTS | `694b1013-4537-47b0-9ad9-93b8f63893e2` | `http://37.247.98.8/stream/34/` | `https://moondigitaledge.radyotvonline.net/worldhits/playlist.m3u8` | - | Ana adres hatası (timeout) → doğrulanan alternatif (v3_review_playUrl) |
| EVRENSEL FM | `1118ceba-eda2-4079-8972-55a9d2632404` | `https://ssl16.ozelip.com/asistan/stream/914fcb8228b91c6fe05b3bd0fa85299c` | `https://evrenselfm.ozelip.com.tr/9996/stream` | - | Ana adres hatası (timeout) → doğrulanan alternatif (v3_review_playUrl, ICY: Evrensel FM) |
| GARAJ RADYO | `37d38eb6-4ba2-40a5-972a-aa2feb8d4434` | `https://moondigitaledge.radyotvonline.net/garajradyo/playlist.m3u8` | `https://stream.radyotvonline.net/hls/play/radyoland_garaj.m3u8` | - | Ana adres hatası (hls_child_http_501) → doğrulanan alternatif (https://www.kafaradyo.com) |

## Hâlâ Çözülemeyen İstasyonlar

- **Number1 Türk FM** (`v-number1-turk`) — fetch failed (`https://n10a-eu.superstream.com.tr/number1turk/playlist.m3u8`)
- **dinamo.fm smog** (`ce11fd33-2cbf-11e8-91bf-52543be04c81`) — timeout (`http://channels.dinamo.fm/smog-mp3`)
- **Mayday Records** (`60f46e8b-c57f-4ef0-8aea-be92dddfca43`) — timeout (`https://stream.maydayrecords.net/radio/8000/maydayrecords.mp3`)
- **BesteFM Mix** (`6afcdefd-8882-4780-a6f8-197a4c1c370b`) — fetch failed (`https://yayin.radyomadyo.com:8002/`)
- **Yeni Radyo Nostaljinin Sesi** (`2adbdfbb-1b24-479d-b956-f175c4bb2590`) — fetch failed (`http://51.255.235.165:26113/stream`)
- **KARMA TÜRK SLOW** (`ea6bf52b-e8b8-497c-a39c-ebd2d477d63d`) — fetch failed (`https://yayin.radyomadyo.com:8004/stream`)
- **KEYF STATION** (`df6f9f99-dd61-4570-812c-398a06c3da4d`) — fetch failed (`http://yayin.radyomadyo.com:8002/stream`)
- **Köroğlu FM** (`1a1ade69-4796-4185-9793-ea9ca970ce02`) — http_401 (`https://yayin.turkhosted.com:6068/stream?/;stream.mp3`)
- **Süper FM 99.9** (`727c46f2-0755-4de4-b5ef-7435b0bdb29a`) — timeout (`https://yayin.superfmradyo.com.tr/superfm/stream`)
- **AÇS Radyo** (`c9e14543-dbaf-4173-9d3a-68344f1a1776`) — fetch failed (`https://ip169.ozelip.com:10838/`)
- **ÇINAR FM** (`cdd35eda-263b-4475-81d7-6696024e097e`) — timeout (`https://sslyayin.netyayin.net:10992/`)
- **Elazığ Mavi Radyo** (`1fd7925e-09ac-42b3-b560-f4948fa8bfd1`) — timeout (`https://yayin.turkhosted.com/6066/stream`)
- **Radyo 2000** (`2fe55dc1-e247-424a-be5d-575ee46f21e2`) — http_404 (`https://edge.taksimbilisim.com/radyo2000/bant1/icecast.audio`)
- **RADYO AHENK** (`0b3fa343-e19c-4498-afe0-b1abb0ce689b`) — fetch failed (`https://yayin.radyomadyo.com:8014/stream`)
- **RADYO AKDENIZ** (`14797ffb-2fdd-4a54-9748-e96486914dd2`) — timeout (`https://yayin.radyoakdeniz.com/9470/stream`)
- **RADYO DURAK** (`21963b5f-64d1-486b-bdb7-5370c3320d16`) — timeout (`https://radyo.yayindakiler.com:8018/;`)
- **RADYO SEVTEK** (`da88eba7-1d35-4cb1-bc9a-ede056504bfa`) — timeout (`https://sevtekfm.ozelip.com/8020/stream`)
- **TRT Nağme** (`a2a5e434-cb89-428c-9abc-d741f600a06f`) — timeout (`https://rd-trtnagme.medya.trt.com.tr/master.m3u8`)
- **CNN Türk Radyo** (`e053f98a-e195-48f0-b07b-b2143c6e0964`) — timeout (`https://radyo.duhnet.tv/ak_dtvh_cnnturkradyo`)
- **JoyTürk Akustik** (`a7dc38d4-920a-4de2-8fac-5106abccf69e`) — timeout (`https://playerservices.streamtheworld.com/api/livestream-redirect/JOY_TURK_AKUSTIK_SC`)
- **Semerkand Radyo** (`e88f008a-4fc6-11e9-a4d7-52543be04c81`) — fetch failed (`https://stream.semerkandradyo.com:8000/;`)
- **Radyo Vatan Türkü** (`943a244d-171c-11e8-ae97-52543be04c81`) — UND_ERR_SOCKET (`http://95.0.173.195:9000/turku`)
- **Number one** (`5509836d-9ca5-4584-bd61-86298fa725b4`) — timeout (`https://n10101m.mediatriple.net/numberone`)
- **Numberone Turk** (`4bead555-fefa-401b-b9e1-e5f525c714b8`) — timeout (`https://n10101m.mediatriple.net/numberoneturk`)
- **Radyo ILEF Ankara** (`962886df-0601-11e8-ae97-52543be04c81`) — timeout (`http://radyo.cc.ankara.edu.tr:8089/;`)
- **Pir Yolu** (`4533a6a3-0b8e-476b-b0ec-b4a56162caa6`) — fetch failed (`http://radyopiryolu.canliyayinda.com:8165/`)
- **Radyo Slow Time** (`3bc2e65e-76da-4b32-89f6-0fde42ec19c0`) — HPE_INVALID_CONSTANT (`http://46.20.7.103:8040/;`)
- **Pazarcık** (`2b6a1628-dce1-48c4-bafc-9e2a37c25bd4`) — fetch failed (`http://yayin.pazarcikfm.com:9090/`)
- **Radyo Trafik 104.2 Ankara** (`960e285b-0601-11e8-ae97-52543be04c81`) — HPE_INVALID_CONSTANT (`http://live2.radyotvonline.com:8000/`)
- **KLAS RADİO TURKEY** (`429d64ec-d941-4b51-ac44-5f20e95f2f79`) — http_401 (`https://anadolu.liderhost.com.tr:10929/`)
- **Kent FM** (`2ddf08ec-21fb-4613-9cd4-ec11a9e47f90`) — hls_child_http_501 (`https://moondigitalmaster.radyotvonline.net/kentfm/playlist.m3u8`)
- **NUMBERONE WORLD TURKEY** (`ce6b6ddb-db52-4dfe-ab54-23bee667744e`) — timeout (`https://n10101m.mediatriple.net/videoonlylive/mtkgeuihrlfwlive/u_stream_5c9e2f95dcb16_1/playlist.m3u8`)
- **NUMBER ONE WORLD** (`4ee9a854-2f52-43d7-8707-31bed53cb19a`) — timeout (`https://n10101m.mediatriple.net/videoonlylive/mtkgeuihrlfwlive/u_stream_5c9e2f95dcb16_1/playlist.m3u8`)
- **Radyo Arkadaş** (`9950412a-7c6f-4107-a284-3411877f5c7c`) — html_response (`https://ssl120.radyotelekom.com.tr/9998/stream`)
- **Radyo Yalova** (`2724a1ac-9f70-40b7-bba9-f75325e56faf`) — http_502 (`https://studio25.radiolize.com/radio/8200/radio.mp3`)
- **meteorolojinin sesi** (`3acd808a-e801-43bb-bdb3-16a8f4761f0d`) — fetch failed (`http://radyomgm.canliyayinda.com/;stream.mp3`)
- **RADYO 34** (`4b6dc119-dcef-4a8c-876e-e7a112cb1da0`) — timeout (`https://radyo34.radyotvonline.net/radyo34`)
- **.Al quran radio** (`7b093ee4-843b-4768-ac98-720121ce83ed`) — Test ağı engeli (`https://n0a.radiojar.com/0tpy1h0kxtzuv?rj-ttl=5&rj-tok=AAABhdgGORQA-2acfyF3_4WY2g`)
- **KURAN ve TÜRKÇE MEAL** (`d7e6ec7b-7ea8-4442-b046-c2a149b24c7f`) — timeout (`http://baserorg.duckdns.org:8000/`)
- **FENOMEN RAP** (`bd54a457-92ce-433c-aab6-f625518dbbad`) — timeout (`https://live.radyofenomen.com/fenomenrap/abr/fenomenrap/128/chunks.m3u8`)
- **Doğu Radyo** (`38909aea-a9a4-45aa-b149-51c3fffdeba1`) — fetch failed (`http://198.7.59.28:8146/`)
- **TRT Diyanet Çocuk** (`1bcee7d4-7c70-4f26-b56d-e2f9095d0e3e`) — TV akışı olabilir (`https://tv-trtdiyanetcocuk.medya.trt.com.tr/master_720.m3u8`)
- **Radyo MODyAn** (`9056e9ee-3859-11e8-bb9b-52543be04c81`) — http_403 (`http://stream.radio.co/s55d598f42/listen`)
- **İTÜ Radyosu Rock** (`39e9fafe-85ca-422b-b448-20f47c67c47c`) — timeout (`http://160.75.86.29:8095/`)
- **Loops Radio Progressive** (`d5fb7ff2-4b30-4f0f-a66f-c44a480337ec`) — UND_ERR_SOCKET (`https://progressive.ozelip.com/7670/stream`)
- **Discoland** (`3579eefa-52d5-40ba-9393-1360740e4bcb`) — hls_child_timeout (`https://moondigitaledge.radyotvonline.net/discoland/playlist.m3u8`)
- **Serhat FM 91.5** (`ddf94722-dd93-4fb5-ac19-ad42649a30e1`) — http_421 (`http://yayin.serhatfm.com:9150/stream`)
- **Mega Ask FM** (`dc8dcd60-8c02-49ab-b2bc-47a4599ae624`) — chat_sound_blocked_no_verified_official_stream (`boş`)
- **GİMSA RADYO** (`3d5b7525-7b92-4a2b-8a00-d502917c3761`) — timeout (`http://yayin1.canliyayin.org:9482/stream`)
- **Radyo Havaları** (`49b3af1a-7b22-4458-9440-7d450ddb4189`) — timeout (`http://37.247.98.8/stream/30/`)
- **Fırat FM** (`ec87d8d3-757c-41cd-b7de-c313adbc0f84`) — ERR_TLS_CERT_ALTNAME_INVALID (`https://anadolu.liderhost.com.tr:10912/;`)
- **TheRockRadio** (`ad387a99-2311-48ff-befd-346b6fa8a9ef`) — timeout (`https://ssl4.radyotvonline.com/radyohome/therockradio.stream/playlist.m3u8`)
- **MEGASITE** (`0cdba7d5-d9e5-4de7-818a-17572270cbaf`) — timeout (`https://stream.netradyom.com/listen/megasite/radio.mp3`)
- **NUMBER ONE  TURK AJDA PEKKAN** (`a415514b-30e0-4d07-9b0f-9e13c4b5af9f`) — timeout (`https://n10101m.mediatriple.net/videoonlylive/mtkgeuihrlfwlive/u_stream_5c9e3ed520608_1/playlist.m3u8`)
- **loops radio** (`5c49eb0a-c973-4260-9574-ac0875964645`) — UND_ERR_SOCKET (`https://progressive.ozelip.com/7670/stream`)
- **Giresun FM** (`93be144b-054e-4669-b0b0-44d1f05cbb82`) — timeout (`http://yayin.canliyayin.org:9482/;`)
- **Radyo Delal** (`dd6a0a85-02de-406c-9733-f4bcbfb9c65c`) — hls_child_timeout (`https://wowza1.radyotvonline.com/idilpr/radyodelal.stream/playlist.m3u8`)
- **101.1Megasite** (`7aeff8c5-2204-434f-b8ca-aed6cd8278f2`) — timeout (`http://37.247.98.8/stream/30/`)
- **Number One JAZZ** (`584e9b87-5d40-486e-a35f-c3e93974ce62`) — timeout (`https://n10101m.mediatriple.net/videoonlylive/mtkgeuihrlfwlive/u_stream_5c9e3e06878b9_1/playlist.m3u8`)
- **Radyo Karabalı** (`0e086ad4-2575-4437-b6db-796770537ea5`) — fetch failed (`https://radyokarabali.ozelip.com:9884/;`)
- **Serhat FM** (`2f8c9009-4a7f-46eb-bf5e-0dcff537d09f`) — http_421 (`http://yayin.serhatfm.com:9150/stream`)
- **Banko Fm 1** (`f54760bf-3667-435f-b1db-6fb74ba25653`) — timeout (`http://yayin.netradyom.com:9910/RADYOBANKO`)
- **Cantürk Radyo** (`800b985f-aed5-4ab6-adb9-854f774af2c3`) — CNN Türk yolu (`https://moondigitaledge2.radyotvonline.net/cnnturk/playlist.m3u8?listeningSessionID=669e367246737fe5_6249184_Zq120UIn__0000001w2Bs&downloadSessionID=0`)
- **Moral FM** (`ef2a39d8-7633-48cf-99ef-a1f00f07d8a7`) — 302 (`https://stream-157.zeno.fm/0cfiqwdkobavv?zt=eyJhbGciOiJIUzI1NiJ9.eyJzdHJlYW0iOiIwY2ZpcXdka29iYXZ2IiwiaG9zdCI6InN0cmVhbS0xNTcuemVuby5mbSIsInJ0dGwiOjUsImp0aSI6Ik1kcEtfTUtQUm5xS3N4Mk8yXzl5YnciLCJpYXQiOjE3MzEyNzQ1ODIsImV4cCI6MTczMTI3NDY0Mn0.0eDtTzJb2qydtHkWls4Op4nmAZvg_Q9AyObMw0XOy50`)
- **Radyo light** (`3812453c-cfdc-4686-a797-41c4ae384c6a`) — UNABLE_TO_VERIFY_LEAF_SIGNATURE (`https://yayin.radiolight.net:8005/live`)
- **S1LHOUTTE ANKARA HAVALARI** (`b09c0736-3656-4675-b83b-9c6d6c1f9aa7`) — timeout (`http://37.247.98.8/stream/30/`)
- **Radyo Ender** (`6399eac6-3a5c-4ce0-9f66-d50762f1543f`) — chat_sound_blocked_no_verified_official_stream (`boş`)
- **İTÜ Klasik** (`23f34553-6c06-46dd-9fe8-99cf0807c112`) — timeout (`http://160.75.86.29:8088/ituklasikmp3`)
- **Fenerbahce Radyo** (`6cc1ec36-e315-4191-ba52-2c4cb79b3a5f`) — timeout (`http://91.232.174.18:8000/Stream`)
- **Göl Radyo** (`a2d61d9a-9ddd-4838-8d4a-ed950c48d861`) — Süper FM yolu (`https://28553.live.streamtheworld.com/SUPER_FM_ITUNES.mp3`)
- **Vokal Tr** (`ff876840-a4d3-49a6-ab6e-b879a22bd88c`) — Doksanlar yolu, Ortak URL (`https://moondigitaledge.radyotvonline.net/radyolanddoksanlar/playlist.m3u8`)
- **andromedaradio** (`568ebc25-b2ba-4edc-baec-aa5e15f08512`) — html_response (`https://radyo1.radyo-dinle.tc/andromedaradio/stream`)
- **playdanceradio** (`45c12674-0160-4fb7-a707-4a8b9ee6cb3d`) — html_response (`https://radyo1.radyo-dinle.tc/playdanceradio/stream`)
- **RADYO TÜRKÜ** (`90fd1210-34f4-46a7-92bc-7f1ba7634460`) — fetch failed (`https://yayin.radyomadyo.com:8008/stream`)
- **(93.0) IGDIR FM** (`306a62ba-58c5-4eec-bc21-d5a8718ac458`) — ERR_TLS_CERT_ALTNAME_INVALID (`https://yayin.yayindakiler.com:4158/;`)
- **RADYO MEGA** (`73e22b2e-7d9e-4f69-a9fd-4d8675579aea`) — ERR_TLS_CERT_ALTNAME_INVALID (`https://megaradyoiskenderun.ozelip.com/8024/stream`)
- **COFFEE PROJECT RADYO** (`38c54239-74cd-4472-93b0-93bdd6b9d55b`) — fetch failed (`https://radyo.yayin.com.tr:5926/`)
- **107.4 Radio Voyage** (`deaee1b4-e654-4b75-a93f-40bd14f551a4`) — Zaman aşımı (`https://dygedge.radyotvonline.net/radyovoyage/playlist.m3u8?listeningSessionID=689a71670b9b8fe5_27698769_NlXXFAwK__0000004u2bL&downloadSessionID=0&listenerid=196b4b4bc1d1ac4f52fcf98eeff4e532&awparams=companionAds%3Atrue`)
- **BURDUR FM** (`b21891f2-2a92-4497-9e02-c8b103968f31`) — ERR_SSL_TLSV1_UNRECOGNIZED_NAME (`https://sssx.radyosfer.com/burdurfm/stream`)
- **KURAN VE MEAL** (`1ded7dfc-ef59-43ff-a982-b48e1cda3e6a`) — fetch failed (`http://82.145.41.8:19175/`)
- **KARMA TÜRK** (`30cd67be-8665-4596-a3ac-1345c547ff4d`) — fetch failed (`https://yayin.radyomadyo.com:8006/stream`)
- **RADYO DUBLE** (`94cc8eff-ac3f-4c78-b1f0-0f6d9cf8c269`) — timeout (`https://radyo.yayindakiler.com:2044/`)
- **Mega Radyo FM 97.7** (`664c2489-5a16-4fb0-8aaf-8b8b5306aa9c`) — timeout (`https://dinle.megaradyoiskenderun.com/8024/stream`)
- **TİRYAKİ FM** (`172f5b80-a44b-4218-b5ad-703bafad417c`) — timeout (`https://yayin.turkhosted.com:6056/mp3`)
- **Radyo İlahi** (`54498a8a-d948-4655-abb4-55e913f7d838`) — timeout (`https://anadolu.liderhost.com.tr:10994/;`)
- **Radyo Net FM 98.9** (`ab10c41c-9833-4937-9af7-6edc5c90f027`) — http_401 (`https://anadolu.liderhost.com.tr:10983/stream`)
- **VİRGİN RADYO** (`82c18698-9cf7-4bf3-a737-998a47b02407`) — timeout (`https://playerservices.streamtheworld.com/api/livestream-redirect/VIRGIN_RADIO_ITUNES.mp3`)
- **Mersin Üniversitesi Radyosu (Mersin University Radio)** (`2909d57b-e94f-40e6-b0a1-4bf870461e39`) — timeout (`http://radyo.mersin.edu.tr:8000/meu`)
- **TOKAT FM** (`9172c11e-e995-4f64-8a64-86abbaf8466d`) — ERR_SSL_TLSV1_UNRECOGNIZED_NAME (`https://sssx.radyosfer.com/tokatfm/stream`)
- **MASAL RADYO** (`ca65951c-408b-43cc-be1e-b4633c4bca64`) — timeout (`https://radyoserver3.okeylisans.com:14000/8552/;`)
- **FLOWRADYO** (`a16cfab9-0b44-4718-8e72-6ee209ecfe37`) — hls_child_http_501 (`https://moondigitaledge.radyotvonline.net/flow/playlist.m3u8`)
- **RADYO GERÇEK** (`710f33b9-d5b3-4b3e-be13-29215a69ee01`) — http_401 (`https://ssl120.radyotelekom.com.tr:8198/`)
- **DERYA FM** (`ef7cf7f5-75de-4561-b7e3-fa8f04d4188a`) — timeout (`https://yayin.turkhosted.com:6032/`)
- **DENİZ FM** (`12d61660-cf20-4261-b4a5-84cb7a429404`) — ERR_SSL_TLSV1_UNRECOGNIZED_NAME (`https://sssx.radyosfer.com/denizfm/stream`)
- **RADYO YANKI** (`478e0d0a-af35-445e-aa95-25ed2a16cd90`) — timeout (`https://radyoyanki.ozelip.com:9918/`)
- **RADYO LİVA** (`41b114b6-5da8-4deb-bc5a-61ffdfa5c7f1`) — fetch failed (`https://yayin.radyoliva.com:3068/stream`)
- **RADYO TUTKU** (`783e1011-b7a8-4efb-ad39-de7593b442b7`) — timeout (`https://sssx.radyosfer.com/tutkuradyo/`)
- **ROCK FM** (`396990b5-cff9-47a3-b26f-ed35b405962d`) — timeout (`https://rockfm.rockfm.com.tr:9450/stream`)
- **RADİO 5 LEGEND** (`b4d477b5-fc04-4841-9822-549a9c519ff3`) — http_404 (`https://radiocom.80.yayin.com.tr/`)
- **RADYO AKUSTİKLAND** (`df734ec2-dff6-4983-ad9b-cce79273bc3f`) — hls_child_http_501 (`https://moondigitaledge.radyotvonline.net/akustikland/playlist.m3u8`)
- **YENİ POP** (`7cdb0225-9767-4f74-98b9-4612f5fdf177`) — timeout (`https://playerservices.streamtheworld.com/api/livestream-redirect/SC006_SO1AAC.aac`)
- **irvess** (`0677809b-7a09-4151-9aaa-78021b566ed6`) — http_404 (`https://irvess.com/stream/irvess`)
- **Radyo Davlalaan** (`5e805017-9d5e-440e-a3a4-da12878fb17f`) — timeout (`https://radyohost.ugnhosting.com:8004/stream`)
- **RADYO AK** (`248565bc-8240-43c2-a0ba-a04cdf9a6d8f`) — timeout (`https://radyo.yayin.com.tr:8026/`)
- **Radyo Bi̇tli̇s Eren** (`72097333-8440-46c1-b9b9-45d45b1850f8`) — html_response (`https://sslyayin.netyayin.net/1313/stream`)
- **EGE KAMPÜS** (`38a8e550-3a2e-476d-86b3-5016a4a5ee6a`) — timeout (`https://stream.ege.edu.tr/hls/rek.m3u8`)
- **FULL FM** (`90e5e9cb-7670-41cd-866a-1a60790a6d16`) — Power Dance yolu (`https://listen.powerapp.com.tr/powerdance/abr/playlist.m3u8`)
- **ÖMÜR RADYO** (`33f6ba1e-b11d-4df5-9b80-b1ba2faf9211`) — ERR_TLS_CERT_ALTNAME_INVALID (`https://live.sinirsizhost.com/8036/stream`)
- **Kampüs FM 99** (`6c5a88c9-c1e3-407d-b3ba-07f8e07370ca`) — CERT_HAS_EXPIRED (`https://kampusfm.gumushane.edu.tr/stream/stream`)
- **DÜNYADAN SESLER** (`577aa633-ae8e-4452-9eee-7d98d39e721f`) — http_404 (`https://stream.radiojar.com/cg24hdbwa0hvv`)
- **LATERADİO** (`d2735526-f82d-43e2-85b2-15f56504c889`) — fetch failed (`https://radio.lateradio.live/;`)
- **RADYO MEYDAN** (`4d48c1bd-ec23-40ac-bdf2-000255a053bc`) — ERR_TLS_CERT_ALTNAME_INVALID (`https://live.sinirsizhost.com/8042/stream`)
- **VİBE STATİON** (`cb004a3a-8480-484a-b449-322363901e39`) — http_401 (`https://stream.zeno.fm/528but9e7motv`)
- **Baby Joy** (`df2f2915-1fe3-4aad-9aff-bcbe5bd2298c`) — http_403 (`https://23623.live.streamtheworld.com/SC009_SO1AAC.aac?dist=https%3A%2F%2Fkarnaval.com%2Fradyolar%2Fbabyjoy&tdsdk=js-2.9&swm=false&pname=TDSdk&pversion=2.9&banners=300x250&gender=F&age=34_45&ses=AB&title=B%2CSM%2CEH&burst-time=15&sbmid=7cd2cdcf-161d-4c67-9e51-411cedc6bfe8`)
- **GENÇLİK RADYOSU** (`89d50a21-18fa-483e-bfa6-1cee8519866e`) — UNABLE_TO_VERIFY_LEAF_SIGNATURE (`https://canli.radyogenclik.com:9000/`)
- **POWER 66** (`8e8dddce-50c3-4684-b51c-2dab05736a65`) — http_401 (`https://anadolu.liderhost.com.tr:10921/;`)
- **BANAZ DOST FM** (`982901c7-0d99-4dc7-b0d4-868df964e13f`) — ERR_SSL_TLSV1_UNRECOGNIZED_NAME (`https://sssx.radyosfer.com/banazdostfm/stream`)
- **RADYO ÇAĞLAR** (`d373a4a9-0328-42f7-832a-e4b3282da042`) — ERR_SSL_TLSV1_UNRECOGNIZED_NAME (`https://sssx.radyosfer.com/radyocaglar/stream`)
- **RADYO HABER** (`950a337b-ced9-4966-bc23-34c1e5ecf865`) — fetch failed (`https://radyo.yayindakiler.com:4118/`)
- **radyo madyo** (`f6f727fc-4d42-4e77-af7f-8b506ef0adc8`) — fetch failed (`https://yayin.radyomadyo.com:8004/stream`)
- **Radyo Genç FM 91.4** (`3e8dd945-bb10-47d8-b380-4c41f118bac8`) — http_404 (`https://dl.gen.tr/gencradyo/canli`)
- **RADYO EŞME** (`0a79a954-3e10-49a0-956c-9a7318e3bc04`) — http_401 (`https://anadolu.liderhost.com.tr:8358/`)
- **Radyo Dinlence** (`a49210ce-c328-4893-a6e6-bf987aab65d7`) — html_response (`https://ssl22.radyotelekom.com/8222/stream`)

## Test Edilmeyen Alanlar

- Masaüstü Chrome, Android Chrome ve iOS Safari gerçek cihaz oynatıcı testleri (30+ sn ilerleme, canlı gecikme, ekran kilidi, Bluetooth / araç konsolu kontrolleri) **test edilmedi**.
- İnsan kulağıyla kanal kimliği doğrulaması **yapılmadı**.
- Üretim ortamına dağıtım (deploy) **yapılmadı**.

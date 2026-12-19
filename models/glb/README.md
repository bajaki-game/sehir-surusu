# GLB araç modelleri

Bu klasör, eski prosedürel 3D araçların yerine kullanılacak `.glb` dosyaları içindir. Şu anda model dosyası eklenmedi; yükleme altyapısı hazırlandı.

## Beklenen model grupları

- Oyuncu araçları: `baslangic`, `kivilcim`, `boga`, `daghan`, `poyraz`, `kasirga`
- Trafik: `sedan`, `hatch`, `van`, `pikap`, `kamyon`
- Polis: tek bir polis aracı
- Otobüs: tek bir otobüs modeli
- Park etmiş araçlar: daha sonra ayrı eşleştirilecek

Dosyalar geldiğinde bu klasöre yerleştirilip `oyun.html` içindeki `GLB_ARAC_DOSYALARI` eşleştirmesine bağlanacak.

## Model eksenleri ve tekerlekler

- Yukarı yön: `+Y`
- Aracın önü: `+Z`
- Aracın sağ-sol genişliği: `X`
- Modelin tabanı oyun zeminine oturmalı; orijin aracın yatay merkezinde ve zemin seviyesinde olmalı.
- Dört tekerlek gövdeden ayrı nesneler olmalı. Tercih edilen adlar: `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`.
- Tekerlek pivotları tekerlek merkezinde olmalı; tekerlekler kendi yerel `X` eksenleri çevresinde dönebilmeli. Ön tekerlekler ayrıca `Y` ekseninde yönlenebilmeli.
- Dokuların GLB dosyasına gömülü olması tercih edilir. Harici dosya yolları kullanılacaksa aynı klasör yapısı korunmalıdır.

## Boyut notu

Mevcut oyunda normal binek araçlar yaklaşık 4.7 birim uzunluk ve 1.9 birim genişlik düzeninde çalışır. Kesin ölçek ve tekerlek merkezleri, gönderilecek her model incelendikten sonra ayarlanacak.

**Not:** Bu README bir model dosyası değildir. GLB modelleri eklenince gerçek sahne testi yapılacaktır.


## Yükleyici uyumluluğu

Oyun, `three.min.js` dosyasındaki gerçek `THREE.REVISION` değerini çalışma anında kontrol eder. Klasik global `GLTFLoader` yolu yalnızca r147 ve öncesinde vardır; r148 ve sonrasında Three.js yükleyicileri ES module olarak sunulur. Bu nedenle r148+ sürüm tespit edilirse eski yükleyici yüklenmeye zorlanmaz; modül tabanlı eşleştirme, oyunun Three.js sürümüne göre ayrıca hazırlanmalıdır.

Gerçek kurulumdaki `three.min.js` sürümü bu depoda bağımsız dosya olarak bulunmadığından henüz tarayıcıda GLB yükleme testi yapılmış değildir.

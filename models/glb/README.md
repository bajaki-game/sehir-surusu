# GLB araç modelleri

Oyuncu araçları bu klasördeki `.glb` dosyalarını kullanır. Hangi aracın hangi modeli kullanacağı `oyun.html` içindeki `GLB_ARAC_DOSYALARI.oyuncu` tablosunda, her modelin ayarları ise hemen altındaki `GLB_PROFILLERI` listesinde tutulur.

## Mevcut modeller

| Dosya | Model | Kullanan araçlar |
| --- | --- | --- |
| `dodge.glb` | Dodge Challenger | Boğa V8, Kasırga X (geçici) |
| `camaro.glb` | Chevrolet Camaro | Kuzey 3.0 Coupe, Kıvılcım RS, Poyraz GT (geçici) |
| `escalade.glb` | Cadillac Escalade ESV | Dağhan 4x4 |

"Geçici" yazanlar, o araca özel model gelene kadar benzer bir modeli kullanır.

## Yeni model eklemek

1. Dosyayı bu klasöre koy. Dosya adında yalnızca harf, rakam, `-` ve `_` kullan (boşluk ve parantez olmasın).
2. `oyun.html` içindeki `GLB_PROFILLERI` listesine bir satır ekle:
   - `dosya`: dosya adına uyan ifade (örn. `/porsche/i`)
   - `yon`: modelin önü oyunun `+Z` yönüne bakmıyorsa gereken Y dönüşü (radyan)
   - `uzunluk`: oyundaki hedef araç uzunluğu
   - `boya`: renk seçiminin boyayacağı materyal adları
   - `tekerler`: oyunun kendi tekerleklerinin modelin hangi parçasının yerine geçeceği
     - `kume`: tüm lastikler tek mesh'te birleşik
     - `ayrik`: her lastik ayrı mesh (jant, fren diski ve kaliper konumdan bulunur)
     - `kemik`: tekerlekler gövde mesh'inin içinde, `WheelFL/FR/RL/RR` kemiklerine bağlı
3. `GLB_ARAC_DOSYALARI.oyuncu` tablosunda ilgili aracın satırını yeni dosyaya yönlendir.

Ölçek ve konum otomatik ayarlanır: model hedef uzunluğa getirilir, ortalanır ve tabanı zemine oturtulur.

## Yükleyici uyumluluğu

Oyun, `three.min.js` dosyasındaki gerçek `THREE.REVISION` değerini çalışma anında kontrol eder. Klasik global `GLTFLoader` yolu yalnızca r147 ve öncesinde vardır; paketteki Three.js r128'dir. Kemikli modeller (Escalade) için `SkeletonUtils` de aynı sürümden yüklenir.

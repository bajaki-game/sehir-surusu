# GLB araç modelleri

Bu klasör, Şehir Sürüşü'nün altı oyuncu aracı için GLB dosyalarının konacağı yerdir.

## Beklenen dosya adları

- `vehicles/baslangic.glb` — Kuzey 3.0 Coupe
- `vehicles/kivilcim.glb` — Kıvılcım RS
- `vehicles/boga.glb` — Boğa V8
- `vehicles/daghan.glb` — Dağhan 4x4
- `vehicles/poyraz.glb` — Poyraz GT
- `vehicles/kasirga.glb` — Kasırga X

Dosyalar henüz eklenmedi. Gerçek dosyalar gelmeden manifest içine uydurma URL yazılmaz.

## Model teslim kontrolü

Model başına oyuna bağlamadan önce şu kontroller yapılır:

1. GLB açılabiliyor mu; geometri, materyal ve doku referansları eksiksiz mi?
2. Ön yönü, yukarı ekseni, ölçeği ve gövde merkez noktası doğru mu?
3. Tekerlekler ayrı ve isimleri anlaşılır düğümler mi? Ön/arka ve sağ/sol eşleştirmesi, dönüş ekseni ve pivotları gerçek modelden ölçülür.
4. Boya ve cam materyallerinin adları belirlenir; böylece oyunun renk, cam filmi ve modifiye sistemi doğru parçaya uygulanır.
5. Jant, kaput, spoyler ve neon gibi modifiye parçalarıyla çakışma veya eski görsel kalması kontrol edilir.
6. Oyuncu aracı, garaj vitrini, araç seçim küçük resimleri ve çok oyunculu diğer oyuncu görünümü ayrı ayrı denenir.

## Teknik notlar

- Oyun koordinatlarında yukarı eksen Y, araç ileri yönü +Z'dir. Modelin gerçek yönü incelenmeden dönüş açısı kesin kabul edilmez.
- GLB'nin doku görsellerini dosyanın içine gömmek tercih edilir; harici dosya yolları ve CORS kaynaklı yükleme sorunları önlenir.
- Tekerlek düğümleri ve fizik ölçüleri dosya görülmeden otomatik tahmin edilmez. Eşleştirme yapılana kadar mevcut tekerlek/fizik sistemi korunur.
- `glb-vehicle-loader.js` dosyasındaki `VEHICLE_MODELS` manifesti, gerçek dosya yolları ve modelin ölçüm sonuçları geldikten sonra doldurulur.
- Model yüklemesi başarısız olursa mevcut prosedürel model ekranda kalır; oyun açılışını GLB hatasına bağlamaz.

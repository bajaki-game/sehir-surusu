# GLB araç modelleri

Bu klasör, Şehir Sürüşü'nün altı oyuncu aracı için GLB dosyalarının konacağı yerdir.

## Beklenen dosya adları

- `assets/vehicles/baslangic.glb` — Kuzey 3.0 Coupe
- `assets/vehicles/kivilcim.glb` — Kıvılcım RS
- `assets/vehicles/boga.glb` — Boğa V8
- `assets/vehicles/daghan.glb` — Dağhan 4x4
- `assets/vehicles/poyraz.glb` — Poyraz GT
- `assets/vehicles/kasirga.glb` — Kasırga X

Dosyalar henüz eklenmedi. Gerçek dosyalar gelmeden manifest içine uydurma URL yazılmaz.

## Model teslim kontrolü

Model başına oyuna bağlamadan önce şu kontroller yapılır:

1. GLB açılabiliyor mu; geometri, materyal ve doku referansları eksiksiz mi?
2. Ön yönü, yukarı ekseni, ölçeği ve gövde merkez noktası doğru mu?
3. Tekerlekler ayrı ve isimleri anlaşılır düğümler mi? Ön/arka ve sağ/sol eşleştirmesi, dönüş ekseni ve pivotları gerçek modelden ölçülür.
4. Boya, cam, far, fren lambası ve kaput materyallerinin/düğümlerinin adları belirlenir; böylece renk, cam filmi, gece farı, fren ışığı ve kaput modifiyesi doğru yüzeye uygulanır.
5. Jant, kaput, spoyler ve neon gibi modifiye parçalarıyla çakışma veya eski görsel kalması kontrol edilir.
6. Oyuncu aracı, garaj vitrini, araç seçim küçük resimleri ve çok oyunculu diğer oyuncu görünümü ayrı ayrı denenir.

## Teknik notlar

- Oyun koordinatlarında yukarı eksen Y, araç ileri yönü +Z'dir. Modelin gerçek yönü incelenmeden dönüş açısı kesin kabul edilmez.
- GLB'nin doku görsellerini dosyanın içine gömmek tercih edilir; harici dosya yolları ve CORS kaynaklı yükleme sorunları önlenir. Sıkıştırılmış geometri/doku uzantıları model geldikten sonra ayrıca doğrulanır.
- Tekerlek düğümleri dosya görülmeden otomatik tahmin edilmez. Gerçek GLB'deki tekerlek düğüm adları `hideNodes` listesine eklendiğinde çift teker görüntüsü önlenir; bu aşamada mevcut dönen tekerlek/fizik sistemi korunur. Sonraki aşamada model tekerlekleri gerçek pivotlara bağlanır.
- Ayrı bir kaput yüzeyi bulunamazsa GLB üzerinde eski prosedürel kaput yaması gösterilmez; böylece kaputun yanlış yerde yüzmesi engellenir. Kaput modifiyesi o model için yüzey eşleştirmesi yapılınca açılır.
- Çarpışma, egzoz alevleri, iç kamera ve fizik ölçüleri de modelin gerçek boyutu ölçülünce araç başına doğrulanır; görselin ölçeklenmesi bu verileri tek başına değiştirmez.
- `glb-vehicle-loader.js` dosyasındaki `VEHICLE_MODELS` manifesti, gerçek dosya yolları ve modelin ölçüm sonuçları geldikten sonra doldurulur.
- Model yüklemesi başarısız olursa mevcut prosedürel model ekranda kalır; oyun açılışını GLB hatasına bağlamaz.

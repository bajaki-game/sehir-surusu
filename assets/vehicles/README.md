# Şehir Sürüşü — GLB araç modelleri

Bu klasörde oyunun altı oyuncu aracı için gerçek GLB dosyaları bulunur. GLB dosyaları, araç başına ayrı ayarlarla `glb-vehicle-loader.js` içinden yüklenir.

## Araç eşleştirmeleri

| Oyun aracı | GLB dosyası | Model tipi |
|---|---|---|
| Kuzey 3.0 Coupe | `opel_astra_j_sedan.glb` | Kompakt sedan; oyun aracının adıyla birebir aynı kasa değildir. |
| Kıvılcım RS | `1997_fso_polonez_mr97_lp (1).glb` | Hatchback |
| Boğa V8 | `dodge_challenger_-_muscle_car_-_low-poly (1) (1).glb` | Kas arabası |
| Dağhan 4x4 | `2003_cadillac_escalade_esv.glb` | SUV |
| Poyraz GT | `1993_mitsubishi_galant.glb` | Orta boy sedan |
| Kasırga X | `chevrolet_camaro_car_freee.glb` | Dosya adında Camaro yazsa da iç mesh adlarında Senna ibareleri var; gerçek model kimliği oyun içinde görsel olarak ayrıca doğrulanmalı. |

## Tekerlek ve model bağlantısı

- Astra, Polonez ve Galant için GLB içindeki dört tekerlek düğümünün yeri ve boyutu okunur. Görselde çift teker oluşmaması için kaynak tekerlekler gizlenir; oyunun dönen, kamber ayarı ve jant modifiyesi destekleyen tekerlekleri bu merkezlere taşınır.
- Escalade tekerlek merkezleri iskelet düğümlerinden okunur. İskeletli model kopyalanırken `SkeletonUtils.clone` kullanılır; kaynak jant/lastik materyalleri gizlenerek oyunun tekerlekleri kullanılır.
- Challenger'ın lastikleri tek GLB grubunda olduğundan ölçülmüş dört merkez kullanılır ve `Tyres_Geo` gizlenir.
- Senna ibareli dosyanın lastik meshleri, gövde ölçüleriyle aynı ölçeği kullanmıyor. Kaynak lastikler gizlenir; geçici olarak gövde ölçüsüne göre belirlenmiş tekerlek merkezleri kullanılır. Bu modelin tekerlek konumu tarayıcı içi görüntüyle özellikle doğrulanmalıdır.
- GLB yüklemesi başarısız olursa oyundaki prosedürel gövde ve tekerlekler korunur.

## Kontroller ve sınırlar

- Altı dosyanın GLB 2.0 başlığı, sahne düğümleri, meshleri, materyalleri ve tekerlek düğümleri yapısal olarak incelendi.
- GLB yükleyicisi ve `oyun.html` içindeki 10 JavaScript bloğu statik sözdizimi kontrolünden geçirildi.
- Bu kontroller tarayıcıda gerçek sürüş testi değildir. Araçların ekranda yönü, zemine oturması, jant ölçeği, far/fren materyalleri ve çok oyunculu görünümü gerçek oyunda ayrıca denenmelidir.
- Çarpışma kutuları, iç kamera, egzoz/alev noktaları ve ayrı kaput yüzeyi olan/olmayan araçların kaput modifiyesi henüz bütün araçlarda görsel olarak doğrulanmadı.
- `Sehir_Surusu_Kurulum.zip` içinde ayrı bir `app/oyun.html` ve `app/three.min.js` kopyası bulunuyor. Bu ZIP henüz yeni GLB yükleyicisi ve altı modelle yeniden oluşturulmadı; kurulum paketine dağıtılacak sürüm olarak henüz kullanılmamalı.

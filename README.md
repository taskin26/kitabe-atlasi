# Kitabe Atlası

Tarihî yazıtları (Osmanlıca, Latince, Antik ve Bizans Yunancası) fotoğraftan okuyan ve herkesin katkısıyla Türkiye'nin yazıt haritasını oluşturan uygulama.

- **Oku:** Fotoğraf çekin, Gemini yazıyı okusun, çevirsin ve açıklasın.
- **Atlasa ekle:** Okunan yazıt fotoğrafı ve yaklaşık yeriyle haritaya eklenir.
- **Harita ve liste:** Tüm yazıtlar dile göre renklendirilmiş olarak haritada ve aranabilir listede.

## Konum gizliliği
- Herkes yalnızca **yaklaşık** yeri görür (yaklaşık 10 km; yeni buluntularda il düzeyi, yaklaşık 50 km).
- Tam konum ayrı bir koleksiyonda tutulur; yalnızca ekleyen kişi ve atlas yöneticisi okuyabilir (`firestore.rules`).
- Yeni buluntular için yönetici, müze bildirimi amacıyla liste dışa aktarabilir.

## Kurulum
1. Firebase projesinde Authentication (Anonim + E-posta/Şifre) ve Firestore'u açın.
2. `src/firebase-config.js` dosyasına web uygulamasının ayarlarını yazın.
3. `firestore.rules` içeriğini Firestore > Kurallar bölümüne yapıştırıp yayınlayın.
4. GitHub'da Settings > Pages > Source: **GitHub Actions**; Settings > Secrets > Actions: `KEYSTORE_PASSWORD`.
5. Uygulamada Ayarlar > Yönetici girişi > "İlk kurulum" ile yönetici hesabını oluşturun.

APK, her güncellemede GitHub Actions ile derlenir ve **Releases** bölümünde yayınlanır. Web sürümü GitHub Pages'te yayınlanır.

# Rezonans

**Sesini bul, şarkını seç.**

Rezonans, telefonun mikrofonuyla ses aralığını ölçen ve 61 binden fazla şarkı arasından rahatça söyleyebileceklerini öneren bir mobil uygulama. Bir şarkı sesine tam uymuyorsa hangi tonda söylemen gerektiğini de söylüyor ("karaokede −2" gibi).

Mobil Uygulama Geliştirme dersi için geliştirildi.

## Ne yapıyor?

- **Ses testi:** İki seçenek var.
  - *Merdiven testi:* Piyano bir nota çalar, sen taklit edersin. Test basamak basamak aşağı ve yukarı ilerler; hem ses aralığını hem de rahat söylediğin bölgeyi bulur. Ses eğitimi almamış biri için affedici olacak şekilde tasarlandı.
  - *Hızlı test:* 30 saniyede en kalın ve en ince sesini çıkarırsın, yalnızca ses aralığın ölçülür.
- **Şarkı önerisi:** Her şarkı senin aralığınla karşılaştırılır ve dört gruptan birine girer: orijinal tonda rahat, ton kaydırarak rahat, biraz zorlayıcı, sana uymuyor.
- **Arama ve filtreler:** Şarkı ya da sanatçı adıyla arama, birden fazla dil ve tür seçimi, yazarken gelen sanatçı önerileri.
- **Şarkı ayrıntısı:** 30 saniyelik önizleme, uygunluk açıklaması, şarkının özellikleri, sözler (uygulama içinde, Genius üzerinden) ve Deezer, Spotify, YouTube bağlantıları.
- **Geri bildirim:** "Rahattı", "Tizde zorlandım", "Peste zorlandım" cevapları rahat bölgeni günceller; öneriler buna göre değişir.
- **Repertuvar:** Söyleyebildiğin şarkıları durumuyla (Öğreniyorum / Hazır), söylediğin tonla, kısa notlarla ve kaç kez söylediğinle saklarsın.
- **Şarkı listeleri:** Kendi listelerini oluşturup sıralayabilirsin ("Karaoke gecesi" gibi).
- **Favoriler, ölçüm geçmişi ve 20 tema** (10 koyu, 10 açık).

## Kullanılan teknolojiler

| Katman | Teknoloji |
| --- | --- |
| Mobil uygulama | React Native, Expo (development build), Expo Router, JavaScript |
| Ses | `@siteed/expo-audio-studio` (mikrofon), `expo-audio` (piyano ve önizleme) |
| Perde tespiti | Kendi yazdığımız YIN benzeri algoritma (`src/lib/pitch.js`) |
| Sunucu | Supabase: PostgreSQL, kimlik doğrulama, satır düzeyinde güvenlik, SQL fonksiyonları |
| Veri hazırlama | Node.js ve Python betikleri (`scripts/`) |
| Şarkı ölçümü | Demucs (vokal ayırma) + CREPE (perde tespiti) |

## Şarkı verisi nereden geliyor?

- **Singing Carrots:** 58.755 şarkının ses aralığı, tonu ve türleri.
- **Deezer API:** Kapak resimleri, popülerlik ve 30 saniyelik önizlemeler.
- **Kendi ölçümümüz:** En popüler 3.000 Türkçe şarkının Deezer önizlemeleri Demucs ile vokale ayrılıp CREPE ile ölçüldü; 2.858'inde sonuç alındı. Aralığı bilinen 70 şarkıyla yapılan doğrulamada ortanca hata 2–3 yarım ses çıktı. Bu şarkılar uygulamada "(tahmini)" diye işaretleniyor.

Şarkı sözleri telifli olduğu için veritabanında tutulmuyor; Genius'un kendi sayfası uygulama içinde gösteriliyor.

## Klasör yapısı

```
src/
  app/          Ekranlar: Ana Sayfa (index), Şarkılar (explore), Listelerim (lists)
  components/   Testler, şarkı ayrıntısı, giriş ekranı, kullanıcı menüsü
  db/           Supabase bağlantısı ve veri fonksiyonları
  lib/          Perde tespiti, piyano sesi, önizleme çalar, uygunluk metinleri
  constants/    Temalar, dil ve tür listeleri
  hooks/        Tema ve oturum
scripts/        Şarkı verisini toplayan, ölçen ve Supabase'e yükleyen betikler
```

## Çalıştırma

1. Bağımlılıkları kur:
   ```bash
   npm install
   ```
2. Proje klasöründe bir `.env` dosyası oluştur:
   ```
   EXPO_PUBLIC_SUPABASE_URL=https://<proje>.supabase.co
   EXPO_PUBLIC_SUPABASE_KEY=<publishable anahtar>
   ```
   Buraya yalnızca **publishable** anahtar yazılır. Secret anahtar uygulamaya ya da depoya hiçbir zaman girmez; sadece veri yükleme betiklerine terminalden verilir.
3. Telefon USB ile bağlıyken uygulamayı derleyip kur (ilk seferde birkaç dakika sürer):
   ```bash
   npx expo run:android --device
   ```
4. Sonraki seferlerde sadece Metro'yu başlatmak yeterli:
   ```bash
   npx expo start
   ```

Uygulama mikrofon kullandığı için Expo Go ile değil, development build ile çalışıyor. Şu an yalnızca Android'de denendi.

## Geliştiren

Defne Günce Taşdemir · Afyon Kocatepe Üniversitesi, Bilgisayar Mühendisliği

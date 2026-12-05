# Bir Ömür — Tamamen Ücretsiz Finansal Hayat Simülasyonu

**Bir Ömür**, Türkiye'de yaşayan sentetik bir karakterin aylık finansal hayatını simüle eden; gerçek finansal matematik, istatistiksel dağılımlar ve Monte Carlo risk analizine dayanan, %100 ücretsiz ve çevrimdışı çalışabilen bir web oyunudur.

## Projenin Amacı
- Oyunculara enflasyon, kredi faizi, kredi kartı kullanımı, borç/gelir oranı (DTI) ve yatırım çeşitlendirmesi gibi kavramları interaktif bir oyun deneyimiyle göstermek.
- Oyun motorunu arayüzden tamamen bağımsız, deterministik (seed destekli) ve birim testleriyle doğrulanabilir bir TypeScript mimarisiyle sunmak.
- Herhangi bir ücretli API, bulut veritabanı, telemetri veya harici ağ bağımlılığı olmadan yerel bilgisayarda ve statik üretim paketinde çalışmak.

## Kullanılan Teknolojiler (Tamamı Ücretsiz ve Açık Kaynak)
- **TypeScript** (`strict: true`, kuruş hassasiyetli tam sayı para birimi)
- **React 19** + **Vite**
- **Tailwind CSS v4**
- **Recharts** (finansal geçmiş ve Monte Carlo grafikleri)
- **Zod** (ekonomik snapshot şema doğrulaması)
- **Vitest** (birim testleri)

## Oyun Mekanikleri
- **Karakter Üretimi:** Yaş, şehir (İstanbul, Ankara, İzmir, Bursa, Antalya, Eskişehir, Zonguldak), meslek, eğitim, medeni durum, çocuk sayısı, konut/araç durumu ve başlangıç borç/birikimleri birbiriyle tutarlı olarak üretilir.
- **İki Oyun Modu:**
  - **Hızlı Yaşam (36 ay / ~10–15 dk)**
  - **Gerçekçi Yaşam (96 ay / ~30–45 dk)**
- **Aylık Kararlar:** Harcama düzeyi, kredi kartı ödeme stratejisi (tam/asgari), mevduat/hisse/altın-döviz yatırımı, ek kredi ödemesi, ek mesai ve finansal okuryazarlık çalışması.
- **Kazanma / Kaybetme:** Karaktere uygun ana hedefe (borç sıfırlama, 1500+ kredi skoru, ev peşinatı, yatırım portföyü, finansal istikrar) ulaşma veya iflas/temerrüt nedeniyle kaybetme.

## Finansal Matematik Altyapısı ve Varsayımlar
Tüm parasal değerler kayan nokta hatalarını önlemek için **kuruş (`number` tam sayı)** cinsinden tutulur.

1. **Zaman Değeri ve Bileşik Getiri:**
   `FV = PV × (1 + i)^n`
2. **Fisher Denklemi (Reel Getiri):**
   `r_reel = (1 + r_nominal) / (1 + enflasyon) - 1`
3. **Kredi Amortismanı (Sabit Taksit):**
   `PMT = P × i / [1 - (1 + i)^(-n)]`
   - *Varsayım:* KKDF ve BSMV gibi vergiler basitleştirilerek efektif aylık kredi faiz oranına dahil edilmiş kabul edilir; Türkiye'deki tüm gerçek banka mevzuatını birebir modellediği iddia edilmez.
4. **Nakit Akışı ve Muhasebe Ayrımı:**
   `Net Nakit Akışı = Toplam Gelir - Toplam Gider`
   - Kredi kartı harcaması yalnızca kart borcunu artırır; nakit çıkışı kart ödemesi yapıldığında gerçekleşir (çift sayım yapılmaz).
5. **Kredi Kartı ve Borç Oranları:**
   - `Credit Utilization = Kart Borcu / Kart Limiti`
   - `DTI = Aylık Borç Ödemeleri / Aylık Brüt Gelir` (net gelirden varsayımsal %22 kesinti ile brüt tahmini)
6. **Oyun İçi Kredi Skoru (1–1900):**
   - Findeks'in gerçek algoritması değildir; kamuya açık bilgilendirmelerdeki faktör ağırlıkları (%45 ödeme alışkanlıkları, %32 mevcut hesap/borç durumu, %18 kredi kullanım yoğunluğu, %5 yeni kredili ürün açılışları) referans alınarak oyun içi puanlama kurgulanmıştır.
7. **İflas ve Temerrüt Riski (PD):**
   - Lojistik regresyon: `PD = 1 / (1 + e^(-z))`. Katsayılar oyun dengesi için varsayımsal olarak kalibre edilmiştir.

## Kullanılan İstatistiksel Yöntemler
- **Mulberry32 Seeded PRNG:** Aynı seed ile birebir tekrarlanabilir simülasyonlar.
- **Bernoulli, Poisson, Normal (Box-Muller), Lognormal ve Kategorik Dağılımlar:** Olay olasılıkları, maaş varyasyonu ve harcama şokları için.
- **Markov Zinciri:** Makroekonomik rejim geçişleri (`istikrar`, `enflasyonist`, `durgunluk`, `toparlanma`).

## Monte Carlo Yaklaşımı
- Seçilen karakteri (veya rastgele karakterleri) 200–1.000 kez deterministik seed dizisiyle simüle eder.
- Başarı olasılığı, iflas olasılığı, ortalama/medyan net varlık, %95 güven aralığı, %5–%95 yüzdelikler ve yaşam tarzı duyarlılık analizini hesaplar.

## Veri Kaynakları ve Sentetik Veri Ayrımı
- `data/processed/turkey_macro_snapshot_v1.json` ve `data/metadata.json` dosyaları **kalibre edilmiş sentetik referans verisi (`calibrated_synthetic_reference`)** olarak etiketlenmiştir.
- Şehir yaşam maliyeti çarpanları, enflasyon ve faiz aralıkları TÜİK, TCMB EVDS 3 ve BDDK'nın kamuya açık göstergelerinden esinlenilmiştir; uygulama çalışırken internete bağlanmaz.

## Kurulum ve Çalıştırma
```bash
npm install
npm run dev
```

### Testler, Tip Kontrolü ve Üretim Derlemesi
```bash
npm test
npm run typecheck
npm run build
```

## Bilinen Sınırlamalar
- İlk sürümde gerçek zamanlı TÜİK/TCMB API entegrasyonu yoktur; çevrimdışı JSON snapshot kullanılır.
- Vergi dilimleri ve SGK kesintileri basitleştirilmiş sabit oranla tahmin edilir.
- Konut kredisiyle ev satın alma ve karmaşık türev yatırım araçları sonraki sürümlere bırakılmıştır.

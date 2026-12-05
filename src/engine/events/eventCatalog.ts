import type {
  CharacterProfile,
  FinancialState,
  GameEvent,
  GameMode,
  MacroEconomyState,
} from '../../types/index.ts';
import { getCityConfig } from '../../data/economicSnapshot.ts';
import { toKurus } from '../finance/money.ts';
import { bernoulli, categorical, lognormal, poisson } from '../random/distributions.ts';
import { SeededRNG } from '../random/prng.ts';

export interface EventDefinition {
  id: string;
  baseProbability: (
    char: CharacterProfile,
    fin: FinancialState,
    econ: MacroEconomyState
  ) => number;
  isEligible: (char: CharacterProfile, fin: FinancialState) => boolean;
  build: (
    rng: SeededRNG,
    char: CharacterProfile,
    fin: FinancialState,
    econ: MacroEconomyState
  ) => GameEvent;
}

const EVENT_CATALOG: EventDefinition[] = [
  {
    id: 'maas_zammi',
    isEligible: (c, f) =>
      c.occupation !== 'issiz' &&
      c.occupation !== 'ogrenci' &&
      f.monthlyNetSalaryKurus > 0,
    baseProbability: (_c, _f, econ) =>
      econ.regime === 'enflasyonist' ? 0.14 : econ.regime === 'durgunluk' ? 0.04 : 0.09,
    build: (rng, _c, _fin, econ) => {
      const pct = Math.round(
        (econ.regime === 'enflasyonist' ? rng.floatRange(0.12, 0.28) : rng.floatRange(0.06, 0.16)) * 100
      );
      const mult = 1 + pct / 100;
      return {
        id: `maas_zammi_${rng.intRange(100, 999)}`,
        title: 'Maaş Zammı',
        description: `İş yerin enflasyon ve performansını göz önünde bulundurarak maaşına %${pct} zam teklif etti.`,
        category: 'kariyer',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'kabul',
            label: `%${pct} Zammı Kabul Et`,
            description: 'Yeni maaşın bu aydan itibaren geçerli olur.',
            salaryMultiplier: mult,
          },
        ],
      };
    },
  },
  {
    id: 'yillik_ikramiye',
    isEligible: (c, f) =>
      c.occupation !== 'issiz' &&
      c.occupation !== 'ogrenci' &&
      c.occupation !== 'esnaf' &&
      f.monthlyNetSalaryKurus > 0,
    baseProbability: (_c, _f, econ) => (econ.regime === 'durgunluk' ? 0.04 : 0.10),
    build: (rng, _c, fin) => {
      const bonusKurus = Math.round(fin.monthlyNetSalaryKurus * rng.floatRange(0.35, 0.75));
      const bonusTL = Math.round(bonusKurus / 100);
      return {
        id: `ikramiye_${rng.intRange(100, 999)}`,
        title: 'Performans Primi / İkramiye!',
        description: `Bu dönemki katkın nedeniyle iş yerinden ${bonusTL.toLocaleString('tr-TR')} TL net prim yatıyor.`,
        category: 'kariyer',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'al',
            label: `Primi Hesaba Al (+${bonusTL.toLocaleString('tr-TR')} TL)`,
            description: 'Nakit hesabına doğrudan eklenir.',
            cashDeltaKurus: bonusKurus,
          },
        ],
      };
    },
  },
  {
    id: 'terfi',
    isEligible: (c, f) =>
      c.occupation !== 'issiz' &&
      c.occupation !== 'ogrenci' &&
      c.occupation !== 'esnaf' &&
      f.monthlyNetSalaryKurus > 0,
    baseProbability: (c, _f, econ) =>
      (econ.regime === 'toparlanma' || econ.regime === 'istikrar' ? 0.06 : 0.03) +
      (c.financialLiteracy > 65 ? 0.02 : 0),
    build: (rng) => ({
      id: `terfi_${rng.intRange(100, 999)}`,
      title: 'Terfi Fırsatı!',
      description: 'Ekip liderliği pozisyonu açıldı. Daha yüksek maaş ama daha yoğun sorumluluk getiriyor.',
      category: 'kariyer',
      immediateCashDeltaKurus: 0,
      durationMonths: 0,
      choices: [
        {
          id: 'terfi_al',
          label: 'Terfiyi Kabul Et (+%22 Maaş)',
          description: 'Gelirin %22 artar, aylık iş/ulaşım giderin 1.500 TL artar.',
          salaryMultiplier: 1.22,
          monthlyExpenseDeltaKurus: toKurus(1500),
        },
        {
          id: 'reddet',
          label: 'Mevcut Pozisyonda Kal',
          description: 'Gelir ve gider düzenin değişmez.',
        },
      ],
    }),
  },
  {
    id: 'is_degisikligi_teklifi',
    isEligible: (c, f) =>
      c.occupation !== 'issiz' &&
      c.occupation !== 'ogrenci' &&
      c.occupation !== 'esnaf' &&
      f.monthlyNetSalaryKurus > 0,
    baseProbability: () => 0.07,
    build: (rng) => {
      const raisePct = rng.intRange(18, 32);
      const transitionCostTL = rng.intRange(4000, 9000);
      return {
        id: `is_degis_${rng.intRange(100, 999)}`,
        title: 'Rakip Şirketten İş Teklifi',
        description: `Başka bir firma mevcut maaşından %${raisePct} daha yüksek ücret teklif ediyor. Geçiş döneminde ulaşım/evrak masrafı ${transitionCostTL.toLocaleString('tr-TR')} TL tutacak.`,
        category: 'kariyer',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'gec',
            label: `Teklifi Kabul Et (+%${raisePct} Maaş, -${transitionCostTL.toLocaleString('tr-TR')} TL)`,
            description: 'Tek seferlik geçiş masrafı ödersin ama kalıcı olarak maaşın yükselir.',
            salaryMultiplier: 1 + raisePct / 100,
            cashDeltaKurus: -toKurus(transitionCostTL),
          },
          {
            id: 'kal',
            label: 'Mevcut İşinde Kal',
            description: 'Risk alma, mevcut düzenini koru.',
          },
        ],
      };
    },
  },
  {
    id: 'isten_cikarilma',
    isEligible: (c, f) =>
      c.occupation !== 'issiz' &&
      c.occupation !== 'ogrenci' &&
      c.occupation !== 'esnaf' &&
      f.monthlyNetSalaryKurus > 0,
    baseProbability: (_c, _f, econ) =>
      econ.regime === 'durgunluk' ? 0.05 : 0.018,
    build: (rng, _c, fin) => {
      const severance = Math.round(fin.monthlyNetSalaryKurus * 1.2);
      return {
        id: `isten_cikarilma_${rng.intRange(100, 999)}`,
        title: 'İşten Çıkarılma',
        description: 'Şirketteki küçülme nedeniyle iş akdin feshedildi. Kıdem/ihbar tazminatı alacaksın.',
        category: 'kariyer',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'tazminat_al',
            label: `Tazminatı Al (+${Math.round(severance / 100).toLocaleString('tr-TR')} TL) ve İş Ara`,
            description: 'Maaşın sıfırlanır, birikiminle idare edip yeni iş aramalısın.',
            cashDeltaKurus: severance,
            occupationChange: {
              occupation: 'issiz',
              title: 'İş Arayan',
              newSalaryKurus: 0,
            },
          },
        ],
      };
    },
  },
  {
    id: 'yeni_is_bul',
    isEligible: (c) => c.occupation === 'issiz',
    baseProbability: (_c, _f, econ) =>
      econ.regime === 'durgunluk' ? 0.28 : 0.44,
    build: (rng, char) => {
      const cityMult = getCityConfig(char.city).salaryMultiplier;
      const offerTL = Math.round(29000 * cityMult * rng.floatRange(0.85, 1.35));
      return {
        id: `yeni_is_${rng.intRange(100, 999)}`,
        title: 'Yeni İş Teklifi!',
        description: `Başvuruların sonuç verdi ve aylık net ${offerTL.toLocaleString('tr-TR')} TL maaşlı bir iş teklifi aldın.`,
        category: 'kariyer',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'kabul_et',
            label: 'Teklifi Kabul Et',
            description: 'Düzenli maaş akışın yeniden başlar.',
            occupationChange: {
              occupation: 'ofis_calisani',
              title: 'İdari / Ofis Uzmanı',
              newSalaryKurus: toKurus(offerTL),
            },
          },
          {
            id: 'bekle',
            label: 'Daha İyi Teklif Bekle',
            description: 'Bu ay işsiz kalmaya devam edersin.',
          },
        ],
      };
    },
  },
  {
    id: 'staj_burs_firsati',
    isEligible: (c) => c.occupation === 'ogrenci',
    baseProbability: () => 0.22,
    build: (rng) => {
      const amountTL = rng.intRange(4500, 9500);
      return {
        id: `staj_burs_${rng.intRange(100, 999)}`,
        title: 'Yarı Zamanlı Staj / Burs Fırsatı',
        description: `Üniversite kariyer merkezinden ${amountTL.toLocaleString('tr-TR')} TL ödemeli kısa dönemli proje/staj çıktı.`,
        category: 'firsat',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'katil',
            label: `Başvur ve Tamamla (+${amountTL.toLocaleString('tr-TR')} TL)`,
            description: 'Hem ek nakit kazanır hem finansal bilincini +4 artırırsın.',
            cashDeltaKurus: toKurus(amountTL),
            financialLiteracyDelta: 4,
          },
          {
            id: 'sinav',
            label: 'Sınavlara Odaklan',
            description: 'Gelir değişmez.',
          },
        ],
      };
    },
  },
  {
    id: 'esnaf_sezon_patlamasi',
    isEligible: (c) => c.occupation === 'esnaf',
    baseProbability: () => 0.20,
    build: (rng) => {
      const profitTL = rng.intRange(10000, 26000);
      return {
        id: `esnaf_ciro_${rng.intRange(100, 999)}`,
        title: 'İşlerde Bereketli Dönem!',
        description: `Bu ay müşteri trafiği beklenenin çok üzerinde gerçekleşti. Ek net kâr: ${profitTL.toLocaleString('tr-TR')} TL.`,
        category: 'kariyer',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'kasaya_al',
            label: `Kârı Kasaya Al (+${profitTL.toLocaleString('tr-TR')} TL)`,
            description: 'Nakit rezervini güçlendirir.',
            cashDeltaKurus: toKurus(profitTL),
          },
        ],
      };
    },
  },
  {
    id: 'kira_artisi',
    isEligible: (c) => c.housingStatus === 'kira',
    baseProbability: (_c, _f, econ) =>
      econ.regime === 'enflasyonist' ? 0.14 : 0.08,
    build: (rng, _c, fin, econ) => {
      const increaseRate = econ.regime === 'enflasyonist'
        ? rng.floatRange(0.22, 0.42)
        : rng.floatRange(0.12, 0.25);
      const increaseKurus = Math.round(fin.rentKurus * increaseRate);
      const pct = Math.round(increaseRate * 100);
      return {
        id: `kira_artisi_${rng.intRange(100, 999)}`,
        title: 'Kira Artışı Dönemi',
        description: `Ev sahibin yıllık kira yenilemesi kapsamında %${pct} artış talep ediyor.`,
        category: 'ekonomi',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'kabul',
            label: `Artışı Kabul Et (+${Math.round(increaseKurus / 100).toLocaleString('tr-TR')} TL/ay)`,
            description: 'Taşınma masrafı olmadan mevcut evinde kalırsın.',
            monthlyExpenseDeltaKurus: increaseKurus,
          },
          {
            id: 'tasin',
            label: 'Daha Uygun Eve Taşın (-18.000 TL Nakit)',
            description: 'Taşınma/depozito için 18.000 TL ödersin, kira artışı %10 ile sınırlı kalır.',
            cashDeltaKurus: -toKurus(18000),
            monthlyExpenseDeltaKurus: Math.round(fin.rentKurus * 0.1),
          },
        ],
      };
    },
  },
  {
    id: 'apartman_aidat_tadilat',
    isEligible: (c) => c.housingStatus !== 'aile_yani',
    baseProbability: () => 0.10,
    build: (rng, char, fin) => {
      const costTL = char.housingStatus === 'ev_sahibi'
        ? rng.intRange(4500, 11000)
        : rng.intRange(2000, 5000);
      const costKurus = toKurus(costTL);
      return {
        id: `tadilat_${rng.intRange(100, 999)}`,
        title: 'Apartman Asansör / Çatı Tadilatı',
        description: `Apartman yönetimi acil tadilat kararı aldı. Payına düşen tutar ${costTL.toLocaleString('tr-TR')} TL.`,
        category: 'ekonomi',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'nakit',
            label: `Nakit Öde (-${costTL.toLocaleString('tr-TR')} TL)`,
            description: 'Borçlanmadan öde.',
            cashDeltaKurus: -costKurus,
          },
          ...(fin.creditCard.hasCard
            ? [
                {
                  id: 'kart',
                  label: 'Kredi Kartıyla Öde',
                  description: 'Kart dönem borcuna eklenir.',
                  addCardSpendKurus: costKurus,
                },
              ]
            : []),
        ],
      };
    },
  },
  {
    id: 'beyaz_esya_ariza',
    isEligible: (c) => c.housingStatus !== 'aile_yani',
    baseProbability: () => 0.11,
    build: (rng, _c, fin) => {
      const repairTL = rng.intRange(3500, 7500);
      const replaceTL = rng.intRange(12000, 20000);
      return {
        id: `beyaz_esya_${rng.intRange(100, 999)}`,
        title: 'Kombi / Beyaz Eşya Arızası',
        description: `Evdeki kombi/çamaşır makinesi bozuldu. Tamir ${repairTL.toLocaleString('tr-TR')} TL, yenisini almak ${replaceTL.toLocaleString('tr-TR')} TL.`,
        category: 'ekonomi',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'tamir',
            label: `Tamir Ettir (-${repairTL.toLocaleString('tr-TR')} TL Nakit)`,
            description: 'Daha ekonomik çözüm.',
            cashDeltaKurus: -toKurus(repairTL),
          },
          ...(fin.creditCard.hasCard
            ? [
                {
                  id: 'kartla_tamir',
                  label: `Tamiri Kartla Öde (${repairTL.toLocaleString('tr-TR')} TL)`,
                  description: 'Nakitini korursun, kart borcun artar.',
                  addCardSpendKurus: toKurus(repairTL),
                },
                {
                  id: 'yeni_al',
                  label: `Yenisini Kartla Al (${replaceTL.toLocaleString('tr-TR')} TL)`,
                  description: 'Enerji tasarrufu ile aylık giderin 400 TL düşer ama kart borcun artar.',
                  addCardSpendKurus: toKurus(replaceTL),
                  monthlyExpenseDeltaKurus: -toKurus(400),
                },
              ]
            : []),
        ],
      };
    },
  },
  {
    id: 'arac_arizasi',
    isEligible: (c) => c.hasCar === true,
    baseProbability: () => 0.11,
    build: (rng, _c, fin) => {
      const costTL = Math.round(6500 * lognormal(rng, 0, 0.35));
      const costKurus = toKurus(costTL);
      return {
        id: `arac_arizasi_${rng.intRange(100, 999)}`,
        title: 'Araç Arızası',
        description: `Aracında beklenmedik mekanik arıza çıktı. Servis masrafı ${costTL.toLocaleString('tr-TR')} TL.`,
        category: 'ulasim',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'nakit_ode',
            label: `Nakit Öde (-${costTL.toLocaleString('tr-TR')} TL)`,
            description: 'Borçlanmadan tamiri yaptır.',
            cashDeltaKurus: -costKurus,
          },
          ...(fin.creditCard.hasCard
            ? [
                {
                  id: 'kartla_ode',
                  label: 'Kredi Kartıyla Öde',
                  description: 'Nakit çıkışını erteler, kart borcuna eklenir.',
                  addCardSpendKurus: costKurus,
                },
              ]
            : []),
        ],
      };
    },
  },
  {
    id: 'trafik_cezasi_bakim',
    isEligible: (c) => c.hasCar === true,
    baseProbability: () => 0.10,
    build: (rng, _c, fin) => {
      const costTL = rng.intRange(3500, 8500);
      const costKurus = toKurus(costTL);
      return {
        id: `arac_sigorta_${rng.intRange(100, 999)}`,
        title: 'Araç Sigortası / Periyodik Bakım',
        description: `Aracının yıllık bakım ve sigorta yenileme dönemi geldi: ${costTL.toLocaleString('tr-TR')} TL.`,
        category: 'ulasim',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'nakit',
            label: `Nakit Öde (-${costTL.toLocaleString('tr-TR')} TL)`,
            description: 'Peşin öde.',
            cashDeltaKurus: -costKurus,
          },
          ...(fin.creditCard.hasCard
            ? [
                {
                  id: 'kart',
                  label: 'Kredi Kartına Yansıt',
                  description: 'Kart borcuna eklenir.',
                  addCardSpendKurus: costKurus,
                },
              ]
            : []),
        ],
      };
    },
  },
  {
    id: 'cocuk_masrafi',
    isEligible: (c) => c.childrenCount > 0,
    baseProbability: () => 0.13,
    build: (rng, char) => {
      const costTL = Math.round(5000 * char.childrenCount * rng.floatRange(0.8, 1.5));
      return {
        id: `cocuk_masrafi_${rng.intRange(100, 999)}`,
        title: 'Çocuk Eğitim / Sağlık Masrafı',
        description: `Çocuklarının okul ve kırtasiye/sağlık ihtiyacı için ${costTL.toLocaleString('tr-TR')} TL ek harcama gerekiyor.`,
        category: 'aile',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'ode',
            label: `Karşıla (-${costTL.toLocaleString('tr-TR')} TL)`,
            description: 'Gerekli masrafı öde.',
            cashDeltaKurus: -toKurus(costTL),
          },
        ],
      };
    },
  },
  {
    id: 'yakin_dugun',
    isEligible: () => true,
    baseProbability: () => 0.12,
    build: (rng, _c, fin) => {
      const goldTL = rng.intRange(5000, 7500);
      const modestTL = 2000;
      return {
        id: `dugun_${rng.intRange(100, 999)}`,
        title: 'Yakın Arkadaşının Düğünü Var!',
        description: `Çok sevdiğin bir arkadaşın evleniyor. Çeyrek altın takmak ${goldTL.toLocaleString('tr-TR')} TL, sembolik hediye ${modestTL.toLocaleString('tr-TR')} TL.`,
        category: 'aile',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'altin_tak',
            label: `Çeyrek Altın Tak (-${goldTL.toLocaleString('tr-TR')} TL)`,
            description: 'Bütçeyi zorlar ama dostluk ilişkini güçlendirir.',
            cashDeltaKurus: -toKurus(goldTL),
          },
          {
            id: 'hediye',
            label: `Mütevazı Hediye Al (-${modestTL.toLocaleString('tr-TR')} TL)`,
            description: 'Bütçeni koruyarak katıl.',
            cashDeltaKurus: -toKurus(modestTL),
          },
          ...(fin.creditCard.hasCard
            ? [
                {
                  id: 'kartla_altin',
                  label: `Altını Kredi Kartıyla Al (${goldTL.toLocaleString('tr-TR')} TL)`,
                  description: 'Nakit çıkışı olmaz ama kart borcun artar.',
                  addCardSpendKurus: toKurus(goldTL),
                },
              ]
            : []),
        ],
      };
    },
  },
  {
    id: 'arkadas_borc_istedi',
    isEligible: (_c, f) => f.cashKurus > toKurus(12000),
    baseProbability: () => 0.09,
    build: (rng) => {
      const askTL = rng.intRange(4000, 10000);
      return {
        id: `arkadas_borc_${rng.intRange(100, 999)}`,
        title: 'Arkadaşın Acil Borç İstedi',
        description: `Yakın bir arkadaşın sıkıştı ve senden ${askTL.toLocaleString('tr-TR')} TL borç istiyor. Geri ödeyip ödeyemeyeceği belirsiz.`,
        category: 'aile',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'ver',
            label: `Borç Ver (-${askTL.toLocaleString('tr-TR')} TL)`,
            description: 'Nakitinden düşer; dostluk kazanırsın ama nakit tamponun azalır.',
            cashDeltaKurus: -toKurus(askTL),
          },
          {
            id: 'reddet',
            label: 'Bütçemin Müsait Olmadığını Söyle',
            description: 'Nakitini ve finansal disiplinini korursun (+2 okuryazarlık).',
            financialLiteracyDelta: 2,
          },
        ],
      };
    },
  },
  {
    id: 'saglik_harcamasi',
    isEligible: () => true,
    baseProbability: (c) => (c.ageYears > 38 ? 0.11 : 0.08),
    build: (rng, char, fin) => {
      const cityMult = getCityConfig(char.city).costMultiplier;
      const costTL = Math.round(4500 * cityMult * lognormal(rng, 0, 0.35));
      const costKurus = toKurus(costTL);
      return {
        id: `saglik_${rng.intRange(100, 999)}`,
        title: 'Beklenmedik Sağlık / Diş Harcaması',
        description: `Diş/muayene ve ilaç giderleri toplam ${costTL.toLocaleString('tr-TR')} TL tuttu.`,
        category: 'saglik',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'nakit',
            label: `Nakit Öde (-${costTL.toLocaleString('tr-TR')} TL)`,
            description: 'Hemen öde.',
            cashDeltaKurus: -costKurus,
          },
          ...(fin.creditCard.hasCard
            ? [
                {
                  id: 'kart',
                  label: 'Kredi Kartına Yansıt',
                  description: 'Dönem borcuna eklenir.',
                  addCardSpendKurus: costKurus,
                },
              ]
            : []),
        ],
      };
    },
  },
  {
    id: 'aile_destegi',
    isEligible: (c) => c.ageYears <= 36,
    baseProbability: (c) => (c.occupation === 'ogrenci' ? 0.18 : 0.08),
    build: (rng) => {
      const giftTL = rng.intRange(4000, 15000);
      return {
        id: `aile_destegi_${rng.intRange(100, 999)}`,
        title: 'Aileden Maddi Destek',
        description: `Ailen bu ay sana ${giftTL.toLocaleString('tr-TR')} TL destek gönderdi.`,
        category: 'aile',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'kabul',
            label: `Teşekkür Et (+${giftTL.toLocaleString('tr-TR')} TL)`,
            description: 'Nakit hesabına eklenir.',
            cashDeltaKurus: toKurus(giftTL),
          },
        ],
      };
    },
  },
  {
    id: 'ek_is_firsati',
    isEligible: () => true,
    baseProbability: (c) => (c.financialLiteracy > 50 ? 0.15 : 0.11),
    build: (rng, char) => {
      const bonusTL = Math.round(
        (char.occupation === 'yazilimci' || char.occupation === 'muhendis' ? 16000 : 8500) *
          rng.floatRange(0.8, 1.4)
      );
      return {
        id: `ek_is_${rng.intRange(100, 999)}`,
        title: 'Serbest / Ek İş Fırsatı',
        description: `Hafta sonu tamamlayabileceğin kısa dönemli bir proje için ${bonusTL.toLocaleString('tr-TR')} TL teklif aldın.`,
        category: 'firsat',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'yap',
            label: `Projeyi Yap (+${bonusTL.toLocaleString('tr-TR')} TL)`,
            description: 'Bu ay ek gelir elde edersin.',
            cashDeltaKurus: toKurus(bonusTL),
          },
          {
            id: 'pas',
            label: 'Dinlenmeyi Seç',
            description: 'Gelir değişmez.',
          },
        ],
      };
    },
  },
  {
    id: 'ikinci_el_satis',
    isEligible: () => true,
    baseProbability: () => 0.10,
    build: (rng) => {
      const saleTL = rng.intRange(2500, 7500);
      return {
        id: `ikinci_el_${rng.intRange(100, 999)}`,
        title: 'Kullanılmayan Eşyaları Satma Fırsatı',
        description: `Evde kullanmadığın elektronik/eşyaları ikinci el platformunda satarak ${saleTL.toLocaleString('tr-TR')} TL nakit çıkarabilirsin.`,
        category: 'firsat',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'sat',
            label: `Satışa Çıkar (+${saleTL.toLocaleString('tr-TR')} TL)`,
            description: 'Hızlı likidite sağlar.',
            cashDeltaKurus: toKurus(saleTL),
          },
          {
            id: 'tut',
            label: 'Sende Kalsın',
            description: 'Nakit değişmez.',
          },
        ],
      };
    },
  },
  {
    id: 'kredi_karti_limit_artisi',
    isEligible: (_c, f) => f.creditCard.hasCard && f.creditScore >= 1200,
    baseProbability: () => 0.08,
    build: (rng, _c, fin) => {
      const currentTL = Math.round(fin.creditCard.limitKurus / 100);
      const increaseTL = Math.round(currentTL * 0.25);
      return {
        id: `kk_limit_${rng.intRange(100, 999)}`,
        title: 'Kredi Kartı Limit Artışı Teklifi',
        description: `Bankan kredi skorunu dikkate alarak kart limitini ${increaseTL.toLocaleString('tr-TR')} TL artırmayı teklif ediyor.`,
        category: 'yatirim',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'onayla',
            label: 'Limit Artışını Onayla',
            description: 'Kullanım oranını düşürerek kredi skoruna katkı sağlayabilir.',
            creditScoreDelta: 15,
          },
          {
            id: 'reddet',
            label: 'Mevcut Limitte Kal',
            description: 'Harcama kontrolü için limiti sabit tut.',
          },
        ],
      };
    },
  },
  {
    id: 'egitim_kursu',
    isEligible: () => true,
    baseProbability: () => 0.10,
    build: (rng) => {
      const feeTL = 4500;
      return {
        id: `egitim_${rng.intRange(100, 999)}`,
        title: 'Mesleki & Finansal Gelişim Kursu',
        description: `Kariyerine ve finansal okuryazarlığına katkı sağlayacak ${feeTL.toLocaleString('tr-TR')} TL ücretli bir sertifika programı açıldı.`,
        category: 'firsat',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'katil',
            label: `Kursa Katıl (-${feeTL.toLocaleString('tr-TR')} TL)`,
            description: 'Finansal okuryazarlığın +8 artar, maaşın %4 yükselir.',
            cashDeltaKurus: -toKurus(feeTL),
            financialLiteracyDelta: 8,
            salaryMultiplier: 1.04,
          },
          {
            id: 'katilma',
            label: 'Şimdi Katılma',
            description: 'Nakitini koru.',
          },
        ],
      };
    },
  },
  {
    id: 'iliski_baslangici',
    isEligible: (c) => c.maritalStatus === 'bekar' && !c.hasPartner,
    baseProbability: () => 0.14,
    build: (rng) => {
      const dateTL = rng.intRange(1800, 3200);
      return {
        id: `iliski_yeni_${rng.intRange(100, 999)}`,
        title: 'Yeni Bir Tanışma & İlişki Fırsatı',
        description: `Sosyal çevrenden çok iyi anlaştığın biriyle yakınlaştın. Güzel bir akşam yemeği planlayıp ilişkiye adım atabilirsin (${dateTL.toLocaleString('tr-TR')} TL).`,
        category: 'sosyal',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'basla',
            label: `Buluşmaya Git & İlişkiye Başla (-${dateTL.toLocaleString('tr-TR')} TL)`,
            description: 'Sevgilin olur; Mutluluk +12, Sosyal +12 artar.',
            cashDeltaKurus: -toKurus(dateTL),
            happinessDelta: 12,
            socialDelta: 12,
            setPartner: true,
          },
          {
            id: 'yalniz_kal',
            label: 'Şimdilik Kariyer ve Bütçeme Odaklanayım',
            description: 'Harcama yapmazsın ancak Mutluluk -3, Sosyal -2 etkilenir.',
            happinessDelta: -3,
            socialDelta: -2,
          },
        ],
      };
    },
  },
  {
    id: 'sevgili_hediye_yildonumu',
    isEligible: (c) => Boolean(c.hasPartner) || c.maritalStatus === 'evli',
    baseProbability: () => 0.15,
    build: (rng, c, fin) => {
      const luxuryTL = rng.intRange(3800, 6500);
      const modestTL = rng.intRange(1200, 2000);
      const partnerWord = c.maritalStatus === 'evli' ? 'Eşinin' : 'Sevgilinin';
      return {
        id: `partner_hediye_${rng.intRange(100, 999)}`,
        title: `${partnerWord} Özel Günü & Hediye Seçimi`,
        description: `${partnerWord} doğum günü / yıldönümü geldi! Nasıl bir kutlama yapacaksın?`,
        category: 'sosyal',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'sik_hediye',
            label: `Şık Hediye + Akşam Yemeği (-${luxuryTL.toLocaleString('tr-TR')} TL)`,
            description: 'Mutluluk +12, Sosyal +14! İlişkin güçlenir.',
            cashDeltaKurus: -toKurus(luxuryTL),
            happinessDelta: 12,
            socialDelta: 14,
          },
          {
            id: 'mutevazi_hediye',
            label: `Anlamlı Küçük Sürpriz (-${modestTL.toLocaleString('tr-TR')} TL)`,
            description: 'Bütçeyi yormadan Mutluluk +6, Sosyal +7.',
            cashDeltaKurus: -toKurus(modestTL),
            happinessDelta: 6,
            socialDelta: 7,
          },
          ...(fin.creditCard.hasCard
            ? [
                {
                  id: 'kartla_hediye',
                  label: `Hediyeyi Kredi Kartıyla Al (${luxuryTL.toLocaleString('tr-TR')} TL)`,
                  description: 'Nakitini korursun, Mutluluk +10, Sosyal +12; kart borcun artar.',
                  addCardSpendKurus: toKurus(luxuryTL),
                  happinessDelta: 10,
                  socialDelta: 12,
                },
              ]
            : []),
          {
            id: 'gecistir',
            label: 'Sadece Mesajla Kutla (0 TL)',
            description: 'Bütçeni korursun ama Mutluluk -9, Sosyal -12 düşer.',
            happinessDelta: -9,
            socialDelta: -12,
          },
        ],
      };
    },
  },
  {
    id: 'arkadas_grubu_tatil',
    isEligible: () => true,
    baseProbability: () => 0.13,
    build: (rng, _c, fin) => {
      const tripTL = rng.intRange(4500, 8000);
      return {
        id: `arkadas_tatil_${rng.intRange(100, 999)}`,
        title: 'Arkadaş Grubuyla Hafta Sonu Kaçamağı',
        description: `Yakın arkadaşların şehir dışına kısa bir hafta sonu gezisi planladı. Kişi başı masraf ${tripTL.toLocaleString('tr-TR')} TL.`,
        category: 'sosyal',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'katil_nakit',
            label: `Nakit Öde & Katıl (-${tripTL.toLocaleString('tr-TR')} TL)`,
            description: 'Harika anılar: Mutluluk +11, Sosyal +14.',
            cashDeltaKurus: -toKurus(tripTL),
            happinessDelta: 11,
            socialDelta: 14,
          },
          ...(fin.creditCard.hasCard
            ? [
                {
                  id: 'katil_kart',
                  label: `Kredi Kartıyla Katıl (${tripTL.toLocaleString('tr-TR')} TL)`,
                  description: 'Mutluluk +10, Sosyal +14; kart borcuna eklenir.',
                  addCardSpendKurus: toKurus(tripTL),
                  happinessDelta: 10,
                  socialDelta: 14,
                },
              ]
            : []),
          {
            id: 'katilma',
            label: 'Bu Sefer Pas Geç (0 TL)',
            description: 'Paran cebinde kalır ama Mutluluk -5, Sosyal -7 düşer.',
            happinessDelta: -5,
            socialDelta: -7,
          },
        ],
      };
    },
  },
  {
    id: 'konser_mac_etkinlik',
    isEligible: () => true,
    baseProbability: () => 0.13,
    build: (rng) => {
      const ticketTL = rng.intRange(1800, 3400);
      return {
        id: `etkinlik_${rng.intRange(100, 999)}`,
        title: 'Sevdiğin Sanatçının Konseri / Maç Bileti',
        description: `Uzun süredir beklediğin etkinlik şehrine geliyor. Bilet ve ulaşım toplam ${ticketTL.toLocaleString('tr-TR')} TL.`,
        category: 'sosyal',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'git',
            label: `Bileti Al & Git (-${ticketTL.toLocaleString('tr-TR')} TL)`,
            description: 'Stres atarsın: Mutluluk +9, Sosyal +6.',
            cashDeltaKurus: -toKurus(ticketTL),
            happinessDelta: 9,
            socialDelta: 6,
          },
          {
            id: 'gitme',
            label: 'Evde İzle (0 TL)',
            description: 'Tasarruf edersin, Mutluluk -3.',
            happinessDelta: -3,
          },
        ],
      };
    },
  },
  {
    id: 'evde_yemek_gecesi',
    isEligible: () => true,
    baseProbability: () => 0.13,
    build: (rng) => {
      const dinnerTL = rng.intRange(1100, 2200);
      return {
        id: `evde_yemek_${rng.intRange(100, 999)}`,
        title: 'Arkadaşlarla Evde Yemek & Oyun Gecesi',
        description: `Dışarıda pahalı mekanlar yerine arkadaşlarını eve davet edip uygun maliyetle (${dinnerTL.toLocaleString('tr-TR')} TL) keyifli bir gece geçirebilirsin.`,
        category: 'sosyal',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'davet_et',
            label: `Davet Et (-${dinnerTL.toLocaleString('tr-TR')} TL)`,
            description: 'Ekonomik sosyalleşme: Mutluluk +7, Sosyal +10.',
            cashDeltaKurus: -toKurus(dinnerTL),
            happinessDelta: 7,
            socialDelta: 10,
          },
          {
            id: 'iptal',
            label: 'Yorgunum, İptal Et',
            description: 'Sosyal -4.',
            socialDelta: -4,
          },
        ],
      };
    },
  },
  {
    id: 'hobi_spor_uyeligi',
    isEligible: () => true,
    baseProbability: () => 0.11,
    build: (rng) => {
      const feeTL = rng.intRange(2200, 3800);
      return {
        id: `hobi_spor_${rng.intRange(100, 999)}`,
        title: 'Spor Salonu / Yeni Hobi Başlangıcı',
        description: `Zihnini ve bedenini dinç tutacak spor/hobi ekipmanı kampanyası var (${feeTL.toLocaleString('tr-TR')} TL).`,
        category: 'saglik',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'basla',
            label: `Başla (-${feeTL.toLocaleString('tr-TR')} TL)`,
            description: 'Mutluluk +11, Sosyal +4.',
            cashDeltaKurus: -toKurus(feeTL),
            happinessDelta: 11,
            socialDelta: 4,
          },
          {
            id: 'ertele',
            label: 'Başka Aya Ertele',
            description: 'Mutluluk -2.',
            happinessDelta: -2,
          },
        ],
      };
    },
  },
  {
    id: 'akraba_bayram_ziyareti',
    isEligible: () => true,
    baseProbability: () => 0.11,
    build: (rng) => {
      const costTL = rng.intRange(2000, 4200);
      return {
        id: `bayram_${rng.intRange(100, 999)}`,
        title: 'Aile & Bayram Buluşması',
        description: `Büyükleri ziyaret ve küçük hediyeler/yol masrafı için ${costTL.toLocaleString('tr-TR')} TL gerekiyor.`,
        category: 'aile',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'ziyaret',
            label: `Hediyelerle Ziyarete Git (-${costTL.toLocaleString('tr-TR')} TL)`,
            description: 'Mutluluk +7, Sosyal +10.',
            cashDeltaKurus: -toKurus(costTL),
            happinessDelta: 7,
            socialDelta: 10,
          },
          {
            id: 'telefon',
            label: 'Telefonla Ara (0 TL)',
            description: 'Nakitini korursun, Sosyal -4.',
            socialDelta: -4,
          },
        ],
      };
    },
  },
  {
    id: 'arkadas_yatirim_tuyosu',
    isEligible: (_c, f) => f.cashKurus > toKurus(10000),
    baseProbability: () => 0.10,
    build: (rng) => {
      const stakeTL = 6000;
      const win = bernoulli(rng, 0.42);
      const outcomeDeltaTL = win ? 9500 : -4500;
      return {
        id: `tuyo_${rng.intRange(100, 999)}`,
        title: 'Arkadaştan "Kesin Kazandırır" Yatırım Tüyosu',
        description: `Bir arkadaşın spekülatif bir fırsata ${stakeTL.toLocaleString('tr-TR')} TL koymanı öneriyor. Yüksek riskli!`,
        category: 'yatirim',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'risk_al',
            label: `Şansını Dene (${stakeTL.toLocaleString('tr-TR')} TL Risk)`,
            description: 'Büyük kazanabilir veya ciddi kayıp yaşayabilirsin.',
            cashDeltaKurus: toKurus(outcomeDeltaTL),
            happinessDelta: win ? 8 : -7,
          },
          {
            id: 'reddet',
            label: 'Söylentiye Göre Yatırım Yapmam',
            description: 'Finansal disiplinini korursun (+3 okuryazarlık).',
            financialLiteracyDelta: 3,
          },
        ],
      };
    },
  },
  {
    id: 'ek_mtv_muayene',
    isEligible: (c) => c.hasCar === true,
    baseProbability: () => 0.11,
    build: (rng, _c, fin) => {
      const taxTL = rng.intRange(3200, 6800);
      return {
        id: `mtv_${rng.intRange(100, 999)}`,
        title: 'Ek MTV & Araç Muayene Dönemi',
        description: `Motorlu Taşıtlar Vergisi ve araç muayene/egzoz ölçüm masrafı toplam ${taxTL.toLocaleString('tr-TR')} TL tuttu.`,
        category: 'ulasim',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'nakit',
            label: `Peşin Öde (-${taxTL.toLocaleString('tr-TR')} TL)`,
            description: 'Vergiyi borçlanmadan öde.',
            cashDeltaKurus: -toKurus(taxTL),
          },
          ...(fin.creditCard.hasCard
            ? [
                {
                  id: 'kart',
                  label: 'Kredi Kartıyla Öde',
                  description: 'Dönem borcuna eklenir.',
                  addCardSpendKurus: toKurus(taxTL),
                },
              ]
            : []),
        ],
      };
    },
  },
  {
    id: 'doviz_kuru_soku',
    isEligible: () => true,
    baseProbability: (_c, _f, econ) => (econ.regime === 'enflasyonist' ? 0.16 : 0.09),
    build: (rng) => {
      const monthlyBumpTL = rng.intRange(750, 1600);
      return {
        id: `kur_soku_${rng.intRange(100, 999)}`,
        title: 'Döviz Kuru Hareketliliği & İthal Ürün Zammı',
        description: `Döviz kurundaki hızlı yükseliş akaryakıt, elektronik ve ithal gıda fiyatlarını yukarı çekti. Aylık giderlerin ${monthlyBumpTL.toLocaleString('tr-TR')} TL artma eğiliminde.`,
        category: 'ekonomi',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'yansit',
            label: `Mevcut Tüketimi Koru (+${monthlyBumpTL.toLocaleString('tr-TR')} TL/ay gider)`,
            description: 'Alışkanlıklarını değiştirmezsin, aylık sabit giderin artar.',
            monthlyExpenseDeltaKurus: toKurus(monthlyBumpTL),
          },
          {
            id: 'ikame',
            label: 'Yerli & Ekonomik Alternatiflere Geç',
            description: 'Aylık gider artışını yarıya indirirsin (+2 okuryazarlık, -2 mutluluk).',
            monthlyExpenseDeltaKurus: toKurus(Math.round(monthlyBumpTL * 0.45)),
            financialLiteracyDelta: 2,
            happinessDelta: -2,
          },
        ],
      };
    },
  },
  {
    id: 'altin_gunu_daveti',
    isEligible: () => true,
    baseProbability: () => 0.10,
    build: (rng) => {
      const goldShareTL = rng.intRange(4000, 6200);
      return {
        id: `altin_gunu_${rng.intRange(100, 999)}`,
        title: 'Arkadaş / Komşu Altın Günü',
        description: `Çevrende geleneksel altın günü düzenleniyor. Katılım payı ${goldShareTL.toLocaleString('tr-TR')} TL.`,
        category: 'sosyal',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'katil',
            label: `Katıl (-${goldShareTL.toLocaleString('tr-TR')} TL)`,
            description: 'Çevreyle bağın güçlenir: Sosyal +10, Mutluluk +5.',
            cashDeltaKurus: -toKurus(goldShareTL),
            socialDelta: 10,
            happinessDelta: 5,
          },
          {
            id: 'pas',
            label: 'Bütçem Uygun Değil, Katılma',
            description: 'Nakitini korursun, Sosyal -3.',
            socialDelta: -3,
          },
        ],
      };
    },
  },
  {
    id: 'kademeli_fatura_soku',
    isEligible: (c) => c.housingStatus !== 'aile_yani',
    baseProbability: () => 0.12,
    build: (rng, _c, fin) => {
      const billTL = rng.intRange(2600, 5400);
      return {
        id: `kademeli_fatura_${rng.intRange(100, 999)}`,
        title: 'Kademeli Elektrik & Kış Doğalgaz Faturası',
        description: `Üst kademeye geçen elektrik ve kış doğalgaz faturası toplam ${billTL.toLocaleString('tr-TR')} TL geldi.`,
        category: 'ekonomi',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'ode',
            label: `Nakit Öde (-${billTL.toLocaleString('tr-TR')} TL)`,
            description: 'Faturayı zamanında kapat.',
            cashDeltaKurus: -toKurus(billTL),
          },
          ...(fin.creditCard.hasCard
            ? [
                {
                  id: 'kart',
                  label: 'Kredi Kartıyla Öde',
                  description: 'Dönem borcuna eklenir.',
                  addCardSpendKurus: toKurus(billTL),
                },
              ]
            : []),
        ],
      };
    },
  },
  {
    id: 'bddk_taksit_duzenlemesi',
    isEligible: (_c, f) => f.creditCard.hasCard && f.creditCard.balanceKurus > toKurus(5000),
    baseProbability: () => 0.10,
    build: (rng) => ({
      id: `bddk_duzenleme_${rng.intRange(100, 999)}`,
      title: 'Kredi Kartı Taksit & Faiz Düzenlemesi',
      description: 'Bankacılık düzenlemeleri kapsamında nakit avans ve kart faiz maliyetleri sıkılaştı. Kart borcunu azaltmak için fırsat!',
      category: 'ekonomi',
      immediateCashDeltaKurus: 0,
      durationMonths: 0,
      choices: [
        {
          id: 'plan_yap',
          label: 'Borç Azaltma Planı Yap (+3 Okuryazarlık)',
          description: 'Finansal farkındalığını artırırsın.',
          financialLiteracyDelta: 3,
        },
      ],
    }),
  },
  {
    id: 'arkadas_grubu_kupon',
    isEligible: (_c, f) => f.cashKurus > toKurus(3000),
    baseProbability: () => 0.10,
    build: (rng) => {
      const betTL = 2500;
      const win = bernoulli(rng, 0.35);
      const deltaTL = win ? 4500 : -betTL;
      return {
        id: `kupon_${rng.intRange(100, 999)}`,
        title: 'Arkadaş Grubunda Derbi / Şans Oyunu Kuponu',
        description: `Arkadaşların hafta sonu derbisi için ${betTL.toLocaleString('tr-TR')} TL'lik ortak kupon yapıyor. Katılacak mısın?`,
        category: 'sosyal',
        immediateCashDeltaKurus: 0,
        durationMonths: 0,
        choices: [
          {
            id: 'oyna',
            label: `Kupona Katıl (${betTL.toLocaleString('tr-TR')} TL Risk)`,
            description: 'Negatif beklenen değerli şans oyunu; tutarsa kazanç, tutmazsa kayıp.',
            cashDeltaKurus: toKurus(deltaTL),
            happinessDelta: win ? 6 : -6,
            socialDelta: 4,
          },
          {
            id: 'oynama',
            label: 'Kumara Para Yatırmam (+2 Okuryazarlık)',
            description: 'Paranı ve finansal disiplinini korursun.',
            financialLiteracyDelta: 2,
          },
        ],
      };
    },
  },
];

function buildDailyLifeEvent(rng: SeededRNG, economy: MacroEconomyState): GameEvent {
  const kind = categorical(rng, [
    { value: 'fatura', weight: 32 },
    { value: 'iade', weight: 24 },
    { value: 'market_zammi', weight: 24 },
    { value: 'indirim_firsati', weight: 20 },
  ]);

  if (kind === 'fatura') {
    const amtTL = rng.intRange(1400, 3900);
    return {
      id: `surpriz_fatura_${rng.intRange(100, 999)}`,
      title: 'Yüksek Doğalgaz / Elektrik Faturası',
      description: `Mevsimsel tüketim ve tarife farkı nedeniyle bu ay ${amtTL.toLocaleString('tr-TR')} TL ek fatura geldi.`,
      category: 'ekonomi',
      immediateCashDeltaKurus: -toKurus(amtTL),
      durationMonths: 0,
      choices: [],
    };
  }
  if (kind === 'iade') {
    const amtTL = rng.intRange(1200, 3800);
    return {
      id: `vergi_iadesi_${rng.intRange(100, 999)}`,
      title: 'Kampanya / Geri Ödeme İadesi',
      description: `Önceki harcamalarından ve otomatik ödemelerinden ${amtTL.toLocaleString('tr-TR')} TL nakit iade hesabına yattı.`,
      category: 'ekonomi',
      immediateCashDeltaKurus: toKurus(amtTL),
      durationMonths: 0,
      choices: [],
    };
  }
  if (kind === 'market_zammi') {
    const extraTL = economy.regime === 'enflasyonist' ? rng.intRange(900, 1800) : rng.intRange(400, 900);
    return {
      id: `market_zam_${rng.intRange(100, 999)}`,
      title: 'Market & Ulaşım Fiyat Güncellemesi',
      description: `Temel gıda ve ulaşım kalemlerindeki fiyat artışları bu ay bütçene ${extraTL.toLocaleString('tr-TR')} TL ek yük getirdi.`,
      category: 'ekonomi',
      immediateCashDeltaKurus: 0,
      durationMonths: 0,
      choices: [
        {
          id: 'kabullen',
          label: `Bütçeden Karşıla (-${extraTL.toLocaleString('tr-TR')} TL)`,
          description: 'Bu ay ek harcama olarak yansır.',
          cashDeltaKurus: -toKurus(extraTL),
        },
        {
          id: 'kis',
          label: 'Dışarıda Yemeyi Kıs (Nakit Kaybı Yok)',
          description: 'Harcama disiplinini koruyarak zammı dengeledin (+1 finansal okuryazarlık).',
          financialLiteracyDelta: 1,
        },
      ],
    };
  }

  const bulkTL = rng.intRange(2500, 4500);
  return {
    id: `indirim_${rng.intRange(100, 999)}`,
    title: 'Toptan Temel İhtiyaç Kampanyası',
    description: `Temel gıda ve temizlik ürünlerinde %30 indirim var. Şimdi ${bulkTL.toLocaleString('tr-TR')} TL stok yaparsan aylık sabit giderin 350 TL düşer.`,
    category: 'firsat',
    immediateCashDeltaKurus: 0,
    durationMonths: 0,
    choices: [
      {
        id: 'stokla',
        label: `Stok Yap (-${bulkTL.toLocaleString('tr-TR')} TL, -350 TL/ay gider)`,
        description: 'Enflasyona karşı önceden alım yaparak aylık giderini azalt.',
        cashDeltaKurus: -toKurus(bulkTL),
        monthlyExpenseDeltaKurus: -toKurus(350),
      },
      {
        id: 'alma',
        label: 'Nakitimi Koru',
        description: 'Ek harcama yapma.',
      },
    ],
  };
}

/**
 * Bu ay gerçekleşecek rastgele olayları üretir.
 * Hızlı modda 1-2, Gerçekçi modda 1-3 olay ile her ay canlı ve karar odaklı bir akış sunar.
 */
export function generateMonthlyEvents(
  rng: SeededRNG,
  character: CharacterProfile,
  finance: FinancialState,
  economy: MacroEconomyState,
  mode: GameMode
): GameEvent[] {
  const maxEvents = mode === 'realistic' ? 3 : 2;
  const intensityMultiplier = mode === 'realistic' ? 1.35 : 1.15;

  // Uygun olayları deterministik olarak karıştır (baştaki olayların baskın olmasını önler)
  const eligible = EVENT_CATALOG.filter((ev) => ev.isEligible(character, finance));
  for (let i = eligible.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    const tmp = eligible[i];
    const swap = eligible[j];
    if (tmp && swap) {
      eligible[i] = swap;
      eligible[j] = tmp;
    }
  }

  const triggered: GameEvent[] = [];

  for (const def of eligible) {
    if (triggered.length >= maxEvents) break;
    const p = Math.min(0.65, def.baseProbability(character, finance, economy) * intensityMultiplier);
    if (bernoulli(rng, p)) {
      triggered.push(def.build(rng, character, finance, economy));
    }
  }

  // Poisson ile günlük yaşam sürprizi veya hiç olay çıkmadıysa garanti canlılık olayı
  const surpriseCount = poisson(rng, mode === 'realistic' ? 0.35 : 0.25);
  if (
    triggered.length === 0 ||
    (surpriseCount > 0 && triggered.length < maxEvents)
  ) {
    triggered.push(buildDailyLifeEvent(rng, economy));
  }

  return triggered;
}

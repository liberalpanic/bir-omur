import type { SimulationState } from '../../types/index.ts';
import { calculateCreditUtilization } from '../finance/creditCard.ts';
import { calculateDefaultProbability } from '../credit/creditScore.ts';
import { calculateDTI, calculateNetWorth, estimateGrossFromNet } from '../finance/math.ts';
import { SeededRNG } from '../random/prng.ts';

export interface CharacterTrait {
  label: string;
  tone: 'good' | 'warn' | 'bad' | 'neutral';
}

export interface CharacterStory {
  headline: string;
  paragraphs: string[];
  traits: CharacterTrait[];
  challenges: string[];
  difficulty: { label: string; level: 1 | 2 | 3 | 4 | 5 };
}

const CITY_FLAVOR: Record<string, string[]> = {
  istanbul: ['Boğaz trafiğinde sabah yarısını geçiriyor.', 'İstanbul’un kira baskısı her ay hissediliyor.'],
  ankara: ['Ankara’nın sakin ama pahalılaşan mahallelerinden birinde yaşıyor.', 'Hafta sonları Kızılay’da vakit geçirmeyi seviyor.'],
  izmir: ['Kordon’da yürümek tek lüksü; ama kira her yıl artıyor.', 'İzmir’in ılıman havası, harcama iştahını da açıyor.'],
  bursa: ['Bursa’da sanayi ve üniversite arasında dengeli bir hayat sürüyor.', 'Uludağ’a kaçamak yapmak en büyük hayali.'],
  antalya: ['Antalya’da sezonluk dalgalanmalar bütçesini etkiliyor.', 'Turizm sezonu bitince nakit akışı sıkışabiliyor.'],
  eskisehir: ['Eskişehir’de öğrenci enerjisi ve makul fiyatlar var.', 'Porsuk kenarında yaşamak göreceli olarak ucuz.'],
  zonguldak: ['Zonguldak’ta yaşam maliyeti düşük ama fırsatlar sınırlı.', 'Madenci kasabasının dayanışma kültürüyle büyüdü.'],
};

const HABIT_LINES = {
  high: 'Harcamalarını büyük ölçüde kontrol altında tutar; ay sonunu nadiren sıkışarak getirir.',
  mid: 'Bazen planlı, bazen anlık harcama yapar; ay sonu hesabı çoğu zaman tutar.',
  low: 'Anlık harcamalara yenik düşer; "bu ay da bir şekilde çıkar" diye düşünür.',
};

export function generateCharacterStory(sim: SimulationState): CharacterStory {
  const { character: c, finance: f, goal } = sim;
  const rng = new SeededRNG(c.avatarSeed);

  const cityLine = rng.pick(CITY_FLAVOR[c.city] ?? ['Şehrin temposuna ayak uydurmaya çalışıyor.']);
  const totalDebt =
    f.loans.reduce((s, l) => s + l.remainingPrincipalKurus, 0) + f.creditCard.balanceKurus;
  const investments =
    f.investments.mevduatKurus + f.investments.hisseKurus + f.investments.altinDovizKurus;
  const netWorth = calculateNetWorth(f.cashKurus, investments, totalDebt);
  const gross = estimateGrossFromNet(f.monthlyNetSalaryKurus);
  const monthlyDebt = f.loans.reduce((s, l) => s + l.monthlyPaymentKurus, 0);
  const dti = calculateDTI(monthlyDebt, gross);
  const util = calculateCreditUtilization(f.creditCard);
  const pd = calculateDefaultProbability(f);
  const monthlyIncome = f.monthlyNetSalaryKurus + f.monthlySideIncomeKurus;
  const monthlyFixed = f.baseMonthlyExpensesKurus + f.rentKurus + monthlyDebt;

  const paragraphs: string[] = [];

  // Kimlik
  const family =
    c.maritalStatus === 'evli'
      ? c.childrenCount > 0
        ? `${c.childrenCount} çocuğu olan evli bir ebeveyn`
        : 'evli ve çocuksuz'
      : 'bekar';
  paragraphs.push(
    `${c.name}, ${c.ageYears} yaşında, ${c.cityName}’da yaşayan ${family} bir ${c.occupationTitle.toLowerCase()}. ${cityLine}`
  );

  // İş / gelir
  if (c.occupation === 'issiz') {
    paragraphs.push('Şu an bir işi yok. Birikimi ve sabrı tükenmeden yeni bir iş bulması gerekiyor.');
  } else if (c.occupation === 'ogrenci') {
    paragraphs.push('Hem okuyor hem de ailesinin desteği ve küçük gelirlerle ayakta durmaya çalışıyor.');
  } else {
    paragraphs.push(
      `Aylık net geliri yaklaşık ${Math.round(monthlyIncome / 100).toLocaleString('tr-TR')} TL; sabit giderleri ve taksitleri bunun ${
        monthlyIncome > 0 ? Math.round((monthlyFixed / monthlyIncome) * 100) : 100
      }%’ine denk geliyor.`
    );
  }

  // Alışkanlık
  paragraphs.push(
    c.spendingDiscipline >= 65 ? HABIT_LINES.high : c.spendingDiscipline >= 45 ? HABIT_LINES.mid : HABIT_LINES.low
  );

  // Borç hikâyesi
  if (f.loans.length > 0) {
    const l = f.loans[0]!;
    paragraphs.push(
      `Geçmişte aldığı ${l.name.toLowerCase()} hâlâ sürüyor: ${l.remainingMonths} ay daha taksit ödeyecek.`
    );
  } else if (f.creditCard.balanceKurus > 0) {
    paragraphs.push('Kredi kartında devreden bir borç var; her ay faiz sessizce işliyor.');
  } else {
    paragraphs.push('Üzerinde ciddi bir borç yükü yok — bu, hamle yapabilmesi için iyi bir başlangıç.');
  }

  // Özellikler
  const traits: CharacterTrait[] = [
    c.financialLiteracy >= 60
      ? { label: 'Finansal bilinci yüksek', tone: 'good' }
      : c.financialLiteracy >= 40
        ? { label: 'Finansal bilinci orta', tone: 'neutral' }
        : { label: 'Finansal bilinci düşük', tone: 'warn' },
    c.spendingDiscipline >= 65
      ? { label: 'Disiplinli harcayıcı', tone: 'good' }
      : c.spendingDiscipline < 45
        ? { label: 'Dürtüsel harcayıcı', tone: 'warn' }
        : { label: 'Dengeli harcayıcı', tone: 'neutral' },
    c.riskTolerance === 'yuksek'
      ? { label: 'Risk sever', tone: 'warn' }
      : c.riskTolerance === 'dusuk'
        ? { label: 'Temkinli', tone: 'neutral' }
        : { label: 'Ölçülü risk alır', tone: 'neutral' },
  ];
  if (c.hasCar) traits.push({ label: 'Araç sahibi (bakım riski)', tone: 'warn' });
  if (c.housingStatus === 'ev_sahibi') traits.push({ label: 'Ev sahibi', tone: 'good' });
  if (c.housingStatus === 'kira') traits.push({ label: 'Kiracı (kira artışı riski)', tone: 'warn' });
  if (f.creditScore >= 1400) traits.push({ label: 'Güçlü kredi geçmişi', tone: 'good' });
  else if (f.creditScore < 1000) traits.push({ label: 'Zayıf kredi geçmişi', tone: 'bad' });

  // Zorluklar
  const challenges: string[] = [];
  if (f.cashKurus < monthlyFixed) challenges.push('Nakit, tek aylık sabit giderleri bile karşılamıyor.');
  if (util > 0.4) challenges.push(`Kredi kartı kullanım oranı %${Math.round(util * 100)} — skoru aşağı çekiyor.`);
  if (dti > 0.3) challenges.push(`Borç/gelir oranı (DTI) %${Math.round(dti * 100)} ile yüksek.`);
  if (monthlyIncome === 0) challenges.push('Düzenli maaş geliri yok.');
  if (c.childrenCount > 0) challenges.push('Çocuk giderleri bütçeyi baskılıyor.');
  if (challenges.length === 0) challenges.push('Belirgin bir kriz yok; asıl risk beklenmedik olaylar.');

  // Zorluk derecesi
  let score = 0;
  if (netWorth < 0) score += 2;
  if (pd > 0.1) score += 1;
  if (dti > 0.3) score += 1;
  if (monthlyIncome === 0) score += 2;
  if (f.cashKurus < monthlyFixed) score += 1;
  const level = Math.max(1, Math.min(5, 1 + score)) as 1 | 2 | 3 | 4 | 5;
  const labels = ['', 'Rahat', 'Kolay', 'Orta', 'Zor', 'Çok Zor'];

  return {
    headline: `${c.name} — ${goal.title}`,
    paragraphs,
    traits,
    challenges,
    difficulty: { label: labels[level] ?? 'Orta', level },
  };
}

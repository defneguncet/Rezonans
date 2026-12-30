// Ses tiplerinin yaklaşık aralıkları (MIDI numarası)
// 40 = E2, 45 = A2, 48 = C3, 53 = F3, 57 = A3, 60 = C4 ...
export const VOICE_TYPES = [
  { name: 'Bas', desc: 'En kalın erkek sesi', low: 40, high: 64 }, // E2 – E4
  { name: 'Bariton', desc: 'Erkeklerin çoğu', low: 45, high: 69 }, // A2 – A4
  { name: 'Tenor', desc: 'İnce erkek sesi', low: 48, high: 72 }, // C3 – C5
  { name: 'Alto', desc: 'Kalın kadın sesi', low: 53, high: 77 }, // F3 – F5
  { name: 'Mezzo-soprano', desc: 'Kadınların çoğu', low: 57, high: 81 }, // A3 – A5
  { name: 'Soprano', desc: 'İnce kadın sesi', low: 60, high: 84 }, // C4 – C6
];

// Kullanıcının aralığının ortasına en yakın ses tipi (bütün bilgisiyle)
export function voiceTypeOf(low, high) {
  const mid = (low + high) / 2;
  let best = VOICE_TYPES[0];
  for (const t of VOICE_TYPES) {
    const tMid = (t.low + t.high) / 2;
    if (Math.abs(tMid - mid) < Math.abs((best.low + best.high) / 2 - mid)) best = t;
  }
  return best;
}

// Sadece adı: "Tenor"
export function classifyVoice(low, high) {
  return voiceTypeOf(low, high).name;
}

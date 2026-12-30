// Şarkının kullanıcıya uygunluğunu müzik bilmeyen birinin anlayacağı dille anlatır.
// Hem şarkı listesi hem şarkı ayrıntı ekranı kullanır.

export function shiftText(shift) {
  const n = Math.abs(shift);
  if (shift < 0) return `tonu ${n} adım düşürürsen (karaokede −${n})`;
  return `tonu ${n} adım yükseltirsen (karaokede +${n})`;
}

// short: listede görünen kısa hali, long: ayrıntı ekranındaki açıklama
export function fitInfo(song) {
  if (song.fit === 'rahat') {
    return {
      kind: 'good',
      short: 'Rahat söylersin',
      long: 'Orijinal tonda rahat söylersin. Şarkının bütün notaları rahat bölgende.',
    };
  }
  if (song.fit === 'rahat-kaydir') {
    return {
      kind: 'good',
      short: `Rahat · karaokede ${song.shift > 0 ? '+' : '−'}${Math.abs(song.shift)}`,
      long: `Rahat söylersin, ${shiftText(song.shift)}. Orijinal tonda biraz ${song.shift < 0 ? 'tiz' : 'pes'} kalır.`,
    };
  }
  if (song.fit === 'zorlayici') {
    return {
      kind: 'warn',
      short: 'Biraz zorlayabilir',
      long:
        song.shift === 0
          ? 'Biraz zorlayabilir: notalar ses aralığına sığıyor ama bazıları rahat bölgenin dışında.'
          : `Biraz zorlayabilir; ${shiftText(song.shift)} daha kolay olur.`,
    };
  }
  return {
    kind: 'bad',
    short: 'Sana uymuyor',
    long: `Sana uymuyor: ton değiştirsen bile ses aralığına ${song.gap} yarım ses sığmıyor.`,
  };
}

export const RATINGS = [
  { value: 'rahat', label: 'Rahattı' },
  { value: 'tiz', label: 'Tizde zorlandım' },
  { value: 'pes', label: 'Peste zorlandım' },
];

// "C" + "major" → "Do majör (C)"
const NOTE_TR = {
  C: 'Do',
  'C#': 'Do diyez',
  Db: 'Re bemol',
  D: 'Re',
  'D#': 'Re diyez',
  Eb: 'Mi bemol',
  E: 'Mi',
  F: 'Fa',
  'F#': 'Fa diyez',
  Gb: 'Sol bemol',
  G: 'Sol',
  'G#': 'Sol diyez',
  Ab: 'La bemol',
  A: 'La',
  'A#': 'La diyez',
  Bb: 'Si bemol',
  B: 'Si',
};
export function keyText(key, mode) {
  if (!key) return null;
  const m = mode === 'minor' ? 'minör' : mode === 'major' ? 'majör' : '';
  return `${NOTE_TR[key] ?? key} ${m} (${key}${mode === 'minor' ? 'm' : ''})`.replace('  ', ' ');
}

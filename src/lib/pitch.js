export const SAMPLE_RATE = 44100;
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// İnsan sesinin temel frekans aralığı
const MIN_FREQ = 60;
const MAX_FREQ = 1100;

// ---------- 1) Alçak geçiren filtre ----------
// Telefon mikrofonu sürekli ~18.000 Hz'lik bir cızırtı alıyor. Ses kısıkken
// nota bulucu bu cızırtıyı sesin yerine yakalıyordu, ses yüksekken bile
// notayı yaklaşık bir yarım ses kaydırıyordu. Bu filtre 1500 Hz'in üstünü
// (cızırtıyı) siler, insan sesine dokunmaz.
function lowPass(input, cutoff = 1500) {
  const w0 = (2 * Math.PI * cutoff) / SAMPLE_RATE;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / Math.SQRT2;
  const a0 = 1 + alpha;
  const b0 = (1 - cos) / 2 / a0;
  const b1 = (1 - cos) / a0;
  const b2 = b0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;

  const out = new Float32Array(input.length);
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x = input[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    out[i] = y;
  }
  return out;
}

// ---------- 2) Nota bulucu (YIN algoritması) ----------
// Sesin kendini kaç örnekte bir tekrar ettiğini (periyodunu) arar.
// Hazır kütüphane her periyodu deniyordu, bu sürüm sadece insan sesi
// aralığındaki (60–1100 Hz) periyotlara bakıyor.
function detectPitch(buf, threshold = 0.15) {
  const minTau = Math.floor(SAMPLE_RATE / MAX_FREQ);
  const maxTau = Math.min(Math.ceil(SAMPLE_RATE / MIN_FREQ), Math.floor(buf.length / 2));
  const W = buf.length - maxTau;

  // Farka bak: ses tau örnek sonra kendine ne kadar benziyor?
  const d = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < W; i++) {
      const x = buf[i] - buf[i + tau];
      sum += x * x;
    }
    d[tau] = sum;
  }

  // Normalleştir (YIN'in "cumulative mean normalized difference" adımı)
  const cmnd = new Float32Array(maxTau + 1);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    running += d[tau];
    cmnd[tau] = running === 0 ? 1 : (d[tau] * tau) / running;
  }

  // Eşiğin altına inen ilk çukuru bul
  let tau = -1;
  for (let t = minTau; t <= maxTau; t++) {
    if (cmnd[t] < threshold) {
      while (t + 1 <= maxTau && cmnd[t + 1] < cmnd[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) return null;

  // Komşu değerlerle daha hassas konum (parabolik ara değer)
  let better = tau;
  if (tau > 1 && tau < maxTau) {
    const a = cmnd[tau - 1],
      b = cmnd[tau],
      c = cmnd[tau + 1];
    const den = a + c - 2 * b;
    if (den !== 0) better = tau + (a - c) / (2 * den);
  }
  return SAMPLE_RATE / better;
}

// Gelen ses verisini (base64, 16-bit) -1..1 arası sayılara çevirir
export function toFloat32(data) {
  if (typeof data !== 'string') return data;
  const bin = atob(data);
  const n = Math.floor(bin.length / 2);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
    if (v >= 0x8000) v -= 0x10000;
    out[i] = v / 32768;
  }
  return out;
}

export function rms(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

// Frekans -> MIDI numarası (A4 = 440 Hz = 69)
export function freqToMidi(freq) {
  return 69 + 12 * Math.log2(freq / 440);
}

// MIDI -> nota adı (ör. 57 -> "A3")
// Nota gösterimi: 'harf' = C4, F#4 · 'solfej' = Do4, Fa#4 (Ayarlar'dan seçilir, bütün ekranlar uyar)
let noteStyle = 'harf';
export function setNoteStyle(style) {
  noteStyle = style;
}

// Her zaman harfle: 48 → "C3"
export function midiToLetter(midi) {
  const m = Math.round(midi);
  return NOTE_NAMES[m % 12] + (Math.floor(m / 12) - 1);
}

// Her zaman Do–Re–Mi ile: 48 → "Do3", 66 → "Fa#4"
const SOLFEGE = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
export function midiToSolfege(midi) {
  const m = Math.round(midi);
  return SOLFEGE[m % 12] + (Math.floor(m / 12) - 1);
}

// Ekranlarda kullanılan: seçili gösterime göre
export function midiToName(midi) {
  return noteStyle === 'solfej' ? midiToSolfege(midi) : midiToLetter(midi);
}

export function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

// Bir ses parçasını analiz eder: nota bulursa MIDI değerini döndürür
export function analyzeChunk(samples) {
  const level = rms(samples);
  // Sadece neredeyse tam sessizliği atla. Cızırtıyı ses seviyesiyle değil,
  // aşağıdaki filtreyle ayıklıyoruz; böylece uzaktan gelen kısık ses de ölçülür.
  if (level < 0.003) return null; // çok sessiz
  // Filtreyi tüm parçaya uygula, sonra son 2048 örneğe bak
  // (filtrenin başlangıçtaki oturma süresi böylece hesaba girmez)
  const filtered = lowPass(lowPass(samples));
  const win = filtered.length > 2048 ? filtered.slice(filtered.length - 2048) : filtered;
  const f = detectPitch(win);
  if (!f || f < MIN_FREQ || f > MAX_FREQ) return null; // insan sesi aralığı dışında
  return freqToMidi(f);
}

// ---------- Rahatlık testi: doğru mu söyledi? ----------

// Doğru: yarım sesten az sapma. Yakın: bir buçuk yarım sese kadar (süre bozulmaz ama ilerlemez)
export const TOLERANCE = { good: 60, close: 150 };

// Söylenen nota hedeften kaç cent uzakta? (1 yarım ton = 100 cent)
export function centsOff(sungMidi, targetMidi) {
  return (sungMidi - targetMidi) * 100;
}

export function judgePitch(sungMidi, targetMidi) {
  const cents = centsOff(sungMidi, targetMidi);
  const abs = Math.abs(cents);

  // Oktav hatası: kaç oktav uzakta olduğunu bul, onu çıkarınca nota tutuyor mu?
  const octaves = Math.round(cents / 1200);
  const octaveError = octaves !== 0 && Math.abs(cents - octaves * 1200) <= TOLERANCE.good;

  let status = 'far';
  if (abs <= TOLERANCE.good) status = 'good';
  else if (abs <= TOLERANCE.close) status = 'close';

  let direction = null;
  if (status !== 'good') direction = cents < 0 ? 'higher' : 'lower';

  return { status, cents, direction, octaveError };
}

// Ekranda gösterilecek mesaj
export function pitchMessage(r) {
  if (r.status === 'good') {
    return { title: 'Harika, böyle devam et!', sub: 'Tam hedeftesin. Sesini biraz daha böyle tut.' };
  }
  if (r.octaveError) {
    return r.direction === 'higher'
      ? { title: 'Doğru nota, ama çok kalın', sub: 'Aynı sesi daha ince söylemeyi dene.' }
      : { title: 'Doğru nota, ama çok ince', sub: 'Aynı sesi daha kalın söylemeyi dene.' };
  }
  if (r.status === 'close') {
    return r.direction === 'higher'
      ? { title: 'Biraz daha ince söyle', sub: 'Çok yaklaştın! Sesini hafifçe yükselt.' }
      : { title: 'Biraz daha kalın söyle', sub: 'Çok yaklaştın! Sesini hafifçe alçalt.' };
  }
  return r.direction === 'higher'
    ? { title: 'Çok kalın kaldı', sub: 'Notayı bir kez daha dinlemek ister misin?' }
    : { title: 'Çok ince kaçtı', sub: 'Notayı bir kez daha dinlemek ister misin?' };
}

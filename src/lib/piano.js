import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { File, Paths } from 'expo-file-system';

const RATE = 22050; // örnekleme hızı (saniyedeki ses örneği)
export const NOTE_SECONDS = 1.6; // her notanın çalma süresi

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12); // A4 = 440 Hz
}

// Piyanoya benzeyen bir ses üretir: temel frekans + üst harmonikler.
// Tuşa basınca olduğu gibi ses hızlıca başlar ve yavaşça söner.
function synthPiano(midi) {
  const f0 = midiToFreq(midi);
  const n = Math.floor(RATE * NOTE_SECONDS);
  const samples = new Float32Array(n);
  const harmonics = [1, 0.6, 0.35, 0.2, 0.12, 0.07]; // üst harmoniklerin gücü
  let peak = 0;

  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const attack = Math.min(1, t / 0.005); // 5 ms'de başla
    const release = Math.min(1, (NOTE_SECONDS - t) / 0.08); // sonda tıklamasın
    let v = 0;
    for (let h = 0; h < harmonics.length; h++) {
      const k = h + 1;
      // Gerçek piyano tellerindeki gibi üst harmonikler hafif tiz kayar
      const f = f0 * k * Math.sqrt(1 + 0.0004 * k * k);
      if (f > RATE / 2) break;
      v += harmonics[h] * Math.exp(-t * (1.5 + h * 1.2)) * Math.sin(2 * Math.PI * f * t);
    }
    v *= attack * release;
    samples[i] = v;
    if (Math.abs(v) > peak) peak = Math.abs(v);
  }

  // 16-bit mono WAV dosyası oluştur
  const buf = new ArrayBuffer(44 + n * 2);
  const dv = new DataView(buf);
  const text = (offset, s) => {
    for (let i = 0; i < s.length; i++) dv.setUint8(offset + i, s.charCodeAt(i));
  };
  text(0, 'RIFF');
  dv.setUint32(4, 36 + n * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, RATE, true);
  dv.setUint32(28, RATE * 2, true);
  dv.setUint16(32, 2, true);
  dv.setUint16(34, 16, true);
  text(36, 'data');
  dv.setUint32(40, n * 2, true);
  const gain = 0.8 / (peak || 1);
  for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.round(samples[i] * gain * 32767), true);
  return new Uint8Array(buf);
}

// Her nota bir kez üretilip telefonun önbelleğine kaydedilir
function noteFile(midi) {
  const file = new File(Paths.cache, `piyano-v1-${midi}.wav`);
  if (!file.exists) {
    file.create();
    file.writeSync(synthPiano(midi));
  }
  return file;
}

let player = null;

export async function playNote(midi) {
  await setAudioModeAsync({ playsInSilentMode: true }); // telefon sessizdeyken de çalsın
  stopNote();
  player = createAudioPlayer(noteFile(midi).uri);
  player.play();
}

export function stopNote() {
  if (!player) return;
  player.pause();
  player.remove();
  player = null;
}

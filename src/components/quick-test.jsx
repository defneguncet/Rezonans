import { F } from '@/components/bento';
// Hızlı test: kullanıcı önce çıkarabildiği en kalın, sonra en ince sesi çıkarır.
// Piyano yok, hedef nota yok. Ses aralığını bulur (rahat aralığı bulmaz).
import { useAudioRecorder } from '@siteed/expo-audio-studio';
import { useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { saveResult } from '@/db/data';
import { useAppTheme, useStyles } from '@/hooks/use-app-theme';
import { analyzeChunk, median, midiToName, SAMPLE_RATE, toFloat32 } from '@/lib/pitch';
import { classifyVoice } from '@/lib/voice';

// ---------- Ayarlar ----------
const CHUNK_MS = 100; // mikrofondan her parça 100 ms
const MAX_MS = 10000; // her aşama en fazla 10 sn
const RUN_CHUNKS = 3; // bir sesin sayılması için en az 0,3 sn aynı notada kalmalı
const MIN_NOTE = 36; // C2
const MAX_NOTE = 84; // C6
const MIN_SPAN = 5; // bundan dar çıkan aralık büyük ihtimalle hatalı ölçüm

export default function QuickTest({ onExit }) {
  const styles = useStyles(makeStyles);
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { startRecording, stopRecording } = useAudioRecorder();

  const [phase, setPhase] = useState('introLow');
  const [now, setNow] = useState(null); // şu an duyulan nota
  const [best, setBest] = useState(null); // bu aşamada bulunan en uç nota
  const [elapsed, setElapsed] = useState(0);
  const [low, setLow] = useState(null);
  const [high, setHigh] = useState(null);
  const [saveState, setSaveState] = useState(null);
  const [micError, setMicError] = useState('');

  const phaseRef = useRef('introLow');
  const run = useRef([]); // şu an süren, aynı notada kalan ölçümler
  const recent = useRef([]); // ekranda göstermek için son ölçümler
  const bestRef = useRef(null);

  const go = p => {
    phaseRef.current = p;
    setPhase(p);
  };

  // Ekrandan çıkınca kaydı durdur
  useEffect(
    () => () => {
      stopRecording().catch(() => {});
    },
    [],
  );

  // Bir ses en az 0,3 sn aynı notada kaldıysa sayılır; böylece tek tük hatalı ölçümler aralığı bozmaz
  const commitRun = () => {
    if (run.current.length >= RUN_CHUNKS) {
      const note = Math.round(median(run.current));
      if (note >= MIN_NOTE && note <= MAX_NOTE) {
        const isLow = phaseRef.current === 'low';
        const b = bestRef.current;
        if (b === null || (isLow ? note < b : note > b)) {
          bestRef.current = note;
          setBest(note);
        }
      }
    }
    run.current = [];
  };

  const handleChunk = data => {
    const p = phaseRef.current;
    if (p !== 'low' && p !== 'high') return;
    const midi = analyzeChunk(toFloat32(data));
    if (midi === null) {
      commitRun();
      return;
    } // sessizlik: süren sesi bitir

    recent.current.push(midi);
    if (recent.current.length > 3) recent.current.shift();
    setNow(median(recent.current));

    // Önceki ölçümlerle aynı notadaysa (±1 yarım ses) aynı sese devam ediyor
    if (run.current.length && Math.abs(midi - median(run.current)) > 1) commitRun();
    run.current.push(midi);
    if (run.current.length >= RUN_CHUNKS) {
      // Uzun tutulan seste de en uç notayı hemen göster
      const note = Math.round(median(run.current));
      const isLow = p === 'low';
      const b = bestRef.current;
      if (note >= MIN_NOTE && note <= MAX_NOTE && (b === null || (isLow ? note < b : note > b))) {
        bestRef.current = note;
        setBest(note);
      }
    }
  };

  // ---------- Dinleme aşaması ----------
  useEffect(() => {
    if (phase !== 'low' && phase !== 'high') return;
    let active = true;
    run.current = [];
    recent.current = [];
    bestRef.current = null;
    setBest(null);
    setNow(null);
    setElapsed(0);

    (async () => {
      const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        setMicError('Mikrofon izni gerekli');
        return;
      }
      await startRecording({
        sampleRate: SAMPLE_RATE,
        channels: 1,
        encoding: 'pcm_16bit',
        interval: CHUNK_MS,
        onAudioStream: async event => {
          if (active) handleChunk(event.data);
        },
      });
      if (!active) stopRecording().catch(() => {});
    })();

    const started = Date.now();
    const tick = setInterval(() => setElapsed(Date.now() - started), 200);
    const timeout = setTimeout(() => {
      if (active) finishPhase();
    }, MAX_MS);

    return () => {
      active = false;
      clearInterval(tick);
      clearTimeout(timeout);
      stopRecording().catch(() => {});
    };
  }, [phase]);

  const finishPhase = () => {
    commitRun();
    stopRecording().catch(() => {});
    if (phaseRef.current === 'low') {
      setLow(bestRef.current);
      go('introHigh');
    } else if (phaseRef.current === 'high') {
      setHigh(bestRef.current);
      go('done');
    }
  };

  // ---------- Sonuç ----------
  const valid = low !== null && high !== null && high - low >= MIN_SPAN;

  useEffect(() => {
    if (phase !== 'done' || !valid) return;
    setSaveState('saving');
    saveResult({ low: low, high: high })
      .then(() => setSaveState('saved'))
      .catch(e => {
        console.log('Sonuç kaydedilemedi:', e);
        setSaveState('error');
      });
  }, [phase]);

  const restart = () => {
    setLow(null);
    setHigh(null);
    setSaveState(null);
    go('introLow');
  };

  const exit = () => {
    stopRecording().catch(() => {});
    onExit();
  };

  // ---------- Ekranlar ----------
  const container = [styles.container, { paddingTop: insets.top + 16 }];
  const isLow = phase === 'introLow' || phase === 'low';

  const header = (
    <View style={styles.header}>
      <Pressable style={styles.back} onPress={exit} accessibilityLabel="Geri">
        <Text style={styles.backText}>‹</Text>
      </Pressable>
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={styles.headerTitle}>
          {phase === 'done' ? 'Sonuç' : isLow ? 'Adım 1 / 2 · En kalın ses' : 'Adım 2 / 2 · En ince ses'}
        </Text>
        <View style={styles.track}>
          <View style={[styles.trackFill, { width: phase === 'done' ? '100%' : isLow ? '35%' : '75%' }]} />
        </View>
      </View>
    </View>
  );

  if (phase === 'introLow' || phase === 'introHigh') {
    return (
      <View style={container}>
        {header}
        <View style={styles.center}>
          <View style={styles.speaker}>
            <Text style={styles.speakerIcon}>{isLow ? '↓' : '↑'}</Text>
          </View>
          <Text style={styles.title}>{isLow ? 'En kalın sesini çıkar' : 'En ince sesini çıkar'}</Text>
          <Text style={styles.body}>
            {isLow
              ? '“Başla”ya bas, sonra “aaa” diyerek sesini yavaş yavaş inebildiğin kadar kalınlaştır. En alttaki sesi bir an tut.'
              : '“Başla”ya bas, sonra “aaa” ya da “iii” diyerek sesini yavaş yavaş çıkabildiğin kadar incelt. İnce, kafadan gelen ses de olur. Acıtacak kadar zorlama.'}
          </Text>
          {phase === 'introHigh' && low !== null && (
            <Text style={styles.muted}>En kalın sesin: {midiToName(low)}</Text>
          )}
          {phase === 'introHigh' && low === null && (
            <Text style={styles.error}>Kalın sesini duyamadım. Sonuçta tekrar deneyebilirsin.</Text>
          )}
        </View>
        <Pressable style={styles.button} onPress={() => go(isLow ? 'low' : 'high')}>
          <Text style={styles.buttonText}>Başla</Text>
        </Pressable>
      </View>
    );
  }

  if (phase === 'low' || phase === 'high') {
    const left = Math.max(0, Math.ceil((MAX_MS - elapsed) / 1000));
    return (
      <View style={container}>
        {header}
        <View style={styles.center}>
          <Text style={styles.small}>Şu an</Text>
          <Text style={styles.now}>{now !== null ? midiToName(Math.round(now)) : '…'}</Text>
          <View style={styles.bestCard}>
            <Text style={styles.small}>{isLow ? 'Bulduğum en kalın ses' : 'Bulduğum en ince ses'}</Text>
            <Text style={[styles.best, { color: best !== null ? theme.accentLight : theme.textMuted }]}>
              {best !== null ? midiToName(best) : '—'}
            </Text>
          </View>
          <Text style={styles.body}>
            {isLow ? 'Daha da kalınlaştırabilir misin?' : 'Biraz daha inceltebilir misin?'}
          </Text>
          <Text style={styles.muted}>{left} sn kaldı</Text>
          {micError ? <Text style={styles.error}>{micError}</Text> : null}
        </View>
        <Pressable style={styles.button} onPress={finishPhase}>
          <Text style={styles.buttonText}>{best !== null ? 'Bitti' : 'Atla'}</Text>
        </Pressable>
      </View>
    );
  }

  // Sonuç
  return (
    <View style={container}>
      {header}
      <View style={styles.center}>
        {valid ? (
          <>
            <Text style={styles.small}>Ses aralığın</Text>
            <Text style={styles.now}>
              {midiToName(low)} – {midiToName(high)}
            </Text>
            <Text style={styles.body}>
              {high - low} yarım ses (yaklaşık {((high - low) / 12).toFixed(1)} oktav)
            </Text>
            <Text style={styles.small}>Tahmini ses tipin</Text>
            <Text style={[styles.best, { color: theme.accentLight }]}>{classifyVoice(low, high)}</Text>
            <Text style={styles.muted}>
              {saveState === 'saving'
                ? 'Kaydediliyor…'
                : saveState === 'saved'
                  ? 'Kaydedildi. Şarkılar sekmesinde önerilerin hazır.'
                  : saveState === 'error'
                    ? 'Kaydedilemedi, internet bağlantını kontrol et.'
                    : ''}
            </Text>
            <Text style={styles.muted}>
              Hızlı test rahat aralığını ölçmez. Daha isabetli öneriler için merdiven testini de yapabilirsin.
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.title}>Ölçüm tutmadı</Text>
            <Text style={styles.body}>
              {low === null || high === null
                ? 'Sesini yeterince duyamadım. Sessiz bir yerde, telefonu ağzına bir karış yakın tutarak tekrar dene.'
                : `Aralık çok dar çıktı (${midiToName(low)} – ${midiToName(high)}). Kalın seste biraz daha inip ince seste biraz daha çıkmayı dene.`}
            </Text>
          </>
        )}
      </View>
      <Pressable style={styles.button} onPress={valid ? exit : restart}>
        <Text style={styles.buttonText}>{valid ? 'Tamam' : 'Tekrar dene'}</Text>
      </Pressable>
      {valid && (
        <Pressable style={styles.outlineButton} onPress={restart}>
          <Text style={styles.outlineText}>Tekrar ölç</Text>
        </Pressable>
      )}
    </View>
  );
}

const makeStyles = t =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: t.bg, paddingHorizontal: 20, paddingBottom: 24, gap: 18 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    back: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: t.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    backText: { color: t.text, fontSize: 28, fontFamily: F.regular, lineHeight: 30, marginTop: -2 },
    headerTitle: { color: t.text, fontSize: 14, fontFamily: F.bold },
    track: { height: 6, borderRadius: 3, backgroundColor: t.track },
    trackFill: { height: 6, borderRadius: 3, backgroundColor: t.accent },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
    speaker: {
      width: 160,
      height: 160,
      borderRadius: 80,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    speakerIcon: { color: t.accentLight, fontSize: 64, fontFamily: F.regular },
    title: { color: t.text, fontSize: 26, fontFamily: F.heavy, textAlign: 'center' },
    body: { color: t.textBody, fontSize: 16, fontFamily: F.regular, lineHeight: 22, textAlign: 'center' },
    small: { color: t.textMuted, fontSize: 14, fontFamily: F.regular },
    muted: { color: t.textMuted, fontSize: 13, fontFamily: F.regular, textAlign: 'center' },
    error: { color: t.status.far.text, fontSize: 14, fontFamily: F.regular, textAlign: 'center' },
    now: { color: t.text, fontSize: 48, fontFamily: F.heavy },
    bestCard: {
      alignSelf: 'stretch',
      alignItems: 'center',
      padding: 16,
      borderRadius: 16,
      backgroundColor: t.surface,
      gap: 4,
    },
    best: { fontSize: 32, fontFamily: F.heavy },
    button: {
      height: 54,
      borderRadius: 16,
      backgroundColor: t.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonText: { color: t.onAccent, fontSize: 17, fontFamily: F.bold },
    outlineButton: {
      height: 54,
      borderRadius: 16,
      borderWidth: 1.5,
      borderColor: t.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    outlineText: { color: t.accentLight, fontSize: 16, fontFamily: F.bold },
  });

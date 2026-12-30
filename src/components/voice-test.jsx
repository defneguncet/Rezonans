import { F } from '@/components/bento';
import { useAudioRecorder } from '@siteed/expo-audio-studio';
import { useEffect, useRef, useState } from 'react';
import { Animated, PermissionsAndroid, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { saveResult } from '@/db/data';
import { useAppTheme, useStyles } from '@/hooks/use-app-theme';
import {
  analyzeChunk,
  judgePitch,
  median,
  midiToName,
  pitchMessage,
  SAMPLE_RATE,
  toFloat32,
} from '@/lib/pitch';
import { NOTE_SECONDS, playNote, stopNote } from '@/lib/piano';
import { classifyVoice } from '@/lib/voice';

// ---------- Ayarlar ----------
// Ses eğitimi almamış biri de rahatça geçebilsin diye bilerek affedici tutuldu.
const MAX_TRIES = 3; // her basamakta deneme hakkı
const HOLD_MS = 1500; // doğru sesi toplam 1,5 sn tutmak yeterli (arada kesilebilir)
const ATTEMPT_MS = 10000; // bir deneme en fazla 10 sn
const CHUNK_MS = 100; // mikrofondan her parça 100 ms
const STEP = 2; // her basamak 2 yarım ses (bir tam ses)
const WARMUP_CHUNKS = 8; // ısınmada 0,8 sn ses duymak yeterli
const MIN_NOTE = 36; // C2: bundan aşağı inmiyoruz
const MAX_NOTE = 84; // C6: bundan yukarı çıkmıyoruz

// Tutturulan notalardan ses aralığını ve rahat aralığı çıkarır
function summarize(r) {
  const reached = Object.keys(r).map(Number);
  if (reached.length === 0) return null;
  const easy = reached.filter(n => r[n] === 'rahat');
  return {
    low: Math.min(...reached),
    high: Math.max(...reached),
    comfortLow: easy.length ? Math.min(...easy) : undefined,
    comfortHigh: easy.length ? Math.max(...easy) : undefined,
  };
}

export default function VoiceTest({ onExit }) {
  const styles = useStyles(makeStyles);
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { startRecording, stopRecording } = useAudioRecorder();

  const [phase, setPhase] = useState('warmup');
  const [dir, setDir] = useState('down');
  const [target, setTarget] = useState(0);
  const [step, setStep] = useState(1); // bu yönde kaçıncı basamak
  const [tries, setTries] = useState(1); // bu basamakta kaçıncı deneme
  const [count, setCount] = useState(3); // 3-2-1 sayacı
  const [listenKey, setListenKey] = useState(0); // "tekrar dinle" için
  const [heard, setHeard] = useState(0); // ısınmada duyulan ses miktarı
  const [judge, setJudge] = useState(null);
  const [hold, setHold] = useState(0); // doğru sesi tutma süresi (ms)
  const [sung, setSung] = useState(null);
  const [ratings, setRatings] = useState({});
  const [saveState, setSaveState] = useState(null);
  const [micError, setMicError] = useState('');

  // Ses olayları ve zamanlayıcılar anlık değerleri okuyabilsin diye ref'ler
  const phaseRef = useRef('warmup');
  const dirRef = useRef('down');
  const startRef = useRef(0); // ısınmada bulunan başlangıç notası
  const targetRef = useRef(0);
  const stepRef = useRef(1);
  const triesRef = useRef(1);
  const holdRef = useRef(0);
  // Mikrofon kapanırken yenisini açmayalım: kapanma bitmeden açılırsa eski tampondaki ses
  // (ör. az önce çalan piyano notası) yeni denemeye karışıyordu
  const stopPromise = useRef(Promise.resolve());
  const micStartRef = useRef(0); // mikrofonun açıldığı an
  const ratingsRef = useRef({});
  const warmRef = useRef([]);
  const recent = useRef([]);
  const smoothRef = useRef(null);
  const ballY = useRef(new Animated.Value(0)).current;

  const go = p => {
    phaseRef.current = p;
    setPhase(p);
  };

  // Mikrofonu açar; her 100 ms'lik parçayı onChunk'a verir
  const stopMic = () => {
    stopPromise.current = stopRecording().catch(() => {});
  };

  const record = async onChunk => {
    await stopPromise.current; // önceki kayıt tamamen kapansın
    const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
      setMicError('Mikrofon izni gerekli');
      return;
    }
    micStartRef.current = Date.now();
    await startRecording({
      sampleRate: SAMPLE_RATE,
      channels: 1,
      encoding: 'pcm_16bit',
      interval: CHUNK_MS,
      onAudioStream: async event => onChunk(event.data),
    });
  };

  // Ekrandan çıkınca sesi ve kaydı durdur
  useEffect(() => {
    return () => {
      stopNote();
      stopMic();
    };
  }, []);

  // Yeni bir basamağa geç
  const moveTo = (note, d, s) => {
    targetRef.current = note;
    dirRef.current = d;
    stepRef.current = s;
    triesRef.current = 1;
    setTarget(note);
    setDir(d);
    setStep(s);
    setTries(1);
    go('listen');
  };

  // ---------- 0) Isınma: kişinin rahat sesini bul ----------
  useEffect(() => {
    if (phase !== 'warmup') return;
    let active = true;
    warmRef.current = [];
    setHeard(0);

    (async () => {
      await record(data => {
        if (active) handleWarmup(data);
      });
      if (!active) stopMic();
    })();

    return () => {
      active = false;
      stopMic();
    };
  }, [phase]);

  const handleWarmup = data => {
    if (phaseRef.current !== 'warmup') return;
    const midi = analyzeChunk(toFloat32(data));
    if (midi === null) return; // sessizlik: beklemeye devam

    warmRef.current.push(midi);
    setHeard(warmRef.current.length);

    if (warmRef.current.length >= WARMUP_CHUNKS) {
      // Duyulan seslerin ortancası başlangıç notası olur.
      // Çok uç bir değer çıkarsa makul bir aralığa çekiyoruz.
      const start = Math.min(74, Math.max(43, Math.round(median(warmRef.current))));
      startRef.current = start;
      phaseRef.current = 'listen'; // aynı anda iki kez tetiklenmesin
      stopMic();
      moveTo(start, 'down', 1);
    }
  };

  // ---------- 1) Dinle: piyano notayı çalar ----------
  useEffect(() => {
    if (phase !== 'listen') return;
    playNote(target).catch(e => console.log('Nota çalınamadı:', e));
    const t = setTimeout(() => go('countdown'), NOTE_SECONDS * 1000 + 300);
    return () => clearTimeout(t);
  }, [phase, target, listenKey]);

  // ---------- 2) 3-2-1 sayacı ----------
  useEffect(() => {
    if (phase !== 'countdown') return;
    setCount(3);
    const id = setInterval(() => setCount(c => c - 1), 1000);
    const t = setTimeout(() => go('sing'), 3000);
    return () => {
      clearInterval(id);
      clearTimeout(t);
    };
  }, [phase]);

  // ---------- 3) Söyle: mikrofonu dinle ----------
  useEffect(() => {
    if (phase !== 'sing') return;
    let active = true;
    holdRef.current = 0;
    recent.current = [];
    smoothRef.current = null;
    ballY.setValue(0);
    setHold(0);
    setJudge(null);
    setSung(null);

    (async () => {
      await record(data => {
        if (active) handleChunk(data);
      });
      if (!active) stopMic();
    })();

    // Süre dolarsa bu deneme başarısız
    const timeout = setTimeout(() => {
      if (active && phaseRef.current === 'sing') attemptFailed();
    }, ATTEMPT_MS);

    return () => {
      active = false;
      clearTimeout(timeout);
      stopMic();
    };
  }, [phase, target, tries]);

  const handleChunk = data => {
    if (phaseRef.current !== 'sing') return;
    const now = Date.now();
    // Mikrofon açıldıktan sonraki ilk 250 ms'yi sayma: tamponda kalmış eski ses olabilir
    if (now - micStartRef.current < 250) return;
    const midi = analyzeChunk(toFloat32(data));

    // Ses yok: nefes almak serbest, biriken süre kaybolmaz
    if (midi === null) return;

    // 1) Son 5 ölçümün ortancası: tek tük hatalı ölçümleri atar
    recent.current.push(midi);
    if (recent.current.length > 5) recent.current.shift();
    const med = median(recent.current);

    // 2) Yumuşatma: titreyen sesi sakinleştirir
    const prev = smoothRef.current;
    const smooth = prev === null || Math.abs(med - prev) > 3 ? med : prev + (med - prev) * 0.5;
    smoothRef.current = smooth;
    setSung(smooth);

    const r = judgePitch(smooth, targetRef.current);
    setJudge(r);

    // 3) Topu kaydır (ince ses yukarı)
    const cents = Math.max(-400, Math.min(400, r.cents));
    Animated.timing(ballY, {
      toValue: -cents * (140 / 400),
      duration: 120,
      useNativeDriver: true,
    }).start();

    // 4) Affedici sayaç:
    //    doğru → süre artar, yakın → süre olduğu gibi kalır, uzak → süre yavaşça azalır
    if (r.status === 'good') holdRef.current += CHUNK_MS;
    else if (r.status === 'far') holdRef.current = Math.max(0, holdRef.current - CHUNK_MS);
    // Tutma süresi, mikrofon açıldığından beri geçen gerçek süreyi aşamaz:
    // ses parçaları bir anda yığılarak gelirse test kendi kendine geçmesin
    holdRef.current = Math.min(holdRef.current, Math.max(0, now - micStartRef.current - 250));

    if (holdRef.current >= HOLD_MS) {
      holdRef.current = HOLD_MS;
      setHold(HOLD_MS); // yeşil çubuk sonuna kadar dolsun
      phaseRef.current = 'rate'; // aynı anda iki kez tetiklenmesin
      stopMic();
      // Dolu çubuğu ve notayı kısa bir an göster, sonra "Tuttu!" ekranına geç
      setTimeout(() => go('rate'), 350);
      return;
    }
    setHold(holdRef.current);
  };

  // ---------- Basamak geçişleri ----------
  const attemptFailed = () => {
    if (triesRef.current < MAX_TRIES) {
      triesRef.current += 1;
      setTries(triesRef.current);
      go('listen'); // notayı tekrar dinlet
    } else {
      advance(null); // bu basamak tutmadı
    }
  };

  // rating: kişinin cevabı. null = tutturamadı ya da "daha fazla gidemiyorum" dedi
  const advance = rating => {
    const t = targetRef.current;
    if (rating) {
      ratingsRef.current = { ...ratingsRef.current, [t]: rating };
      setRatings(ratingsRef.current);
    }

    // "Rahat" ya da "Zorlandım" ise aynı yönde bir basamak daha.
    // "Çok zor" ise sesini zorlamasın diye bu yönde duruyoruz.
    const keepGoing = rating === 'rahat' || rating === 'zor';
    const d = dirRef.current;
    const next = d === 'down' ? t - STEP : t + STEP;
    if (keepGoing && next >= MIN_NOTE && next <= MAX_NOTE) {
      moveTo(next, d, stepRef.current + 1);
      return;
    }

    // Aşağı iniş bitti: başlangıç notasından yukarı çıkmaya başla
    if (d === 'down' && startRef.current + STEP <= MAX_NOTE) {
      moveTo(startRef.current + STEP, 'up', 1);
      return;
    }

    go('done');
    finish(ratingsRef.current);
  };

  // "Daha fazla inemiyorum / çıkamıyorum"
  const giveUp = () => {
    stopNote();
    stopMic();
    advance(null);
  };

  const replay = () => {
    stopMic();
    if (phaseRef.current === 'listen') setListenKey(k => k + 1);
    else go('listen');
  };

  // ---------- 5) Bitiş: sonucu kaydet ----------
  const finish = async r => {
    const s = summarize(r);
    if (!s) return;
    setSaveState('saving');
    try {
      await saveResult(s);
      setSaveState('saved');
    } catch (e) {
      console.log('Sonuç kaydedilemedi:', e);
      setSaveState('error');
    }
  };

  const exit = () => {
    stopNote();
    stopMic();
    onExit();
  };

  // ---------- Ekranlar ----------

  const container = [styles.container, { paddingTop: insets.top + 16 }];
  const isDown = dir === 'down';

  const header = (
    <View style={styles.header}>
      <Pressable style={styles.back} onPress={exit} accessibilityLabel="Geri">
        <Text style={styles.backText}>‹</Text>
      </Pressable>
      <View style={{ flex: 1, gap: 6 }}>
        <View style={styles.headerRow}>
          <Text style={styles.headerTitle}>
            {phase === 'warmup'
              ? 'Hazırlık'
              : isDown
                ? 'Adım 1 / 2 · Kalın sesler'
                : 'Adım 2 / 2 · İnce sesler'}
          </Text>
          {phase !== 'warmup' && <Text style={styles.headerCount}>Basamak {step}</Text>}
        </View>
        <View style={styles.track}>
          <View style={[styles.trackFill, { width: phase === 'warmup' ? '5%' : isDown ? '35%' : '75%' }]} />
        </View>
      </View>
    </View>
  );

  // "Daha fazla gidemiyorum" bağlantısı (ilk basamakta göstermiyoruz)
  const giveUpLink =
    step > 1 ? (
      <Pressable onPress={giveUp} style={styles.giveUp}>
        <Text style={styles.giveUpText}>
          {isDown ? 'Daha kalın söyleyemiyorum' : 'Daha ince söyleyemiyorum'}
        </Text>
      </Pressable>
    ) : null;

  // Isınma
  if (phase === 'warmup') {
    return (
      <View style={container}>
        {header}
        <View style={styles.center}>
          <View style={[styles.speaker, heard > 0 && { borderColor: theme.status.good.main }]}>
            <Text style={styles.speakerIcon}>{heard > 0 ? '♪' : '…'}</Text>
          </View>
          <Text style={styles.title}>Rahat bir “aaa” de</Text>
          <Text style={styles.body}>
            Konuşur gibi, hiç zorlamadan, sana en doğal gelen sesle. Buradan başlayıp adım adım ilerleyeceğiz.
          </Text>
          <View style={[styles.holdTrack, { alignSelf: 'stretch' }]}>
            <View
              style={[
                styles.holdFill,
                {
                  width: `${Math.min(100, (heard / WARMUP_CHUNKS) * 100)}%`,
                  backgroundColor: theme.status.good.main,
                },
              ]}
            />
          </View>
          <Text style={styles.muted}>{heard > 0 ? 'Sesini duyuyorum, devam et…' : 'Seni dinliyorum'}</Text>
          {micError ? <Text style={styles.error}>{micError}</Text> : null}
        </View>
      </View>
    );
  }

  // Dinle + 3-2-1
  if (phase === 'listen' || phase === 'countdown') {
    return (
      <View style={container}>
        {header}
        <View style={styles.center}>
          <View style={styles.speaker}>
            <Text style={styles.speakerIcon}>♪</Text>
          </View>
          <Text style={styles.title}>{phase === 'listen' ? 'Bu sesi dinle' : 'Hazırlan'}</Text>
          <Text style={styles.body}>
            {phase === 'countdown'
              ? 'Az önce duyduğun sesi “aaa” diye taklit et.'
              : step === 1 && isDown
                ? 'Bu senin rahat sesin. Önce bununla ısınalım.'
                : isDown
                  ? 'Bir basamak daha kalın bir ses.'
                  : 'Bir basamak daha ince bir ses.'}
          </Text>
          <View style={styles.countBox}>
            <View style={styles.countBadge}>
              <Text style={styles.countText}>{phase === 'countdown' ? Math.max(count, 1) : 3}</Text>
            </View>
            <Text style={styles.countLabel}>
              {phase === 'listen' ? 'Bitince 3-2-1 sayacağız, sonra sıra sende.' : 'Sıra neredeyse sende…'}
            </Text>
          </View>
          {tries > 1 && (
            <Text style={styles.muted}>
              Deneme {tries} / {MAX_TRIES}
            </Text>
          )}
        </View>
        {giveUpLink}
        <Pressable style={styles.outlineButton} onPress={replay}>
          <Text style={styles.outlineText}>Tekrar dinle</Text>
        </Pressable>
      </View>
    );
  }

  // Söyle
  if (phase === 'sing') {
    const status = judge?.status;
    const colors = status ? theme.status[status] : null;
    const msg = judge
      ? pitchMessage(judge)
      : { title: 'Şimdi söyle: “aaa”', sub: 'Duyduğun sesi taklit etmeye başla.' };

    return (
      <View style={container}>
        {header}

        <View style={styles.singHead}>
          <Text style={styles.singTitle}>Şimdi söyle: “aaa”</Text>
          <View style={styles.dots}>
            <Text style={styles.muted}>Deneme</Text>
            {[1, 2, 3].map(i => (
              <View
                key={i}
                style={[styles.dot, { backgroundColor: i <= tries ? theme.accent : theme.border }]}
              />
            ))}
          </View>
        </View>

        <View style={styles.stage}>
          <Text style={[styles.stageLabel, { top: 14 }]}>↑ İnce ses</Text>
          <Text style={[styles.stageLabel, { bottom: 14 }]}>↓ Kalın ses</Text>
          <View style={styles.targetZone} />
          <View style={styles.targetLine} />
          <Text style={styles.targetLabel}>Hedef · {midiToName(target)}</Text>
          <Animated.View
            style={[
              styles.ball,
              {
                transform: [{ translateY: ballY }],
                backgroundColor: colors ? colors.main : theme.textMuted,
                shadowColor: colors ? colors.main : theme.textMuted,
                borderColor: colors ? colors.halo : 'transparent',
              },
            ]}
          />
          {/* Topun yanında söylenen nota, topla birlikte hareket eder */}
          {sung !== null && (
            <Animated.Text
              style={[
                styles.sungLabel,
                { color: colors ? colors.text : theme.textBody, transform: [{ translateY: ballY }] },
              ]}
            >
              {midiToName(sung)}
            </Animated.Text>
          )}
        </View>

        <View
          style={[
            styles.msgCard,
            colors
              ? { backgroundColor: colors.bg, borderColor: colors.border }
              : { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
          ]}
        >
          <Text style={[styles.msgTitle, { color: colors ? colors.text : theme.text }]}>{msg.title}</Text>
          <Text style={styles.msgSub}>{msg.sub}</Text>
          <Text style={styles.notesLine}>
            Hedef: {midiToName(target)} · Senin sesin: {sung !== null ? midiToName(sung) : '—'}
          </Text>
          <View style={styles.holdRow}>
            <Text style={styles.muted}>Sesi tutma</Text>
            <Text style={styles.muted}>
              {(hold / 1000).toFixed(1)} / {HOLD_MS / 1000} sn
            </Text>
          </View>
          <View style={styles.holdTrack}>
            <View
              style={[
                styles.holdFill,
                {
                  width: `${Math.min(100, (hold / HOLD_MS) * 100)}%`,
                  backgroundColor: colors ? colors.main : theme.accent,
                },
              ]}
            />
          </View>
        </View>

        {micError ? <Text style={styles.error}>{micError}</Text> : null}
        <View style={{ flex: 1 }} />
        {giveUpLink}
        <Pressable style={styles.outlineButton} onPress={replay}>
          <Text style={styles.outlineText}>Tekrar dinle</Text>
        </Pressable>
      </View>
    );
  }

  // Değerlendir
  if (phase === 'rate') {
    const options = [
      { key: 'rahat', title: 'Rahat', sub: 'Hiç zorlanmadım', c: theme.status.good },
      { key: 'zor', title: 'Zorlandım', sub: 'Söyledim ama biraz zorladı', c: theme.status.close },
      { key: 'cokzor', title: 'Çok zor', sub: 'Sesim zorlandı ya da çatladı', c: theme.status.far },
    ];
    return (
      <View style={container}>
        {header}
        <View style={styles.rateTop}>
          <View style={styles.check}>
            <Text style={styles.checkIcon}>✓</Text>
          </View>
          <Text style={styles.title}>Tuttu!</Text>
          <Text style={styles.body}>Bu sesi söylemek sana nasıl geldi?</Text>
        </View>
        <View style={{ gap: 12 }}>
          {options.map(o => (
            <Pressable
              key={o.key}
              style={({ pressed }) => [
                styles.rateButton,
                { borderColor: o.c.border, backgroundColor: o.c.bg },
                pressed && { opacity: 0.7 },
              ]}
              onPress={() => advance(o.key)}
            >
              <Text style={[styles.rateTitle, { color: o.c.text }]}>{o.title}</Text>
              <Text style={styles.rateSub}>{o.sub}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flex: 1 }} />
        <Text style={styles.hint}>“Çok zor” dersen bu yönde dururuz, sesini zorlamana gerek yok.</Text>
      </View>
    );
  }

  // Bitti: özet
  const s = summarize(ratings);
  const label = { rahat: 'Rahat', zor: 'Zorlandı', cokzor: 'Çok zor' };
  const colorOf = r =>
    r === 'rahat' ? theme.status.good.main : r === 'zor' ? theme.status.close.main : theme.status.far.main;
  const sorted = Object.keys(ratings)
    .map(Number)
    .sort((a, b) => b - a); // inceden kalına

  return (
    <View style={container}>
      <Text style={styles.title}>Test bitti</Text>
      {s ? (
        <>
          <Text style={styles.muted}>Ses aralığın</Text>
          <Text style={styles.big}>
            {midiToName(s.low)} – {midiToName(s.high)}
          </Text>
          <Text style={styles.body}>Tahmini ses tipin: {classifyVoice(s.low, s.high)}</Text>
          <Text style={styles.muted}>Rahat söyleyebildiğin aralık</Text>
          <Text style={styles.mid}>
            {s.comfortLow !== undefined && s.comfortHigh !== undefined
              ? `${midiToName(s.comfortLow)} – ${midiToName(s.comfortHigh)}`
              : 'Hiçbir sesi “Rahat” olarak işaretlemedin'}
          </Text>
        </>
      ) : (
        <Text style={styles.body}>
          Hiçbir sesi tutturamadık. Sessiz bir yerde tekrar denemek ister misin?
        </Text>
      )}

      {saveState === 'saving' && <Text style={styles.muted}>Kaydediliyor…</Text>}
      {saveState === 'saved' && (
        <Text style={[styles.muted, { color: theme.status.good.text }]}>✓ Hesabına kaydedildi</Text>
      )}
      {saveState === 'error' && (
        <Pressable onPress={() => finish(ratings)}>
          <Text style={styles.error}>Kaydedilemedi. Tekrar denemek için dokun.</Text>
        </Pressable>
      )}

      <ScrollView style={styles.list} contentContainerStyle={{ gap: 8 }}>
        {sorted.map(n => (
          <View key={n} style={styles.listRow}>
            <Text style={styles.listNote}>{midiToName(n)}</Text>
            <View style={[styles.dot, { backgroundColor: colorOf(ratings[n]) }]} />
            <Text style={styles.listLabel}>{label[ratings[n]]}</Text>
          </View>
        ))}
      </ScrollView>

      <Pressable style={styles.button} onPress={exit}>
        <Text style={styles.buttonText}>Bitti</Text>
      </Pressable>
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
    headerRow: { flexDirection: 'row', justifyContent: 'space-between' },
    headerTitle: { color: t.text, fontSize: 14, fontFamily: F.bold },
    headerCount: { color: t.textMuted, fontSize: 14, fontFamily: F.regular },
    track: { height: 6, borderRadius: 3, backgroundColor: t.track },
    trackFill: { height: 6, borderRadius: 3, backgroundColor: t.accent },

    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 },
    speaker: {
      width: 180,
      height: 180,
      borderRadius: 90,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    speakerIcon: { color: t.accentLight, fontSize: 72, fontFamily: F.regular },
    title: { color: t.text, fontSize: 26, fontFamily: F.heavy, textAlign: 'center' },
    body: { color: t.textBody, fontSize: 16, fontFamily: F.regular, lineHeight: 22, textAlign: 'center' },
    countBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 14,
      borderRadius: 18,
      backgroundColor: t.surface,
    },
    countBadge: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: t.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    countText: { color: t.onAccent, fontFamily: F.heavy },
    countLabel: { color: t.textBody, fontSize: 14, fontFamily: F.regular, flexShrink: 1 },
    hint: { color: t.textMuted, fontSize: 13, fontFamily: F.regular, textAlign: 'center' },
    muted: { color: t.textMuted, fontSize: 13, fontFamily: F.regular, textAlign: 'center' },

    giveUp: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 16 },
    giveUpText: { color: t.textMuted, fontSize: 15, fontFamily: F.regular, textDecorationLine: 'underline' },

    outlineButton: {
      height: 54,
      borderRadius: 16,
      borderWidth: 1.5,
      borderColor: t.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    outlineText: { color: t.accentLight, fontSize: 16, fontFamily: F.bold },

    singHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    singTitle: { color: t.text, fontSize: 22, fontFamily: F.heavy },
    dots: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    dot: { width: 10, height: 10, borderRadius: 5 },

    stage: {
      height: 320,
      borderRadius: 24,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.surfaceBorder,
      overflow: 'hidden',
      justifyContent: 'center',
      alignItems: 'center',
    },
    stageLabel: { position: 'absolute', left: 20, color: t.textMuted, fontSize: 13, fontFamily: F.semibold },
    // Hedef bölgesi: ±60 cent doğru sayılıyor
    targetZone: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: '50%',
      height: 42,
      marginTop: -21,
      backgroundColor: t.status.good.bg,
    },
    targetLine: {
      position: 'absolute',
      left: 20,
      right: 20,
      top: '50%',
      height: 3,
      marginTop: -1.5,
      borderRadius: 2,
      backgroundColor: t.text,
    },
    targetLabel: {
      position: 'absolute',
      right: 20,
      top: '50%',
      marginTop: -56,
      color: t.status.good.text,
      fontSize: 12,
      fontFamily: F.bold,
    },
    ball: {
      width: 44,
      height: 44,
      borderRadius: 22,
      borderWidth: 8,
      shadowOpacity: 0.8,
      shadowRadius: 20,
      elevation: 10,
    },

    sungLabel: {
      position: 'absolute',
      left: '50%',
      marginLeft: 34,
      top: '50%',
      marginTop: -11,
      fontSize: 16,
      fontFamily: F.heavy,
    },
    notesLine: { color: t.text, fontSize: 14, fontFamily: F.bold },
    msgCard: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 8 },
    msgTitle: { fontSize: 20, fontFamily: F.heavy },
    msgSub: { color: t.textBody, fontSize: 15, fontFamily: F.regular, lineHeight: 21 },
    holdRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
    holdTrack: { height: 8, borderRadius: 4, backgroundColor: t.track },
    holdFill: { height: 8, borderRadius: 4 },
    error: { color: t.status.far.text, textAlign: 'center' },

    rateTop: { alignItems: 'center', gap: 12, paddingTop: 24 },
    check: {
      width: 96,
      height: 96,
      borderRadius: 48,
      backgroundColor: t.status.good.bg,
      borderWidth: 1,
      borderColor: t.status.good.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkIcon: { color: t.status.good.main, fontSize: 44, fontFamily: F.heavy },
    rateButton: {
      minHeight: 72,
      borderRadius: 18,
      borderWidth: 1.5,
      paddingHorizontal: 20,
      justifyContent: 'center',
    },
    rateTitle: { fontSize: 18, fontFamily: F.bold },
    rateSub: { color: t.textBody, fontSize: 13, fontFamily: F.regular, marginTop: 2 },

    big: { color: t.text, fontSize: 40, fontFamily: F.heavy, textAlign: 'center' },
    mid: { color: t.accentLight, fontSize: 22, fontFamily: F.heavy, textAlign: 'center' },
    list: { flex: 1, marginTop: 4 },
    listRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 18,
      backgroundColor: t.surface,
    },
    listNote: { color: t.text, fontSize: 16, fontFamily: F.bold, width: 48 },
    listLabel: { color: t.textBody, fontSize: 14, fontFamily: F.regular },
    button: {
      backgroundColor: t.accent,
      borderRadius: 18,
      height: 54,
      justifyContent: 'center',
      alignItems: 'center',
    },
    buttonText: { color: t.onAccent, fontSize: 16, fontFamily: F.bold },
  });

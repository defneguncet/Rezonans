// Ana Sayfa (bento): son ölçüm, testler, bugünün önerisi ve sayılar. "Sonuç" ekranı da burada.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Backdrop,
  BigButton,
  Icon,
  IconBadge,
  KeyStrip,
  PlayButton,
  Row,
  SquareButton,
  StatTile,
  Tile,
  Tx,
  alpha,
} from '@/components/bento';
import QuickTest from '@/components/quick-test';
import UserMenu from '@/components/user-menu';
import VoiceInfo, { VoiceTypeCard } from '@/components/voice-info';
import VoiceTest from '@/components/voice-test';
import { BottomTabInset } from '@/constants/theme';
import { getAllResults, getLastResult, getMyFeedback, getRepertoire, recommendSongs } from '@/db/data';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';
import { midiToName } from '@/lib/pitch';
import { playPreview, stopPreview, usePreview } from '@/lib/preview';
import { fitInfo } from '@/lib/song-fit';
import { classifyVoice, voiceTypeOf } from '@/lib/voice';

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return 'İyi geceler';
  if (h < 12) return 'Günaydın';
  if (h < 18) return 'İyi günler';
  return 'İyi akşamlar';
}

// "3 gün önce" gibi
function ago(iso) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return 'bugün';
  if (days === 1) return 'dün';
  if (days < 30) return `${days} gün önce`;
  return new Date(iso).toLocaleDateString('tr-TR');
}

export default function Home() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const preview = usePreview();

  const [screen, setScreen] = useState('home');
  const [last, setLast] = useState(undefined); // undefined = yükleniyor
  const [history, setHistory] = useState([]);
  const [fitCount, setFitCount] = useState(null);
  const [repCount, setRepCount] = useState(null);
  const [pick, setPick] = useState(null);
  const [info, setInfo] = useState(false); // ses tipleri bilgi ekranı

  // Son ölçümü, uyan şarkı sayısını, repertuvarı ve günün önerisini getir
  const refresh = useCallback(async () => {
    try {
      const r = await getLastResult();
      setLast(r);
      getRepertoire()
        .then(rep => setRepCount({ all: rep.length, ready: rep.filter(x => x.status === 'hazir').length }))
        .catch(() => setRepCount(null));
      if (!r) {
        setFitCount(null);
        setPick(null);
        return;
      }
      const fb = await getMyFeedback().catch(() => []);
      const res = await recommendSongs({ range: r, feedback: fb, languages: [], genres: [], page: 0 });
      setFitCount(res.total);
      // Günün önerisi: rahat söyleyebileceği, önizlemesi olan ilk 30 şarkıdan güne göre biri
      const pool = res.songs.filter(s => s.deezer_link && (s.fit === 'rahat' || s.fit === 'rahat-kaydir'));
      const day = Math.floor(Date.now() / 86400000);
      setPick(pool.length ? pool[day % pool.length] : null);
    } catch (e) {
      console.log('Ana sayfa verisi alınamadı:', e);
      setLast(cur => (cur === undefined ? null : cur));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
      return () => stopPreview();
    }, [refresh]),
  );

  useEffect(() => {
    if (screen !== 'detail') return;
    getAllResults()
      .then(setHistory)
      .catch(e => console.log('Ölçüm geçmişi alınamadı:', e));
  }, [screen]);

  const backHome = () => {
    setScreen('home');
    refresh();
  };

  // Android geri tuşu: testten ya da sonuç ekranından Ana Sayfa'ya döner.
  // Ana Sayfa'nın kendisindeyken (false) sistem uygulamadan çıkar.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (screen === 'home') return false;
        setScreen('home');
        refresh();
        return true;
      });
      return () => sub.remove();
    }, [screen, refresh]),
  );

  if (screen === 'test') return <VoiceTest onExit={backHome} />;
  if (screen === 'quick') return <QuickTest onExit={backHome} />;

  const myType = last ? voiceTypeOf(last.low_midi, last.high_midi) : null;
  const infoSheet = <VoiceInfo visible={info} onClose={() => setInfo(false)} mine={myType?.name} />;

  const pad = { paddingTop: insets.top + 16, paddingBottom: insets.bottom + BottomTabInset + 16 };

  // ---------- Sonuç ve ölçüm geçmişi ----------
  if (screen === 'detail' && last) {
    const span = last.high_midi - last.low_midi;
    const hasComfort = last.comfort_low_midi !== null && last.comfort_high_midi !== null;
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Backdrop />
        <ScrollView style={{ flex: 1 }} contentContainerStyle={[s.content, pad]}>
          <View style={s.topBar}>
            <SquareButton icon="chevron-back" label="Ana sayfaya dön" onPress={() => setScreen('home')} />
            <Tx size={20} weight="heavy">
              Sonucun
            </Tx>
          </View>

          <Tile variant="accent" style={{ gap: 14 }}>
            <View style={s.between}>
              <Tx size={13} weight="bold" color={theme.onAccent}>
                Ses aralığın · {ago(last.created_at)}
              </Tx>
              <Tx size={13} weight="heavy" color={theme.onAccent}>
                {classifyVoice(last.low_midi, last.high_midi)}
              </Tx>
            </View>
            <Tx size={44} weight="heavy" color={theme.onAccent} style={s.hero}>
              {midiToName(last.low_midi)}–{midiToName(last.high_midi)}
            </Tx>
            <KeyStrip
              low={last.low_midi}
              high={last.high_midi}
              onColor={theme.onAccent}
              offColor={alpha(theme.onAccent, 0.18)}
            />
            <View style={s.between}>
              <Tx size={12} weight="bold" color={theme.onAccent}>
                Kalın · {midiToName(36)}
              </Tx>
              <Tx size={12} weight="bold" color={theme.onAccent}>
                {span} yarım ses · {(span / 12).toFixed(1)} oktav
              </Tx>
              <Tx size={12} weight="bold" color={theme.onAccent}>
                İnce · {midiToName(84)}
              </Tx>
            </View>
          </Tile>

          {myType && (
            <>
              <View style={[s.between, { paddingHorizontal: 4, marginTop: 6 }]}>
                <Tx size={16} weight="heavy">
                  Ses tipin
                </Tx>
                <Tx
                  size={13}
                  weight="bold"
                  color={theme.accentLight}
                  style={{ padding: 4 }}
                  onPress={() => setInfo(true)}
                >
                  Bütün ses tipleri ›
                </Tx>
              </View>
              <VoiceTypeCard type={myType} />
              <Tx size={12} color={theme.textMuted} style={{ paddingHorizontal: 4 }}>
                Senin ölçtüğün aralık: {midiToName(last.low_midi)} – {midiToName(last.high_midi)}. Yukarıdaki,
                bu ses tipinin tipik aralığı.
              </Tx>
            </>
          )}

          <Row>
            <StatTile
              label="Rahat bölgen"
              value={
                hasComfort
                  ? `${midiToName(last.comfort_low_midi)}–${midiToName(last.comfort_high_midi)}`
                  : '—'
              }
              sub={hasComfort ? 'en rahat söylediğin' : 'merdiven testiyle ölçülür'}
            />
            <StatTile
              label="Sana uyan"
              value={fitCount !== null ? fitCount.toLocaleString('tr-TR') : '…'}
              sub="şarkı"
            />
          </Row>

          <BigButton label="Merdiven testiyle yeniden ölç" onPress={() => setScreen('test')} />

          {history.length > 1 && (
            <Tile style={{ gap: 4 }}>
              <Tx size={16} weight="heavy" style={{ marginBottom: 6 }}>
                Ölçüm geçmişin
              </Tx>
              {history.map((r, i) => (
                <View
                  key={r.id}
                  style={[s.histRow, i > 0 && { borderTopWidth: 1, borderTopColor: theme.surfaceBorder }]}
                >
                  <View style={{ flex: 1 }}>
                    <Tx size={15} weight="bold">
                      {midiToName(r.low_midi)} – {midiToName(r.high_midi)}
                    </Tx>
                    <Tx size={12} color={theme.textMuted}>
                      {r.high_midi - r.low_midi} yarım ses
                      {r.comfort_low_midi !== null && r.comfort_high_midi !== null
                        ? ` · rahat ${midiToName(r.comfort_low_midi)}–${midiToName(r.comfort_high_midi)}`
                        : ''}
                    </Tx>
                  </View>
                  <Tx size={12} color={theme.textMuted}>
                    {i === 0 ? 'Son · ' : ''}
                    {new Date(r.created_at).toLocaleDateString('tr-TR')}
                  </Tx>
                </View>
              ))}
            </Tile>
          )}
          {infoSheet}
        </ScrollView>
      </View>
    );
  }

  // ---------- Ana sayfa ----------
  const playing = pick && preview.songId === pick.id ? preview.status : 'idle';
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Backdrop />
      <UserMenu onDataChanged={refresh} />
      <Pressable
        onPress={() => setInfo(true)}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Ses tipleri hakkında bilgi"
        style={({ pressed }) => [
          s.infoBtn,
          { top: insets.top + 12, backgroundColor: theme.surface, borderColor: theme.accent },
          pressed && { opacity: 0.8 },
        ]}
      >
        <Icon name="information" size={22} color={theme.accentLight} />
      </Pressable>
      <ScrollView contentContainerStyle={[s.content, pad]}>
        <View style={{ paddingHorizontal: 4, paddingRight: 110 }}>
          <Tx size={14} weight="semibold" color={theme.textMuted}>
            {greeting()}
          </Tx>
          <Tx size={26} weight="heavy" style={{ letterSpacing: -0.5, marginTop: 2 }} numberOfLines={1}>
            {user?.username ?? ''}
          </Tx>
        </View>

        {last ? (
          <Tile
            variant="accent"
            onPress={() => setScreen('detail')}
            accessibilityLabel="Son ölçümün, ayrıntılar"
            style={{ gap: 14 }}
          >
            <View style={[s.between, { alignItems: 'flex-start' }]}>
              <Tx size={13} weight="bold" color={theme.onAccent}>
                Son ölçümün · {ago(last.created_at)}
              </Tx>
              <View style={{ alignItems: 'flex-end' }}>
                <Tx size={14} weight="heavy" color={theme.onAccent}>
                  {myType?.name}
                </Tx>
                <Tx size={11} weight="semibold" color={theme.onAccent} style={{ opacity: 0.8, marginTop: 1 }}>
                  {myType?.desc.toLocaleLowerCase('tr-TR')}
                </Tx>
              </View>
            </View>
            <Tx size={44} weight="heavy" color={theme.onAccent} style={s.hero}>
              {midiToName(last.low_midi)}–{midiToName(last.high_midi)}
            </Tx>
            <KeyStrip
              low={last.comfort_low_midi ?? last.low_midi}
              high={last.comfort_high_midi ?? last.high_midi}
              onColor={theme.onAccent}
              offColor={alpha(theme.onAccent, 0.18)}
            />
            <View style={s.between}>
              <Tx size={12} weight="bold" color={theme.onAccent}>
                Kalın · {midiToName(36)}
              </Tx>
              <Tx size={12} weight="bold" color={theme.onAccent}>
                Ayrıntılar ›
              </Tx>
              <Tx size={12} weight="bold" color={theme.onAccent}>
                İnce · {midiToName(84)}
              </Tx>
            </View>
          </Tile>
        ) : last === null ? (
          <Tile variant="accent" style={{ gap: 10 }}>
            <Tx size={13} weight="bold" color={theme.onAccent}>
              Başlayalım
            </Tx>
            <Tx
              size={30}
              weight="heavy"
              color={theme.onAccent}
              style={{ lineHeight: 34, letterSpacing: -0.8 }}
            >
              Sesini ölç, sana uyan şarkıları bulalım.
            </Tx>
            <Tx size={14} weight="semibold" color={theme.onAccent}>
              Aşağıdaki testlerden birini seç. Sessiz bir yerde ol, telefonu ağzına bir karış yakın tut.
            </Tx>
          </Tile>
        ) : (
          <Tile variant="accent" style={{ height: 180 }}>
            <View />
          </Tile>
        )}

        <Row>
          <Tile
            onPress={() => setScreen('test')}
            style={s.testTile}
            accessibilityLabel="Merdiven testi"
            rings
          >
            <IconBadge name="stats-chart" />
            <View>
              <Tx size={16} weight="heavy">
                Merdiven testi
              </Tx>
              <Tx size={12} color={theme.textMuted} style={{ marginTop: 3 }}>
                Aralık + rahat bölge · 3 dk
              </Tx>
            </View>
          </Tile>
          <Tile onPress={() => setScreen('quick')} style={s.testTile} accessibilityLabel="Hızlı test" rings>
            <IconBadge name="flash" />
            <View>
              <Tx size={16} weight="heavy">
                Hızlı test
              </Tx>
              <Tx size={12} color={theme.textMuted} style={{ marginTop: 3 }}>
                En kalın ve en ince ses · 30 sn
              </Tx>
            </View>
          </Tile>
        </Row>

        {pick && (
          <Tile
            variant="raised"
            rings
            onPress={() => router.navigate('/explore')}
            style={s.pick}
            accessibilityLabel={`Bugünün önerisi: ${pick.title}`}
          >
            <IconBadge name="musical-notes" size={56} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Tx size={12} weight="bold" color={theme.accentLight}>
                Bugünün önerisi
              </Tx>
              <Tx size={17} weight="heavy" numberOfLines={1}>
                {pick.title}
              </Tx>
              <Tx size={13} color={theme.textMuted} numberOfLines={1}>
                {pick.artist ?? ''} · {fitInfo(pick).short.toLocaleLowerCase('tr-TR')}
              </Tx>
            </View>
            <PlayButton
              playing={playing === 'playing'}
              loading={playing === 'loading'}
              onPress={() =>
                playing === 'playing' || playing === 'loading'
                  ? stopPreview()
                  : playPreview(pick.id, pick.deezer_link)
              }
            />
          </Tile>
        )}

        {last ? (
          <Row>
            <StatTile
              label="Sana uyan"
              value={fitCount !== null ? fitCount.toLocaleString('tr-TR') : '…'}
              sub="şarkı"
              onPress={() => router.navigate('/explore')}
            />
            <StatTile
              label="Repertuvar"
              value={repCount ? String(repCount.all) : '…'}
              sub={repCount ? `${repCount.ready} hazır` : ''}
              onPress={() => router.navigate('/lists')}
            />
          </Row>
        ) : null}
      </ScrollView>
      {infoSheet}
    </View>
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: 16, gap: 10 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  hero: { letterSpacing: -1.5, lineHeight: 48 },
  testTile: { flex: 1, minHeight: 150, justifyContent: 'space-between', gap: 18 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  infoBtn: {
    position: 'absolute',
    right: 70,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
});

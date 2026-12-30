// Şarkı ayrıntı ekranı: özellikler, uygunluk, 30 saniyelik önizleme, geri bildirim,
// tamamını dinleme bağlantıları ve sözler (önizleme çalarken sözler uygulamanın içinde görünür).
// Sözleri kendimiz saklamıyoruz (telifli); Genius'un kendi sayfasını uygulama içinde açıyoruz.
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import {
  Backdrop,
  Chip,
  FitBadge,
  Icon,
  PlayButton,
  Row,
  SquareButton,
  StatTile,
  Tile,
  Tx,
  alpha,
} from '@/components/bento';
import SongLibrary from '@/components/song-library';
import { GENRES, LANGUAGES } from '@/constants/song-filters';
import { useAppTheme } from '@/hooks/use-app-theme';
import { midiToName } from '@/lib/pitch';
import { playPreview, stopPreview, usePreview, usePreviewProgress } from '@/lib/preview';
import { fitInfo, keyText, RATINGS } from '@/lib/song-fit';

// Karşılaştırma için: küçük harf, Türkçe harfler sadeleşmiş, harf/rakam dışı yok
function norm(t) {
  return t
    .toLocaleLowerCase('tr')
    .replace(/[ıİ]/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

// Genius'ta şarkının söz sayfasını bul. Bulamazsa arama sayfası açılır.
async function findLyricsUrl(song) {
  const q = `${song.artist ?? ''} ${song.title}`.trim();
  const searchPage = `https://genius.com/search?q=${encodeURIComponent(q)}`;
  try {
    const res = await fetch(`https://genius.com/api/search/song?q=${encodeURIComponent(q)}`);
    if (!res.ok) return searchPage;
    const data = await res.json();
    const hits = data?.response?.sections?.[0]?.hits ?? [];
    const artist = norm(song.artist ?? '');
    const title = norm(song.title);
    // Sanatçısı ve adı tutan ilk sonuç; yanlış şarkının sözünü göstermektense arama sayfası daha iyi
    const hit = hits.find(h => {
      const r = h?.result;
      if (!r?.url) return false;
      const a = norm(r.primary_artist?.name ?? r.artist_names ?? '');
      const t = norm(r.title ?? '');
      const artistOk = !artist || a.includes(artist) || artist.includes(a);
      const titleOk = t.includes(title) || title.includes(t);
      return artistOk && titleOk;
    });
    return hit?.result?.url ?? searchPage;
  } catch {
    return searchPage;
  }
}

function time(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function SongSheet({ song, rating, onRate, favorite, onFavorite, onClose, onLibraryChange }) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const preview = usePreview();
  const progress = usePreviewProgress();
  const [lyricsUrl, setLyricsUrl] = useState(null);

  // Şarkı değişince söz sayfasını yeniden bul
  useEffect(() => {
    setLyricsUrl(null);
    if (!song) return;
    let alive = true;
    findLyricsUrl(song).then(u => {
      if (alive) setLyricsUrl(u);
    });
    return () => {
      alive = false;
    };
  }, [song?.id]);

  if (!song) return null;

  const status = preview.songId === song.id ? preview.status : 'idle';
  const isPlaying = status === 'playing';
  const pos = progress.songId === song.id ? progress.position : 0;
  const dur = progress.songId === song.id ? progress.duration : 30;
  const q = encodeURIComponent(`${song.artist ?? ''} ${song.title}`.trim());
  const fit = fitInfo(song);
  const measured = song.flags.includes('measured');
  const isRap = song.flags.includes('rap');
  const language = LANGUAGES.find(l => l.code === song.language)?.label;
  const genres = song.genres
    ?.map(g => GENRES.find(x => x.code === g)?.label)
    .filter(Boolean)
    .join(', ');
  const key = keyText(song.key, song.mode);
  const details = [
    ...(language ? [['Dil', language]] : []),
    ...(genres ? [['Tür', genres]] : []),
    ['Genişlik', `${song.high_midi - song.low_midi} yarım ses`],
  ];

  const links = [
    ...(song.deezer_link ? [{ label: 'Deezer', url: song.deezer_link }] : []),
    { label: 'Spotify', url: `https://open.spotify.com/search/${q}` },
    { label: 'YouTube', url: `https://www.youtube.com/results?search_query=${q}` },
    { label: 'YouTube Music', url: `https://music.youtube.com/search?q=${q}` },
  ];
  const onA = theme.onAccent;

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Backdrop />
        <View style={[s.topBar, { paddingTop: insets.top + 12 }]}>
          <SquareButton icon="chevron-back" label="Geri" onPress={onClose} />
          <Pressable
            onPress={onFavorite}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={favorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
            style={({ pressed }) => [
              s.square,
              { backgroundColor: theme.surface },
              pressed && { opacity: 0.8 },
            ]}
          >
            <Icon
              name={favorite ? 'heart' : 'heart-outline'}
              size={22}
              color={favorite ? theme.status.far.main : theme.text}
            />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={[s.scroll, { paddingBottom: insets.bottom + 24 }]}>
          {/* Kapak, ad ve 30 saniyelik önizleme */}
          <Tile variant="accent" style={{ gap: 16 }}>
            <View style={s.head}>
              {song.cover_url ? (
                <Image source={{ uri: song.cover_url }} style={s.cover} />
              ) : (
                <View style={[s.cover, s.coverEmpty, { backgroundColor: alpha(onA, 0.15) }]}>
                  <Icon name="musical-notes" size={34} color={onA} />
                </View>
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Tx
                  size={22}
                  weight="heavy"
                  color={onA}
                  numberOfLines={3}
                  style={{ letterSpacing: -0.4, lineHeight: 26 }}
                >
                  {song.title}
                </Tx>
                {song.artist ? (
                  <Tx size={14} weight="semibold" color={onA} style={{ marginTop: 4 }}>
                    {song.artist}
                  </Tx>
                ) : null}
              </View>
            </View>
            {song.deezer_link && status !== 'error' ? (
              <View style={s.player}>
                <PlayButton
                  onAccent
                  size={50}
                  playing={isPlaying}
                  loading={status === 'loading'}
                  onPress={() =>
                    isPlaying || status === 'loading' ? stopPreview() : playPreview(song.id, song.deezer_link)
                  }
                />
                <View style={{ flex: 1, gap: 6 }}>
                  <Tx size={13} weight="bold" color={onA}>
                    30 saniyelik önizleme
                  </Tx>
                  <View style={[s.bar, { backgroundColor: alpha(onA, 0.2) }]}>
                    <View
                      style={[s.bar, { backgroundColor: onA, width: `${Math.min(100, (pos / dur) * 100)}%` }]}
                    />
                  </View>
                  <Tx size={12} weight="semibold" color={onA}>
                    {time(pos)} / {time(dur)}
                  </Tx>
                </View>
              </View>
            ) : (
              <Tx size={13} weight="bold" color={onA}>
                Bu şarkının önizlemesi yok.
              </Tx>
            )}
          </Tile>

          <Row>
            <StatTile
              label="Ses aralığı"
              value={`${midiToName(song.low_midi)}–${midiToName(song.high_midi)}`}
              sub={measured ? 'tahmini' : `${song.high_midi - song.low_midi} yarım ses`}
            />
            <StatTile label="Ton" value={song.key ?? '—'} sub={key ?? 'bilinmiyor'} />
          </Row>

          {/* Sana uygun mu? */}
          <Tile style={{ gap: 10 }}>
            <View style={s.between}>
              <Tx size={16} weight="heavy">
                Sana uygun mu?
              </Tx>
              {!isRap ? (
                <FitBadge
                  kind={fit.kind}
                  label={fit.kind === 'good' ? 'Uygun' : fit.kind === 'warn' ? 'Zorlar' : 'Uymuyor'}
                />
              ) : null}
            </View>
            <Tx size={14} color={theme.textBody} style={{ lineHeight: 20 }}>
              {isRap
                ? 'Rap şarkılarında ses aralığı pek belirleyici değil; ritmi tutturmak daha önemli.'
                : fit.long}
            </Tx>
            {measured && (
              <Tx size={12} color={theme.textMuted}>
                Bu şarkının aralığı 30 saniyelik önizlemeden ölçüldü, bir tam ses kadar yanılabilir.
              </Tx>
            )}
          </Tile>

          {/* Repertuvar ve listeler */}
          <SongLibrary song={song} onChange={onLibraryChange} />

          {/* Özellikler */}
          <Tile style={{ gap: 2 }}>
            <Tx size={16} weight="heavy" style={{ marginBottom: 4 }}>
              Özellikler
            </Tx>
            {details.map(([label, value], i) => (
              <View
                key={label}
                style={[s.detailRow, i > 0 && { borderTopWidth: 1, borderTopColor: theme.surfaceBorder }]}
              >
                <Tx size={13} color={theme.textMuted}>
                  {label}
                </Tx>
                <Tx size={13} weight="bold" style={{ flexShrink: 1, textAlign: 'right' }}>
                  {value}
                </Tx>
              </View>
            ))}
          </Tile>

          {/* Geri bildirim */}
          {song.fit !== 'uymuyor' && (
            <Tile style={{ gap: 10 }}>
              <Tx size={16} weight="heavy">
                Söyledin mi? Nasıldı?
              </Tx>
              <View style={s.wrap}>
                {RATINGS.map(r => (
                  <Chip
                    key={r.value}
                    label={r.label}
                    selected={rating === r.value}
                    onPress={() => onRate(r.value)}
                  />
                ))}
              </View>
              <Tx size={12} color={theme.textMuted}>
                Cevapların sana önerilen şarkıları ayarlar.
              </Tx>
            </Tile>
          )}

          {/* Tamamını dinle */}
          <Tile style={{ gap: 10 }}>
            <Tx size={16} weight="heavy">
              Şarkının tamamını dinlemek istersen
            </Tx>
            <View style={s.wrap}>
              {links.map(l => (
                <Pressable
                  key={l.label}
                  onPress={() => Linking.openURL(l.url)}
                  accessibilityRole="link"
                  style={({ pressed }) => [
                    s.link,
                    { backgroundColor: theme.track },
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <Tx size={13} weight="bold" color={theme.accentLight}>
                    {l.label} ›
                  </Tx>
                </Pressable>
              ))}
            </View>
          </Tile>

          {/* Sözler */}
          <Tile style={{ gap: 10 }}>
            <View style={s.between}>
              <Tx size={16} weight="heavy">
                Sözler
              </Tx>
              {lyricsUrl ? (
                <Tx
                  size={13}
                  weight="bold"
                  color={theme.accentLight}
                  style={{ padding: 4 }}
                  onPress={() => WebBrowser.openBrowserAsync(lyricsUrl)}
                >
                  Tarayıcıda aç ›
                </Tx>
              ) : null}
            </View>
            <View style={[s.lyrics, { borderColor: theme.surfaceBorder }]}>
              {lyricsUrl ? (
                <WebView
                  source={{ uri: lyricsUrl }}
                  nestedScrollEnabled
                  startInLoadingState
                  renderLoading={() => (
                    <View style={[s.loading, { backgroundColor: theme.surface }]}>
                      <ActivityIndicator color={theme.accent} />
                    </View>
                  )}
                  renderError={() => (
                    <View style={[s.loading, { backgroundColor: theme.surface }]}>
                      <Tx size={13} color={theme.textMuted}>
                        Sözler yüklenemedi. İnternet bağlantını kontrol et.
                      </Tx>
                    </View>
                  )}
                />
              ) : (
                <View style={[s.loading, { backgroundColor: theme.surface }]}>
                  <ActivityIndicator color={theme.accent} />
                  <Tx size={13} color={theme.textMuted}>
                    Sözler aranıyor…
                  </Tx>
                </View>
              )}
            </View>
            <Tx size={11} color={theme.textMuted} style={{ textAlign: 'center' }}>
              Sözler Genius'tan gösteriliyor.
            </Tx>
          </Tile>
        </ScrollView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  square: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingHorizontal: 16, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  cover: { width: 96, height: 96, borderRadius: 18 },
  coverEmpty: { alignItems: 'center', justifyContent: 'center' },
  player: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  link: { height: 36, paddingHorizontal: 14, borderRadius: 12, justifyContent: 'center' },
  lyrics: { height: 560, borderRadius: 14, overflow: 'hidden', borderWidth: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
});

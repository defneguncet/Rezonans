// Şarkılar sekmesi: kullanıcının son ölçümüne göre önerilen şarkılar,
// şarkı arama, dil/tür/sanatçı filtresi ve şarkı başına geri bildirim
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop, BigButton, Chip, FitBadge, Icon, PlayButton, Tile, Tx } from '@/components/bento';
import SongSheet from '@/components/song-sheet';
import { GENRES, LANGUAGES } from '@/constants/song-filters';
import { BottomTabInset } from '@/constants/theme';
import {
  addFavorite,
  comfortZone,
  getFavoriteIds,
  getLastResult,
  getMyFeedback,
  recommendSongs,
  removeFavorite,
  removeFeedback,
  searchArtists,
  setFeedback,
} from '@/db/data';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';
import { midiToName } from '@/lib/pitch';
import { playPreview, stopPreview, usePreview } from '@/lib/preview';
import { fitInfo } from '@/lib/song-fit';

// Yazmayı bitirince arama yapmak için: değer değiştikten ms sonra güncellenir
function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function SongsScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [range, setRange] = useState(null);
  const [rangeLoaded, setRangeLoaded] = useState(false);

  // Filtreler (boş = hepsi)
  const [languages, setLanguages] = useState(user?.prefLanguages ?? []);
  const [genres, setGenres] = useState(user?.prefGenres ?? []);
  // Ayarlardaki şarkı tercihleri değişince filtreler de onlara döner
  useEffect(() => {
    setLanguages(user?.prefLanguages ?? []);
  }, [user?.prefLanguages]);
  useEffect(() => {
    setGenres(user?.prefGenres ?? []);
  }, [user?.prefGenres]);
  const [artists, setArtists] = useState([]);
  const [queryInput, setQueryInput] = useState('');
  const query = useDebounced(queryInput.trim());

  // Sanatçı arama kutusu
  const [artistInput, setArtistInput] = useState('');
  const artistQuery = useDebounced(artistInput.trim(), 200); // yazarken öneri, kısa bekleme
  const [artistHits, setArtistHits] = useState([]);
  const [artistSearched, setArtistSearched] = useState(''); // sonucu gelen son arama ("bulunamadı" için)
  const [sheetSong, setSheetSong] = useState(null); // açık şarkı ekranı
  const [filtersOpen, setFiltersOpen] = useState(false); // dil/tür/sanatçı paneli

  // Geri bildirimler: şarkı id -> değerlendirme. feedbackRef öneri hesabında kullanılır.
  const [feedback, setFeedbackMap] = useState({});
  const feedbackRef = useRef([]);

  // Favoriler: favIds kalplerin durumu, favQuery "Favorilerim" açıkken listelenen şarkılar.
  // favQuery sadece filtre açılınca ya da sekmeye dönünce güncellenir; böylece kalbi kaldırınca
  // şarkı listeden hemen kaybolmaz, yanlışlıkla basıldıysa geri alınabilir.
  const [favIds, setFavIds] = useState(new Set());
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [favQuery, setFavQuery] = useState(null);
  const onlyFavsRef = useRef(false);
  const [zone, setZone] = useState(null);

  const [songs, setSongs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(0); // eski bir isteğin cevabı yeni filtrenin sonuçlarının üstüne yazmasın

  // Sekmeye her gelindiğinde son ölçümü ve geri bildirimleri oku. Ölçüm değişmediyse listeyi yenileme.
  useFocusEffect(
    useCallback(() => {
      getLastResult()
        .then(r =>
          setRange(prev =>
            prev &&
            r &&
            prev.id === r.id &&
            prev.comfort_low_midi === r.comfort_low_midi &&
            prev.comfort_high_midi === r.comfort_high_midi
              ? prev
              : r,
          ),
        )
        .catch(() => setRange(null))
        .finally(() => setRangeLoaded(true));
      getMyFeedback()
        .then(list => {
          feedbackRef.current = list;
          setFeedbackMap(Object.fromEntries(list.map(f => [f.song_id, f.rating])));
        })
        .catch(e => console.log('Geri bildirimler okunamadı:', e));
      getFavoriteIds()
        .then(ids => {
          setFavIds(new Set(ids));
          if (onlyFavsRef.current) setFavQuery(ids);
        })
        .catch(e => console.log('Favoriler okunamadı:', e));
      return () => stopPreview(); // sekmeden çıkınca önizleme sussun
    }, []),
  );
  const preview = usePreview();

  const load = useCallback(
    async pageToLoad => {
      if (!range) return;
      const id = ++requestId.current;
      setLoading(true);
      setError('');
      try {
        const res = await recommendSongs({
          range,
          feedback: feedbackRef.current,
          languages,
          genres,
          artistIds: artists.map(a => a.id),
          query,
          page: pageToLoad,
          songIds: onlyFavs ? (favQuery ?? []) : null,
        });
        if (id !== requestId.current) return;
        setSongs(prev => (pageToLoad === 0 ? res.songs : [...prev, ...res.songs]));
        if (pageToLoad === 0 || res.songs.length) setTotal(res.total);
        setPage(pageToLoad);
        if (pageToLoad === 0) setZone(comfortZone(range, feedbackRef.current));
      } catch (e) {
        console.log('Öneri hatası:', e);
        if (id === requestId.current) setError('Şarkılar alınamadı. İnternet bağlantını kontrol et.');
      } finally {
        if (id === requestId.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [range, languages, genres, artists, query, onlyFavs, favQuery],
  );

  // Ölçüm, filtreler ya da arama değişince listeyi baştan yükle
  useEffect(() => {
    load(0);
  }, [load]);

  // Sanatçı önerileri
  useEffect(() => {
    if (artistQuery.length < 1) {
      setArtistHits([]);
      setArtistSearched('');
      return;
    }
    let alive = true;
    searchArtists(artistQuery, languages)
      .then(hits => {
        if (!alive) return;
        setArtistHits(hits.filter(h => !artists.some(a => a.id === h.id)));
        setArtistSearched(artistQuery);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [artistQuery, artists, languages]);

  // Geri bildirim düğmesi: aynı düğmeye tekrar basmak geri alır
  const giveFeedback = async (song, rating) => {
    const prev = feedback[song.id];
    const next = prev === rating ? undefined : rating;
    setFeedbackMap(m => {
      const copy = { ...m };
      if (next) copy[song.id] = next;
      else delete copy[song.id];
      return copy;
    });
    try {
      if (next) await setFeedback(song.id, next, song.shift);
      else await removeFeedback(song.id);
      feedbackRef.current = [
        ...feedbackRef.current.filter(f => f.song_id !== song.id),
        ...(next
          ? [
              {
                song_id: song.id,
                rating: next,
                transpose: song.shift,
                low_midi: song.low_midi,
                high_midi: song.high_midi,
              },
            ]
          : []),
      ];
    } catch (e) {
      console.log('Geri bildirim kaydedilemedi:', e);
      setFeedbackMap(m => ({ ...m, ...(prev ? { [song.id]: prev } : {}) }));
      setError('Geri bildirim kaydedilemedi. Giriş yaptığından emin ol.');
    }
  };

  // Kalp düğmesi
  const toggleFavorite = async songId => {
    const wasFav = favIds.has(songId);
    const flip = on =>
      setFavIds(prev => {
        const next = new Set(prev);
        if (on) next.add(songId);
        else next.delete(songId);
        return next;
      });
    flip(!wasFav);
    try {
      if (wasFav) await removeFavorite(songId);
      else await addFavorite(songId);
    } catch (e) {
      console.log('Favori kaydedilemedi:', e);
      flip(wasFav);
      setError('Favori kaydedilemedi. İnternet bağlantını kontrol et.');
    }
  };

  const setFavFilter = on => {
    onlyFavsRef.current = on;
    setOnlyFavs(on);
    setFavQuery(on ? [...favIds] : null);
  };

  const hasMore = songs.length < total;
  const loadMore = () => {
    if (!loading && !error && hasMore) load(page + 1);
  };
  const refresh = () => {
    setRefreshing(true);
    load(0);
  };

  const toggle = (list, setList, code) =>
    setList(list.includes(code) ? list.filter(c => c !== code) : [...list, code]);

  const anyFilter =
    languages.length > 0 || genres.length > 0 || artists.length > 0 || queryInput.length > 0 || onlyFavs;
  const clearAll = () => {
    setLanguages([]);
    setGenres([]);
    setArtists([]);
    setQueryInput('');
    setArtistInput('');
    setFavFilter(false);
  };

  const filterCount = languages.length + genres.length + artists.length;

  // Android geri tuşu: açık filtre kutusunu kapatır, yoksa Ana Sayfa'ya döner
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (filtersOpen) {
          setFiltersOpen(false);
          return true;
        }
        router.navigate('/');
        return true;
      });
      return () => sub.remove();
    }, [filtersOpen]),
  );

  // ---------- Ölçüm yoksa ----------
  if (!rangeLoaded) {
    return (
      <View style={[s.center, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
        <Backdrop />
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }
  if (!range) {
    return (
      <View style={[s.center, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
        <Backdrop />
        <Tile variant="accent" style={{ gap: 10, alignSelf: 'stretch' }}>
          <Tx size={13} weight="bold" color={theme.onAccent}>
            Şarkılar
          </Tx>
          <Tx size={28} weight="heavy" color={theme.onAccent} style={{ lineHeight: 32, letterSpacing: -0.6 }}>
            Önce sesini ölçelim
          </Tx>
          <Tx size={14} weight="semibold" color={theme.onAccent}>
            Ana sayfadan ses aralığı testini yap, sana uygun şarkılar burada listelenecek.
          </Tx>
        </Tile>
        <View style={{ alignSelf: 'stretch', marginTop: 10 }}>
          <BigButton label="Ana sayfaya git" variant="surface" onPress={() => router.navigate('/')} />
        </View>
      </View>
    );
  }

  // ---------- Liste ----------
  const browsing = query.length > 0 || artists.length > 0 || onlyFavs;
  const header = (
    <View style={{ gap: 10, marginBottom: 10 }}>
      <View style={{ paddingHorizontal: 4 }}>
        <Tx size={14} weight="semibold" color={theme.textMuted}>
          Aralığın {midiToName(range.low_midi)}–{midiToName(range.high_midi)}
          {zone ? ` · rahat ${midiToName(zone.low)}–${midiToName(zone.high)}` : ''}
        </Tx>
        <Tx size={26} weight="heavy" style={{ letterSpacing: -0.5, marginTop: 2 }}>
          {onlyFavs ? 'Favorilerin' : browsing ? 'Şarkılar' : 'Sana uygun şarkılar'}
        </Tx>
        {zone?.adjusted ? (
          <Tx size={12} color={theme.textMuted} style={{ marginTop: 2 }}>
            Rahat bölgen geri bildirimlerine göre ayarlandı.
          </Tx>
        ) : null}
      </View>

      <View style={[s.search, { backgroundColor: theme.surface }]}>
        <Icon name="search" size={18} color={theme.textMuted} />
        <TextInput
          style={[s.input, { color: theme.text }]}
          placeholder="Şarkı ya da sanatçı ara"
          placeholderTextColor={theme.textMuted}
          value={queryInput}
          onChangeText={setQueryInput}
          autoCorrect={false}
          returnKeyType="search"
        />
        {queryInput ? (
          <Pressable onPress={() => setQueryInput('')} hitSlop={8} accessibilityLabel="Aramayı temizle">
            <Icon name="close-circle" size={18} color={theme.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.chipRow}
        keyboardShouldPersistTaps="handled"
      >
        <Chip
          label={`♥ Favorilerim${favIds.size ? ` (${favIds.size})` : ''}`}
          selected={onlyFavs}
          onPress={() => setFavFilter(!onlyFavs)}
        />
        <Chip
          label={`Filtreler${filterCount ? ` (${filterCount})` : ''} ${filtersOpen ? '▴' : '▾'}`}
          selected={filtersOpen || filterCount > 0}
          onPress={() => setFiltersOpen(!filtersOpen)}
        />
        {!filtersOpen &&
          LANGUAGES.slice(0, 2).map(l => (
            <Chip
              key={l.code}
              label={l.label}
              selected={languages.includes(l.code)}
              onPress={() => toggle(languages, setLanguages, l.code)}
            />
          ))}
      </ScrollView>

      {filtersOpen && (
        <Tile style={{ gap: 10 }}>
          <Tx size={13} weight="bold" color={theme.textMuted}>
            DİL
          </Tx>
          <View style={s.wrap}>
            {LANGUAGES.map(l => (
              <Chip
                key={l.code}
                label={l.label}
                selected={languages.includes(l.code)}
                onPress={() => toggle(languages, setLanguages, l.code)}
              />
            ))}
          </View>

          <Tx size={13} weight="bold" color={theme.textMuted} style={{ marginTop: 4 }}>
            TÜR
          </Tx>
          <View style={s.wrap}>
            {GENRES.map(g => (
              <Chip
                key={g.code}
                label={g.label}
                selected={genres.includes(g.code)}
                onPress={() => toggle(genres, setGenres, g.code)}
              />
            ))}
          </View>

          <Tx size={13} weight="bold" color={theme.textMuted} style={{ marginTop: 4 }}>
            SANATÇI
          </Tx>
          {artists.length > 0 && (
            <View style={s.wrap}>
              {artists.map(a => (
                <Chip
                  key={a.id}
                  label={`${a.name}  ✕`}
                  selected
                  onPress={() => setArtists(artists.filter(x => x.id !== a.id))}
                />
              ))}
            </View>
          )}
          <View style={[s.search, { backgroundColor: theme.track, marginHorizontal: 0 }]}>
            <Icon name="person" size={16} color={theme.textMuted} />
            <TextInput
              style={[s.input, { color: theme.text }]}
              placeholder="Sanatçı ara (ör. Manifest)"
              placeholderTextColor={theme.textMuted}
              value={artistInput}
              onChangeText={setArtistInput}
              autoCorrect={false}
            />
          </View>
          {artistHits.length > 0 && (
            <View style={[s.hits, { backgroundColor: theme.track }]}>
              {artistHits.map((h, i) => (
                <Pressable
                  key={h.id}
                  style={[s.hit, i > 0 && { borderTopWidth: 1, borderTopColor: theme.surfaceBorder }]}
                  onPress={() => {
                    setArtists([...artists, { id: h.id, name: h.name }]);
                    setArtistInput('');
                    setArtistHits([]);
                  }}
                >
                  <Tx size={15} weight="semibold">
                    {h.name}
                  </Tx>
                  <Tx size={12} color={theme.textMuted}>
                    {h.song_count} şarkı
                  </Tx>
                </Pressable>
              ))}
            </View>
          )}
          {artistInput.trim().length > 0 &&
            artistSearched === artistInput.trim() &&
            artistHits.length === 0 && (
              <Tx size={13} color={theme.textMuted}>
                Bu adla başlayan sanatçı bulunamadı{languages.length ? ' (seçili dillerde)' : ''}.
              </Tx>
            )}
        </Tile>
      )}

      <View style={s.countRow}>
        <Tx size={14} weight="heavy" color={theme.accentLight}>
          {loading && page === 0 ? 'Aranıyor…' : `${total.toLocaleString('tr-TR')} şarkı`}
        </Tx>
        {anyFilter && (
          <Tx size={13} weight="bold" color={theme.textMuted} onPress={clearAll} style={{ padding: 4 }}>
            Filtreleri temizle
          </Tx>
        )}
      </View>
      {browsing ? (
        <Tx size={12} color={theme.textMuted} style={{ paddingHorizontal: 4, marginTop: -6 }}>
          {onlyFavs
            ? 'Favorilerinde sana uymayan şarkılar da gösterilir.'
            : 'Aramada sana uymayan şarkılar da gösterilir.'}
        </Tx>
      ) : null}
      {error ? (
        <Tx size={13} color={theme.status.far.text} style={{ paddingHorizontal: 4 }}>
          {error}
        </Tx>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Backdrop />
      <FlatList
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: insets.top + 16,
          paddingBottom: insets.bottom + BottomTabInset + 16,
        }}
        data={songs}
        keyExtractor={x => String(x.id)}
        ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={theme.accent}
            colors={[theme.accent]}
          />
        }
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        renderItem={({ item }) => (
          <SongRow
            song={item}
            playing={preview.songId === item.id ? preview.status : 'idle'}
            favorite={favIds.has(item.id)}
            onOpen={() => setSheetSong(item)}
          />
        )}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={
          !loading && !error ? (
            <Tile style={{ alignItems: 'center', paddingVertical: 24 }}>
              <Tx size={14} color={theme.textMuted} style={{ textAlign: 'center', lineHeight: 20 }}>
                {onlyFavs && favIds.size === 0
                  ? 'Henüz favorin yok. Bir şarkının ayrıntılarındaki kalbe basarak ekleyebilirsin.'
                  : browsing
                    ? 'Aramana uyan şarkı bulunamadı.'
                    : 'Bu filtrelerle sana uyan şarkı bulunamadı. Birkaç filtreyi kaldırmayı dene.'}
              </Tx>
            </Tile>
          ) : undefined
        }
        ListFooterComponent={
          loading && page > 0 ? (
            <ActivityIndicator style={{ marginVertical: 16 }} color={theme.accent} />
          ) : !hasMore && songs.length > 0 ? (
            <Tx size={12} color={theme.textMuted} style={{ textAlign: 'center', marginVertical: 16 }}>
              Hepsi bu kadar
            </Tx>
          ) : undefined
        }
      />
      <SongSheet
        song={sheetSong}
        rating={sheetSong ? feedback[sheetSong.id] : undefined}
        onRate={r => {
          if (sheetSong) giveFeedback(sheetSong, r);
        }}
        favorite={sheetSong ? favIds.has(sheetSong.id) : false}
        onFavorite={() => {
          if (sheetSong) toggleFavorite(sheetSong.id);
        }}
        onClose={() => setSheetSong(null)}
      />
    </View>
  );
}

// Listede şarkı satırı: kapak, ad, uygunluk ve 30 sn dinle. Dokununca ayrıntı ve sözler açılır.
function SongRow({ song, playing, favorite, onOpen }) {
  const { theme } = useAppTheme();
  const fit = fitInfo(song);
  const isRap = song.flags.includes('rap');
  return (
    <Tile onPress={onOpen} style={s.row} accessibilityLabel={`${song.title}, ayrıntılar ve sözler`}>
      {song.cover_url ? (
        <Image source={{ uri: song.cover_url }} style={s.cover} />
      ) : (
        <View style={[s.cover, s.coverEmpty, { backgroundColor: theme.track }]}>
          <Icon name="musical-note" size={22} color={theme.textMuted} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Tx size={15} weight="heavy" numberOfLines={1} style={{ flexShrink: 1 }}>
            {song.title}
          </Tx>
          {favorite ? <Icon name="heart" size={14} color={theme.status.far.main} /> : null}
        </View>
        {song.artist ? (
          <Tx size={12} color={theme.textMuted} numberOfLines={1}>
            {song.artist}
          </Tx>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
          {isRap ? (
            <Tx size={12} color={theme.textMuted}>
              Rap · aralık pek belirleyici değil
            </Tx>
          ) : (
            <FitBadge kind={fit.kind} label={fit.short} />
          )}
        </View>
        <Tx size={12} weight="bold" color={theme.accentLight} style={{ marginTop: 2 }}>
          Ayrıntılar ve sözler ›
        </Tx>
      </View>
      {song.deezer_link && playing !== 'error' ? (
        <PlayButton
          size={44}
          playing={playing === 'playing'}
          loading={playing === 'loading'}
          onPress={() =>
            playing === 'playing' || playing === 'loading'
              ? stopPreview()
              : playPreview(song.id, song.deezer_link)
          }
        />
      ) : song.deezer_link ? (
        <Tx size={11} color={theme.textMuted} style={{ width: 52, textAlign: 'center' }}>
          Önizleme yok
        </Tx>
      ) : null}
    </Tile>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 48,
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  input: { flex: 1, fontFamily: 'Manrope_600SemiBold', fontSize: 15, paddingVertical: 0 },
  chipRow: { gap: 8, paddingHorizontal: 2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hits: { borderRadius: 12, overflow: 'hidden' },
  hit: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  countRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
    marginTop: 2,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  cover: { width: 60, height: 60, borderRadius: 14 },
  coverEmpty: { alignItems: 'center', justifyContent: 'center' },
});

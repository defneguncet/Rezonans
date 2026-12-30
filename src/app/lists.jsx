// Listelerim sekmesi: repertuvar ve kullanıcının oluşturduğu şarkı listeleri
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Backdrop,
  BigButton,
  Chip,
  FitBadge,
  Icon,
  IconBadge,
  PlayButton,
  SquareButton,
  Tile,
  Tx,
  alpha,
} from '@/components/bento';
import { STATUS_LABEL, transposeText } from '@/components/song-library';
import AddSongs from '@/components/add-songs';
import SongSheet from '@/components/song-sheet';
import { BottomTabInset } from '@/constants/theme';
import {
  addFavorite,
  addToPlaylist,
  addToRepertoire,
  createPlaylist,
  deletePlaylist,
  getFavoriteIds,
  getLastResult,
  getMyFeedback,
  getPlaylists,
  getPlaylistSongIds,
  getRepertoire,
  getSongsByIds,
  removeFavorite,
  removeFeedback,
  removeFromPlaylist,
  renamePlaylist,
  savePlaylistOrder,
  setFeedback,
} from '@/db/data';
import { useAppTheme } from '@/hooks/use-app-theme';
import { playPreview, stopPreview, usePreview } from '@/lib/preview';
import { fitInfo } from '@/lib/song-fit';

export default function ListsScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const preview = usePreview();

  const [view, setView] = useState({ kind: 'home' });
  const viewRef = useRef(view);
  viewRef.current = view;

  // Ortak veriler
  const [range, setRange] = useState(null);
  const [playlists, setPlaylists] = useState(null);
  const [repertoire, setRepertoire] = useState([]);
  const [feedback, setFeedbackMap] = useState({});
  const feedbackRef = useRef([]);
  const [favIds, setFavIds] = useState(new Set());
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // Açık listenin şarkıları
  const [songIds, setSongIds] = useState([]);
  const [songs, setSongs] = useState(new Map());
  const [loadingSongs, setLoadingSongs] = useState(false);
  const [repFilter, setRepFilter] = useState('hepsi');
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [newListName, setNewListName] = useState('');
  const [sheetSong, setSheetSong] = useState(null);
  const [adding, setAdding] = useState(false); // şarkı ekleme ekranı açık mı

  // Listeler sayfasının ve açık listenin verisini yükle
  const loadAll = useCallback(async () => {
    setError('');
    try {
      const [r, fb, favs, lists, rep] = await Promise.all([
        getLastResult().catch(() => null),
        getMyFeedback(),
        getFavoriteIds(),
        getPlaylists(),
        getRepertoire(),
      ]);
      setRange(r);
      feedbackRef.current = fb;
      setFeedbackMap(Object.fromEntries(fb.map(f => [f.song_id, f.rating])));
      setFavIds(new Set(favs));
      setPlaylists(lists);
      setRepertoire(rep);

      const v = viewRef.current;
      if (v.kind === 'home') return;
      setLoadingSongs(true);
      const ids = v.kind === 'rep' ? rep.map(x => x.song_id) : await getPlaylistSongIds(v.id);
      setSongIds(ids);
      setSongs(await getSongsByIds(ids, r, fb));
    } catch (e) {
      console.log('Listeler yüklenemedi:', e);
      setError('Listeler alınamadı. İnternet bağlantını kontrol et.');
    } finally {
      setLoadingSongs(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAll();
      return () => stopPreview();
    }, [loadAll]),
  );

  const open = v => {
    setView(v);
    viewRef.current = v;
    setEditing(false);
    setRepFilter('hepsi');
    setSongIds([]);
    setSongs(new Map());
    if (v.kind === 'list') setNameInput(v.name);
    if (v.kind !== 'home') loadAll();
  };

  // ---------- Geri bildirim ve favori (ayrıntı ekranı için) ----------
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
    } catch (e) {
      console.log('Geri bildirim kaydedilemedi:', e);
      setFeedbackMap(m => ({ ...m, ...(prev ? { [song.id]: prev } : {}) }));
    }
  };

  const toggleFavorite = async songId => {
    const was = favIds.has(songId);
    const flip = on =>
      setFavIds(p => {
        const n = new Set(p);
        if (on) n.add(songId);
        else n.delete(songId);
        return n;
      });
    flip(!was);
    try {
      if (was) await removeFavorite(songId);
      else await addFavorite(songId);
    } catch (e) {
      console.log('Favori kaydedilemedi:', e);
      flip(was);
    }
  };

  // ---------- Liste işlemleri ----------
  const createList = async () => {
    const name = newListName.trim();
    if (!name) return;
    try {
      await createPlaylist(name);
      setNewListName('');
      loadAll();
    } catch (e) {
      console.log('Liste oluşturulamadı:', e);
      setError('Liste oluşturulamadı.');
    }
  };

  const saveName = async () => {
    if (view.kind !== 'list') return;
    const name = nameInput.trim();
    if (!name || name === view.name) {
      setEditing(false);
      return;
    }
    try {
      await renamePlaylist(view.id, name);
      const v = { kind: 'list', id: view.id, name };
      setView(v);
      viewRef.current = v;
      setEditing(false);
      loadAll();
    } catch (e) {
      console.log('Ad değiştirilemedi:', e);
      setError('Ad değiştirilemedi.');
    }
  };

  const askDelete = () => {
    if (view.kind !== 'list') return;
    Alert.alert('Liste silinsin mi?', `"${view.name}" listesi silinecek. Şarkılar uygulamada kalır.`, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          try {
            await deletePlaylist(view.id);
            open({ kind: 'home' });
            loadAll();
          } catch (e) {
            console.log('Liste silinemedi:', e);
            setError('Liste silinemedi.');
          }
        },
      },
    ]);
  };

  const removeSong = async songId => {
    if (view.kind !== 'list') return;
    const before = songIds;
    setSongIds(before.filter(id => id !== songId));
    try {
      await removeFromPlaylist(view.id, songId);
    } catch (e) {
      console.log('Şarkı çıkarılamadı:', e);
      setSongIds(before);
      setError('Şarkı çıkarılamadı.');
    }
  };

  const move = async (index, dir) => {
    if (view.kind !== 'list') return;
    const j = index + dir;
    if (j < 0 || j >= songIds.length) return;
    const before = songIds;
    const next = [...songIds];
    [next[index], next[j]] = [next[j], next[index]];
    setSongIds(next);
    try {
      await savePlaylistOrder(view.id, next);
    } catch (e) {
      console.log('Sıra kaydedilemedi:', e);
      setSongIds(before);
      setError('Sıra kaydedilemedi.');
    }
  };

  // Android geri tuşu: düzenlemeyi kapatır, listeden Listelerim'e, oradan Ana Sayfa'ya döner
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (editing) {
          setEditing(false);
          return true;
        }
        if (view.kind !== 'home') {
          open({ kind: 'home' });
          return true;
        }
        router.navigate('/');
        return true;
      });
      return () => sub.remove();
    }, [editing, view]),
  ); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Ekranlar ----------
  const repById = new Map(repertoire.map(r => [r.song_id, r]));
  const padding = { paddingTop: insets.top + 16, paddingBottom: insets.bottom + BottomTabInset + 16 };

  const sheet = (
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
      onLibraryChange={() => {
        /* kapanınca yenilenecek */
      }}
      onClose={() => {
        setSheetSong(null);
        loadAll();
      }}
    />
  );

  const refreshControl = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        loadAll();
      }}
      tintColor={theme.accent}
      colors={[theme.accent]}
    />
  );

  // Listelerim ana sayfası
  if (view.kind === 'home') {
    const ready = repertoire.filter(r => r.status === 'hazir').length;
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Backdrop />
        <FlatList
          contentContainerStyle={[s.content, padding]}
          data={playlists ?? []}
          keyExtractor={l => String(l.id)}
          refreshControl={refreshControl}
          keyboardShouldPersistTaps="handled"
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          ListHeaderComponent={
            <View style={{ gap: 10, marginBottom: 10 }}>
              <View style={{ paddingHorizontal: 4 }}>
                <Tx size={14} weight="semibold" color={theme.textMuted}>
                  Kütüphanen
                </Tx>
                <Tx size={26} weight="heavy" style={{ letterSpacing: -0.5, marginTop: 2 }}>
                  Listelerim
                </Tx>
              </View>
              {error ? (
                <Tx size={13} color={theme.status.far.text}>
                  {error}
                </Tx>
              ) : null}

              <Tile
                variant="accent"
                onPress={() => open({ kind: 'rep' })}
                accessibilityLabel="Repertuvarım"
                style={{ gap: 14 }}
              >
                <View style={s.between}>
                  <Tx size={13} weight="bold" color={theme.onAccent}>
                    Repertuvarım
                  </Tx>
                  <Icon name="chevron-forward" size={20} color={theme.onAccent} />
                </View>
                {repertoire.length === 0 ? (
                  <Tx size={20} weight="heavy" color={theme.onAccent} style={{ lineHeight: 25 }}>
                    Söyleyebildiğin ve çalıştığın şarkılar burada toplanır.
                  </Tx>
                ) : (
                  <View style={s.repStats}>
                    {[
                      [String(repertoire.length), 'şarkı'],
                      [String(ready), 'hazır'],
                      [String(repertoire.length - ready), 'öğreniyorum'],
                    ].map(([n, label]) => (
                      <View key={label} style={[s.repStat, { backgroundColor: alpha(theme.onAccent, 0.12) }]}>
                        <Tx size={28} weight="heavy" color={theme.onAccent} style={{ letterSpacing: -0.6 }}>
                          {n}
                        </Tx>
                        <Tx size={12} weight="bold" color={theme.onAccent}>
                          {label}
                        </Tx>
                      </View>
                    ))}
                  </View>
                )}
              </Tile>

              <Tx size={16} weight="heavy" style={{ paddingHorizontal: 4, marginTop: 8 }}>
                Şarkı listelerin
              </Tx>
              <View style={s.newRow}>
                <View style={[s.search, { backgroundColor: theme.surface, flex: 1 }]}>
                  <Icon name="add" size={18} color={theme.textMuted} />
                  <TextInput
                    style={[s.input, { color: theme.text }]}
                    value={newListName}
                    onChangeText={setNewListName}
                    placeholder="Yeni liste adı (ör. Karaoke gecesi)"
                    placeholderTextColor={theme.textMuted}
                    maxLength={60}
                    onSubmitEditing={createList}
                    returnKeyType="done"
                  />
                </View>
                <Pressable
                  onPress={createList}
                  disabled={!newListName.trim()}
                  accessibilityRole="button"
                  style={[
                    s.createBtn,
                    { backgroundColor: theme.accent },
                    !newListName.trim() && { opacity: 0.5 },
                  ]}
                >
                  <Tx size={14} weight="heavy" color={theme.onAccent}>
                    Oluştur
                  </Tx>
                </Pressable>
              </View>
              {playlists === null ? (
                <ActivityIndicator color={theme.accent} style={{ marginTop: 24 }} />
              ) : null}
            </View>
          }
          ListEmptyComponent={
            playlists === null ? undefined : (
              <Tile style={{ alignItems: 'center', paddingVertical: 22 }}>
                <Tx size={14} color={theme.textMuted} style={{ textAlign: 'center', lineHeight: 20 }}>
                  Henüz listen yok. Yukarıdan bir liste oluştur, sonra içine "+ Şarkı ekle" ile şarkı ekle.
                </Tx>
              </Tile>
            )
          }
          renderItem={({ item }) => (
            <Tile
              onPress={() => open({ kind: 'list', id: item.id, name: item.name })}
              style={s.row}
              accessibilityLabel={`${item.name} listesi`}
            >
              {item.cover_url ? (
                <Image source={{ uri: item.cover_url }} style={s.cover} />
              ) : (
                <IconBadge name="musical-notes" size={56} />
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Tx size={16} weight="heavy" numberOfLines={1}>
                  {item.name}
                </Tx>
                <Tx size={12} color={theme.textMuted} style={{ marginTop: 2 }}>
                  {item.song_count} şarkı
                </Tx>
              </View>
              <Icon name="chevron-forward" size={20} color={theme.textMuted} />
            </Tile>
          )}
        />
        {sheet}
      </View>
    );
  }

  // Repertuvar ya da bir şarkı listesi
  const isRep = view.kind === 'rep';
  let shownIds = songIds;
  if (isRep && repFilter !== 'hepsi') shownIds = songIds.filter(id => repById.get(id)?.status === repFilter);
  const shown = shownIds.map(id => songs.get(id)).filter(x => !!x);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Backdrop />
      <FlatList
        contentContainerStyle={[s.content, padding]}
        data={shown}
        keyExtractor={x => String(x.id)}
        refreshControl={refreshControl}
        keyboardShouldPersistTaps="handled"
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 10 }}>
            <View style={s.between}>
              <SquareButton icon="chevron-back" label="Listelerim" onPress={() => open({ kind: 'home' })} />
              {!isRep && (
                <Pressable
                  onPress={() => (editing ? saveName() : setEditing(true))}
                  hitSlop={6}
                  accessibilityRole="button"
                  style={[s.editBtn, { backgroundColor: editing ? theme.accent : theme.surface }]}
                >
                  <Tx size={14} weight="heavy" color={editing ? theme.onAccent : theme.text}>
                    {editing ? 'Bitti' : 'Düzenle'}
                  </Tx>
                </Pressable>
              )}
            </View>

            {editing && !isRep ? (
              <Tile style={{ gap: 10 }}>
                <Tx size={13} weight="bold" color={theme.textMuted}>
                  LİSTENİN ADI
                </Tx>
                <TextInput
                  style={[s.nameInput, { backgroundColor: theme.track, color: theme.text }]}
                  value={nameInput}
                  onChangeText={setNameInput}
                  maxLength={60}
                  onSubmitEditing={saveName}
                  returnKeyType="done"
                />
                <Tx
                  size={13}
                  weight="bold"
                  color={theme.status.far.text}
                  onPress={askDelete}
                  style={{ paddingVertical: 4 }}
                >
                  Listeyi sil
                </Tx>
              </Tile>
            ) : (
              <View style={{ paddingHorizontal: 4 }}>
                <Tx size={14} weight="semibold" color={theme.textMuted}>
                  {shown.length} şarkı{!range ? ' · uygunluk için önce ses testini yap' : ''}
                </Tx>
                <Tx size={26} weight="heavy" style={{ letterSpacing: -0.5, marginTop: 2 }} numberOfLines={2}>
                  {isRep ? 'Repertuvarım' : view.name}
                </Tx>
              </View>
            )}
            {error ? (
              <Tx size={13} color={theme.status.far.text} style={{ paddingHorizontal: 4 }}>
                {error}
              </Tx>
            ) : null}

            {!editing && (
              <BigButton
                label="+ Şarkı ekle"
                onPress={() => {
                  stopPreview();
                  setAdding(true);
                }}
              />
            )}

            {isRep && (
              <View style={s.chips}>
                {['hepsi', 'hazir', 'ogreniyorum'].map(f => (
                  <Chip
                    key={f}
                    label={f === 'hepsi' ? 'Hepsi' : STATUS_LABEL[f]}
                    selected={repFilter === f}
                    onPress={() => setRepFilter(f)}
                  />
                ))}
              </View>
            )}
            {loadingSongs && shown.length === 0 ? (
              <ActivityIndicator color={theme.accent} style={{ marginTop: 24 }} />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          loadingSongs ? undefined : (
            <Tile style={{ alignItems: 'center', paddingVertical: 22 }}>
              <Tx size={14} color={theme.textMuted} style={{ textAlign: 'center', lineHeight: 20 }}>
                {isRep
                  ? 'Repertuvarında şarkı yok. Yukarıdaki "+ Şarkı ekle" ile arayıp ekleyebilirsin.'
                  : 'Bu listede şarkı yok. Yukarıdaki "+ Şarkı ekle" ile arayıp ekleyebilirsin.'}
              </Tx>
            </Tile>
          )
        }
        renderItem={({ item, index }) => (
          <SongRow
            song={item}
            rep={repById.get(item.id)}
            showFit={!!range}
            showRepDetails={isRep}
            playing={preview.songId === item.id ? preview.status : 'idle'}
            editing={editing && !isRep}
            onOpen={() => setSheetSong(item)}
            onUp={() => move(index, -1)}
            onDown={() => move(index, 1)}
            onRemove={() => removeSong(item.id)}
          />
        )}
      />
      {sheet}
      <AddSongs
        visible={adding}
        title={isRep ? 'Repertuvara şarkı ekle' : `"${view.kind === 'list' ? view.name : ''}" listesine ekle`}
        existingIds={songIds}
        range={range}
        feedback={feedbackRef.current}
        onAdd={async song => {
          if (view.kind === 'rep') await addToRepertoire(song.id, song.shift);
          else if (view.kind === 'list') await addToPlaylist(view.id, song.id);
        }}
        onClose={() => {
          setAdding(false);
          loadAll();
        }}
      />
    </View>
  );
}

// Liste ve repertuvardaki şarkı satırı. Düzenle modunda sıra ve silme düğmeleri çıkar.
function SongRow({ song, rep, showFit, showRepDetails, playing, editing, onOpen, onUp, onDown, onRemove }) {
  const { theme } = useAppTheme();
  const fit = fitInfo(song);
  return (
    <Tile onPress={editing ? undefined : onOpen} style={s.row} accessibilityLabel={song.title}>
      {song.cover_url ? (
        <Image source={{ uri: song.cover_url }} style={s.cover} />
      ) : (
        <IconBadge name="musical-note" size={56} />
      )}
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Tx size={15} weight="heavy" numberOfLines={1}>
          {song.title}
        </Tx>
        {song.artist ? (
          <Tx size={12} color={theme.textMuted} numberOfLines={1}>
            {song.artist}
          </Tx>
        ) : null}
        {rep && (
          <Tx size={12} weight="bold" color={theme.accentLight}>
            {showRepDetails ? '' : 'Repertuvarda · '}
            {STATUS_LABEL[rep.status]} · {transposeText(rep.transpose)}
            {showRepDetails && rep.sung_count > 0 ? ` · ${rep.sung_count} kez` : ''}
          </Tx>
        )}
        {showFit && !song.flags.includes('rap') && !editing ? (
          <FitBadge kind={fit.kind} label={fit.short} />
        ) : null}
      </View>
      {editing ? (
        <View style={s.editCol}>
          <SmallIcon icon="chevron-up" label="Yukarı taşı" onPress={onUp} />
          <SmallIcon icon="chevron-down" label="Aşağı taşı" onPress={onDown} />
          <SmallIcon icon="close" label="Listeden çıkar" onPress={onRemove} danger />
        </View>
      ) : song.deezer_link && playing !== 'error' ? (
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
      ) : null}
    </Tile>
  );
}

function SmallIcon({ icon, label, onPress, danger }) {
  const { theme } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [s.smallIcon, { backgroundColor: theme.track }, pressed && { opacity: 0.7 }]}
    >
      <Icon name={icon} size={16} color={danger ? theme.status.far.text : theme.text} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: 16 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  repStats: { flexDirection: 'row', gap: 8 },
  repStat: { flex: 1, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  newRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 48,
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  input: { flex: 1, fontFamily: 'Manrope_600SemiBold', fontSize: 15, paddingVertical: 0 },
  createBtn: { height: 48, paddingHorizontal: 16, borderRadius: 16, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  cover: { width: 56, height: 56, borderRadius: 14 },
  editBtn: { height: 44, paddingHorizontal: 16, borderRadius: 14, justifyContent: 'center' },
  nameInput: {
    height: 46,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontFamily: 'Manrope_700Bold',
    fontSize: 16,
  },
  chips: { flexDirection: 'row', gap: 8 },
  editCol: { gap: 6 },
  smallIcon: { width: 32, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
});

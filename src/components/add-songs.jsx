// Listelerim'den şarkı ekleme: Şarkılar sekmesine gitmeden arayıp listeye ya da repertuvara ekler.
// Arama kutusu boşken ölçüme göre öneriler gösterilir.
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FitBadge, Icon, PlayButton, SquareButton, Tile, Tx } from '@/components/bento';
import { searchSongsForAdd } from '@/db/data';
import { useAppTheme } from '@/hooks/use-app-theme';
import { playPreview, stopPreview, usePreview } from '@/lib/preview';
import { fitInfo } from '@/lib/song-fit';

export default function AddSongs({ visible, title, existingIds, range, feedback, onAdd, onClose }) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const preview = usePreview();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [added, setAdded] = useState(new Set());
  const [busy, setBusy] = useState(null);
  const requestNo = useRef(0);

  // Her açılışta sıfırla
  useEffect(() => {
    if (!visible) return;
    setQuery('');
    setAdded(new Set(existingIds));
    setError('');
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // Yazdıkça ara (300 ms bekleyerek). Eski istek geç gelirse yok sayılır.
  useEffect(() => {
    if (!visible) return;
    const my = ++requestNo.current;
    setLoading(true);
    const t = setTimeout(
      () => {
        searchSongsForAdd(query, range, feedback)
          .then(songs => {
            if (my === requestNo.current) {
              setResults(songs);
              setError('');
            }
          })
          .catch(e => {
            console.log('Şarkı aranamadı:', e);
            if (my === requestNo.current) setError('Şarkılar alınamadı. İnternet bağlantını kontrol et.');
          })
          .finally(() => {
            if (my === requestNo.current) setLoading(false);
          });
      },
      query ? 300 : 0,
    );
    return () => clearTimeout(t);
  }, [query, visible, range, feedback]);

  const add = async song => {
    if (added.has(song.id) || busy !== null) return;
    setBusy(song.id);
    try {
      await onAdd(song);
      setAdded(s => new Set(s).add(song.id));
    } catch (e) {
      console.log('Şarkı eklenemedi:', e);
      setError('Şarkı eklenemedi. Tekrar dene.');
    } finally {
      setBusy(null);
    }
  };

  const close = () => {
    stopPreview();
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top + 16 }}>
        <View style={s.top}>
          <SquareButton icon="close" label="Kapat" onPress={close} />
          <Tx size={18} weight="heavy" numberOfLines={1} style={{ flex: 1 }}>
            {title}
          </Tx>
        </View>

        <View style={[s.search, { backgroundColor: theme.surface }]}>
          <Icon name="search" size={18} color={theme.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Şarkı ya da sanatçı ara"
            placeholderTextColor={theme.textMuted}
            style={[s.input, { color: theme.text }]}
            autoFocus
            returnKeyType="search"
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Aramayı temizle">
              <Icon name="close-circle" size={18} color={theme.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <Tx size={12} weight="bold" color={theme.textMuted} style={s.hint}>
          {query ? 'Arama sonuçları' : range ? 'Sana uyan şarkılar' : 'Popüler şarkılar'}
        </Tx>
        {error ? (
          <Tx size={13} color={theme.status.far.text} style={s.hint}>
            {error}
          </Tx>
        ) : null}

        <FlatList
          data={results}
          keyExtractor={x => String(x.id)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24, gap: 8 }}
          ListEmptyComponent={
            loading ? (
              <ActivityIndicator color={theme.accent} style={{ marginTop: 24 }} />
            ) : (
              <Tx size={14} color={theme.textMuted} style={{ marginTop: 16, textAlign: 'center' }}>
                {query ? 'Bu aramayla şarkı bulunamadı.' : ''}
              </Tx>
            )
          }
          renderItem={({ item }) => {
            const fit = fitInfo(item);
            const isAdded = added.has(item.id);
            const st = preview.songId === item.id ? preview.status : 'idle';
            return (
              <Tile style={s.row}>
                {item.cover_url ? (
                  <Image source={{ uri: item.cover_url }} style={s.cover} />
                ) : (
                  <View style={[s.cover, { backgroundColor: theme.track }]} />
                )}
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Tx size={15} weight="heavy" numberOfLines={1}>
                    {item.title}
                  </Tx>
                  <Tx size={12} color={theme.textMuted} numberOfLines={1}>
                    {item.artist ?? ''}
                  </Tx>
                  {range && !item.flags.includes('rap') ? (
                    <FitBadge kind={fit.kind} label={fit.short} />
                  ) : null}
                </View>
                {item.deezer_link ? (
                  <PlayButton
                    size={38}
                    playing={st === 'playing'}
                    loading={st === 'loading'}
                    onPress={() =>
                      st === 'playing' || st === 'loading'
                        ? stopPreview()
                        : playPreview(item.id, item.deezer_link)
                    }
                  />
                ) : null}
                <Pressable
                  onPress={() => add(item)}
                  disabled={isAdded || busy !== null}
                  accessibilityRole="button"
                  accessibilityLabel={isAdded ? 'Eklendi' : `${item.title} ekle`}
                  style={[s.addBtn, { backgroundColor: isAdded ? theme.track : theme.accent }]}
                >
                  {busy === item.id ? (
                    <ActivityIndicator size="small" color={theme.onAccent} />
                  ) : (
                    <Icon
                      name={isAdded ? 'checkmark' : 'add'}
                      size={20}
                      color={isAdded ? theme.accentLight : theme.onAccent}
                    />
                  )}
                </Pressable>
              </Tile>
            );
          }}
        />
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, marginBottom: 12 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    height: 48,
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  input: { flex: 1, fontFamily: 'Manrope_600SemiBold', fontSize: 15, paddingVertical: 0 },
  hint: { paddingHorizontal: 20, marginTop: 14, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },
  cover: { width: 48, height: 48, borderRadius: 12 },
  addBtn: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});

// Şarkı ayrıntı ekranındaki "Repertuvarım" kutusu ve "Listeye ekle" penceresi.
// Kendi verisini kendisi yükler; böylece hem Şarkılar hem Listelerim sekmesinde aynen çalışır.
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { F, Icon, Tile } from '@/components/bento';
import {
  addToPlaylist,
  addToRepertoire,
  createPlaylist,
  getPlaylistIdsForSong,
  getPlaylists,
  getRepertoireItem,
  markSung,
  removeFromPlaylist,
  removeFromRepertoire,
  updateRepertoire,
} from '@/db/data';
import { useAppTheme, useStyles } from '@/hooks/use-app-theme';

// −2 → "Karaokede −2", 0 → "Orijinal ton"
export function transposeText(t) {
  if (t === 0) return 'Orijinal ton';
  return `Karaokede ${t > 0 ? '+' : '−'}${Math.abs(t)}`;
}

export const STATUS_LABEL = {
  ogreniyorum: 'Öğreniyorum',
  hazir: 'Hazır',
};

function dateText(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
}

export default function SongLibrary({ song, onChange }) {
  const styles = useStyles(makeStyles);
  const { theme } = useAppTheme();
  const [item, setItem] = useState(undefined); // undefined = yükleniyor
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    setItem(undefined);
    setError('');
    getRepertoireItem(song.id)
      .then(r => {
        setItem(r);
        setNote(r?.note ?? '');
      })
      .catch(e => {
        console.log('Repertuvar okunamadı:', e);
        setItem(null);
      });
  }, [song.id]);

  // Önce ekranda değiştir, kaydedilemezse geri al
  const change = async (patch, save) => {
    if (!item) return;
    const before = item;
    setItem({ ...item, ...patch });
    try {
      await save();
      onChange?.();
    } catch (e) {
      console.log('Repertuvar kaydedilemedi:', e);
      setItem(before);
      setError('Kaydedilemedi. İnternet bağlantını kontrol et.');
    }
  };

  const add = async () => {
    setBusy(true);
    setError('');
    try {
      // Uygulamanın önerdiği tonla başla (sana uymuyorsa orijinal ton)
      const suggested = song.fit === 'uymuyor' ? 0 : song.shift;
      const r = await addToRepertoire(song.id, suggested);
      setItem(r);
      setNote('');
      onChange?.();
    } catch (e) {
      console.log('Repertuvara eklenemedi:', e);
      setError('Repertuvara eklenemedi. İnternet bağlantını kontrol et.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await removeFromRepertoire(song.id);
      setItem(null);
      onChange?.();
    } catch (e) {
      console.log('Repertuvardan çıkarılamadı:', e);
      setError('Çıkarılamadı. İnternet bağlantını kontrol et.');
    } finally {
      setBusy(false);
    }
  };

  const sung = async () => {
    if (!item) return;
    setItem({ ...item, sung_count: item.sung_count + 1, last_sung_at: new Date().toISOString() });
    try {
      const n = await markSung(song.id);
      setItem(cur => (cur ? { ...cur, sung_count: n } : cur));
      onChange?.();
    } catch (e) {
      console.log('Sayaç artırılamadı:', e);
      setItem(item);
      setError('Kaydedilemedi. İnternet bağlantını kontrol et.');
    }
  };

  return (
    <Tile style={{ gap: 12 }}>
      <Text style={styles.section}>Repertuvarım ve listelerim</Text>

      {item === undefined ? (
        <ActivityIndicator color={theme.accent} style={{ alignSelf: 'flex-start' }} />
      ) : item === null ? (
        <Pressable style={styles.addBtn} onPress={add} disabled={busy} accessibilityRole="button">
          <Icon name="mic" size={18} color={theme.onAccent} />
          <Text style={styles.addBtnText}>{busy ? 'Ekleniyor…' : 'Repertuvarıma ekle'}</Text>
        </Pressable>
      ) : (
        <View style={styles.card}>
          {/* Durum */}
          <View style={styles.segment}>
            {['ogreniyorum', 'hazir'].map(s => (
              <Pressable
                key={s}
                style={[styles.segBtn, item.status === s && styles.segOn]}
                onPress={() =>
                  item.status !== s && change({ status: s }, () => updateRepertoire(song.id, { status: s }))
                }
              >
                <Text style={[styles.segText, item.status === s && styles.segTextOn]}>{STATUS_LABEL[s]}</Text>
              </Pressable>
            ))}
          </View>

          {/* Söylediğin ton */}
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Söylediğin ton</Text>
              <Text style={styles.value}>{transposeText(item.transpose)}</Text>
            </View>
            <Pressable
              style={styles.step}
              disabled={item.transpose <= -12}
              onPress={() =>
                change({ transpose: item.transpose - 1 }, () =>
                  updateRepertoire(song.id, { transpose: item.transpose - 1 }),
                )
              }
              accessibilityLabel="Tonu düşür"
            >
              <Text style={styles.stepText}>−</Text>
            </Pressable>
            <Pressable
              style={styles.step}
              disabled={item.transpose >= 12}
              onPress={() =>
                change({ transpose: item.transpose + 1 }, () =>
                  updateRepertoire(song.id, { transpose: item.transpose + 1 }),
                )
              }
              accessibilityLabel="Tonu yükselt"
            >
              <Text style={styles.stepText}>+</Text>
            </Pressable>
          </View>

          {/* Kaç kez söyledin */}
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Kaç kez söyledin</Text>
              <Text style={styles.value}>
                {item.sung_count === 0 ? 'Henüz söylemedin' : `${item.sung_count} kez`}
                {item.last_sung_at ? (
                  <Text style={styles.label}> · son: {dateText(item.last_sung_at)}</Text>
                ) : null}
              </Text>
            </View>
            <Pressable style={styles.sungBtn} onPress={sung}>
              <Text style={styles.sungText}>Söyledim</Text>
            </Pressable>
          </View>

          {/* Not */}
          <TextInput
            style={styles.note}
            value={note}
            onChangeText={setNote}
            onEndEditing={() => {
              const v = note.trim();
              if (v !== (item.note ?? ''))
                change({ note: v || null }, () => updateRepertoire(song.id, { note: v || null }));
            }}
            placeholder="Kısa not ekle (ör. nakarattan önce nefes al)"
            placeholderTextColor={theme.textMuted}
            maxLength={300}
            multiline
          />

          <Pressable onPress={remove} disabled={busy} hitSlop={8}>
            <Text style={styles.removeText}>Repertuvardan çıkar</Text>
          </Pressable>
        </View>
      )}

      <Pressable style={styles.listBtn} onPress={() => setPickerOpen(true)} accessibilityRole="button">
        <Icon name="list" size={18} color={theme.text} />
        <Text style={styles.listBtnText}>Listeye ekle</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <PlaylistPicker
        songId={song.id}
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onChange={onChange}
      />
    </Tile>
  );
}

// ---------- "Listeye ekle" penceresi ----------

function PlaylistPicker({ songId, visible, onClose, onChange }) {
  const styles = useStyles(makeStyles);
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [lists, setLists] = useState(null);
  const [inList, setInList] = useState(new Set());
  const [newName, setNewName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setLists(null);
    setError('');
    Promise.all([getPlaylists(), getPlaylistIdsForSong(songId)])
      .then(([l, ids]) => {
        setLists(l);
        setInList(new Set(ids));
      })
      .catch(e => {
        console.log('Listeler okunamadı:', e);
        setLists([]);
        setError('Listeler alınamadı.');
      });
  }, [visible, songId]);

  const toggle = async id => {
    const has = inList.has(id);
    const flip = on =>
      setInList(prev => {
        const next = new Set(prev);
        if (on) next.add(id);
        else next.delete(id);
        return next;
      });
    flip(!has);
    try {
      if (has) await removeFromPlaylist(id, songId);
      else await addToPlaylist(id, songId);
      onChange?.();
    } catch (e) {
      console.log('Liste güncellenemedi:', e);
      flip(has);
      setError('Kaydedilemedi. İnternet bağlantını kontrol et.');
    }
  };

  const create = async () => {
    const name = newName.trim();
    if (!name) return;
    try {
      const id = await createPlaylist(name);
      await addToPlaylist(id, songId);
      setLists(prev => [{ id, name, song_count: 1, cover_url: null }, ...(prev ?? [])]);
      setInList(prev => new Set(prev).add(id));
      setNewName('');
      onChange?.();
    } catch (e) {
      console.log('Liste oluşturulamadı:', e);
      setError('Liste oluşturulamadı.');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.sheetHead}>
          <Text style={styles.section}>Listeye ekle</Text>
          <Pressable onPress={onClose} hitSlop={10}>
            <Text style={styles.done}>Bitti</Text>
          </Pressable>
        </View>

        <View style={styles.newRow}>
          <TextInput
            style={[styles.note, { flex: 1, minHeight: 0, backgroundColor: theme.track }]}
            value={newName}
            onChangeText={setNewName}
            placeholder="Yeni liste adı (ör. Karaoke gecesi)"
            placeholderTextColor={theme.textMuted}
            maxLength={60}
            onSubmitEditing={create}
            returnKeyType="done"
          />
          <Pressable
            style={[styles.sungBtn, !newName.trim() && { opacity: 0.5 }]}
            onPress={create}
            disabled={!newName.trim()}
          >
            <Text style={styles.sungText}>Oluştur</Text>
          </Pressable>
        </View>

        {lists === null ? (
          <ActivityIndicator color={theme.accent} style={{ marginVertical: 24 }} />
        ) : lists.length === 0 ? (
          <Text style={styles.label}>Henüz listen yok. Yukarıdan ilk listeni oluştur.</Text>
        ) : (
          <ScrollView style={{ maxHeight: 320 }}>
            {lists.map(l => {
              const on = inList.has(l.id);
              return (
                <Pressable key={l.id} style={styles.listRow} onPress={() => toggle(l.id)}>
                  <View style={[styles.check, on && styles.checkOn]}>
                    {on ? <Text style={styles.checkMark}>✓</Text> : null}
                  </View>
                  <Text style={styles.listName} numberOfLines={1}>
                    {l.name}
                  </Text>
                  <Text style={styles.label}>{l.song_count} şarkı</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    </Modal>
  );
}

const makeStyles = t =>
  StyleSheet.create({
    section: { color: t.text, fontSize: 16, fontFamily: F.heavy },
    card: { padding: 12, borderRadius: 16, backgroundColor: t.track, gap: 14 },
    addBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      height: 48,
      borderRadius: 16,
      backgroundColor: t.accent,
    },
    addBtnText: { color: t.onAccent, fontSize: 15, fontFamily: F.heavy },
    listBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      height: 48,
      borderRadius: 16,
      backgroundColor: t.track,
    },
    listBtnText: { color: t.text, fontSize: 15, fontFamily: F.heavy },
    addText: { color: t.accentLight, fontSize: 15, fontFamily: F.bold },
    segment: { flexDirection: 'row', borderRadius: 12, backgroundColor: t.surface, padding: 3 },
    segBtn: { flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 10 },
    segOn: { backgroundColor: t.accent },
    segText: { color: t.textBody, fontSize: 14, fontFamily: F.semibold },
    segTextOn: { color: t.onAccent, fontFamily: F.heavy },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    label: { color: t.textMuted, fontSize: 12, fontFamily: F.regular },
    value: { color: t.text, fontSize: 15, fontFamily: F.bold, marginTop: 2 },
    step: {
      width: 42,
      height: 42,
      borderRadius: 14,
      backgroundColor: t.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepText: { color: t.text, fontSize: 20, fontFamily: F.bold, marginTop: -2 },
    sungBtn: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, backgroundColor: t.accent },
    sungText: { color: t.onAccent, fontSize: 14, fontFamily: F.heavy },
    note: {
      minHeight: 44,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 12,
      backgroundColor: t.surface,
      color: t.text,
      fontSize: 14,
      fontFamily: F.regular,
    },
    removeText: { color: t.status.far.text, fontSize: 13, fontFamily: F.bold },
    error: { color: t.status.far.text, fontSize: 13, fontFamily: F.regular },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
    sheet: {
      backgroundColor: t.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 16,
      gap: 12,
    },
    sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    done: { color: t.accentLight, fontSize: 16, fontFamily: F.heavy },
    newRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
    check: {
      width: 26,
      height: 26,
      borderRadius: 8,
      borderWidth: 1.5,
      borderColor: t.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkOn: { backgroundColor: t.accent, borderColor: t.accent },
    checkMark: { color: t.onAccent, fontSize: 15, fontFamily: F.heavy },
    listName: { flex: 1, color: t.text, fontSize: 15, fontFamily: F.semibold },
  });

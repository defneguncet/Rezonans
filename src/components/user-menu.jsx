import { F } from '@/components/bento';
import { DARK_THEMES, LIGHT_THEMES, Themes } from '@/constants/theme';
import { AboutSheet, AccountSheet, SongPrefsSheet } from '@/components/settings-sheets';
import { saveSettings, saveTheme } from '@/db/data';
import { useAppTheme, useStyles } from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';
import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// onDataChanged: ölçüm geçmişi silinince Ana Sayfa yenilensin diye
export default function UserMenu({ onDataChanged } = {}) {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets(); // telefonun üstündeki saat/çentik alanı kadar boşluk
  const { user, signOut, updateUser } = useAuth();
  const { themeName, setThemeName, noteStyle, setNoteStyle } = useAppTheme();
  const [open, setOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [sheet, setSheet] = useState(null);

  if (!user) return null;

  // Temayı hemen uygula, arkadan hesaba kaydet (bir dahaki girişte de gelsin)
  const chooseTheme = name => {
    setThemeName(name);
    saveTheme(user.id, name).catch(e => console.log('Tema kaydedilemedi:', e));
  };

  // Nota gösterimini hemen uygula, arkadan kaydet; kaydedilemezse geri al
  const chooseNoteStyle = style => {
    if (style === noteStyle) return;
    const prev = noteStyle;
    setNoteStyle(style);
    updateUser({ noteStyle: style });
    saveSettings(user.id, { note_style: style }).catch(e => {
      console.log('Nota gösterimi kaydedilemedi:', e);
      setNoteStyle(prev);
      updateUser({ noteStyle: prev });
      Alert.alert(
        'Kaydedilemedi',
        /note_style|schema cache|does not exist/i.test(String(e?.message))
          ? "Veritabanında bu ayar henüz yok. Supabase'de v9.sql dosyasını çalıştırman gerekiyor."
          : 'İnternet bağlantını kontrol et.',
      );
    });
  };
  const openSheet = name => {
    setOpen(false);
    setSheet(name);
  };

  const initial = user.username.charAt(0).toLocaleUpperCase('tr-TR');
  const top = insets.top + 12;

  return (
    <>
      {/* Sağ üstteki yuvarlak buton */}
      <Pressable style={[styles.avatar, { top }]} onPress={() => setOpen(true)} hitSlop={8}>
        <Text style={styles.avatarText}>{initial}</Text>
      </Pressable>

      {/* Açılır menü */}
      <Modal
        visible={open}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        {/* Menünün dışına dokununca kapanır */}
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          {/* Menünün içine dokununca kapanmasın diye boş onPress */}
          <Pressable style={[styles.menu, { top: top + 50 }]} onPress={() => {}}>
            <Text style={styles.name}>{user.username}</Text>
            <Text style={styles.email}>{user.email}</Text>

            <View style={styles.divider} />

            <Pressable
              style={({ pressed }) => [styles.themeRow, pressed && styles.itemPressed]}
              onPress={() => {
                setOpen(false);
                setPickerOpen(true);
              }}
            >
              <View
                style={[
                  styles.swatch,
                  { backgroundColor: Themes[themeName]?.bg, borderColor: Themes[themeName]?.accent },
                ]}
              >
                <View style={[styles.swatchDot, { backgroundColor: Themes[themeName]?.accent }]} />
              </View>
              <Text style={styles.themeLabel}>Tema: {Themes[themeName]?.label}</Text>
              <Text style={styles.chevron}>›</Text>
            </Pressable>

            {/* Nota gösterimi: iki seçenekli düğme */}
            <View style={styles.noteRow}>
              <Text style={styles.themeLabel}>Nota gösterimi</Text>
              <View style={styles.segment}>
                {[
                  ['harf', 'C D E'],
                  ['solfej', 'Do Re Mi'],
                ].map(([key, label]) => (
                  <Pressable
                    key={key}
                    onPress={() => chooseNoteStyle(key)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: noteStyle === key }}
                    style={[styles.segBtn, noteStyle === key && styles.segBtnOn]}
                  >
                    <Text style={[styles.segText, noteStyle === key && styles.segTextOn]}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {[
              ['prefs', 'Şarkı tercihleri'],
              ['account', 'Hesap ve veriler'],
              ['about', 'Hakkında'],
            ].map(([key, label]) => (
              <Pressable
                key={key}
                style={({ pressed }) => [styles.menuRow, pressed && styles.itemPressed]}
                onPress={() => openSheet(key)}
              >
                <Text style={styles.themeLabel}>{label}</Text>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
            ))}

            <View style={styles.divider} />

            <Pressable
              style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
              onPress={() => {
                setOpen(false);
                signOut();
              }}
            >
              <Text style={styles.logout}>Çıkış yap</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <SongPrefsSheet visible={sheet === 'prefs'} onClose={() => setSheet(null)} />
      <AccountSheet
        visible={sheet === 'account'}
        onClose={() => setSheet(null)}
        onResultsDeleted={onDataChanged}
      />
      <AboutSheet visible={sheet === 'about'} onClose={() => setSheet(null)} />

      {/* Tema seçici: koyu ve açık temalar küçük önizlemelerle */}
      <Modal
        visible={pickerOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setPickerOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setPickerOpen(false)} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>Tema seç</Text>
            <Pressable onPress={() => setPickerOpen(false)} hitSlop={10}>
              <Text style={styles.done}>Bitti</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingBottom: 8 }}>
            <ThemeGrid
              title="Koyu temalar"
              names={DARK_THEMES}
              selected={themeName}
              onPick={chooseTheme}
              styles={styles}
            />
            <ThemeGrid
              title="Açık temalar"
              names={LIGHT_THEMES}
              selected={themeName}
              onPick={chooseTheme}
              styles={styles}
            />
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

// Her tema için küçük bir telefon önizlemesi: zemin, iki kart ve ana renkli bir düğme
function ThemeGrid({ title, names, selected, onPick, styles }) {
  return (
    <View>
      <Text style={styles.gridTitle}>{title}</Text>
      <View style={styles.grid}>
        {names.map(name => {
          const t = Themes[name];
          const on = name === selected;
          return (
            <Pressable
              key={name}
              style={styles.cell}
              onPress={() => onPick(name)}
              accessibilityLabel={`${t.label} teması`}
              accessibilityState={{ selected: on }}
            >
              <View
                style={[
                  styles.preview,
                  { backgroundColor: t.bg, borderColor: on ? t.accent : t.surfaceBorder },
                  on && styles.previewOn,
                ]}
              >
                <View style={[styles.pvHero, { backgroundColor: t.accent }]} />
                <View style={styles.pvRow}>
                  <View style={[styles.pvTile, { backgroundColor: t.surface }]} />
                  <View style={[styles.pvTile, { backgroundColor: t.surface }]} />
                </View>
                <View style={[styles.pvLine, { backgroundColor: t.surface }]} />
              </View>
              <Text style={[styles.cellLabel, on && styles.cellLabelOn]} numberOfLines={1}>
                {on ? '✓ ' : ''}
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const makeStyles = t =>
  StyleSheet.create({
    avatar: {
      position: 'absolute',
      right: 20,
      zIndex: 10,
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { color: t.accentLight, fontSize: 17, fontFamily: F.heavy },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
    menu: {
      position: 'absolute',
      right: 20,
      minWidth: 260,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.surfaceBorder,
      borderRadius: 20,
      paddingVertical: 8,
      elevation: 8,
    },
    name: { color: t.text, fontSize: 16, fontFamily: F.bold, paddingHorizontal: 16, paddingTop: 6 },
    email: {
      color: t.textMuted,
      fontSize: 13,
      fontFamily: F.regular,
      paddingHorizontal: 16,
      paddingBottom: 8,
      marginTop: 2,
    },
    divider: { height: 1, backgroundColor: t.surfaceBorder, marginVertical: 4 },
    item: { paddingHorizontal: 16, paddingVertical: 12 },
    itemPressed: { backgroundColor: t.track },
    section: {
      color: t.textMuted,
      fontSize: 12,
      fontFamily: F.regular,
      paddingHorizontal: 16,
      paddingTop: 6,
      paddingBottom: 2,
    },
    themeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 9,
    },
    swatch: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    swatchDot: { width: 8, height: 8, borderRadius: 4 },
    themeLabel: { color: t.textBody, fontSize: 15, fontFamily: F.regular, flex: 1 },
    themeLabelOn: { color: t.text, fontFamily: F.bold },
    check: { color: t.accentLight, fontSize: 16, fontFamily: F.heavy },
    chevron: { color: t.textMuted, fontSize: 18, fontFamily: F.regular },
    menuRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 11,
    },
    noteRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    segment: { flexDirection: 'row', backgroundColor: t.track, borderRadius: 10, padding: 3 },
    segBtn: { paddingVertical: 5, paddingHorizontal: 9, borderRadius: 8 },
    segBtnOn: { backgroundColor: t.accent },
    segText: { color: t.textBody, fontSize: 12, fontFamily: F.bold },
    segTextOn: { color: t.onAccent },
    sheet: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      maxHeight: '80%',
      backgroundColor: t.surface,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      borderWidth: 1,
      borderColor: t.surfaceBorder,
      paddingHorizontal: 16,
      paddingTop: 16,
    },
    sheetHead: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 4,
    },
    sheetTitle: { color: t.text, fontSize: 18, fontFamily: F.heavy },
    done: { color: t.accentLight, fontSize: 16, fontFamily: F.heavy },
    gridTitle: { color: t.textMuted, fontSize: 13, fontFamily: F.bold, marginTop: 14, marginBottom: 10 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    cell: { width: '22%', alignItems: 'center', gap: 6 },
    preview: { width: '100%', aspectRatio: 0.62, borderRadius: 12, borderWidth: 2, padding: 6, gap: 4 },
    previewOn: { borderWidth: 3 },
    pvHero: { height: '30%', borderRadius: 6 },
    pvRow: { flexDirection: 'row', gap: 4, height: '22%' },
    pvTile: { flex: 1, borderRadius: 5 },
    pvLine: { height: '14%', borderRadius: 4 },
    cellLabel: { color: t.textBody, fontSize: 12, fontFamily: F.regular },
    cellLabelOn: { color: t.text, fontFamily: F.heavy },
    logout: { color: t.status.far.text, fontSize: 15, fontFamily: F.semibold },
  });

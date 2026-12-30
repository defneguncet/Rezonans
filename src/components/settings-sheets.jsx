// Profil menüsünden açılan ayar ekranları: şarkı tercihleri, hesap ve veriler, hakkında.
import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton, Chip, IconBadge, SquareButton, Tile, Tx } from '@/components/bento';
import { GENRES, LANGUAGES } from '@/constants/song-filters';
import { deleteMyAccount, deleteMyResults, saveSettings } from '@/db/data';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';

// Ortak tam ekran çerçeve
function Sheet({ visible, title, onClose, children }) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.bg }}
        contentContainerStyle={[
          s.content,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 },
        ]}
      >
        <View style={s.top}>
          <SquareButton icon="chevron-back" label="Geri" onPress={onClose} />
          <Tx size={20} weight="heavy">
            {title}
          </Tx>
        </View>
        {children}
      </ScrollView>
    </Modal>
  );
}

// Supabase hatası: ayar sütunları ya da fonksiyon yoksa v9.sql çalıştırılmamıştır
function friendly(e) {
  const msg = String(e?.message ?? e);
  if (/note_style|pref_|delete_my_account|schema cache|does not exist/i.test(msg)) {
    return "Veritabanında bu ayar henüz yok. Supabase'de v9.sql dosyasını çalıştırman gerekiyor.";
  }
  if (/network|fetch/i.test(msg)) return 'İnternet bağlantısı yok.';
  return 'Kaydedilemedi. Tekrar dene.';
}

// ---------- Şarkı tercihleri ----------

export function SongPrefsSheet({ visible, onClose }) {
  const { theme } = useAppTheme();
  const { user, updateUser } = useAuth();
  const [langs, setLangs] = useState([]);
  const [genres, setGenres] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible || !user) return;
    setLangs(user.prefLanguages);
    setGenres(user.prefGenres);
    setError('');
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (list, set, code) =>
    set(list.includes(code) ? list.filter(c => c !== code) : [...list, code]);

  const save = async () => {
    if (!user) return;
    setSaving(true);
    setError('');
    try {
      await saveSettings(user.id, { pref_languages: langs, pref_genres: genres });
      updateUser({ prefLanguages: langs, prefGenres: genres });
      onClose();
    } catch (e) {
      console.log('Tercihler kaydedilemedi:', e);
      setError(friendly(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet visible={visible} title="Şarkı tercihleri" onClose={onClose}>
      <Tx size={14} color={theme.textBody} style={s.lead}>
        Şarkılar sekmesi her açıldığında bu filtrelerle başlar. Orada istediğin zaman değiştirebilirsin.
        Hiçbirini seçmezsen hepsi gösterilir.
      </Tx>

      <Tile style={{ gap: 10 }}>
        <Tx size={16} weight="heavy">
          Diller
        </Tx>
        <View style={s.chips}>
          {LANGUAGES.map(l => (
            <Chip
              key={l.code}
              label={l.label}
              selected={langs.includes(l.code)}
              onPress={() => toggle(langs, setLangs, l.code)}
            />
          ))}
        </View>
      </Tile>

      <Tile style={{ gap: 10 }}>
        <Tx size={16} weight="heavy">
          Türler
        </Tx>
        <View style={s.chips}>
          {GENRES.map(g => (
            <Chip
              key={g.code}
              label={g.label}
              selected={genres.includes(g.code)}
              onPress={() => toggle(genres, setGenres, g.code)}
            />
          ))}
        </View>
      </Tile>

      {error ? (
        <Tx size={13} color={theme.status.far.text} style={s.lead}>
          {error}
        </Tx>
      ) : null}
      <BigButton label={saving ? 'Kaydediliyor…' : 'Kaydet'} onPress={save} disabled={saving} />
      {(langs.length > 0 || genres.length > 0) && (
        <BigButton
          label="Seçimleri temizle"
          variant="surface"
          onPress={() => {
            setLangs([]);
            setGenres([]);
          }}
        />
      )}
    </Sheet>
  );
}

// ---------- Hesap ve veriler ----------

function ActionRow({ icon, title, sub, danger, busy, onPress }) {
  const { theme } = useAppTheme();
  return (
    <Tile onPress={busy ? undefined : onPress} style={s.action} accessibilityLabel={title}>
      <IconBadge name={icon} />
      <View style={{ flex: 1 }}>
        <Tx size={15} weight="heavy" color={danger ? theme.status.far.text : theme.text}>
          {title}
        </Tx>
        <Tx size={12} color={theme.textMuted} style={{ marginTop: 2 }}>
          {sub}
        </Tx>
      </View>
      {busy ? <ActivityIndicator color={theme.accent} /> : null}
    </Tile>
  );
}

export function AccountSheet({ visible, onClose, onResultsDeleted }) {
  const { theme } = useAppTheme();
  const { user, signOut } = useAuth();
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (visible) setMessage('');
  }, [visible]);

  const askDeleteResults = () =>
    Alert.alert(
      'Ölçüm geçmişin silinsin mi?',
      'Bütün ses aralığı ölçümlerin kalıcı olarak silinir. Şarkı listelerin, repertuvarın ve favorilerin kalır. Öneri almak için testi yeniden yapman gerekir.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: async () => {
            if (!user) return;
            setBusy('results');
            try {
              await deleteMyResults(user.id);
              setMessage('Ölçüm geçmişin silindi.');
              onResultsDeleted?.();
            } catch (e) {
              console.log('Ölçümler silinemedi:', e);
              setMessage('Silinemedi. İnternet bağlantını kontrol et.');
            } finally {
              setBusy(null);
            }
          },
        },
      ],
    );

  const askDeleteAccount = () =>
    Alert.alert(
      'Hesabın kalıcı olarak silinsin mi?',
      'Hesabın ve ona bağlı her şey silinir: ölçümlerin, şarkı listelerin, repertuvarın, favorilerin ve geri bildirimlerin. Bu işlem geri alınamaz.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Hesabımı sil',
          style: 'destructive',
          onPress: async () => {
            setBusy('account');
            try {
              await deleteMyAccount();
              onClose();
              await signOut(); // giriş ekranına döner
            } catch (e) {
              console.log('Hesap silinemedi:', e);
              setMessage(friendly(e).replace('Kaydedilemedi', 'Silinemedi'));
              setBusy(null);
            }
          },
        },
      ],
    );

  return (
    <Sheet visible={visible} title="Hesap ve veriler" onClose={onClose}>
      <Tile style={{ gap: 2 }}>
        <Tx size={12} weight="bold" color={theme.textMuted}>
          HESAP
        </Tx>
        <Tx size={16} weight="heavy">
          {user?.username}
        </Tx>
        <Tx size={13} color={theme.textMuted}>
          {user?.email}
        </Tx>
      </Tile>

      <Tx size={14} color={theme.textBody} style={s.lead}>
        Rezonans ses ölçümlerini, listelerini ve tercihlerini senin hesabına bağlı olarak saklar. Başka hiç
        kimse bunları göremez. İstediğin zaman silebilirsin.
      </Tx>

      <ActionRow
        icon="pulse"
        title="Ölçüm geçmişimi sil"
        busy={busy === 'results'}
        sub="Bütün ses aralığı ölçümlerin silinir, listelerin kalır."
        onPress={askDeleteResults}
      />
      <ActionRow
        icon="trash"
        title="Hesabımı sil"
        danger
        busy={busy === 'account'}
        sub="Hesabın ve bütün verilerin kalıcı olarak silinir."
        onPress={askDeleteAccount}
      />

      {message ? (
        <Tx size={13} weight="semibold" color={theme.accentLight} style={s.lead}>
          {message}
        </Tx>
      ) : null}
    </Sheet>
  );
}

// ---------- Hakkında ----------

function SourceRow({ name, text }) {
  const { theme } = useAppTheme();
  return (
    <View style={{ gap: 2 }}>
      <Tx size={14} weight="heavy">
        {name}
      </Tx>
      <Tx size={13} color={theme.textBody} style={{ lineHeight: 19 }}>
        {text}
      </Tx>
    </View>
  );
}

export function AboutSheet({ visible, onClose }) {
  const { theme } = useAppTheme();
  const version = Constants.expoConfig?.version ?? '1.0.0';
  return (
    <Sheet visible={visible} title="Hakkında" onClose={onClose}>
      <Tile variant="accent" style={{ gap: 6 }}>
        <Tx size={30} weight="heavy" color={theme.onAccent} style={{ letterSpacing: -0.8 }}>
          Rezonans
        </Tx>
        <Tx size={14} weight="semibold" color={theme.onAccent}>
          Ses aralığını ölçer, rahatça söyleyebileceğin şarkıları önerir.
        </Tx>
        <Tx size={12} weight="bold" color={theme.onAccent} style={{ marginTop: 6 }}>
          Sürüm {version}
        </Tx>
      </Tile>

      <Tile style={{ gap: 12 }}>
        <Tx size={16} weight="heavy">
          Veriler nereden geliyor?
        </Tx>
        <SourceRow name="Singing Carrots" text="Şarkıların ses aralığı, tonu ve türleri." />
        <SourceRow name="Deezer" text="Kapak resimleri, popülerlik ve 30 saniyelik önizlemeler." />
        <SourceRow
          name="Kendi ölçümümüz"
          text={
            'Aralığı bilinmeyen popüler Türkçe şarkılar ses kaydından ölçüldü. Bunlar uygulamada "(tahmini)" diye işaretli.'
          }
        />
        <SourceRow
          name="Genius"
          text="Şarkı sözleri Genius'un kendi sayfasından gösterilir; uygulamada saklanmaz."
        />
      </Tile>

      <Tile style={{ gap: 4 }}>
        <Tx size={16} weight="heavy">
          Geliştiren
        </Tx>
        <Tx size={14} color={theme.textBody}>
          Defne Günce Taşdemir
        </Tx>
        <Tx size={13} color={theme.textMuted}>
          Afyon Kocatepe Üniversitesi, Bilgisayar Mühendisliği · Mobil Uygulama Geliştirme dersi projesi
        </Tx>
      </Tile>
    </Sheet>
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: 16, gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  lead: { lineHeight: 20, paddingHorizontal: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});

import { Backdrop, F, Tile, Tx } from '@/components/bento';
import { useAppTheme, useStyles } from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';
import ResetPassword from '@/components/reset-password';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

export default function AuthScreen() {
  const styles = useStyles(makeStyles);
  const { theme } = useAppTheme();
  const { signIn, signUp } = useAuth();

  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false); // istek gönderilirken butonu kilitler

  const isLogin = mode === 'login';

  const switchMode = () => {
    setMode(isLogin ? 'register' : 'login');
    setError('');
  };

  const submit = async () => {
    setError('');
    if (!email || !password || (!isLogin && !username)) {
      setError('Lütfen tüm alanları doldur.');
      return;
    }
    setBusy(true);
    try {
      if (isLogin) await signIn(email, password);
      else await signUp(email, username, password);
      // Başarılıysa use-auth içindeki dinleyici kullanıcıyı günceller,
      // _layout da ekranı kendiliğinden sekmelere geçirir.
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bir şeyler ters gitti.');
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'reset') {
    return (
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Backdrop />
        <Brand compact />
        <ResetPassword initialEmail={email} onBack={() => setMode('login')} />
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Backdrop />
      <Brand />

      <View style={styles.card}>
        <Text style={styles.title}>{isLogin ? 'Tekrar hoş geldin' : 'Hesap oluştur'}</Text>
        <Text style={styles.subtitle}>
          {isLogin ? 'Sonuçlarını görmek için giriş yap' : 'Ses aralığını kaydetmek için bir hesap aç'}
        </Text>

        {!isLogin && (
          <>
            <Text style={styles.label}>Kullanıcı adı</Text>
            <TextInput
              style={styles.input}
              value={username}
              onChangeText={setUsername}
              placeholder="örn. defne"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
            />
          </>
        )}

        <Text style={styles.label}>E-posta</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          placeholder="ornek@mail.com"
          placeholderTextColor={theme.textMuted}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
        />

        <Text style={styles.label}>Şifre</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          placeholder={isLogin ? 'Şifren' : 'En az 6 karakter'}
          placeholderTextColor={theme.textMuted}
          secureTextEntry
          autoCapitalize="none"
        />

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <Pressable
          style={({ pressed }) => [styles.button, (pressed || busy) && styles.buttonPressed]}
          onPress={submit}
          disabled={busy}
        >
          {busy ? (
            <ActivityIndicator color={theme.onAccent} />
          ) : (
            <Text style={styles.buttonText}>{isLogin ? 'Giriş yap' : 'Kayıt ol'}</Text>
          )}
        </Pressable>

        {isLogin && (
          <Pressable
            onPress={() => {
              setError('');
              setMode('reset');
            }}
            disabled={busy}
          >
            <Text style={[styles.switchText, styles.switchLink]}>Şifremi unuttum</Text>
          </Pressable>
        )}
      </View>

      <Pressable onPress={switchMode} disabled={busy}>
        <Text style={styles.switchText}>
          {isLogin ? 'Hesabın yok mu? ' : 'Zaten hesabın var mı? '}
          <Text style={styles.switchLink}>{isLogin ? 'Kayıt ol' : 'Giriş yap'}</Text>
        </Text>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

// Uygulamanın adı ve kısa tanıtımı: vurgu kartı (halkalar ve ses grafiğiyle)
function Brand({ compact }) {
  const { theme } = useAppTheme();
  return (
    <Tile variant="accent" style={{ gap: 6, marginBottom: 12 }}>
      <Tx size={13} weight="bold" color={theme.onAccent} style={{ letterSpacing: 2 }}>
        REZONANS
      </Tx>
      {!compact && (
        <Tx
          size={26}
          weight="heavy"
          color={theme.onAccent}
          style={{ lineHeight: 30, letterSpacing: -0.6, marginTop: 4 }}
        >
          Sesine uyan şarkıları bul.
        </Tx>
      )}
      <Tx size={13} weight="semibold" color={theme.onAccent} style={{ marginTop: compact ? 0 : 2 }}>
        Ses aralığını ölç, rahatça söyleyebileceğin şarkıları keşfet.
      </Tx>
    </Tile>
  );
}

const makeStyles = t =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: t.bg, justifyContent: 'center', padding: 16 },
    card: { backgroundColor: t.surface, borderRadius: 24, padding: 20 },
    title: { color: t.text, fontSize: 22, fontFamily: F.heavy, letterSpacing: -0.4, marginBottom: 4 },
    subtitle: { color: t.textMuted, fontSize: 14, fontFamily: F.regular, marginBottom: 12 },
    label: { color: t.textMuted, fontSize: 12, fontFamily: F.bold, marginBottom: 6, marginTop: 12 },
    input: {
      backgroundColor: t.track,
      borderRadius: 14,
      color: t.text,
      fontSize: 16,
      fontFamily: F.semibold,
      paddingHorizontal: 14,
      height: 50,
    },
    errorBox: {
      backgroundColor: t.status.far.bg,
      borderWidth: 1,
      borderColor: t.status.far.border,
      borderRadius: 14,
      padding: 12,
      marginTop: 16,
    },
    errorText: { color: t.status.far.text, fontSize: 14, fontFamily: F.semibold },
    button: {
      backgroundColor: t.accent,
      borderRadius: 18,
      height: 54,
      alignItems: 'center',
      marginTop: 20,
      justifyContent: 'center',
    },
    buttonPressed: { opacity: 0.7 },
    buttonText: { color: t.onAccent, fontSize: 16, fontFamily: F.heavy },
    switchText: {
      color: t.textMuted,
      fontSize: 14,
      fontFamily: F.regular,
      textAlign: 'center',
      marginTop: 20,
    },
    switchLink: { color: t.accentLight, fontFamily: F.heavy },
  });

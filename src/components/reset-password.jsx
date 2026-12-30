import { F } from '@/components/bento';
import { resetPassword, sendResetCode } from '@/db/auth';
import { useAppTheme, useStyles } from '@/hooks/use-app-theme';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export default function ResetPassword({ initialEmail, onBack }) {
  const styles = useStyles(makeStyles);
  const { theme } = useAppTheme();

  const [codeSent, setCodeSent] = useState(false); // false: e-posta adımı, true: kod adımı
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // İşlemi çalıştırır, hata olursa ekranda gösterir
  const run = async action => {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bir şeyler ters gitti.');
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () => {
    if (!email.trim()) return setError('E-postanı yaz.');
    run(async () => {
      await sendResetCode(email);
      setCodeSent(true);
    });
  };

  const savePassword = () => {
    if (!code.trim()) return setError('E-postana gelen kodu yaz.');
    if (password.length < 6) return setError('Şifre en az 6 karakter olmalı.');
    if (password !== again) return setError('Şifreler birbiriyle aynı değil.');
    // Başarılıysa giriş de yapılır ve uygulama kendiliğinden açılır
    run(() => resetPassword(email, code, password));
  };

  return (
    <View>
      <View style={styles.card}>
        <Text style={styles.title}>{codeSent ? 'Yeni şifre belirle' : 'Şifremi unuttum'}</Text>
        <Text style={styles.subtitle}>
          {codeSent
            ? `${email.trim()} kayıtlıysa bir kod gönderdik. Gelmediyse spam klasörüne bak.`
            : 'E-postana bir kod göndereceğiz'}
        </Text>

        {!codeSent ? (
          <>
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
          </>
        ) : (
          <>
            <Text style={styles.label}>E-postadaki kod</Text>
            <TextInput
              style={styles.input}
              value={code}
              onChangeText={setCode}
              placeholder="Kodu yaz"
              placeholderTextColor={theme.textMuted}
              keyboardType="number-pad"
              autoComplete="one-time-code"
            />
            <Text style={styles.label}>Yeni şifre</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder="En az 6 karakter"
              placeholderTextColor={theme.textMuted}
              secureTextEntry
              autoCapitalize="none"
            />
            <Text style={styles.label}>Yeni şifre (tekrar)</Text>
            <TextInput
              style={styles.input}
              value={again}
              onChangeText={setAgain}
              placeholder="Aynı şifreyi yaz"
              placeholderTextColor={theme.textMuted}
              secureTextEntry
              autoCapitalize="none"
            />
          </>
        )}

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <Pressable
          style={({ pressed }) => [styles.button, (pressed || busy) && styles.buttonPressed]}
          onPress={codeSent ? savePassword : sendCode}
          disabled={busy}
        >
          {busy ? (
            <ActivityIndicator color={theme.onAccent} />
          ) : (
            <Text style={styles.buttonText}>{codeSent ? 'Şifreyi kaydet' : 'Kod gönder'}</Text>
          )}
        </Pressable>

        {codeSent && (
          <Pressable onPress={sendCode} disabled={busy}>
            <Text style={styles.link}>Kodu tekrar gönder</Text>
          </Pressable>
        )}
      </View>

      <Pressable onPress={onBack} disabled={busy}>
        <Text style={styles.link}>Giriş ekranına dön</Text>
      </Pressable>
    </View>
  );
}

const makeStyles = t =>
  StyleSheet.create({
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
    link: { color: t.accentLight, fontSize: 14, fontFamily: F.bold, textAlign: 'center', marginTop: 20 },
  });

import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { AppThemeProvider, useAppTheme } from '@/hooks/use-app-theme';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Themes } from '@/constants/theme';
import AuthScreen from '@/components/auth-screen';
import { AuthProvider, useAuth } from '@/hooks/use-auth';
import {
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/manrope';

SplashScreen.preventAutoHideAsync();

// Navigasyonun (sekme çubuğu, ekran arka planı) renklerini de bizim temadan alır
function ThemedApp() {
  const { theme, setThemeName, setNoteStyle } = useAppTheme();
  const { user, loading } = useAuth();
  // Bento tasarımının yazı tipi. Yüklenemezse (hata) sistem yazı tipiyle devam eder.
  const [fontsLoaded, fontError] = useFonts({
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  // Giriş yapınca kullanıcının kaydettiği temayı uygula
  useEffect(() => {
    if (user?.theme && Themes[user.theme]) setThemeName(user.theme);
  }, [user?.theme]);

  // Nota gösterimini de profilden al
  useEffect(() => {
    setNoteStyle(user?.noteStyle ?? 'harf');
  }, [user?.noteStyle]); // eslint-disable-line react-hooks/exhaustive-deps

  const base = theme.dark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      background: theme.bg,
      card: theme.surface,
      text: theme.text,
      primary: theme.accent,
      border: theme.border,
    },
  };
  // Hangi ekran gösterilecek?
  let content;
  if (loading || (!fontsLoaded && !fontError)) {
    // Oturum kontrol edilirken kısa bir yükleniyor ekranı
    content = (
      <View style={{ flex: 1, backgroundColor: theme.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  } else if (!user) {
    content = <AuthScreen />; // giriş yapılmamış
  } else {
    content = <AppTabs />; // giriş yapılmış: normal uygulama
  }

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <AnimatedSplashOverlay />
      {content}
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <AuthProvider>
        <ThemedApp />
      </AuthProvider>
    </AppThemeProvider>
  );
}

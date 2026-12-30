import { DEFAULT_THEME, Themes } from '@/constants/theme';
import { setNoteStyle as setGlobalNoteStyle } from '@/lib/pitch';
import { createContext, useContext, useMemo, useState } from 'react';

const AppThemeContext = createContext(null);

export function AppThemeProvider({ children }) {
  const [themeName, setThemeName] = useState(DEFAULT_THEME);
  const [noteStyle, setNoteStyleState] = useState('harf');
  const value = useMemo(
    () => ({
      theme: Themes[themeName] ?? Themes[DEFAULT_THEME],
      themeName,
      setThemeName,
      noteStyle,
      setNoteStyle: style => {
        setGlobalNoteStyle(style); // midiToName bunu okur
        setNoteStyleState(style);
      },
    }),
    [themeName, noteStyle],
  );
  return <AppThemeContext.Provider value={value}>{children}</AppThemeContext.Provider>;
}

export function useAppTheme() {
  const ctx = useContext(AppThemeContext);
  if (!ctx) throw new Error('useAppTheme, AppThemeProvider içinde kullanılmalı');
  return ctx;
}

// Tema değişince stiller yeniden oluşur.
// Kullanım: const makeStyles = (t: AppThemeType) => StyleSheet.create({ ... });
//           const styles = useStyles(makeStyles);
export function useStyles(make) {
  const { theme } = useAppTheme();
  return useMemo(() => make(theme), [theme, make]);
}

/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#000000',
    background: '#ffffff',
    backgroundElement: '#F0F0F3',
    backgroundSelected: '#E0E1E6',
    textSecondary: '#60646C',
  },
  dark: {
    text: '#ffffff',
    background: '#000000',
    backgroundElement: '#212225',
    backgroundSelected: '#2E3135',
    textSecondary: '#B0B4BA',
  },
};

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
};

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;

// ---------- Uygulamanın kendi temaları ----------
// Yeni bir tema eklemek için Themes içine aynı yapıda yeni bir renk seti eklemek yeterli.

// Koyu temalarda doğru/yakın/uzak renkleri aynı
const darkStatus = {
  good: {
    main: '#6BFF5C',
    text: '#C4FFBD',
    bg: 'rgba(107,255,92,0.16)',
    border: 'rgba(107,255,92,0.30)',
    halo: 'rgba(107,255,92,0.42)',
  },
  close: {
    main: '#FFB23F',
    text: '#FFDDA6',
    bg: 'rgba(255,178,63,0.16)',
    border: 'rgba(255,178,63,0.30)',
    halo: 'rgba(255,178,63,0.42)',
  },
  far: {
    main: '#FF5E57',
    text: '#FFBDB8',
    bg: 'rgba(255,94,87,0.16)',
    border: 'rgba(255,94,87,0.30)',
    halo: 'rgba(255,94,87,0.42)',
  },
};

// Açık temalarda doğru/yakın/uzak renkleri (beyaz zeminde okunsun diye koyu tonlar)
const lightStatus = {
  good: {
    main: '#16A34A',
    text: '#166534',
    bg: 'rgba(22,163,74,0.10)',
    border: 'rgba(22,163,74,0.35)',
    halo: 'rgba(22,163,74,0.30)',
  },
  close: {
    main: '#D97706',
    text: '#92400E',
    bg: 'rgba(217,119,6,0.10)',
    border: 'rgba(217,119,6,0.35)',
    halo: 'rgba(217,119,6,0.30)',
  },
  far: {
    main: '#DC2626',
    text: '#B91C1C',
    bg: 'rgba(220,38,38,0.10)',
    border: 'rgba(220,38,38,0.35)',
    halo: 'rgba(220,38,38,0.30)',
  },
};

// Kısa yazmak için: sırasıyla zemin, kart, kart kenarı, boş çubuk, buton kenarı,
// başlık, normal yazı, soluk yazı, ana renk, ana rengin yazı tonu, ana renk üstündeki yazı

function tema(label, dark, r) {
  const [
    bg,
    surface,
    surfaceBorder,
    track,
    border,
    text,
    textBody,
    textMuted,
    accent,
    accentLight,
    onAccent,
  ] = r;
  return {
    label,
    dark,
    bg,
    surface,
    surfaceBorder,
    track,
    border,
    text,
    textBody,
    textMuted,
    accent,
    accentLight,
    onAccent,
    status: dark ? darkStatus : lightStatus,
  };
}

export const DEFAULT_THEME = 'suYesili';

export const Themes = {
  // ---- Koyu temalar ----
  suYesili: tema('Su yeşili', true, [
    '#0A1A1C',
    '#11292C',
    '#1D3C3F',
    '#1A3639',
    '#24474A',
    '#E3F4F1',
    '#C3DAD7',
    '#93B5B1',
    '#2DD4BF',
    '#5EEAD4',
    '#04211F',
  ]),
  geceMavisi: tema('Gece mavisi', true, [
    '#0A1120',
    '#111B2E',
    '#1E2C47',
    '#18253C',
    '#253756',
    '#E6EEFB',
    '#C3D0E6',
    '#8FA1C2',
    '#60A5FA',
    '#93C5FD',
    '#06152B',
  ]),
  mor: tema('Mor', true, [
    '#140D1E',
    '#1E1430',
    '#2E2147',
    '#271B3D',
    '#3A2A58',
    '#F1E9FB',
    '#D7C9EA',
    '#A897C2',
    '#C084FC',
    '#D8B4FE',
    '#1E0B33',
  ]),
  limon: tema('Limon', true, [
    '#121412',
    '#1E211E',
    '#2A2E2A',
    '#2A2E2A',
    '#343934',
    '#F2F4EE',
    '#D5DAD0',
    '#A4AA9E',
    '#D4F25A',
    '#D4F25A',
    '#121412',
  ]),
  okyanus: tema('Okyanus', true, [
    '#081217',
    '#0F1F26',
    '#1A313A',
    '#173039',
    '#22404A',
    '#E6F4F7',
    '#C5DCE2',
    '#90B0B9',
    '#38BDF8',
    '#7DD3FC',
    '#03202C',
  ]),
  mercan: tema('Mercan', true, [
    '#0F1222',
    '#1A1F36',
    '#2A3150',
    '#242A45',
    '#343B5C',
    '#F3F4FA',
    '#D2D5E6',
    '#A3A8C3',
    '#FF7A6B',
    '#FF9A8E',
    '#2A0D0A',
  ]),
  amber: tema('Amber', true, [
    '#150F1F',
    '#211933',
    '#342A4D',
    '#2C2343',
    '#40345E',
    '#F6F1FF',
    '#DCD3EE',
    '#B0A6C8',
    '#F5B83D',
    '#F7C562',
    '#241500',
  ]),
  gul: tema('Gül', true, [
    '#1A0E14',
    '#26151E',
    '#3D2232',
    '#331D29',
    '#4A2A3B',
    '#FBEFF4',
    '#E6CFDA',
    '#C1A3B2',
    '#F472B6',
    '#F9A8D4',
    '#2A0716',
  ]),
  orman: tema('Orman', true, [
    '#0E1510',
    '#172119',
    '#26352A',
    '#202D23',
    '#304434',
    '#EEF5EF',
    '#CFDDD1',
    '#9DB3A1',
    '#E9C46A',
    '#F0D28C',
    '#231A00',
  ]),
  grafit: tema('Grafit', true, [
    '#111214',
    '#1B1C1F',
    '#2C2E33',
    '#25272B',
    '#3A3D43',
    '#F4F4F5',
    '#D4D4D8',
    '#A1A1AA',
    '#E4E4E7',
    '#FFFFFF',
    '#111214',
  ]),
  // ---- Açık temalar ----
  // Bembeyaz değil: zemin hafif renkli, kartlar ondan biraz açık, ana renk koyu ve doygun
  aydinlik: tema('Aydınlık', false, [
    '#D9ECE8',
    '#EEF7F5',
    '#BFDAD4',
    '#C9E2DD',
    '#A9CCC5',
    '#0B2624',
    '#23403D',
    '#3E5C58',
    '#0F766E',
    '#0B5C55',
    '#FFFFFF',
  ]),
  lavanta: tema('Lavanta', false, [
    '#E2DCF5',
    '#F2EFFC',
    '#CDC3EC',
    '#D5CCF0',
    '#B9ABE3',
    '#1A1530',
    '#342C55',
    '#4E4570',
    '#5B3BEB',
    '#4527C4',
    '#FFFFFF',
  ]),
  kum: tema('Kum', false, [
    '#EDE1CF',
    '#F8F1E6',
    '#DCCBB2',
    '#E3D4BD',
    '#CDB797',
    '#2A1F15',
    '#4A3A2B',
    '#62503C',
    '#A3441F',
    '#8A3818',
    '#FFFFFF',
  ]),
  gokyuzu: tema('Gökyüzü', false, [
    '#D6E6F7',
    '#EDF4FC',
    '#BCD3EE',
    '#C7DBF2',
    '#A6C3E6',
    '#0D1E31',
    '#263C55',
    '#405B78',
    '#1D4ED8',
    '#1A40B0',
    '#FFFFFF',
  ]),
  seftali: tema('Şeftali', false, [
    '#FAD9CC',
    '#FDEEE8',
    '#EFC0AE',
    '#F5CCBC',
    '#E5A994',
    '#2A140E',
    '#4A2A21',
    '#663F34',
    '#B8321E',
    '#9A2817',
    '#FFFFFF',
  ]),
  nane: tema('Nane', false, [
    '#D3EEDF',
    '#EBF8F1',
    '#B5DFC8',
    '#C2E6D2',
    '#9DD2B5',
    '#0C261A',
    '#24443A',
    '#3B5E50',
    '#047857',
    '#065F46',
    '#FFFFFF',
  ]),
  sakiz: tema('Sakız', false, [
    '#F7D7E6',
    '#FCECF4',
    '#EBBDD3',
    '#F0C9DB',
    '#E0A6C2',
    '#2B0F1D',
    '#4C2338',
    '#693A51',
    '#BE185D',
    '#9D174D',
    '#FFFFFF',
  ]),
  limonata: tema('Limonata', false, [
    '#F2EBB8',
    '#FAF6DC',
    '#E3D88F',
    '#E9E0A3',
    '#D6C873',
    '#26220A',
    '#463F18',
    '#5A5124',
    '#4D7C0F',
    '#3F6212',
    '#FFFFFF',
  ]),
  turkuaz: tema('Turkuaz', false, [
    '#CDEEF0',
    '#E8F8F9',
    '#A9DFE3',
    '#B9E6E9',
    '#8DD1D6',
    '#08272A',
    '#1F4447',
    '#365E62',
    '#0E7490',
    '#155E75',
    '#FFFFFF',
  ]),
  zeytin: tema('Zeytin', false, [
    '#E1E3CC',
    '#F1F2E4',
    '#CBCFAE',
    '#D4D7BA',
    '#B8BD94',
    '#1E2112',
    '#3A3E25',
    '#525738',
    '#5B6B1E',
    '#4A5718',
    '#FFFFFF',
  ]),
};

// Menüdeki sıra: önce koyular, sonra açıklar
export const DARK_THEMES = Object.keys(Themes).filter(k => Themes[k].dark);
export const LIGHT_THEMES = Object.keys(Themes).filter(k => !Themes[k].dark);
export const THEME_ORDER = [...DARK_THEMES, ...LIGHT_THEMES];

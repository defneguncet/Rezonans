// Bento tasarımının ortak parçaları: yazı tipi, kutucuklar, vurgu kartı, piyano şeridi, simgeler.
// Bütün ekranlar bunları kullanır; renkler seçili temadan gelir.
import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/hooks/use-app-theme';

// Manrope'un kalınlıkları (_layout.jsx'te yükleniyor). Android'de fontWeight özel yazı tipiyle
// çalışmadığı için her kalınlık ayrı bir yazı tipi adı.
export const F = {
  regular: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  heavy: 'Manrope_800ExtraBold',
};

// İki rengi karıştırır: tint(kart, ana renk, 0.2) → ana rengin hafifçe karıştığı kart rengi
export function mix(a, b, t) {
  const pa = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16));
  return (
    '#' +
    pa
      .map((x, i) =>
        Math.round(x * (1 - t) + pb[i] * t)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

// Hex rengi saydam yapar: alpha('#D4F25A', 0.3)
export function alpha(hex, a) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},${a})`;
}

// Simgenin arkasındaki renkli kare için ton
export function tintOf(t) {
  return mix(t.surface, t.accent, t.dark ? 0.22 : 0.16);
}

// ---------- Yazı ----------

// Uygulamadaki bütün yazılar: Manrope, varsayılan renk temanın yazı rengi
export function Tx({ children, size = 15, weight = 'regular', color, style, numberOfLines, onPress }) {
  const { theme } = useAppTheme();
  return (
    <Text
      numberOfLines={numberOfLines}
      onPress={onPress}
      suppressHighlighting
      accessibilityRole={onPress ? 'link' : undefined}
      style={[
        { fontFamily: F[weight], fontSize: size, color: color ?? theme.text, includeFontPadding: false },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

// ---------- Dokular ----------
// Beyaz, saydam PNG'ler; tintColor ile temanın rengine boyanır. Yeni paket ya da build gerekmez.
const GLOW = require('@/assets/images/textures/glow.png');
const RINGS = require('@/assets/images/textures/rings.png');

// Ekran arkasındaki yumuşak ışık lekeleri. Ekranın en dışındaki View'in ilk çocuğu olarak koy.
export function Backdrop() {
  const { theme } = useAppTheme();
  const a = theme.dark ? 0.32 : 0.45;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image
        source={GLOW}
        style={[
          s.glow,
          { width: 560, height: 560, left: -240, top: -230, tintColor: theme.accent, opacity: a },
        ]}
      />
      <Image
        source={GLOW}
        style={[
          s.glow,
          {
            width: 460,
            height: 460,
            right: -230,
            bottom: 60,
            tintColor: theme.accentLight,
            opacity: a * 0.55,
          },
        ]}
      />
    </View>
  );
}

// Kartın sağ üst köşesinden yayılan rezonans halkaları
function Rings({ color, opacity }) {
  return <Image pointerEvents="none" source={RINGS} style={[s.rings, { tintColor: color, opacity }]} />;
}

// Vurgu kartının sağ üstündeki parlaklık
function Shine() {
  return <Image pointerEvents="none" source={GLOW} style={[s.shine, { tintColor: '#FFFFFF' }]} />;
}

// Vurgu kartının sağ altındaki ses grafiği (ekolayzır çubukları)
const EQ = [0.5, 0.7, 0.4, 0.87, 0.6, 0.97, 0.67, 0.47, 0.8, 0.53, 0.33, 0.63, 0.75, 0.45];
function Equalizer({ color }) {
  return (
    <View pointerEvents="none" style={s.eq}>
      {EQ.map((h, i) => (
        <View key={i} style={[s.eqBar, { height: `${h * 100}%`, backgroundColor: color }]} />
      ))}
    </View>
  );
}

// ---------- Kutucuklar ----------

// Bento kutucuğu. surface: normal kart, raised: bir ton farklı, accent: büyük vurgu kartı
export function Tile({ children, onPress, style, variant = 'surface', accessibilityLabel, rings }) {
  const { theme } = useAppTheme();
  const accent = variant === 'accent';
  const bg = accent ? theme.accent : variant === 'raised' ? theme.track : theme.surface;
  const showRings = rings ?? accent;
  const base = [
    s.tile,
    { backgroundColor: bg },
    accent && s.tileAccent,
    (showRings || accent) && s.clip,
    style,
  ];
  const inner = (
    <>
      {accent && <Shine />}
      {accent && <Equalizer color={theme.onAccent} />}
      {showRings && (
        <Rings
          color={accent ? theme.onAccent : theme.accent}
          opacity={accent ? 0.16 : theme.dark ? 0.14 : 0.2}
        />
      )}
      {children}
    </>
  );
  if (!onPress) return <View style={base}>{inner}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [base, pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }]}
    >
      {inner}
    </Pressable>
  );
}

// İki sütunlu ızgara satırı: içindeki kutucuklar eşit genişlikte
export function Row({ children, style }) {
  return <View style={[s.row, style]}>{children}</View>;
}

// ---------- Simgeler ----------

export function Icon({ name, size = 22, color }) {
  const { theme } = useAppTheme();
  return <Ionicons name={name} size={size} color={color ?? theme.text} />;
}

// Renkli kare içinde simge (kutucukların sol üstündeki)
export function IconBadge({ name, size = 40 }) {
  const { theme } = useAppTheme();
  return (
    <View
      style={[
        s.badge,
        { width: size, height: size, borderRadius: size * 0.3, backgroundColor: tintOf(theme) },
      ]}
    >
      <Ionicons name={name} size={size * 0.5} color={theme.accentLight} />
    </View>
  );
}

// Yuvarlak oynat düğmesi
export function PlayButton({ playing, loading, onPress, size = 48, onAccent = false }) {
  const { theme } = useAppTheme();
  const bg = onAccent ? theme.onAccent : theme.accent;
  const fg = onAccent ? theme.accent : theme.onAccent;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={playing ? 'Durdur' : '30 saniye dinle'}
      hitSlop={6}
      style={({ pressed }) => [
        s.play,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg },
        pressed && { opacity: 0.85 },
      ]}
    >
      <Ionicons
        name={loading ? 'ellipsis-horizontal' : playing ? 'pause' : 'play'}
        size={size * 0.4}
        color={fg}
        style={!playing && !loading ? { marginLeft: 3 } : undefined}
      />
    </Pressable>
  );
}

// ---------- Piyano şeridi ----------

// C2 (36) ile C6 (84) arası 24 tuş, her biri bir tam ses. [low, high] aralığındaki tuşlar yanar.
export function KeyStrip({ low, high, onColor, offColor, height = 26 }) {
  const keys = Array.from({ length: 24 }, (_, i) => 36 + i * 2);
  return (
    <View style={[s.strip, { height }]} accessible accessibilityLabel="Ses aralığı şeridi">
      {keys.map(k => (
        <View key={k} style={[s.key, { backgroundColor: k + 1 >= low && k <= high ? onColor : offColor }]} />
      ))}
    </View>
  );
}

// İki çubuk üst üste: senin aralığın ve şarkının aralığı (C2–C6 ölçeğinde)
export function RangeBars({ you, song }) {
  const { theme } = useAppTheme();
  const pct = m => `${Math.max(0, Math.min(100, ((m - 36) / 48) * 100))}%`;
  const bar = (r, color) => (
    <View style={[s.barTrack, { backgroundColor: theme.track }]}>
      <View
        style={[
          s.barFill,
          { left: pct(r[0]), width: `${((r[1] - r[0]) / 48) * 100}%`, backgroundColor: color },
        ]}
      />
    </View>
  );
  return (
    <View style={{ gap: 8 }}>
      <View style={s.barRow}>
        <Tx size={12} weight="bold" color={theme.textMuted} style={s.barLabel}>
          Sen
        </Tx>
        {bar(you, theme.accent)}
      </View>
      <View style={s.barRow}>
        <Tx size={12} weight="bold" color={theme.textMuted} style={s.barLabel}>
          Şarkı
        </Tx>
        {bar(song, theme.text)}
      </View>
    </View>
  );
}

// ---------- Küçük parçalar ----------

// Sayı kutucuğu: "Sana uyan · 1.182 · şarkı"
export function StatTile({ label, value, sub, onPress }) {
  const { theme } = useAppTheme();
  return (
    <Tile onPress={onPress} style={{ flex: 1, gap: 2 }} rings>
      <Tx size={12} weight="semibold" color={theme.textMuted}>
        {label}
      </Tx>
      <Tx size={26} weight="heavy" style={{ letterSpacing: -0.5 }}>
        {value}
      </Tx>
      {sub ? (
        <Tx size={12} color={theme.textMuted}>
          {sub}
        </Tx>
      ) : null}
    </Tile>
  );
}

// Uygunluk rozeti: Rahat / Zorlar / Uymuyor
export function FitBadge({ kind, label }) {
  const { theme } = useAppTheme();
  const c = kind === 'good' ? theme.status.good : kind === 'warn' ? theme.status.close : theme.status.far;
  return (
    <View style={[s.fit, { backgroundColor: c.bg, borderColor: c.border }]}>
      <Tx size={12} weight="heavy" color={c.text}>
        {label}
      </Tx>
    </View>
  );
}

// Seçilebilir hap düğme (filtreler)
export function Chip({ label, selected, onPress }) {
  const { theme } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={[s.chip, { backgroundColor: selected ? theme.text : theme.surface }]}
    >
      <Tx size={13} weight={selected ? 'bold' : 'regular'} color={selected ? theme.bg : theme.text}>
        {label}
      </Tx>
    </Pressable>
  );
}

// Ekran başlığı + sağda isteğe bağlı bir düğme
export function ScreenHeader({ title, kicker, right }) {
  const { theme } = useAppTheme();
  return (
    <View style={s.header}>
      <View style={{ flex: 1 }}>
        {kicker ? (
          <Tx size={14} weight="semibold" color={theme.textMuted}>
            {kicker}
          </Tx>
        ) : null}
        <Tx size={26} weight="heavy" style={{ letterSpacing: -0.5, marginTop: kicker ? 2 : 0 }}>
          {title}
        </Tx>
      </View>
      {right}
    </View>
  );
}

// Kare ikon düğme (arama, geri, artı)
export function SquareButton({ icon, onPress, label }) {
  const { theme } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [s.square, { backgroundColor: theme.surface }, pressed && { opacity: 0.8 }]}
    >
      <Ionicons name={icon} size={20} color={theme.text} />
    </Pressable>
  );
}

// Geniş ana düğme
export function BigButton({ label, onPress, variant = 'accent', disabled }) {
  const { theme } = useAppTheme();
  const bg = variant === 'accent' ? theme.accent : variant === 'ink' ? theme.text : theme.surface;
  const fg = variant === 'accent' ? theme.onAccent : variant === 'ink' ? theme.bg : theme.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [s.big, { backgroundColor: bg }, (pressed || disabled) && { opacity: 0.8 }]}
    >
      <Tx size={16} weight="heavy" color={fg}>
        {label}
      </Tx>
    </Pressable>
  );
}

const s = StyleSheet.create({
  tile: { borderRadius: 22, padding: 14 },
  tileAccent: { borderRadius: 24, padding: 18 },
  clip: { overflow: 'hidden' },
  eq: {
    position: 'absolute',
    right: 10,
    bottom: 0,
    width: '58%',
    height: '72%',
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 5,
    opacity: 0.13,
  },
  eqBar: { flex: 1, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  glow: { position: 'absolute' },
  rings: { position: 'absolute', width: 300, height: 300, top: -150, right: -150 },
  shine: { position: 'absolute', width: 260, height: 260, top: -130, right: -110, opacity: 0.3 },
  row: { flexDirection: 'row', gap: 10 },
  badge: { alignItems: 'center', justifyContent: 'center' },
  play: { alignItems: 'center', justifyContent: 'center' },
  strip: { flexDirection: 'row', gap: 3 },
  key: { flex: 1, borderRadius: 3 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barLabel: { width: 40 },
  barTrack: { flex: 1, height: 10, borderRadius: 5, overflow: 'hidden' },
  barFill: { position: 'absolute', top: 0, bottom: 0, borderRadius: 5 },
  fit: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 12, justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4 },
  square: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  big: {
    height: 54,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
});

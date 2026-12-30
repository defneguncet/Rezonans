// Ses tipleri bilgi ekranı: Ana Sayfa'daki (i) düğmesi ve sonuç ekranı açar.
// Kullanıcının ses tipi varsa vurgulanır.
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KeyStrip, SquareButton, Tile, Tx, alpha } from '@/components/bento';
import { useAppTheme } from '@/hooks/use-app-theme';
import { midiToLetter, midiToSolfege } from '@/lib/pitch';
import { VOICE_TYPES } from '@/lib/voice';

const NOTES = [
  ['C', 'Do'],
  ['D', 'Re'],
  ['E', 'Mi'],
  ['F', 'Fa'],
  ['G', 'Sol'],
  ['A', 'La'],
  ['B', 'Si'],
];

// Bir ses tipinin kartı: adı, açıklaması, en pes – en tiz, Do–Re–Mi ile ve şerit
export function VoiceTypeCard({ type, mine }) {
  const { theme } = useAppTheme();
  const fg = mine ? theme.onAccent : theme.text;
  const muted = mine ? theme.onAccent : theme.textMuted;
  return (
    <Tile variant={mine ? 'accent' : 'surface'} style={{ gap: 12 }}>
      <View style={s.between}>
        <View style={{ flex: 1 }}>
          <Tx size={20} weight="heavy" color={fg}>
            {type.name}
          </Tx>
          <Tx size={13} weight="semibold" color={muted}>
            {type.desc}
          </Tx>
        </View>
        {mine && (
          <View style={[s.mine, { backgroundColor: alpha(theme.onAccent, 0.16) }]}>
            <Tx size={12} weight="heavy" color={theme.onAccent}>
              Senin ses tipin
            </Tx>
          </View>
        )}
      </View>
      <View style={s.cols}>
        <View style={{ flex: 1 }}>
          <Tx size={11} weight="bold" color={muted}>
            EN PES – EN TİZ
          </Tx>
          <Tx size={18} weight="heavy" color={fg}>
            {midiToLetter(type.low)} – {midiToLetter(type.high)}
          </Tx>
        </View>
        <View style={{ flex: 1 }}>
          <Tx size={11} weight="bold" color={muted}>
            DO–RE–Mİ İLE
          </Tx>
          <Tx size={18} weight="heavy" color={fg}>
            {midiToSolfege(type.low)} – {midiToSolfege(type.high)}
          </Tx>
        </View>
      </View>
      <KeyStrip
        low={type.low}
        high={type.high}
        height={14}
        onColor={mine ? theme.onAccent : theme.accent}
        offColor={mine ? alpha(theme.onAccent, 0.18) : theme.track}
      />
    </Tile>
  );
}

export default function VoiceInfo({ visible, onClose, mine }) {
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
          <SquareButton icon="close" label="Kapat" onPress={onClose} />
          <Tx size={20} weight="heavy">
            Ses tipleri
          </Tx>
        </View>

        <Tx size={14} color={theme.textBody} style={{ lineHeight: 20, paddingHorizontal: 4 }}>
          Ses tipi, sesinin rahatça gidebildiği aralığa göre belirlenir. Rezonans, ölçtüğün aralığın ortasına
          en yakın tipi seçer. Bu yüzden bir tahmindir; eğitimli bir ses hocası tını ve geçiş bölgelerine de
          bakar.
        </Tx>

        {VOICE_TYPES.map(t => (
          <VoiceTypeCard key={t.name} type={t} mine={t.name === mine} />
        ))}

        <Tile style={{ gap: 10 }}>
          <Tx size={16} weight="heavy">
            Nota adları ne demek?
          </Tx>
          <Tx size={13} color={theme.textBody} style={{ lineHeight: 19 }}>
            Harfler notanın adıdır, yanındaki sayı hangi oktavda olduğunu söyler. C4, piyanonun ortasındaki
            Do'dur (Do4). Sayı büyüdükçe ses incelir, küçüldükçe kalınlaşır. # işareti diyez demek, yani yarım
            ses yukarısı: F#4 = Fa diyez.
          </Tx>
          <View style={s.noteRow}>
            {NOTES.map(([en, tr]) => (
              <View key={en} style={[s.note, { backgroundColor: theme.track }]}>
                <Tx size={15} weight="heavy">
                  {en}
                </Tx>
                <Tx size={11} weight="semibold" color={theme.textMuted}>
                  {tr}
                </Tx>
              </View>
            ))}
          </View>
        </Tile>

        <Tile style={{ gap: 8 }}>
          <Tx size={16} weight="heavy">
            Ne kadar geniş olur?
          </Tx>
          <Tx size={13} color={theme.textBody} style={{ lineHeight: 19 }}>
            • Bütün ses tipleri birlikte düşünülünce şarkılar C2 (Do2) ile C6 (Do6) arasında kalır. Testlerin
            sınırları da bu yüzden C2 ve C6.{'\n'}• Ses eğitimi almamış biri genelde 1,5–2 oktav (18–24 yarım
            ses) çıkarabilir.{'\n'}• Eğitimli şarkıcılar 3 oktava kadar ulaşabilir.
          </Tx>
        </Tile>
      </ScrollView>
    </Modal>
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: 16, gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  between: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mine: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  cols: { flexDirection: 'row', gap: 12 },
  noteRow: { flexDirection: 'row', gap: 6 },
  note: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10, gap: 2 },
});

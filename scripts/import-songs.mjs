// Şarkıları ve sanatçıları Supabase'e yükler. Sadece senin bilgisayarında çalışır, uygulamaya girmez.
// Çalıştırma (C:\mobil içinde, PowerShell):
//   $env:SUPABASE_SERVICE_KEY="buraya-service-role-anahtari"; node --env-file=.env scripts/import-songs.mjs
import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_KEY;
if (!url || !serviceKey) {
  console.error('Supabase adresi (.env) ya da SUPABASE_SERVICE_KEY eksik');
  process.exit(1);
}
const supabase = createClient(url, serviceKey);
const songs = JSON.parse(await readFile('data/songs.json', 'utf8'));

async function upload(table, rows) {
  const BATCH = 1000;
  for (let i = 0; i < rows.length; i += BATCH) {
    const { error } = await supabase.from(table).upsert(rows.slice(i, i + BATCH));
    if (error) { console.error(`${table} hatası (${i}. satır civarı):`, error.message); process.exit(1); }
    console.log(`${table}: ${Math.min(i + BATCH, rows.length)} / ${rows.length}`);
  }
}

// 1) Sanatçılar: her isme bir numara ver
const artistIds = new Map();
for (const s of songs) {
  if (s.artist && !artistIds.has(s.artist)) artistIds.set(s.artist, artistIds.size + 1);
}
await upload('artists', [...artistIds].map(([name, id]) => ({ id, name })));

// 2) Şarkılar: mevcut sütunlar (uygulama bunları kullanıyor) + yeni sütunlar
await upload('songs', songs.map((s, i) => ({
  id: i + 1,
  slug: s.id,
  title: s.title,
  artist_id: s.artist ? artistIds.get(s.artist) : null,
  language: s.lang ?? 'en',        // başlıktan tahmin edilen dil                  
  genre: s.genres[0] ?? null,      // ana tür (eski tek tür sütunu)
  low_midi: s.low,
  high_midi: s.high,
  low_note: s.lowNote,
  high_note: s.highNote,
  span: s.span,
  key: s.key,
  mode: s.mode,
  key_pc: s.keyPc,
  genres: s.genres,
  tags: s.tags,
  suitable_voices: s.suitableVoices,
  gender_guess: s.genderGuess,
  flags: s.flags,
})));

console.log('Bitti.');
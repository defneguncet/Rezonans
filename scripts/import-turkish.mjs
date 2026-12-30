// Türkçe şarkıları (data/songs-tr.json) Supabase'e yükler. İngilizce şarkılara dokunmaz.
// Çalıştırma (C:\mobil içinde, PowerShell):
//   $env:SUPABASE_SERVICE_KEY="sb_secret_..."; node --env-file=.env scripts/import-turkish.mjs
import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

// Türkçe şarkılar 1.000.000'dan numaralanır: İngilizce şarkılarla çakışmaz,
// betik tekrar çalıştırılırsa aynı şarkılar aynı numarayı alır (üstüne yazılır).
const SONG_ID_START = 1_000_000;

export async function run(supabase, songs, log = console.log) {
  // 1) Var olan sanatçıları oku (Supabase tek seferde en fazla 1000 satır veriyor)
  const artistIds = new Map();
  let maxId = 0;
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('artists').select('id, name').range(from, from + 999);
    if (error) throw new Error('Sanatçılar okunamadı: ' + error.message);
    for (const a of data) { artistIds.set(a.name, a.id); maxId = Math.max(maxId, a.id); }
    if (data.length < 1000) break;
  }
  // 2) Yeni sanatçıları ekle (aynı isimli sanatçı zaten varsa onu kullan)
  const newArtists = [];
  for (const s of songs) {
    if (s.artist && !artistIds.has(s.artist)) {
      artistIds.set(s.artist, ++maxId);
      newArtists.push({ id: maxId, name: s.artist });
    }
  }
  await upload(supabase, 'artists', newArtists, log);

  // 3) Şarkılar
  await upload(supabase, 'songs', songs.map((s, i) => ({
    id: SONG_ID_START + i,
    slug: s.id,
    title: s.title,
    artist_id: s.artist ? artistIds.get(s.artist) : null,
    language: s.lang,
    genre: s.genres[0] ?? null,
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
    tess_low: s.tessLow,
    tess_high: s.tessHigh,
    deezer_link: s.deezerLink,
    cover_url: s.cover,
  })), log);
  return { newArtists: newArtists.length, songs: songs.length };
}

async function upload(supabase, table, rows, log) {
  const BATCH = 500;
  for (let i = 0; i < rows.length; i += BATCH) {
    const { error } = await supabase.from(table).upsert(rows.slice(i, i + BATCH));
    if (error) throw new Error(`${table} hatası (${i}. satır civarı): ${error.message}`);
    log(`${table}: ${Math.min(i + BATCH, rows.length)} / ${rows.length}`);
  }
}

// Doğrudan çalıştırıldıysa
if (process.argv[1] && process.argv[1].endsWith('import-turkish.mjs')) {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) {
    console.error('Supabase adresi (.env) ya da SUPABASE_SERVICE_KEY eksik');
    process.exit(1);
  }
  const songs = JSON.parse(await readFile('data/songs-tr.json', 'utf8'));
  try {
    const r = await run(createClient(url, key), songs);
    console.log(`Bitti: ${r.songs} şarkı, ${r.newArtists} yeni sanatçı.`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

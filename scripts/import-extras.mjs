// Deezer bilgilerini (link, kapak, popülerlik) Supabase'deki şarkılara yazar.
// Kaynaklar: data/deezer-en.jsonl (deezer_enrich.py çıktısı) ve data/populerlik-tr.json
// Çalıştırma (C:\mobil içinde, PowerShell):
//   $env:SUPABASE_SERVICE_KEY="sb_secret_..."; node --env-file=.env scripts/import-extras.mjs
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

export function collect(deezerLines, trRows) {
  // Aynı şarkı dosyada birden çok kez varsa sonuncusu geçerli
  const bySlug = new Map();
  for (const line of deezerLines) {
    if (!line.trim()) continue;
    const r = JSON.parse(line);
    if (r.status === 'ok') {
      bySlug.set(r.slug, { slug: r.slug, deezer_link: r.link ?? null, cover_url: r.cover ?? null, popularity: r.rank ?? null });
    } else {
      bySlug.delete(r.slug);
    }
  }
  for (const r of trRows) bySlug.set(r.slug, { slug: r.slug, deezer_link: null, cover_url: null, popularity: r.popularity });
  return [...bySlug.values()];
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Hatanın asıl sebebi ("fetch failed" tek başına bir şey söylemiyor)
function describe(error) {
  const cause = error?.cause ?? error?.details;
  return [error?.message, cause?.code, cause?.message ?? (typeof cause === 'string' ? cause : '')]
    .filter(Boolean).join(' | ');
}

export async function run(supabase, rows, log = console.log, wait = sleep) {
  const BATCH = 500;
  let updated = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    for (let attempt = 1; ; attempt++) {
      let res;
      try {
        res = await supabase.rpc('apply_song_extras', { p: rows.slice(i, i + BATCH) });
      } catch (e) {
        res = { error: e };
      }
      if (!res.error) { updated += res.data; break; }
      const msg = describe(res.error);
      if (attempt >= 4) throw new Error(`Hata (${i}. satır civarı): ${msg}`);
      log(`  bağlantı sorunu (${msg}), ${attempt * 5} sn sonra tekrar deneniyor...`);
      await wait(attempt * 5000);
    }
    log(`${Math.min(i + BATCH, rows.length)} / ${rows.length}`);
  }
  return updated;
}

if (process.argv[1] && process.argv[1].endsWith('import-extras.mjs')) {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) {
    console.error('Supabase adresi (.env) ya da SUPABASE_SERVICE_KEY eksik');
    process.exit(1);
  }
  const deezer = existsSync('data/deezer-en.jsonl') ? (await readFile('data/deezer-en.jsonl', 'utf8')).split('\n') : [];
  const tr = existsSync('data/populerlik-tr.json') ? JSON.parse(await readFile('data/populerlik-tr.json', 'utf8')) : [];
  const rows = collect(deezer, tr);
  try {
    const n = await run(createClient(url, key), rows);
    console.log(`Bitti: ${n} şarkı güncellendi.`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

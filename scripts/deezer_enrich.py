"""
data/songs.json'daki (Türkçe olmayan) şarkıları Deezer'da arar: link, kapak ve popülerlik (rank).
Ses indirmez, sadece arama yapar.

Kullanım (C:\\mobil içinde):
  .venv-ses\\Scripts\\python.exe scripts\\deezer_enrich.py            # hepsi (~2 saat)
  .venv-ses\\Scripts\\python.exe scripts\\deezer_enrich.py --limit 50 # deneme

Çıktı: data/deezer-en.jsonl (her satır bir şarkı). Yarıda kesilirse kaldığı yerden devam eder.
"""
import argparse
import json
import os
import re
import threading
import time
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from difflib import SequenceMatcher

import requests

API = 'https://api.deezer.com'
OUT = 'data/deezer-en.jsonl'

# Deezer saniyede ~10 istekten fazlasına izin vermiyor: bütün iş parçacıkları için ortak sınır
_lock = threading.Lock()
_next = [0.0]
def rate_limit(per_sec=8):
    with _lock:
        now = time.time()
        wait = _next[0] - now
        _next[0] = max(now, _next[0]) + 1 / per_sec
    if wait > 0:
        time.sleep(wait)

session = requests.Session()
session.headers['User-Agent'] = 'ses-araligi-ders-projesi/1.0'

def search(q):
    for attempt in range(5):
        rate_limit()
        try:
            d = session.get(API + '/search', params={'q': q, 'limit': 5}, timeout=20).json()
        except (requests.RequestException, ValueError):
            time.sleep(3 * (attempt + 1))
            continue
        if isinstance(d, dict) and 'error' in d:
            if d['error'].get('code') == 4:   # kota doldu
                time.sleep(5)
                continue
            return []
        return d.get('data', [])
    return None   # tekrar tekrar başarısız oldu


def norm(s):
    """Karşılaştırma için sadeleştir: küçük harf, aksansız, parantez içi ve 'feat.' sonrası yok."""
    s = unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()
    s = re.sub(r'\(.*?\)|\[.*?\]', ' ', s)
    s = re.sub(r'\b(feat|ft|featuring|with)\b.*', ' ', s)
    s = re.sub(r'[^a-z0-9]+', ' ', s)
    return ' '.join(s.split())

def similar(a, b):
    a, b = norm(a), norm(b)
    if not a or not b:
        return 0.0
    if a == b or a in b or b in a:
        return 1.0
    return SequenceMatcher(None, a, b).ratio()

def best_match(results, artist, title):
    """İlk 5 sonuçtan sanatçı ve şarkı adı en çok tutanı seç; yeterince tutmuyorsa None."""
    best, best_score = None, 0.0
    for r in results:
        t = similar(title, r.get('title_short') or r.get('title'))
        a = similar(artist, (r.get('artist') or {}).get('name')) if artist else 0.7
        score = min(t, a)
        if score > best_score:
            best, best_score = r, score
    return (best, round(best_score, 2)) if best_score >= 0.75 else (None, round(best_score, 2))

def lookup(song):
    artist, title = song['artist'] or '', song['title']
    queries = [f'artist:"{artist}" track:"{title}"', f'{artist} {title}'] if artist else [title]
    score = 0.0
    for q in queries:
        res = search(q)
        if res is None:
            return {'slug': song['id'], 'status': 'hata'}
        hit, score = best_match(res, artist, title)
        if hit:
            return {
                'slug': song['id'], 'status': 'ok', 'match': score,
                'deezerId': hit['id'], 'link': hit.get('link'),
                'cover': (hit.get('album') or {}).get('cover_medium'),
                'rank': hit.get('rank'),
            }
    return {'slug': song['id'], 'status': 'bulunamadi', 'match': score}


def load_done():
    done = {}
    if os.path.exists(OUT):
        for line in open(OUT, encoding='utf-8'):
            try:
                r = json.loads(line)
                done[r['slug']] = r['status']
            except (ValueError, KeyError):
                pass
    return {k for k, st in done.items() if st != 'hata'}   # hatalılar tekrar denenir

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int)
    args = ap.parse_args()
    songs = [s for s in json.load(open('data/songs.json', encoding='utf-8')) if s.get('lang') != 'tr']
    done = load_done()
    todo = [s for s in songs if s['id'] not in done][: args.limit]
    print(f'{len(songs)} şarkı, {len(done)} tanesi zaten arandı, {len(todo)} kaldı.')
    counts = {'ok': 0, 'bulunamadi': 0, 'hata': 0}
    t0 = time.time()
    with open(OUT, 'a', encoding='utf-8') as out, ThreadPoolExecutor(4) as pool:
        for n, rec in enumerate(pool.map(lookup, todo), 1):
            out.write(json.dumps(rec, ensure_ascii=False) + '\n')
            counts[rec['status']] += 1
            if n % 200 == 0 or n == len(todo):
                out.flush()
                rate = n / (time.time() - t0)
                left = (len(todo) - n) / rate / 60 if rate else 0
                print(f'{n}/{len(todo)}  bulundu {counts["ok"]}, bulunamadı {counts["bulunamadi"]}, '
                      f'hata {counts["hata"]}  (kalan ~{left:.0f} dk)')
    print('Bitti.')

if __name__ == '__main__':
    main()

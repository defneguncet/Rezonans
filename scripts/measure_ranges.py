"""
Deezer'ın 30 saniyelik önizlemelerinden şarkıların vokal aralığını ölçer.
Adımlar: önizlemeyi geçici indir -> Demucs ile vokali ayır -> CREPE ile perdeyi bul -> aralığı hesapla -> sesi sil.

Kullanım (C:\\mobil içinde, .venv-ses ortamı açıkken):
  python scripts/measure_ranges.py dogrula               # aralığı bilinen 70 İngilizce şarkıda yöntemi dener
  python scripts/measure_ranges.py turkce --limit 20     # data/sarkilar.json'dan 20 Türkçe şarkı (rap hariç, türler karışık)
  python scripts/measure_ranges.py turkce                # hepsi (yarıda kesilirse kaldığı yerden devam eder)

Çıktı: data/olcum-dogrula.jsonl ve data/olcum-turkce.jsonl (her satır bir şarkı)
"""
import argparse
import itertools
import json
import math
import os
import sys
import tempfile
import time

import numpy as np
import requests

API = 'https://api.deezer.com'
HOP_SEC = 0.01  # CREPE her 10 ms'de bir perde verir

# Aralığı Singing Carrots'tan bilinen şarkılar: [sanatçı, şarkı, en pes MIDI, en tiz MIDI]
DOGRULAMA = [
    ["Adele", "Hello", 53, 80], ["Adele", "Someone Like You", 55, 79],
    ["Nirvana", "Smells Like Teen Spirit", 53, 70], ["Nirvana", "Come as You Are", 50, 66],
    ["Five For Fighting", "Chances", 53, 70], ["Billie Eilish", "idontwannabeyouanymore", 55, 74],
    ["Ed Sheeran", "Perfect", 55, 68], ["Coldplay", "Yellow", 54, 68],
    ["Coldplay", "The Scientist", 48, 69], ["Lewis Capaldi", "Someone You Loved", 50, 69],
    ["Linkin Park", "Numb", 49, 69], ["Oasis", "Wonderwall", 55, 69],
    ["Imagine Dragons", "Demons", 51, 70], ["Taylor Swift", "Shake It Off", 55, 79],
    ["Bruno Mars", "Just the Way You Are", 53, 72], ["Amy Winehouse", "Back to Black", 55, 67],
    ["Radiohead", "Creep", 47, 71], ["Evanescence", "Bring Me to Life", 59, 74],
    ["Arctic Monkeys", "Do I Wanna Know?", 62, 81], ["John Legend", "All of Me", 51, 70],
    # Doğrulamayı genişletmek için 50 sanatçıdan birer şarkı daha
    ["Queen", "Let Me in Your Heart Again", 53, 71],
    ["The Beatles", "In My Life", 48, 60],
    ["Elvis Presley", "King Creole", 41, 65],
    ["Whitney Houston", "I'm Every Woman", 58, 75],
    ["Michael Jackson", "Invincible", 59, 68],
    ["Beyoncé", "I Miss You", 52, 72],
    ["Rihanna", "Loveeeeeee Song", 53, 77],
    ["Katy Perry", "Never Worn White", 54, 74],
    ["Ariana Grande", "They Don't Know", 43, 67],
    ["Dua Lipa", "IDGAF", 50, 74],
    ["Harry Styles", "Lights Up", 57, 69],
    ["Shawn Mendes", "Memories", 52, 71],
    ["Sam Smith", "Love Me More", 65, 82],
    ["Miley Cyrus", "Midnight Sky", 50, 74],
    ["Pink", "Leave Me Alone", 43, 62],
    ["Kelly Clarkson", "It's Quiet Uptown", 53, 77],
    ["Alicia Keys", "Mr. Man", 57, 82],
    ["Lady Gaga", "How Bad Do U Want Me", 56, 77],
    ["Green Day", "Kill the DJ", 48, 76],
    ["Foo Fighters", "Let It Die", 46, 69],
    ["Bon Jovi", "Living in Sin", 50, 76],
    ["Guns N' Roses", "Since I Don't Have You", 50, 76],
    ["Metallica", "Motorbreath", 57, 69],
    ["The Killers", "Human", 51, 67],
    ["Muse", "Map of the Problematique", 50, 72],
    ["Paramore", "I Caught Myself", 61, 75],
    ["My Chemical Romance", "Teenagers", 47, 73],
    ["Fall Out Boy", "Nobody Puts Baby In the Corner", 52, 69],
    ["Avril Lavigne", "Losing Grip", 54, 73],
    ["Norah Jones", "Lonestar", 52, 72],
    ["Frank Sinatra", "Love's Been Good To Me", 43, 62],
    ["Johnny Cash", "I'm a Long Way From Home", 45, 57],
    ["Dolly Parton", "Jesus and Gravity", 55, 74],
    ["Elton John", "Live Like Horses", 38, 55],
    ["Billy Joel", "Piano Man", 45, 67],
    ["Stevie Wonder", "Living for the City", 50, 63],
    ["Celine Dion", "Lying Down", 53, 75],
    ["Mariah Carey", "Looking In", 47, 74],
    ["Justin Bieber", "Maria", 54, 74],
    ["The Weeknd", "Nothing Is Lost (You Give Me Strength)", 57, 69],
    ["Maroon 5", "Makes Me Wonder", 54, 74],
    ["OneRepublic", "Mercy", 50, 74],
    ["Halsey", "Lucky", 55, 72],
    ["Lana Del Rey", "Mariners Apartment Complex", 52, 68],
    ["Sia", "I'm Still Here", 54, 69],
    ["Hozier", "Jackie and Wilson", 49, 70],
    ["James Arthur", "Naked", 47, 71],
    ["Tom Odell", "Magnetised", 52, 69],
    ["Lorde", "Perfect Places", 49, 73],
    ["Olivia Rodrigo", "happier", 54, 73],
]

NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
def note(m): return NAMES[int(m) % 12] + str(int(m) // 12 - 1)


# ---------- Deezer ----------

session = requests.Session()
session.headers['User-Agent'] = 'ses-araligi-ders-projesi/1.0'

def deezer(path, **params):
    """Deezer API çağrısı. Saniyede 10 istekten fazlasına izin vermiyor, o yüzden yavaş gidiyoruz."""
    for attempt in range(5):
        try:
            r = session.get(API + path, params=params, timeout=20)
            data = r.json()
            if isinstance(data, dict) and 'error' in data:
                if data['error'].get('code') == 4:  # istek kotası doldu, bekle
                    time.sleep(5)
                    continue
                return None
            time.sleep(0.15)
            return data
        except (requests.RequestException, ValueError):
            time.sleep(2 * (attempt + 1))
    return None

def preview_by_id(deezer_id):
    d = deezer(f'/track/{deezer_id}')
    return d.get('preview') if d else None

def preview_by_search(artist, title):
    # önce sanatçı + şarkı adıyla katı arama, bulamazsa serbest arama
    for q in (f'artist:"{artist}" track:"{title}"', f'{artist} {title}'):
        d = deezer('/search', q=q, limit=1)
        if d and d.get('data') and d['data'][0].get('preview'):
            return d['data'][0]['preview']
    return None

def download(get_url, attempts=4):
    """Önizlemeyi geçici bir dosyaya indirir; dosya yolunu döndürür (bulamazsa None).
    Deezer'ın ses sunucusu ara ara geç cevap veriyor: bekleyip yeni bir linkle tekrar dener
    (linkler kısa süre geçerli olduğu için her denemede yeni link alınır)."""
    last = None
    for i in range(attempts):
        url = get_url()
        if not url:
            return None
        try:
            r = session.get(url, timeout=20)
            r.raise_for_status()
            f = tempfile.NamedTemporaryFile(suffix='.mp3', delete=False)
            f.write(r.content)
            f.close()
            return f.name
        except requests.RequestException as e:
            last = e
            time.sleep(5 * (i + 1))
    raise last


# ---------- Ses analizi ----------

class Analyzer:
    def __init__(self, crepe_model):
        import torch
        from demucs.pretrained import get_model
        torch.set_num_threads(os.cpu_count() or 4)
        self.torch = torch
        self.crepe_model = crepe_model
        print('Demucs modeli yükleniyor (ilk seferde yaklaşık 80 MB indirir)...')
        self.demucs = get_model('htdemucs')
        self.demucs.eval()

    def vocals(self, path):
        """mp3 -> vokal sinyali (mono, 16 kHz)."""
        import julius
        import soundfile as sf
        from demucs.apply import apply_model
        torch = self.torch
        audio, sr = sf.read(path, dtype='float32', always_2d=True)   # (örnek, kanal)
        wav = torch.from_numpy(audio.T.copy())                        # (kanal, örnek)
        if wav.shape[0] == 1:
            wav = wav.repeat(2, 1)                                    # Demucs stereo bekliyor
        wav = wav[:2]
        if sr != self.demucs.samplerate:
            wav = julius.resample_frac(wav, sr, self.demucs.samplerate)
        ref = wav.mean(0)
        mean, std = ref.mean(), ref.std() + 1e-8
        with torch.no_grad():
            out = apply_model(self.demucs, ((wav - mean) / std)[None], device='cpu',
                              split=True, overlap=0.1, progress=False)[0]
        voc = out[self.demucs.sources.index('vocals')] * std + mean   # (2, örnek)
        return julius.resample_frac(voc.mean(0), self.demucs.samplerate, 16000)

    def pitch(self, voc16k):
        """Vokal -> her 10 ms için (MIDI perde, perde güveni, ses yüksekliği dB)."""
        import torchcrepe
        torch = self.torch
        x = voc16k[None]
        f0, period = torchcrepe.predict(x, 16000, hop_length=160, fmin=55, fmax=1100,
                                        model=self.crepe_model, batch_size=1024,
                                        device='cpu', return_periodicity=True)
        period = torchcrepe.filter.median(period, 3)
        f0 = torchcrepe.filter.median(f0, 3)
        # kare başına ses yüksekliği (sessiz kısımları atmak için)
        frames = torch.nn.functional.pad(voc16k, (0, 160)).unfold(0, 160, 160)[: f0.shape[1]]
        rms_db = 20 * torch.log10(frames.pow(2).mean(1).sqrt() + 1e-9)
        midi = 69 + 12 * torch.log2(f0[0] / 440.0)
        return midi.numpy(), period[0].numpy(), rms_db.numpy()


def summarize(midi, period, rms_db, min_period=0.5, db_below_peak=30, min_run=5,
              clip=12, q_low=1, q_high=99, off_low=-3, off_high=2):
    """
    Perde dizisinden aralık çıkarır. Saf numpy: test edilebilsin diye modelden ayrı.
    Ayarlar 70 bilinen şarkıda denenerek seçildi (birini dışarıda bırakarak doğrulama):
    - Sadece net perdeli (period >= min_period) ve en yüksek sesten en fazla db_below_peak dB
      kısık kareler sayılır; min_run kareden (50 ms) kısa kopuk parçalar atılır.
    - Ortanca perdeden clip yarım sesten uzak kareler atılır (arka vokal, sızıntı, oktav hatası).
    - En pes/en tiz: %1 ve %99'luk dilim + sabit düzeltme. 30 sn'lik önizleme şarkının tamamını
      kapsamadığı için ölçülen aralık gerçeğinden dar çıkıyor; düzeltme bunu ortalamada telafi eder.
    - Tessitura: %10–%90 (notaların çoğunun gezdiği bölge), düzeltmesiz.
    """
    n = min(len(midi), len(period), len(rms_db))
    midi, period, rms_db = midi[:n], period[:n], rms_db[:n]
    if n == 0:
        return {'voicedSec': 0, 'status': 'yetersiz-vokal'}
    voiced = (period >= min_period) & (rms_db >= np.max(rms_db) - db_below_peak) & np.isfinite(midi)
    keep = np.zeros(n, dtype=bool)
    i = 0
    while i < n:
        if voiced[i]:
            j = i
            while j < n and voiced[j]:
                j += 1
            if j - i >= min_run:
                keep[i:j] = True
            i = j
        else:
            i += 1
    m = midi[keep]
    if len(m):
        m = m[np.abs(m - np.median(m)) <= clip]
    voiced_sec = round(len(m) * HOP_SEC, 1)
    if voiced_sec < 3:
        return {'voicedSec': voiced_sec, 'status': 'yetersiz-vokal'}
    low = int(round(np.percentile(m, q_low))) + off_low
    high = int(round(np.percentile(m, q_high))) + off_high
    tlo, thi = np.percentile(m, [10, 90])
    return {
        'status': 'ok', 'voicedSec': voiced_sec,
        'low': low, 'high': high, 'lowNote': note(low), 'highNote': note(high),
        'tessLow': int(round(tlo)), 'tessHigh': int(round(thi)),
        'span': high - low, 'method': 'onizleme-v2',
    }


# ---------- Ana akış ----------

def load_done(path):
    """Ölçülmüş şarkılar. 'hata' ile bitenler sayılmaz: tekrar çalıştırınca yeniden denenir
    (aynı şarkının sonraki satırı öncekinin yerine geçer)."""
    last = {}
    if os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            for line in f:
                try:
                    r = json.loads(line)
                    last[r['key']] = r.get('status')
                except (ValueError, KeyError):
                    pass
    return {k for k, st in last.items() if st != 'hata'}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('mod', choices=['dogrula', 'turkce'])
    ap.add_argument('--limit', type=int, default=None)
    ap.add_argument('--rap', action='store_true', help='rap şarkılarını da ölç (varsayılan: atla)')
    ap.add_argument('--crepe', choices=['tiny', 'full'], default='tiny',
                    help='tiny hızlı, full biraz daha isabetli ama yavaş')
    args = ap.parse_args()

    if args.mod == 'dogrula':
        items = [{'key': f'{a}|{t}', 'artist': a, 'title': t, 'knownLow': lo, 'knownHigh': hi}
                 for a, t, lo, hi in DOGRULAMA]
    else:
        src = 'data/sarkilar.json'
        if not os.path.exists(src):
            sys.exit(f'{src} bulunamadı. Türkçe şarkı dosyasını data klasörüne koy.')
        songs = json.load(open(src, encoding='utf-8'))
        if not args.rap:  # rap çoğunlukla ritimli konuşma: ölçülecek bir melodi aralığı yok
            songs = [s for s in songs if s.get('kategori') != 'Türkçe Rap / Hip-Hop']
        # Kategoriler arasında sırayla, her kategorinin içinde popülerliğe göre:
        # ölçüm yarıda bırakılsa bile her türden şarkı olsun
        by_cat = {}
        for s in sorted(songs, key=lambda s: -(s.get('populerlik') or 0)):
            by_cat.setdefault(s.get('kategori'), []).append(s)
        songs = [s for group in itertools.zip_longest(*by_cat.values()) for s in group if s]
        items = [{'key': s['track_id'], 'deezerId': s['deezer_id'], 'artist': s['sanatci'],
                  'title': s['sarki'], 'artistId': s.get('artist_id'), 'kategori': s.get('kategori')}
                 for s in songs]
    if args.limit:
        items = items[: args.limit]

    out_path = f'data/olcum-{args.mod}.jsonl'
    done = load_done(out_path)
    todo = [it for it in items if it['key'] not in done]
    print(f'{len(items)} şarkı, {len(items) - len(todo)} tanesi zaten ölçülmüş, {len(todo)} kaldı.')
    if not todo:
        report(out_path, args.mod)
        return

    an = Analyzer(args.crepe)
    with open(out_path, 'a', encoding='utf-8') as out:
        for n, it in enumerate(todo, 1):
            t0 = time.time()
            rec = dict(it)
            path = None
            try:
                get_url = ((lambda: preview_by_id(it['deezerId'])) if 'deezerId' in it
                           else (lambda: preview_by_search(it['artist'], it['title'])))
                path = download(get_url)
                if not path:
                    rec['status'] = 'onizleme-yok'
                else:
                    midi, period, rms_db = an.pitch(an.vocals(path))
                    rec.update(summarize(midi, period, rms_db))
                    if args.mod == 'dogrula':
                        # eşikleri sonradan ayarlayabilmek için kare kare veri: [midi*10, periyot*100, dB]
                        rec['raw'] = [[int(round(m * 10)), int(round(p * 100)), int(round(d))]
                                      for m, p, d in zip(midi, period, rms_db)
                                      if np.isfinite(m) and p >= 0.3]
            except Exception as e:  # tek şarkı bütün işi durdurmasın
                rec['status'] = 'hata'
                rec['error'] = str(e)[:200]
            finally:
                if path and os.path.exists(path):
                    os.remove(path)  # ses dosyası saklanmaz
            rec['sec'] = round(time.time() - t0, 1)
            out.write(json.dumps(rec, ensure_ascii=False) + '\n')
            out.flush()
            r = f"{rec.get('lowNote', '-')}–{rec.get('highNote', '-')}" if rec.get('status') == 'ok' else rec['status']
            print(f"[{n}/{len(todo)}] {it['artist']} - {it['title']}: {r} ({rec['sec']} sn)")
    report(out_path, args.mod)


def report(path, mod):
    rows = list({r['key']: r for r in (json.loads(l) for l in open(path, encoding='utf-8'))}.values())
    ok = [r for r in rows if r.get('status') == 'ok']
    secs = [r['sec'] for r in rows if 'sec' in r]
    print(f'\nÖzet: {len(rows)} şarkı, {len(ok)} başarılı, '
          f'şarkı başına ortalama {np.mean(secs):.1f} sn' if secs else '')
    if mod != 'dogrula' or not ok:
        return
    print('\nBilinen aralıkla karşılaştırma (yarım ses farkı, + = ölçüm daha yüksek):')
    el, eh = [], []
    for r in ok:
        dl, dh = r['low'] - r['knownLow'], r['high'] - r['knownHigh']
        el.append(dl); eh.append(dh)
        print(f"  {r['artist']} - {r['title']}: ölçülen {r['lowNote']}–{r['highNote']}, "
              f"bilinen {note(r['knownLow'])}–{note(r['knownHigh'])}  (pes {dl:+d}, tiz {dh:+d})")
    el, eh = np.abs(el), np.abs(eh)
    print(f'\nEn pes nota: ortanca hata {np.median(el):.0f} yarım ses, ±2 içinde {np.mean(el <= 2):.0%}')
    print(f'En tiz nota: ortanca hata {np.median(eh):.0f} yarım ses, ±2 içinde {np.mean(eh <= 2):.0%}')
    print('Not: önizleme 30 saniye; nakarat dışarıda kalırsa en tiz nota olduğundan pes çıkar.')


if __name__ == '__main__':
    main()

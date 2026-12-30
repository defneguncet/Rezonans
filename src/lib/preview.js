// Deezer'ın 30 saniyelik şarkı önizlemelerini çalar.
// Ses dosyası saklanmaz: her seferinde Deezer'dan o anki önizleme adresi alınır
// (bu adresler bir süre sonra geçersiz olur).
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { useEffect, useState } from 'react';

let state = { songId: null, status: 'idle' };
let player = null;
let requestNo = 0; // art arda basılırsa eski isteğin sonucu yok sayılsın
const listeners = new Set();

// Çalma ilerlemesi (saniye). Ayrı tutuluyor ki her yarım saniyede bütün liste yeniden çizilmesin.

let progress = { songId: null, position: 0, duration: 30 };
const progressListeners = new Set();
function setProgress(p) {
  progress = p;
  progressListeners.forEach(fn => fn(p));
}

function setState(s) {
  state = s;
  listeners.forEach(fn => fn(s));
}

// "https://www.deezer.com/track/12345" → "12345"
export function deezerTrackId(link) {
  const m = link?.match(/track\/(\d+)/);
  return m ? m[1] : null;
}

async function fetchPreviewUrl(trackId) {
  const res = await fetch(`https://api.deezer.com/track/${trackId}`);
  if (!res.ok) return null;
  const data = await res.json();
  return data?.preview || null; // bazı şarkılarda önizleme olmayabilir
}

export function stopPreview() {
  requestNo++;
  if (player) {
    player.pause();
    player.remove();
    player = null;
  }
  if (state.status !== 'idle') setState({ songId: null, status: 'idle' });
  if (progress.songId !== null) setProgress({ songId: null, position: 0, duration: 30 });
}

export async function playPreview(songId, deezerLink) {
  stopPreview();
  const trackId = deezerTrackId(deezerLink);
  if (!trackId) {
    setState({ songId, status: 'error' });
    return;
  }
  const myRequest = requestNo;
  setState({ songId, status: 'loading' });
  try {
    const url = await fetchPreviewUrl(trackId);
    if (myRequest !== requestNo) return; // bu arada başka şarkıya basıldı
    if (!url) {
      setState({ songId, status: 'error' });
      return;
    }
    await setAudioModeAsync({ playsInSilentMode: true });
    if (myRequest !== requestNo) return;
    player = createAudioPlayer(url);
    player.addListener('playbackStatusUpdate', s => {
      if (s.didJustFinish) {
        stopPreview();
        return;
      } // 30 sn bitince düğme eski haline dönsün
      setProgress({ songId, position: s.currentTime ?? 0, duration: s.duration || 30 });
    });
    player.play();
    setState({ songId, status: 'playing' });
  } catch {
    if (myRequest === requestNo) setState({ songId, status: 'error' });
  }
}

// Ekranlar çalma durumunu bu kancayla izler
export function usePreview() {
  const [s, setS] = useState(state);
  useEffect(() => {
    listeners.add(setS);
    return () => {
      listeners.delete(setS);
    };
  }, []);
  return s;
}

// Şarkı ekranındaki ilerleme çubuğu bu kancayı kullanır
export function usePreviewProgress() {
  const [p, setP] = useState(progress);
  useEffect(() => {
    progressListeners.add(setP);
    return () => {
      progressListeners.delete(setP);
    };
  }, []);
  return p;
}

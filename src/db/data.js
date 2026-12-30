import { supabase } from './supabase';

// Not: Fonksiyonlara artık kullanıcı id'si vermiyoruz. Supabase giriş yapan
// kullanıcıyı kendisi biliyor, güvenlik kuralları da sadece onun verisini gösteriyor.

// ---------- Test sonuçları ----------

export async function saveResult(r) {
  const { error } = await supabase.from('user_results').insert({
    low_midi: r.low,
    high_midi: r.high,
    comfort_low_midi: r.comfortLow ?? null,
    comfort_high_midi: r.comfortHigh ?? null,
  });
  if (error) throw error;
}

export async function getLastResult() {
  const { data, error } = await supabase
    .from('user_results')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getAllResults() {
  const { data, error } = await supabase
    .from('user_results')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

// ---------- Favoriler ----------

// Kullanıcının favori şarkılarının id'leri
export async function getFavoriteIds() {
  const { data, error } = await supabase.from('favorites').select('song_id');
  if (error) throw error;
  return (data ?? []).map(r => r.song_id);
}

export async function addFavorite(songId) {
  // Zaten favorideyse hata verme, öyle kalsın
  const { error } = await supabase
    .from('favorites')
    .upsert({ song_id: songId }, { onConflict: 'user_id,song_id', ignoreDuplicates: true });
  if (error) throw error;
}

export async function removeFavorite(songId) {
  const { error } = await supabase.from('favorites').delete().eq('song_id', songId);
  if (error) throw error;
}

// ---------- Ayarlar ----------

export async function saveTheme(userId, theme) {
  const { error } = await supabase.from('profiles').update({ theme }).eq('id', userId);
  if (error) throw error;
}

// ---------- Şarkı önerisi ----------

export const SONGS_PAGE_SIZE = 30;
const VARSAYILAN_PAY = 2; // rahatlık testi yapılmadıysa aralığın uçlarından bu kadar içeride kal

// Rahat bölge: rahatlık testinden (yoksa aralığın biraz içinden), sonra geri bildirimlere göre ayarlanmış.
// - "Rahattı" denen şarkının söylenen notaları rahat bölgeye katılır (ölçülen aralığı aşmadan)
// - "Tizde zorlandım" denen şarkının en tiz notası rahat bölgenin dışına itilir; "peste" için en pes notası
export function comfortZone(range, feedback = []) {
  const low = range.low_midi,
    high = range.high_midi;
  let cLow = Math.max(range.comfort_low_midi ?? low + VARSAYILAN_PAY, low);
  let cHigh = Math.min(range.comfort_high_midi ?? high - VARSAYILAN_PAY, high);
  if (cHigh - cLow < 5) {
    cLow = low;
    cHigh = high;
  }
  const base = { low: cLow, high: cHigh };

  for (const f of feedback.filter(x => x.rating === 'rahat')) {
    cLow = Math.min(cLow, Math.max(f.low_midi + f.transpose, low));
    cHigh = Math.max(cHigh, Math.min(f.high_midi + f.transpose, high));
  }
  for (const f of feedback) {
    if (f.rating === 'tiz') cHigh = Math.min(cHigh, f.high_midi + f.transpose - 1);
    if (f.rating === 'pes') cLow = Math.max(cLow, f.low_midi + f.transpose + 1);
  }
  if (cHigh - cLow < 5) return { ...base, adjusted: false }; // çelişkili geri bildirimler: ayarlama yapma
  return { low: cLow, high: cHigh, adjusted: cLow !== base.low || cHigh !== base.high };
}

// Öneri listesi ya da arama. Diller/türler/sanatçılar boş dizi = hepsi.
// query ya da artistIds verilirse sana uymayan şarkılar da 'uymuyor' etiketiyle gelir.
export async function recommendSongs(p) {
  const c = comfortZone(p.range, p.feedback);
  const { data, error } = await supabase.rpc('recommend_songs', {
    p_low: p.range.low_midi,
    p_high: p.range.high_midi,
    p_comfort_low: c.low,
    p_comfort_high: c.high,
    p_languages: p.languages,
    p_genres: p.genres,
    p_artist_ids: p.artistIds ?? [],
    p_query: p.query?.trim() || null,
    p_song_ids: p.songIds ?? null,
    p_limit: SONGS_PAGE_SIZE,
    p_offset: p.page * SONGS_PAGE_SIZE,
  });
  if (error) throw error;
  const rows = data ?? [];
  return { songs: rows, total: rows[0]?.total ?? 0 };
}

// Sanatçı filtresi için arama: adında geçen, en çok şarkısı olan 10 sanatçı
// Yazarken sanatçı önerisi. Dil seçiliyse sadece o dilde şarkısı olan sanatçılar gelir.
export async function searchArtists(query, languages = []) {
  const { data, error } = await supabase.rpc('search_artists', {
    p_query: query,
    p_languages: languages.length ? languages : null,
  });
  if (error) throw error;
  return data ?? [];
}

// ---------- Geri bildirim ----------

export async function getMyFeedback() {
  const { data, error } = await supabase
    .from('song_feedback')
    .select('song_id, rating, transpose, songs(low_midi, high_midi)');
  if (error) throw error;
  return (data ?? [])
    .map(r => ({
      song_id: r.song_id,
      rating: r.rating,
      transpose: r.transpose,
      low_midi: r.songs?.low_midi,
      high_midi: r.songs?.high_midi,
    }))
    .filter(r => r.low_midi != null);
}

// transpose: kullanıcının şarkıyı söylediği ton kaydırması (önerideki shift)
export async function setFeedback(songId, rating, transpose) {
  const { error } = await supabase
    .from('song_feedback')
    .upsert({ song_id: songId, rating, transpose, created_at: new Date().toISOString() });
  if (error) throw error;
}

export async function removeFeedback(songId) {
  const { error } = await supabase.from('song_feedback').delete().eq('song_id', songId);
  if (error) throw error;
}

// ---------- Şarkı listeleri ----------

export async function getPlaylists() {
  const { data, error } = await supabase.rpc('my_playlists');
  if (error) throw error;
  return data ?? [];
}

export async function createPlaylist(name) {
  const { data, error } = await supabase
    .from('playlists')
    .insert({ name: name.trim() })
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
}

export async function renamePlaylist(id, name) {
  const { error } = await supabase.from('playlists').update({ name: name.trim() }).eq('id', id);
  if (error) throw error;
}

export async function deletePlaylist(id) {
  const { error } = await supabase.from('playlists').delete().eq('id', id);
  if (error) throw error;
}

// Listedeki şarkıların id'leri, listedeki sırasıyla
export async function getPlaylistSongIds(playlistId) {
  const { data, error } = await supabase
    .from('playlist_songs')
    .select('song_id')
    .eq('playlist_id', playlistId)
    .order('position')
    .order('added_at');
  if (error) throw error;
  return (data ?? []).map(r => r.song_id);
}

// Bir şarkının bulunduğu listeler ("Listeye ekle" penceresindeki tikler için)
export async function getPlaylistIdsForSong(songId) {
  const { data, error } = await supabase.from('playlist_songs').select('playlist_id').eq('song_id', songId);
  if (error) throw error;
  return (data ?? []).map(r => r.playlist_id);
}

export async function addToPlaylist(playlistId, songId) {
  const { error } = await supabase
    .from('playlist_songs')
    .upsert(
      { playlist_id: playlistId, song_id: songId },
      { onConflict: 'playlist_id,song_id', ignoreDuplicates: true },
    );
  if (error) throw error;
}

export async function removeFromPlaylist(playlistId, songId) {
  const { error } = await supabase
    .from('playlist_songs')
    .delete()
    .eq('playlist_id', playlistId)
    .eq('song_id', songId);
  if (error) throw error;
}

// Listedeki sırayı kaydet (yukarı/aşağı taşıdıktan sonra)
export async function savePlaylistOrder(playlistId, songIds) {
  const results = await Promise.all(
    songIds.map((songId, i) =>
      supabase
        .from('playlist_songs')
        .update({ position: i })
        .eq('playlist_id', playlistId)
        .eq('song_id', songId),
    ),
  );
  const failed = results.find(r => r.error);
  if (failed?.error) throw failed.error;
}

// ---------- Repertuvar ----------

const REP_COLUMNS = 'song_id, status, transpose, note, sung_count, last_sung_at, created_at';

export async function getRepertoire() {
  const { data, error } = await supabase
    .from('repertoire')
    .select(REP_COLUMNS)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function getRepertoireItem(songId) {
  const { data, error } = await supabase
    .from('repertoire')
    .select(REP_COLUMNS)
    .eq('song_id', songId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Eklerken uygulamanın önerdiği ton kaydedilir, sonra değiştirilebilir
export async function addToRepertoire(songId, transpose) {
  const { data, error } = await supabase
    .from('repertoire')
    .insert({ song_id: songId, transpose: Math.max(-12, Math.min(12, transpose)) })
    .select(REP_COLUMNS)
    .single();
  if (error) throw error;
  return data;
}

export async function updateRepertoire(songId, patch) {
  const { error } = await supabase
    .from('repertoire')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('song_id', songId);
  if (error) throw error;
}

export async function removeFromRepertoire(songId) {
  const { error } = await supabase.from('repertoire').delete().eq('song_id', songId);
  if (error) throw error;
}

// "Söyledim" düğmesi: yeni sayacı döndürür
export async function markSung(songId) {
  const { data, error } = await supabase.rpc('mark_sung', { p_song_id: songId });
  if (error) throw error;
  return data ?? 0;
}

// ---------- Id'si bilinen şarkılar (listeler ve repertuvar için) ----------

// Ölçüm yoksa geniş bir aralıkla getirir; uygunluk etiketleri o zaman gösterilmez.
const GENIS_ARALIK = {
  id: 0,
  low_midi: 36,
  high_midi: 84,
  comfort_low_midi: null,
  comfort_high_midi: null,
  created_at: '',
};

export async function getSongsByIds(ids, range, feedback = []) {
  const map = new Map();
  if (!ids.length) return map;
  const r = range ?? GENIS_ARALIK;
  const c = comfortZone(r, feedback);
  const { data, error } = await supabase.rpc('recommend_songs', {
    p_low: r.low_midi,
    p_high: r.high_midi,
    p_comfort_low: c.low,
    p_comfort_high: c.high,
    p_languages: [],
    p_genres: [],
    p_artist_ids: [],
    p_query: null,
    p_song_ids: ids,
    p_limit: 1000,
    p_offset: 0,
  });
  if (error) throw error;
  for (const s of data ?? []) map.set(s.id, s);
  return map;
}

// Listelerim'den şarkı eklerken arama. Ölçüm yoksa geniş aralıkla arar (uygunluk etiketi gösterilmez).
// Sorgu boşsa ölçüme göre öneriler gelir.
export async function searchSongsForAdd(query, range, feedback = []) {
  const res = await recommendSongs({
    range: range ?? GENIS_ARALIK,
    feedback,
    languages: [],
    genres: [],
    query: query.trim() || undefined,
    page: 0,
  });
  return res.songs;
}

// ---------- Ayarlar ve hesap ----------

export async function saveSettings(userId, patch) {
  const { error } = await supabase.from('profiles').update(patch).eq('id', userId);
  if (error) throw error;
}

// Bütün ölçümlerini siler (şarkı listeleri, repertuvar ve favoriler kalır)
export async function deleteMyResults(userId) {
  const { error } = await supabase.from('user_results').delete().eq('user_id', userId);
  if (error) throw error;
}

// Hesabı ve ona bağlı bütün verileri kalıcı olarak siler (v9.sql'deki fonksiyon)
export async function deleteMyAccount() {
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
}

import { resetClient, supabase } from './supabase';

// Supabase'in İngilizce hata mesajlarını Türkçeye çevir
function translate(message) {
  if (message.includes('Invalid login credentials')) return 'E-posta veya şifre hatalı.';
  if (message.includes('already registered')) return 'Bu e-posta zaten kayıtlı.';
  if (message.includes('Password should be')) return 'Şifre en az 6 karakter olmalı.';
  if (message.includes('invalid') && message.includes('mail')) return 'Geçerli bir e-posta gir.';
  if (message.includes('expired')) return 'Kod hatalı veya süresi dolmuş.';
  if (message.includes('rate limit') || message.includes('security purposes'))
    return 'Çok sık denedin, biraz bekleyip tekrar dene.';
  if (message.includes('not authorized'))
    return 'Bu adrese e-posta gönderilemiyor (Supabase SMTP ayarı eksik).';
  if (message.includes('different from the old')) return 'Yeni şifre eskisiyle aynı olamaz.';
  if (message.includes('Network')) return 'İnternet bağlantısı yok.';
  return message;
}

export async function signUp(email, username, password) {
  if (username.trim().length < 2) throw new Error('Kullanıcı adı en az 2 karakter olmalı.');
  const { error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { data: { username: username.trim() } }, // profil tablosuna bu isim yazılacak
  });
  if (error) throw new Error(translate(error.message));
}

export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(translate(error.message));
}

export async function signOut() {
  await supabase.auth.signOut();
}

// Giriş yapmış kullanıcının profil bilgilerini getir
export async function loadProfile(authUser) {
  const { data, error } = await supabase
    .from('profiles')
    .select('*') // ayar sütunları henüz yoksa (v9.sql çalıştırılmadıysa) da giriş çalışsın
    .eq('id', authUser.id)
    .single();
  if (error) throw new Error(translate(error.message));
  return {
    id: authUser.id,
    email: authUser.email ?? '',
    username: data.username,
    theme: data.theme,
    noteStyle: data.note_style === 'solfej' ? 'solfej' : 'harf',
    prefLanguages: data.pref_languages ?? [],
    prefGenres: data.pref_genres ?? [],
  };
}

// Şifremi unuttum, 1. adım: e-postaya kod gönder
export async function sendResetCode(email) {
  const { error } = await resetClient.auth.resetPasswordForEmail(email.trim());
  if (error) throw new Error(translate(error.message));
}

// Şifremi unuttum, 2. adım: kodu doğrula, şifreyi değiştir, giriş yap
export async function resetPassword(email, code, newPassword) {
  const mail = email.trim().toLowerCase();

  // Kod tek kullanımlık. Daha önce doğrulandıysa (ör. yeni şifre kabul edilmediyse) tekrar sorma
  const { data } = await resetClient.auth.getSession();
  if (data.session?.user.email !== mail) {
    const { error } = await resetClient.auth.verifyOtp({ email: mail, token: code.trim(), type: 'recovery' });
    if (error) throw new Error(translate(error.message));
  }

  const { error } = await resetClient.auth.updateUser({ password: newPassword });
  if (error) throw new Error(translate(error.message));

  await resetClient.auth.signOut({ scope: 'local' }); // geçici oturumu kapat
  await signIn(mail, newPassword); // asıl oturumu aç
}

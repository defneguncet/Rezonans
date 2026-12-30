import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;
if (!url || !key) throw new Error('.env dosyasında Supabase adresi veya anahtarı eksik');

export const supabase = createClient(url, key, {
  auth: {
    storage: AsyncStorage, // giriş bilgisi telefonda saklanır, her açılışta tekrar sormaz
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Uygulama ön plandayken oturum süresini otomatik yenile
AppState.addEventListener('change', state => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

// Sadece şifre sıfırlama için ikinci bağlantı. Oturumu telefona kaydetmez,
// böylece kod doğrulanınca uygulama şifre değişmeden ana ekrana atlamaz.
export const resetClient = createClient(url, key, {
  auth: {
    storageKey: 'sifre-sifirlama',
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  },
});

import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '@/db/supabase';
import * as auth from '@/db/auth';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Giriş, çıkış ya da uygulama açılışı olduğunda Supabase bu fonksiyonu çağırır
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      // Supabase'in uyarısı: bu fonksiyonun içinde doğrudan başka Supabase
      // isteği bekleme. setTimeout ile bir sonraki adıma bırakıyoruz.
      setTimeout(async () => {
        try {
          const current = session ? await auth.loadProfile(session.user) : null;
          console.log('Oturum kontrol edildi. Giriş yapan:', current?.username ?? 'yok');
          setUser(current);
        } catch (e) {
          console.log('Profil yüklenemedi:', e);
          setUser(null);
        } finally {
          setLoading(false);
        }
      }, 0);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // user'ı burada elle değiştirmiyoruz: yukarıdaki dinleyici kendisi güncelliyor
  const value = {
    user,
    loading,
    signIn: auth.signIn,
    signUp: auth.signUp,
    signOut: auth.signOut,
    updateUser: patch => setUser(u => (u ? { ...u, ...patch } : u)),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth, AuthProvider içinde kullanılmalı');
  return ctx;
}

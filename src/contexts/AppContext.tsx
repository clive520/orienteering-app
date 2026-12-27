import React, { createContext, useContext, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import type { BilingualText, Lang } from '../types';
import { isSoundMuted, setSoundMuted } from '../utils/soundEffects';

interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  muted: boolean;
  toggleMuted: () => void;
  pickText: (bilingual: BilingualText | undefined, fallback?: string) => string;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const LANG_KEY = 'orienteering_lang_v1';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(Boolean(auth));
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'en' ? 'en' : 'zh';
  });
  const [muted, setMutedState] = useState<boolean>(() => isSoundMuted());

  useEffect(() => {
    if (!auth) {
      setAuthLoading(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  const setLang = (next: Lang) => {
    setLangState(next);
    localStorage.setItem(LANG_KEY, next);
  };

  const toggleLang = () => setLang(lang === 'zh' ? 'en' : 'zh');

  const toggleMuted = () => {
    const next = !muted;
    setMutedState(next);
    setSoundMuted(next);
  };

  const pickText = (bilingual: BilingualText | undefined, fallback = ''): string => {
    if (!bilingual) return fallback;
    if (lang === 'en') {
      return bilingual.en?.trim() || bilingual.zh?.trim() || fallback;
    }
    return bilingual.zh?.trim() || bilingual.en?.trim() || fallback;
  };

  const loginWithGoogle = async () => {
    if (!auth) {
      throw new Error('Firebase 尚未設定完成');
    }
    if (Capacitor.isNativePlatform()) {
      const result = await FirebaseAuthentication.signInWithGoogle({
        useCredentialManager: false,
      });
      const idToken = result.credential?.idToken;
      if (!idToken) {
        throw new Error('無法取得 Google 登入憑證');
      }
      const credential = GoogleAuthProvider.credential(idToken);
      await signInWithCredential(auth, credential);
      return;
    }
    await signInWithPopup(auth, googleProvider);
  };

  const logout = async () => {
    if (Capacitor.isNativePlatform()) {
      await FirebaseAuthentication.signOut().catch(() => {});
    }
    if (!auth) return;
    await signOut(auth);
  };

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        lang,
        setLang,
        toggleLang,
        muted,
        toggleMuted,
        pickText,
        loginWithGoogle,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp 必須在 AppProvider 內使用');
  return ctx;
}

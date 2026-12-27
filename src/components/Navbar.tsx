import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Award,
  Compass,
  KeyRound,
  Languages,
  LogIn,
  LogOut,
  MapPinPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { AiSettingsModal } from './AiSettingsModal';

export function Navbar() {
  const { user, lang, toggleLang, muted, toggleMuted, loginWithGoogle, logout } = useApp();
  const [aiOpen, setAiOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const location = useLocation();

  const handleLogin = async () => {
    setAuthBusy(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Google 登入失敗');
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
          <Link to="/" className="flex min-w-0 items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <Compass className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="whitespace-nowrap text-sm font-bold leading-tight text-slate-900 sm:text-base">
                <span className="sm:hidden">{lang === 'zh' ? '定向越野' : 'Orienteer'}</span>
                <span className="hidden sm:inline">
                  {lang === 'zh' ? '定向越野挑戰賽' : 'Orienteering'}
                </span>
              </div>
              <div className="hidden text-[11px] text-slate-500 sm:block">
                {lang === 'zh' ? 'GPS 定位打卡 · 全民建圖' : 'GPS Check-in & Map Creator'}
              </div>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={toggleMuted}
              title={muted ? '開啟音效' : '靜音'}
              className="flex items-center justify-center rounded-xl border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 sm:p-1.5"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-slate-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-emerald-600" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleLang}
              title="切換中/英文"
              className="flex items-center gap-1 rounded-xl border border-slate-200 p-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:px-2.5 sm:py-1.5"
            >
              <Languages className="h-4 w-4 text-emerald-600" />
              <span className="hidden sm:inline">{lang === 'zh' ? 'EN' : '中文'}</span>
            </button>

            {user && (
              <>
                <button
                  type="button"
                  onClick={() => setAiOpen(true)}
                  title="設定 AI API Key"
                  className="flex items-center gap-1 rounded-xl border border-slate-200 p-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:px-2.5 sm:py-1.5"
                >
                  <KeyRound className="h-4 w-4 text-amber-600" />
                  <span className="hidden sm:inline">AI Key</span>
                </button>

                <Link
                  to="/certificates"
                  title={lang === 'zh' ? '我的完賽證明書' : 'Certificates'}
                  className={`flex items-center gap-1 rounded-xl border p-2 text-xs font-semibold transition sm:px-2.5 sm:py-1.5 ${
                    location.pathname.startsWith('/certificate')
                      ? 'border-amber-400 bg-amber-50 text-amber-800'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Award className="h-4 w-4 text-amber-500" />
                  <span className="hidden sm:inline">
                    {lang === 'zh' ? '證明書' : 'Certs'}
                  </span>
                </Link>

                <Link
                  to="/studio"
                  title={lang === 'zh' ? '設計地圖' : 'Studio'}
                  className={`flex items-center gap-1.5 rounded-xl p-2 text-xs font-semibold transition sm:px-3 sm:py-1.5 ${
                    location.pathname.startsWith('/studio')
                      ? 'bg-emerald-700 text-white'
                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                  }`}
                >
                  <MapPinPlus className="h-4 w-4" />
                  <span className="hidden sm:inline">
                    {lang === 'zh' ? '設計地圖' : 'Studio'}
                  </span>
                </Link>
              </>
            )}

            {user ? (
              <div className="flex shrink-0 items-center gap-1 sm:gap-2 sm:pl-1">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'User'}
                    className="h-8 w-8 shrink-0 rounded-full border border-slate-200 object-cover"
                  />
                ) : (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700">
                    {(user.displayName || 'U').charAt(0)}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => logout()}
                  title={lang === 'zh' ? '登出' : 'Sign out'}
                  className="shrink-0 rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={handleLogin}
                className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <LogIn className="h-4 w-4" />
                <span>{lang === 'zh' ? 'Google 登入' : 'Sign in'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <AiSettingsModal open={aiOpen} onClose={() => setAiOpen(false)} />
    </>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Clock,
  Download,
  Lock,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  Share,
  Trophy,
  Unlock,
  Flag,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { listAllMaps } from '../services/orienteeringService';
import type { GeoPosition, OrienteeringMap } from '../types';
import { formatDistance, haversineMeters } from '../utils/geo';
import { isNativeAndroid } from '../utils/nativeTracking';
import { maskDisplayName } from '../utils/privacy';

const ANDROID_APK_URL = import.meta.env.VITE_ANDROID_APK_URL || '';

function getActivityStatus(map: OrienteeringMap, nowMs: number) {
  if (map.timeWindow.isPermanent) {
    return { active: true, labelZh: '永久開放', labelEn: 'Always Open', tone: 'emerald' };
  }
  const { startAtMs, endAtMs } = map.timeWindow;
  if (startAtMs && nowMs < startAtMs) {
    return { active: false, labelZh: '尚未開放', labelEn: 'Upcoming', tone: 'amber' };
  }
  if (endAtMs && nowMs > endAtMs) {
    return { active: false, labelZh: '已結束', labelEn: 'Ended', tone: 'slate' };
  }
  return { active: true, labelZh: '開放中', labelEn: 'Open Now', tone: 'emerald' };
}

export function HomePage() {
  const { user, lang, pickText, loginWithGoogle } = useApp();
  const navigate = useNavigate();

  const [maps, setMaps] = useState<OrienteeringMap[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [userPos, setUserPos] = useState<GeoPosition | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  // 私人活動密碼彈窗狀態
  const [passwordTarget, setPasswordTarget] = useState<OrienteeringMap | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');

  // PWA 安裝提示（Android Chrome beforeinstallprompt）
  const [installPrompt, setInstallPrompt] = useState<{
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
  } | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(
        e as unknown as {
          prompt: () => Promise<void>;
          userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
        }
      );
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  // iOS Safari「加入主畫面」引導提示（僅在非獨立 App 模式的 iOS 裝置顯示）
  const [showIosTip, setShowIosTip] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (sessionStorage.getItem('ios_pwa_tip_dismissed') === '1') return false;
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isStandalone =
      Boolean((window.navigator as { standalone?: boolean }).standalone) ||
      window.matchMedia('(display-mode: standalone)').matches;
    return isIos && !isStandalone;
  });

  const dismissIosTip = () => {
    sessionStorage.setItem('ios_pwa_tip_dismissed', '1');
    setShowIosTip(false);
  };

  const locateMe = () => {
    if (!navigator.geolocation) {
      setGeoMessage(
        lang === 'zh'
          ? '您的裝置不支援定位，將依建立時間排序'
          : 'Geolocation unavailable; sorted by newest.'
      );
      return;
    }
    setLocating(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserPos({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: pos.timestamp,
        });
        setLocating(false);
      },
      () => {
        setGeoMessage(
          lang === 'zh'
            ? '未取得定位權限，目前依建立時間排序（可點擊重新定位）'
            : 'Location permission denied; sorted by newest.'
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  const fetchMaps = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listAllMaps();
      setMaps(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '讀取活動列表失敗');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMaps();
    locateMe();
  }, []);

  const sortedMaps = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = maps.filter((m) => {
      if (!q) return true;
      return (
        m.title.zh.toLowerCase().includes(q) ||
        m.title.en.toLowerCase().includes(q) ||
        maskDisplayName(m.ownerName).toLowerCase().includes(q)
      );
    });

    const withDist = filtered.map((m) => {
      const distMeters = userPos
        ? haversineMeters(
            userPos.lat,
            userPos.lng,
            m.startPoint.lat,
            m.startPoint.lng
          )
        : null;
      return { map: m, distMeters };
    });

    withDist.sort((a, b) => {
      if (a.distMeters !== null && b.distMeters !== null) {
        return a.distMeters - b.distMeters;
      }
      return b.map.createdAtMs - a.map.createdAtMs;
    });

    return withDist;
  }, [maps, search, userPos]);

  const handleEnterActivity = async (map: OrienteeringMap) => {
    if (!user) {
      try {
        await loginWithGoogle();
      } catch {
        return;
      }
    }
    if (!map.isPublic) {
      setPasswordTarget(map);
      setPasswordInput('');
      setPasswordError('');
      return;
    }
    navigate(`/play/${map.id}`);
  };

  const handleVerifyPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget) return;
    if (passwordInput.trim() === passwordTarget.accessCode.trim()) {
      const targetId = passwordTarget.id;
      setPasswordTarget(null);
      navigate(`/play/${targetId}`, { state: { unlocked: true } });
    } else {
      setPasswordError(lang === 'zh' ? '活動密碼錯誤，請再試一次' : 'Incorrect access code.');
    }
  };

  const nowMs = Date.now();

  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      {/* 頂部導引與定位狀態 */}
      <section className="mb-6 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 p-5 text-white shadow-md">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold sm:text-2xl">
              {lang === 'zh' ? '探索附近的定向越野活動' : 'Explore Nearby Orienteering'}
            </h1>
            <p className="mt-1 text-sm text-emerald-100">
              {lang === 'zh'
                ? '依您的 GPS 位置由近到遠排序，走到起點即可開始計時挑戰！'
                : 'Sorted by distance from your GPS location. Reach the start point to begin!'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {!isNativeAndroid() && ANDROID_APK_URL && (
              <a
                href={ANDROID_APK_URL}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800"
              >
                <Download className="h-4 w-4 text-emerald-400" />
                <span>{lang === 'zh' ? '下載 Android APK' : 'Android APK'}</span>
              </a>
            )}
            {installPrompt && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-sm font-bold text-slate-900 shadow-sm transition hover:bg-amber-300"
              >
                <Download className="h-4 w-4" />
                <span>{lang === 'zh' ? '安裝 App' : 'Install App'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={locateMe}
              disabled={locating}
              className="flex items-center justify-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/25 disabled:opacity-60"
            >
            <Navigation className={`h-4 w-4 ${locating ? 'animate-spin' : ''}`} />
            <span>
              {locating
                ? lang === 'zh'
                  ? '定位中...'
                  : 'Locating...'
                : userPos
                  ? lang === 'zh'
                    ? '更新目前位置'
                    : 'Refresh GPS'
                  : lang === 'zh'
                    ? '取得目前位置'
                    : 'Enable GPS'}
            </span>
          </button>
          </div>
        </div>

        {geoMessage && (
          <div className="mt-3 rounded-xl bg-black/20 px-3 py-2 text-xs text-emerald-50">
            {geoMessage}
          </div>
        )}
      </section>

      {showIosTip && (
        <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900 shadow-sm">
          <div className="flex items-center gap-2">
            <Share className="h-4 w-4 shrink-0 text-sky-600" />
            <span>
              {lang === 'zh'
                ? 'iPhone 安裝教學：點擊 Safari 下方「分享」圖示，再選「加入主畫面」即可變成手機 App！'
                : 'iPhone tip: Tap Share in Safari, then choose "Add to Home Screen" to install as an app!'}
            </span>
          </div>
          <button
            type="button"
            onClick={dismissIosTip}
            aria-label="關閉提示"
            className="rounded-lg p-1 text-sky-500 hover:bg-sky-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 搜尋列 */}
      <div className="mb-5 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              lang === 'zh'
                ? '搜尋活動名稱或設計者...'
                : 'Search activity title or creator...'
            }
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm shadow-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={fetchMaps}
          className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 shadow-sm hover:bg-slate-50"
          title={lang === 'zh' ? '重新整理' : 'Refresh'}
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {/* 活動清單 */}
      {loading ? (
        <div className="py-16 text-center text-sm text-slate-500">
          {lang === 'zh' ? '載入活動中...' : 'Loading activities...'}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
          {error}
        </div>
      ) : sortedMaps.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <MapPin className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-base font-semibold text-slate-700">
            {lang === 'zh' ? '目前還沒有任何定向越野地圖' : 'No orienteering maps yet'}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {lang === 'zh'
              ? '登入 Google 帳號後，即可點擊右上角「設計地圖」建立第一場活動！'
              : 'Sign in with Google and click Studio to create the first map!'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {sortedMaps.map(({ map, distMeters }) => {
            const status = getActivityStatus(map, nowMs);
            return (
              <div
                key={map.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow-md"
              >
                <div>
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {map.isPublic ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                          <Unlock className="h-3 w-3" />
                          {lang === 'zh' ? '公開' : 'Public'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
                          <Lock className="h-3 w-3" />
                          {lang === 'zh' ? '密碼限定' : 'Private'}
                        </span>
                      )}

                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          status.tone === 'emerald'
                            ? 'bg-teal-50 text-teal-700'
                            : status.tone === 'amber'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {lang === 'zh' ? status.labelZh : status.labelEn}
                      </span>
                    </div>

                    {distMeters !== null && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white">
                        <MapPin className="h-3 w-3 text-emerald-400" />
                        {formatDistance(distMeters)}
                      </span>
                    )}
                  </div>

                  <h2 className="text-lg font-bold text-slate-900">
                    {pickText(map.title, '未命名活動')}
                  </h2>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">
                    {pickText(map.description, lang === 'zh' ? '無活動說明' : 'No description')}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Flag className="h-3.5 w-3.5 text-emerald-600" />
                      {map.checkpoints.length} {lang === 'zh' ? '個打卡點' : 'checkpoints'}
                    </span>
                    <span>
                      {map.orderMode === 'sequential'
                        ? lang === 'zh'
                          ? '依序順點'
                          : 'Sequential'
                        : lang === 'zh'
                          ? '自由路線'
                          : 'Free Order'}
                    </span>
                    {map.challengeTimeLimitMinutes ? (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {map.challengeTimeLimitMinutes} {lang === 'zh' ? '分鐘限時' : 'min limit'}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-2 text-xs text-slate-400">
                    {lang === 'zh' ? '設計者：' : 'By '}
                    {maskDisplayName(map.ownerName)}
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    disabled={!status.active}
                    onClick={() => handleEnterActivity(map)}
                    className="flex-1 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    {!map.isPublic ? '🔒 ' : ''}
                    {lang === 'zh' ? '進入活動' : 'Enter'}
                  </button>
                  <Link
                    to={`/leaderboard/${map.id}`}
                    className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Trophy className="h-4 w-4 text-amber-500" />
                    <span>{lang === 'zh' ? '排名' : 'Ranks'}</span>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 私人活動密碼驗證彈窗 */}
      {passwordTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleVerifyPassword}
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900">
              <Lock className="h-5 w-5 text-amber-600" />
              <span>{lang === 'zh' ? '輸入活動密碼' : 'Enter Access Code'}</span>
            </div>
            <p className="mb-4 text-sm text-slate-600">
              {pickText(passwordTarget.title)}
            </p>
            <input
              type="text"
              autoFocus
              value={passwordInput}
              onChange={(e) => {
                setPasswordInput(e.target.value);
                setPasswordError('');
              }}
              placeholder={lang === 'zh' ? '請輸入密碼' : 'Access code'}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            />
            {passwordError && (
              <p className="mt-2 text-xs font-medium text-red-600">{passwordError}</p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPasswordTarget(null)}
                className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                {lang === 'zh' ? '取消' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                {lang === 'zh' ? '驗證進入' : 'Unlock'}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

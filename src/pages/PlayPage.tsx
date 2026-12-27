import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Camera,
  CheckCircle2,
  Clock,
  Flag,
  HelpCircle,
  Lock,
  LogIn,
  Navigation,
  Play,
  RotateCcw,
  Sun,
  Moon,
  Trophy,
  Zap,
} from 'lucide-react';
import { CheckpointTaskModal } from '../components/CheckpointTaskModal';
import { LeafletPlayMap } from '../components/LeafletPlayMap';
import { useApp } from '../contexts/AppContext';
import {
  getActiveRunForUser,
  getMapById,
  saveRun,
  updateRun,
} from '../services/orienteeringService';
import type {
  CheckedPointRecord,
  Checkpoint,
  GeoPosition,
  OrienteeringMap,
  OrienteeringRun,
  RoutePoint,
} from '../types';
import {
  calculateSpeedKmh,
  formatDistance,
  formatDuration,
  getRouteSampleIntervalMs,
  getSpeedLimitKmh,
  haversineMeters,
  isWithinCheckinZone,
} from '../utils/geo';
import {
  playCheckinSuccess,
  playEnterZone,
  playStartWhistle,
  playVictory,
} from '../utils/soundEffects';
import { ScreenWakeLockManager, vibrateAlert } from '../utils/wakeLock';
import {
  isNativeAndroid,
  notifyCheckpointReached,
  requestNativeNotificationPermission,
  startNativeBackgroundGps,
  stopNativeBackgroundGps,
} from '../utils/nativeTracking';

export function PlayPage() {
  const { mapId } = useParams<{ mapId: string }>();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite') || '';
  const location = useLocation();
  const navigate = useNavigate();
  const { user, authLoading, lang, pickText, loginWithGoogle } = useApp();

  const [map, setMap] = useState<OrienteeringMap | null>(null);
  const [loading, setLoading] = useState(true);
  const [unlocked, setUnlocked] = useState<boolean>(
    Boolean((location.state as { unlocked?: boolean } | null)?.unlocked)
  );
  const [pwdInput, setPwdInput] = useState('');
  const [pwdErr, setPwdErr] = useState('');

  const [userPos, setUserPos] = useState<GeoPosition | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [activeRun, setActiveRun] = useState<OrienteeringRun | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [taskCheckpoint, setTaskCheckpoint] = useState<Checkpoint | null>(null);
  const [completedBannerRun, setCompletedBannerRun] =
    useState<OrienteeringRun | null>(null);

  // 螢幕常亮（Wake Lock）、自動打卡（預設關閉）與每 60 秒 GPS 軌跡點記錄
  const [keepScreenOn, setKeepScreenOn] = useState(true);
  const [autoCheckin, setAutoCheckin] = useState(false);
  const wakeLockRef = useRef(new ScreenWakeLockManager());
  const userPosRef = useRef<GeoPosition | null>(null);
  userPosRef.current = userPos;
  const routePointsRef = useRef<RoutePoint[]>([]);
  const autoCheckingRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!mapId) return;
    setLoading(true);
    getMapById(mapId)
      .then(async (m) => {
        if (!m) {
          alert(lang === 'zh' ? '找不到該定向越野地圖' : 'Map not found');
          navigate('/');
          return;
        }
        setMap(m);
        const canBypassViaInvite = Boolean(
          m.shareBypassPassword &&
            m.shareToken &&
            inviteToken &&
            inviteToken === m.shareToken
        );
        if (m.isPublic || (user && m.ownerUid === user.uid) || canBypassViaInvite) {
          setUnlocked(true);
        }
        if (user) {
          const existing = await getActiveRunForUser(m.id, user.uid);
          if (existing) {
            setActiveRun(existing);
          }
        }
      })
      .finally(() => setLoading(false));
  }, [mapId, user?.uid]);

  // 持續監聽 GPS
  useEffect(() => {
    if (!navigator.geolocation) {
      setGpsError(
        lang === 'zh' ? '此裝置不支援 GPS 定位' : 'Geolocation is not supported'
      );
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsError(null);
        setUserPos({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: pos.timestamp,
        });
      },
      (err) => {
        setGpsError(
          err.code === 1
            ? lang === 'zh'
              ? '請允許瀏覽器存取位置權限以進行定向越野'
              : 'Please allow location permission.'
            : lang === 'zh'
              ? '無法取得 GPS 訊號，請移動至空曠處'
              : 'Unable to get GPS signal.'
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [lang]);

  // 計時器
  useEffect(() => {
    if (!activeRun || activeRun.status !== 'in_progress') return;
    const t = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(t);
  }, [activeRun?.id, activeRun?.status]);

  // 螢幕常亮管理（挑戰進行中自動啟用，可手動切換）
  useEffect(() => {
    const mgr = wakeLockRef.current;
    if (!activeRun || !keepScreenOn) {
      mgr.release();
      return;
    }
    mgr.acquire();
    const onVisChange = () => {
      if (document.visibilityState === 'visible' && keepScreenOn && activeRun) {
        mgr.acquire();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      mgr.release();
    };
  }, [activeRun?.id, keepScreenOn]);

  const tryAppendRoutePoint = (runId: string, pos: GeoPosition) => {
    if (!map) return;
    if (routePointsRef.current.length >= 1000) return;
    if (pos.accuracy > 50) return;

    const now = Date.now();
    const intervalMs = getRouteSampleIntervalMs(map.speedLimitMode);
    const lastPt = routePointsRef.current[routePointsRef.current.length - 1];
    if (lastPt) {
      if (now - lastPt.t < intervalMs) return;
      const moved = haversineMeters(lastPt.lat, lastPt.lng, pos.lat, pos.lng);
      if (moved < 5) return;
    }

    const pt: RoutePoint = { lat: pos.lat, lng: pos.lng, t: now };
    routePointsRef.current = [...routePointsRef.current, pt];
    try {
      localStorage.setItem(
        `orienteering_route_${runId}`,
        JSON.stringify(routePointsRef.current)
      );
    } catch {
      // ignore quota errors
    }
  };

  // 依移動模式定時記錄 GPS 軌跡點（徒步 30s / 單車 15s / 不限速 10s，含省空間與防飄移過濾）
  useEffect(() => {
    if (!activeRun || !map) {
      if (!activeRun) routePointsRef.current = [];
      return;
    }
    const storageKey = `orienteering_route_${activeRun.id}`;
    if (routePointsRef.current.length === 0) {
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved) {
          routePointsRef.current = JSON.parse(saved) as RoutePoint[];
        } else if (activeRun.routePoints && activeRun.routePoints.length > 0) {
          routePointsRef.current = [...activeRun.routePoints];
        }
      } catch {
        routePointsRef.current = [];
      }
    }

    const intervalMs = getRouteSampleIntervalMs(map.speedLimitMode);
    const interval = setInterval(() => {
      const pos = userPosRef.current;
      if (pos) {
        tryAppendRoutePoint(activeRun.id, pos);
      }
    }, intervalMs);

    return () => clearInterval(interval);
  }, [activeRun?.id, map?.speedLimitMode]);

  // Android 原生 APK：挑戰期間啟用背景定位（鎖屏放口袋仍持續更新 GPS 與觸發通知）
  useEffect(() => {
    if (!activeRun || !isNativeAndroid()) return;
    let watcherId: string | null = null;
    let cancelled = false;

    requestNativeNotificationPermission().then(() => {
      if (cancelled) return;
      startNativeBackgroundGps((pos) => {
        setGpsError(null);
        setUserPos(pos);
      }).then((id) => {
        if (cancelled && id) {
          stopNativeBackgroundGps(id);
        } else {
          watcherId = id;
        }
      });
    });

    return () => {
      cancelled = true;
      stopNativeBackgroundGps(watcherId);
    };
  }, [activeRun?.id]);

  const completedIds = useMemo(
    () => new Set(activeRun?.checkedPoints.map((c) => c.checkpointId) ?? []),
    [activeRun?.checkedPoints]
  );

  const nextSequentialIndex = useMemo(() => {
    if (!map) return 0;
    const idx = map.checkpoints.findIndex((cp) => !completedIds.has(cp.id));
    return idx === -1 ? map.checkpoints.length : idx;
  }, [map, completedIds]);

  const orderedCheckpoints = useMemo(() => {
    if (!map) return [];
    const items = map.checkpoints.map((cp, originalIdx) => {
      const isDone = completedIds.has(cp.id);
      const dist = userPos
        ? haversineMeters(userPos.lat, userPos.lng, cp.lat, cp.lng)
        : null;
      return { cp, originalIdx, isDone, dist };
    });

    items.sort((a, b) => {
      // 未過關的排在前面，已過關的排在後面
      if (a.isDone !== b.isDone) return a.isDone ? 1 : -1;

      if (!a.isDone && map.orderMode === 'free') {
        const da = a.dist ?? Infinity;
        const db = b.dist ?? Infinity;
        if (da !== db) return da - db;
      }
      return a.originalIdx - b.originalIdx;
    });

    return items;
  }, [map, completedIds, userPos]);

  const distToStart = useMemo(() => {
    if (!map || !userPos) return null;
    return haversineMeters(
      userPos.lat,
      userPos.lng,
      map.startPoint.lat,
      map.startPoint.lng
    );
  }, [map, userPos]);

  const canStartAtStartPoint = Boolean(
    map &&
      userPos &&
      distToStart !== null &&
      isWithinCheckinZone(
        distToStart,
        map.startPoint.radiusMeters,
        userPos.accuracy
      )
  );

  // 進入起點或下一個可打卡點範圍時播放提示音（每點僅在剛進入時播放一次）
  // 同時在 GPS 更新時檢查是否已滿 60 秒並記錄軌跡點（不依賴休眠時會暫停的 setInterval）
  const enteredZonesRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!map || !userPos) return;

    if (activeRun) {
      tryAppendRoutePoint(activeRun.id, userPos);
    }

    if (!activeRun && !completedBannerRun) {
      if (canStartAtStartPoint && !enteredZonesRef.current.has('__start__')) {
        enteredZonesRef.current.add('__start__');
        playEnterZone();
        vibrateAlert();
      } else if (!canStartAtStartPoint) {
        enteredZonesRef.current.delete('__start__');
      }
      return;
    }

    if (activeRun) {
      map.checkpoints.forEach((cp, idx) => {
        const isDone = completedIds.has(cp.id);
        const isLocked =
          map.orderMode === 'sequential' && !isDone && idx !== nextSequentialIndex;
        if (isDone || isLocked) return;

        const dist = haversineMeters(userPos.lat, userPos.lng, cp.lat, cp.lng);
        const inZone = isWithinCheckinZone(dist, cp.radiusMeters, userPos.accuracy);
        if (inZone && !enteredZonesRef.current.has(cp.id)) {
          enteredZonesRef.current.add(cp.id);
          playEnterZone();
          vibrateAlert();

          const canAutoComplete =
            autoCheckin && !cp.hasQuiz && !cp.hasPhoto;

          if (canAutoComplete && !autoCheckingRef.current.has(cp.id)) {
            autoCheckingRef.current.add(cp.id);
            notifyCheckpointReached(
              lang === 'zh' ? '✅ 已進入並自動打卡！' : '✅ Auto Checked In!',
              pickText(cp.name)
            );
            setTimeout(() => {
              handleCompleteCheckpoint(cp).catch(() => {
                autoCheckingRef.current.delete(cp.id);
              });
            }, 500);
          } else {
            notifyCheckpointReached(
              lang === 'zh' ? '已抵達打卡點！' : 'Checkpoint Reached!',
              pickText(cp.name)
            );
          }
        } else if (!inZone) {
          enteredZonesRef.current.delete(cp.id);
        }
      });
    }
  }, [
    map,
    userPos,
    activeRun,
    completedBannerRun,
    canStartAtStartPoint,
    completedIds,
    nextSequentialIndex,
    autoCheckin,
  ]);

  const handleStartChallenge = async () => {
    if (!map) return;
    if (!user) {
      await loginWithGoogle();
      return;
    }
    if (!canStartAtStartPoint) return;

    playStartWhistle();
    enteredZonesRef.current.clear();
    autoCheckingRef.current.clear();

    const initialRoute: RoutePoint[] = userPos
      ? [{ lat: userPos.lat, lng: userPos.lng, t: Date.now() }]
      : [];
    routePointsRef.current = initialRoute;

    const newRun: OrienteeringRun = {
      id: `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      mapId: map.id,
      userUid: user.uid,
      userName: user.displayName || user.email || '選手',
      userPhotoUrl: user.photoURL || undefined,
      status: 'in_progress',
      startedAtMs: Date.now(),
      checkedPoints: [],
      routePoints: initialRoute,
    };
    await saveRun(newRun);
    setActiveRun(newRun);
  };

  const handleTriggerCooldown = async (untilMs: number) => {
    if (!activeRun) return;
    setActiveRun({ ...activeRun, cooldownUntilMs: untilMs });
    await updateRun(activeRun.id, { cooldownUntilMs: untilMs });
  };

  const handleAbandonAndRestart = async () => {
    if (!activeRun) return;
    const confirmed = window.confirm(
      lang === 'zh'
        ? '確定要放棄這次挑戰並重新開始嗎？\n（需回到起點範圍內才能重新計時）'
        : 'Abandon this attempt and restart? (You will need to be inside the start zone to begin again.)'
    );
    if (!confirmed) return;

    await updateRun(activeRun.id, {
      status: 'abandoned',
      completedAtMs: Date.now(),
    });
    localStorage.removeItem(`orienteering_route_${activeRun.id}`);
    routePointsRef.current = [];
    setTaskCheckpoint(null);
    setActiveRun(null);
  };

  const handleCompleteCheckpoint = async (
    cp: Checkpoint,
    photoId?: string
  ) => {
    if (!map || !activeRun || !userPos) return;

    const now = Date.now();
    // 計算移動速度檢查（與上一個打卡點或起點比較）
    const lastChecked =
      activeRun.checkedPoints[activeRun.checkedPoints.length - 1];
    const prevLat = lastChecked ? lastChecked.lat : map.startPoint.lat;
    const prevLng = lastChecked ? lastChecked.lng : map.startPoint.lng;
    const prevTime = lastChecked ? lastChecked.checkedAtMs : activeRun.startedAtMs;

    const distMoved = haversineMeters(prevLat, prevLng, userPos.lat, userPos.lng);
    const speedKmh = calculateSpeedKmh(distMoved, now - prevTime);
    const limitKmh = getSpeedLimitKmh(map.speedLimitMode);
    const isSpeedFlagged = speedKmh > limitKmh;

    const record: CheckedPointRecord = {
      checkpointId: cp.id,
      checkedAtMs: now,
      lat: userPos.lat,
      lng: userPos.lng,
      accuracy: userPos.accuracy,
      speedKmh: Math.round(speedKmh * 10) / 10,
      ...(photoId ? { photoId } : {}),
    };

    const nextChecked = [...activeRun.checkedPoints, record];
    const allDone = nextChecked.length >= map.checkpoints.length;
    const latestRoute = [
      ...routePointsRef.current,
      { lat: userPos.lat, lng: userPos.lng, t: now },
    ];
    routePointsRef.current = latestRoute;

    if (allDone) {
      const durationMs = now - activeRun.startedAtMs;
      const isOvertime = Boolean(
        map.challengeTimeLimitMinutes &&
          durationMs > map.challengeTimeLimitMinutes * 60 * 1000
      );
      const finalStatus =
        activeRun.status === 'flagged_speed' || isSpeedFlagged
          ? 'flagged_speed'
          : 'completed';

      const updated: OrienteeringRun = {
        ...activeRun,
        checkedPoints: nextChecked,
        routePoints: latestRoute,
        completedAtMs: now,
        durationMs,
        isOvertime,
        status: finalStatus,
      };
      await updateRun(activeRun.id, {
        checkedPoints: nextChecked,
        routePoints: latestRoute,
        completedAtMs: now,
        durationMs,
        isOvertime,
        status: finalStatus,
      });
      localStorage.removeItem(`orienteering_route_${activeRun.id}`);
      setActiveRun(null);
      setTaskCheckpoint(null);
      setCompletedBannerRun(updated);
      playVictory();
    } else {
      const nextStatus =
        activeRun.status === 'flagged_speed' || isSpeedFlagged
          ? 'flagged_speed'
          : 'in_progress';
      await updateRun(activeRun.id, {
        checkedPoints: nextChecked,
        routePoints: latestRoute,
        status: nextStatus,
      });
      setActiveRun({
        ...activeRun,
        checkedPoints: nextChecked,
        routePoints: latestRoute,
        status: nextStatus,
      });
      setTaskCheckpoint(null);
      playCheckinSuccess();
    }
  };

  if (loading || authLoading || !map) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        {lang === 'zh' ? '載入活動中...' : 'Loading activity...'}
      </div>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">
            {pickText(map.title)}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {lang === 'zh'
              ? '請先登入您的 Google 帳號，即可參加這場定向越野活動！'
              : 'Sign in with your Google account to join this orienteering activity!'}
          </p>
          <button
            type="button"
            onClick={() => loginWithGoogle()}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
          >
            <LogIn className="h-4 w-4" />
            <span>{lang === 'zh' ? 'Google 一鍵登入參加' : 'Sign in with Google'}</span>
          </button>
        </div>
      </main>
    );
  }

  if (!unlocked) {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (pwdInput.trim() === map.accessCode.trim()) {
              setUnlocked(true);
            } else {
              setPwdErr(lang === 'zh' ? '密碼錯誤' : 'Incorrect access code');
            }
          }}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900">
            <Lock className="h-5 w-5 text-amber-600" />
            <span>{lang === 'zh' ? '私人活動驗證' : 'Private Activity'}</span>
          </div>
          <p className="mb-4 text-sm text-slate-600">{pickText(map.title)}</p>
          <input
            type="text"
            value={pwdInput}
            onChange={(e) => {
              setPwdInput(e.target.value);
              setPwdErr('');
            }}
            placeholder={lang === 'zh' ? '請輸入活動密碼' : 'Enter access code'}
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />
          {pwdErr && <p className="mt-2 text-xs text-red-600">{pwdErr}</p>}
          <div className="mt-4 flex justify-end gap-2">
            <Link
              to="/"
              className="rounded-xl px-4 py-2 text-sm text-slate-600 hover:bg-slate-100"
            >
              {lang === 'zh' ? '返回' : 'Back'}
            </Link>
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
            >
              {lang === 'zh' ? '解鎖進入' : 'Unlock'}
            </button>
          </div>
        </form>
      </main>
    );
  }

  const elapsedMs = activeRun ? Math.max(0, nowMs - activeRun.startedAtMs) : 0;

  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-5">
      <div className="flex items-center justify-between">
        <Link
          to="/"
          className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{lang === 'zh' ? '活動大廳' : 'Lobby'}</span>
        </Link>

        <Link
          to={`/leaderboard/${map.id}`}
          className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Trophy className="h-4 w-4 text-amber-500" />
          <span>{lang === 'zh' ? '排行榜' : 'Leaderboard'}</span>
        </Link>
      </div>

      {/* 活動標題與計時列 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {pickText(map.title)}
            </h1>
            <p className="text-xs text-slate-500">
              {map.orderMode === 'sequential'
                ? lang === 'zh'
                  ? '依序打卡模式'
                  : 'Sequential Order'
                : lang === 'zh'
                  ? '自由路線模式'
                  : 'Free Order'}{' '}
              · {map.checkpoints.length} {lang === 'zh' ? '站' : 'checkpoints'}
            </p>
          </div>

          {activeRun && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-white">
                <Clock className="h-4 w-4 text-emerald-400" />
                <span className="font-mono text-lg font-bold">
                  {formatDuration(elapsedMs)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAutoCheckin((v) => !v)}
                title={
                  lang === 'zh'
                    ? '開啟後，經過純打卡點時將自動完成打卡（含題目或必拍站點仍需手動操作）'
                    : 'Auto check-in when entering check-in-only checkpoints'
                }
                className={`flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                  autoCheckin
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-500'
                }`}
              >
                <Zap
                  className={`h-3.5 w-3.5 ${
                    autoCheckin ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                />
                <span>
                  {autoCheckin
                    ? lang === 'zh'
                      ? '自動打卡：開'
                      : 'Auto: ON'
                    : lang === 'zh'
                      ? '自動打卡：關'
                      : 'Auto: OFF'}
                </span>
              </button>
              {wakeLockRef.current.isSupported && (
                <button
                  type="button"
                  onClick={() => setKeepScreenOn((v) => !v)}
                  title={keepScreenOn ? '點擊關閉螢幕常亮' : '點擊開啟螢幕常亮'}
                  className={`flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                    keepScreenOn
                      ? 'border-amber-300 bg-amber-50 text-amber-800'
                      : 'border-slate-200 bg-white text-slate-500'
                  }`}
                >
                  {keepScreenOn ? (
                    <Sun className="h-3.5 w-3.5 text-amber-500" />
                  ) : (
                    <Moon className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {keepScreenOn
                      ? lang === 'zh'
                        ? '常亮中'
                        : 'Awake'
                      : lang === 'zh'
                        ? '可休眠'
                        : 'Sleep OK'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={handleAbandonAndRestart}
                className="flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{lang === 'zh' ? '重新挑戰' : 'Restart'}</span>
              </button>
            </div>
          )}
        </div>

        {gpsError && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{gpsError}</span>
          </div>
        )}

        {userPos && (
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
            <Navigation className="h-3.5 w-3.5 text-blue-600" />
            <span>
              {lang === 'zh'
                ? `GPS 誤差半徑：±${Math.round(userPos.accuracy)} 公尺`
                : `GPS Accuracy: ±${Math.round(userPos.accuracy)} m`}
            </span>
          </div>
        )}
      </section>

      {/* 完賽祝賀橫幅 */}
      {completedBannerRun && (
        <section className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5 text-center shadow-sm">
          <CheckCircle2 className="mx-auto mb-2 h-10 w-10 text-emerald-600" />
          <h2 className="text-lg font-bold text-emerald-900">
            {lang === 'zh' ? '恭喜完成定向越野！' : 'Orienteering Completed!'}
          </h2>
          <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-700">
            {formatDuration(completedBannerRun.durationMs || 0)}
          </p>
          {completedBannerRun.status === 'flagged_speed' && (
            <p className="mt-2 text-xs font-semibold text-red-600">
              {lang === 'zh'
                ? '⚠️ 系統偵測到移動速度超過活動限制，本次成績標記為異常，不計入正式排名。'
                : '⚠️ Speed limit exceeded; this run is flagged and excluded from official ranking.'}
            </p>
          )}
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <Link
              to={`/certificate/${completedBannerRun.id}`}
              className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-amber-600"
            >
              <Award className="h-4 w-4" />
              <span>{lang === 'zh' ? '查看完賽證明書' : 'View Certificate'}</span>
            </Link>
            <button
              type="button"
              onClick={() => setCompletedBannerRun(null)}
              className="flex items-center gap-1.5 rounded-xl border border-emerald-600 bg-white px-5 py-2.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{lang === 'zh' ? '再次挑戰' : 'Try Again'}</span>
            </button>
            <Link
              to={`/leaderboard/${map.id}`}
              className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              {lang === 'zh' ? '查看排行榜' : 'View Leaderboard'}
            </Link>
          </div>
        </section>
      )}

      {/* 地圖 */}
      <LeafletPlayMap
        startPoint={map.startPoint}
        checkpoints={map.checkpoints}
        orderMode={map.orderMode}
        completedIds={completedIds}
        nextSequentialIndex={nextSequentialIndex}
        userPos={userPos}
        hasStarted={Boolean(activeRun)}
      />

      {/* 尚未開始：起點報到區塊 */}
      {!activeRun && !completedBannerRun && (
        <section className="rounded-2xl border border-sky-200 bg-sky-50 p-5 text-center">
          <h2 className="text-base font-bold text-sky-900">
            {lang === 'zh'
              ? '請先移動至「起點 (S)」範圍內開始計時'
              : 'Move inside the Start Point (S) zone to begin'}
          </h2>
          {distToStart !== null && (
            <p className="mt-1 text-sm text-sky-700">
              {lang === 'zh' ? '距離起點還有：' : 'Distance to start: '}
              <span className="font-bold">{formatDistance(distToStart)}</span>
              {' '}（{lang === 'zh' ? '需進入' : 'within'} {map.startPoint.radiusMeters} m）
            </p>
          )}
          <button
            type="button"
            disabled={!canStartAtStartPoint}
            onClick={handleStartChallenge}
            className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-sky-600 px-6 py-3 text-sm font-bold text-white shadow-md hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <Play className="h-4 w-4" />
            <span>
              {canStartAtStartPoint
                ? lang === 'zh'
                  ? '已抵達起點，開始挑戰！'
                  : 'Start Challenge!'
                : lang === 'zh'
                  ? '尚未進入起點範圍'
                  : 'Outside Start Zone'}
            </span>
          </button>
        </section>
      )}

      {/* 進行中：打卡點列表 */}
      {activeRun && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-slate-700">
            {lang === 'zh'
              ? `打卡進度（${completedIds.size} / ${map.checkpoints.length}）`
              : `Checkpoints (${completedIds.size} / ${map.checkpoints.length})`}
          </h2>

          {orderedCheckpoints.map(({ cp, originalIdx, isDone, dist }) => {
            const isLocked =
              map.orderMode === 'sequential' &&
              !isDone &&
              originalIdx !== nextSequentialIndex;

            const inZone = Boolean(
              userPos &&
                dist !== null &&
                isWithinCheckinZone(dist, cp.radiusMeters, userPos.accuracy)
            );

            return (
              <div
                key={cp.id}
                className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${
                  isDone
                    ? 'border-emerald-200 bg-emerald-50/50'
                    : isLocked
                      ? 'border-slate-200 bg-slate-50 opacity-60'
                      : 'border-slate-200 bg-white shadow-sm'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white ${
                        isDone
                          ? 'bg-emerald-600'
                          : isLocked
                            ? 'bg-slate-400'
                            : 'bg-orange-500'
                      }`}
                    >
                      {isDone ? '✓' : originalIdx + 1}
                    </span>
                    <span className="font-bold text-slate-900">
                      {pickText(cp.name)}
                    </span>
                    {cp.hasQuiz && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                        <HelpCircle className="h-3 w-3" />
                        {lang === 'zh' ? '選擇題' : 'Quiz'}
                      </span>
                    )}
                    {cp.hasPhoto && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                        <Camera className="h-3 w-3" />
                        {lang === 'zh' ? '拍照' : 'Photo'}
                      </span>
                    )}
                  </div>

                  {pickText(cp.hint) && (
                    <p className="mt-1 text-xs text-slate-500">
                      {pickText(cp.hint)}
                    </p>
                  )}

                  {dist !== null && !isDone && (
                    <p className="mt-1 text-xs font-medium text-slate-600">
                      {lang === 'zh' ? '距離：' : 'Distance: '}
                      <span className={inZone ? 'font-bold text-emerald-600' : ''}>
                        {formatDistance(dist)}
                      </span>
                      {' '}（{lang === 'zh' ? '半徑' : 'radius'} {cp.radiusMeters} m）
                    </p>
                  )}
                </div>

                {!isDone && (
                  <button
                    type="button"
                    disabled={isLocked || !inZone}
                    onClick={() => setTaskCheckpoint(cp)}
                    className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    <Flag className="h-4 w-4" />
                    <span>
                      {isLocked
                        ? lang === 'zh'
                          ? '尚未解鎖'
                          : 'Locked'
                        : inZone
                          ? lang === 'zh'
                            ? '立即打卡'
                            : 'Check In'
                          : lang === 'zh'
                            ? '未到範圍'
                            : 'Too Far'}
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* 打卡任務彈窗 */}
      {activeRun && (
        <CheckpointTaskModal
          mapId={map.id}
          runId={activeRun.id}
          checkpoint={taskCheckpoint}
          cooldownUntilMs={activeRun.cooldownUntilMs || 0}
          onTriggerCooldown={handleTriggerCooldown}
          wrongCooldownSeconds={map.wrongCooldownSeconds}
          onComplete={(photoUrl) =>
            handleCompleteCheckpoint(taskCheckpoint!, photoUrl)
          }
          onClose={() => setTaskCheckpoint(null)}
        />
      )}
    </main>
  );
}

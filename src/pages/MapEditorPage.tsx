import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Camera,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  MapPin,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { LeafletEditorMap } from '../components/LeafletEditorMap';
import { useApp } from '../contexts/AppContext';
import {
  generateBilingualQuiz,
  translateZhFieldsToEn,
} from '../services/aiService';
import { getMapById, saveMap } from '../services/orienteeringService';
import type {
  Checkpoint,
  OrderMode,
  OrienteeringMap,
  SpeedLimitMode,
  StartPoint,
} from '../types';

function toLocalDatetimeInput(ms: number | null): string {
  if (!ms) return '';
  const d = new Date(ms);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function MapEditorPage() {
  const { mapId } = useParams<{ mapId: string }>();
  const isEditing = Boolean(mapId);
  const navigate = useNavigate();
  const { user, loginWithGoogle } = useApp();

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);

  const [titleZh, setTitleZh] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [descZh, setDescZh] = useState('');
  const [descEn, setDescEn] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [accessCode, setAccessCode] = useState('');
  const [shareBypassPassword, setShareBypassPassword] = useState(false);
  const [shareToken, setShareToken] = useState(() =>
    Math.random().toString(36).slice(2, 10)
  );

  const [orderMode, setOrderMode] = useState<OrderMode>('sequential');
  const [defaultRadius, setDefaultRadius] = useState(15);
  const [speedLimitMode, setSpeedLimitMode] = useState<SpeedLimitMode>('walk');
  const [wrongCooldown, setWrongCooldown] = useState(15);

  const [isPermanent, setIsPermanent] = useState(true);
  const [startAtStr, setStartAtStr] = useState('');
  const [endAtStr, setEndAtStr] = useState('');
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<string>('');

  const [startPoint, setStartPoint] = useState<StartPoint>({
    lat: 25.033964,
    lng: 121.564468,
    radiusMeters: 20,
    name: { zh: '活動起點', en: 'Start Point' },
  });

  const [hasStartPoint, setHasStartPoint] = useState<boolean>(isEditing);
  const [checkpoints, setCheckpoints] = useState<Checkpoint[]>([]);
  const [placementMode, setPlacementMode] = useState<'start' | 'checkpoint'>(
    isEditing ? 'checkpoint' : 'start'
  );
  const [selectedCpId, setSelectedCpId] = useState<string | null>(null);
  const [createdAtMs, setCreatedAtMs] = useState<number>(Date.now());

  useEffect(() => {
    if (!mapId) return;
    setLoading(true);
    getMapById(mapId)
      .then((m) => {
        if (!m) {
          alert('找不到該地圖');
          navigate('/studio');
          return;
        }
        setTitleZh(m.title.zh);
        setTitleEn(m.title.en);
        setDescZh(m.description.zh);
        setDescEn(m.description.en);
        setIsPublic(m.isPublic);
        setAccessCode(m.accessCode);
        setShareBypassPassword(Boolean(m.shareBypassPassword));
        setShareToken(m.shareToken || Math.random().toString(36).slice(2, 10));
        setOrderMode(m.orderMode);
        setDefaultRadius(m.defaultRadiusMeters);
        setSpeedLimitMode(m.speedLimitMode);
        setWrongCooldown(m.wrongCooldownSeconds);
        setIsPermanent(m.timeWindow.isPermanent);
        setStartAtStr(toLocalDatetimeInput(m.timeWindow.startAtMs));
        setEndAtStr(toLocalDatetimeInput(m.timeWindow.endAtMs));
        setTimeLimitMinutes(
          m.challengeTimeLimitMinutes ? String(m.challengeTimeLimitMinutes) : ''
        );
        setStartPoint(m.startPoint);
        setHasStartPoint(true);
        setCheckpoints(m.checkpoints);
        setCreatedAtMs(m.createdAtMs);
        if (m.checkpoints.length > 0) {
          setSelectedCpId(m.checkpoints[0].id);
        }
      })
      .finally(() => setLoading(false));
  }, [mapId]);

  const handleAddCheckpoint = (lat: number, lng: number) => {
    const id = `cp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nextOrder = checkpoints.length + 1;
    const newCp: Checkpoint = {
      id,
      order: nextOrder,
      lat,
      lng,
      radiusMeters: defaultRadius,
      name: { zh: `第 ${nextOrder} 站`, en: `Checkpoint ${nextOrder}` },
      hint: { zh: '', en: '' },
      hasQuiz: false,
      hasPhoto: false,
      photoPrompt: { zh: '請拍攝現場照片作為打卡證明', en: 'Take a photo at this checkpoint' },
      quiz: {
        question: { zh: '', en: '' },
        options: [
          { zh: '', en: '' },
          { zh: '', en: '' },
          { zh: '', en: '' },
          { zh: '', en: '' },
        ],
        correctIndex: 0,
      },
    };
    setCheckpoints((prev) => [...prev, newCp]);
    setSelectedCpId(id);
  };

  const updateCheckpoint = (id: string, patch: Partial<Checkpoint>) => {
    setCheckpoints((prev) =>
      prev.map((cp) => (cp.id === id ? { ...cp, ...patch } : cp))
    );
  };

  const moveCheckpointOrder = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= checkpoints.length) return;
    const copy = [...checkpoints];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    setCheckpoints(copy.map((cp, i) => ({ ...cp, order: i + 1 })));
  };

  const removeCheckpoint = (id: string) => {
    const next = checkpoints
      .filter((cp) => cp.id !== id)
      .map((cp, i) => ({ ...cp, order: i + 1 }));
    setCheckpoints(next);
    if (selectedCpId === id) {
      setSelectedCpId(next[0]?.id ?? null);
    }
  };

  /** AI 一鍵將全部中文欄位翻譯為英文 */
  const handleAiTranslateAll = async () => {
    setAiBusy(true);
    try {
      const payload: Record<string, string> = {
        title: titleZh,
        desc: descZh,
        startName: startPoint.name.zh,
      };
      checkpoints.forEach((cp, i) => {
        payload[`cp_${i}_name`] = cp.name.zh;
        payload[`cp_${i}_hint`] = cp.hint.zh;
        if (cp.hasPhoto) {
          payload[`cp_${i}_photoPrompt`] = cp.photoPrompt.zh;
        }
        if (cp.hasQuiz && cp.quiz) {
          payload[`cp_${i}_q`] = cp.quiz.question.zh;
          cp.quiz.options.forEach((opt, oi) => {
            payload[`cp_${i}_opt_${oi}`] = opt.zh;
          });
        }
      });

      const translated = await translateZhFieldsToEn(payload);
      if (translated.title) setTitleEn(translated.title);
      if (translated.desc) setDescEn(translated.desc);
      if (translated.startName) {
        setStartPoint((prev) => ({
          ...prev,
          name: { ...prev.name, en: translated.startName },
        }));
      }

      setCheckpoints((prev) =>
        prev.map((cp, i) => {
          const nextCp = { ...cp };
          if (translated[`cp_${i}_name`]) {
            nextCp.name = { ...nextCp.name, en: translated[`cp_${i}_name`] };
          }
          if (translated[`cp_${i}_hint`]) {
            nextCp.hint = { ...nextCp.hint, en: translated[`cp_${i}_hint`] };
          }
          if (translated[`cp_${i}_photoPrompt`]) {
            nextCp.photoPrompt = {
              ...nextCp.photoPrompt,
              en: translated[`cp_${i}_photoPrompt`],
            };
          }
          if (nextCp.hasQuiz && nextCp.quiz) {
            nextCp.quiz = {
              ...nextCp.quiz,
              question: {
                ...nextCp.quiz.question,
                en: translated[`cp_${i}_q`] || nextCp.quiz.question.en,
              },
              options: nextCp.quiz.options.map((opt, oi) => ({
                ...opt,
                en: translated[`cp_${i}_opt_${oi}`] || opt.en,
              })),
            };
          }
          return nextCp;
        })
      );
      alert('AI 中翻英完成！');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'AI 翻譯失敗');
    } finally {
      setAiBusy(false);
    }
  };

  const handleAiGenerateQuiz = async (cp: Checkpoint) => {
    setAiBusy(true);
    try {
      const res = await generateBilingualQuiz(cp.name.zh, cp.hint.zh);
      updateCheckpoint(cp.id, {
        hasQuiz: true,
        quiz: {
          question: { zh: res.questionZh, en: res.questionEn },
          options: [0, 1, 2, 3].map((i) => ({
            zh: res.optionsZh[i] || '',
            en: res.optionsEn[i] || '',
          })),
          correctIndex: Math.min(3, Math.max(0, res.correctIndex || 0)),
        },
      });
    } catch (err) {
      alert(err instanceof Error ? err.message : 'AI 生成題目失敗');
    } finally {
      setAiBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await loginWithGoogle();
      return;
    }
    if (!titleZh.trim()) {
      alert('請填寫活動名稱（中文）');
      return;
    }
    if (!isPublic && !accessCode.trim()) {
      alert('私人活動請設定活動密碼');
      return;
    }
    if (!hasStartPoint) {
      alert('請先在地圖上設定活動「起點 (S)」');
      setPlacementMode('start');
      return;
    }
    if (checkpoints.length === 0) {
      alert('請在地圖上至少建立 1 個打卡點');
      return;
    }
    for (const cp of checkpoints) {
      if (cp.hasQuiz) {
        if (!cp.quiz?.question.zh.trim() || cp.quiz.options.some((o) => !o.zh.trim())) {
          alert(`「${cp.name.zh}」已勾選選擇題，請填寫完整題目與 4 個選項`);
          return;
        }
      }
    }

    setSaving(true);
    try {
      const now = Date.now();
      const id =
        mapId || `map_${now}_${Math.random().toString(36).slice(2, 7)}`;
      const payload: OrienteeringMap = {
        id,
        ownerUid: user.uid,
        ownerName: user.displayName || user.email || '建立者',
        title: { zh: titleZh.trim(), en: titleEn.trim() },
        description: { zh: descZh.trim(), en: descEn.trim() },
        isPublic,
        accessCode: isPublic ? '' : accessCode.trim(),
        shareBypassPassword: isPublic ? false : shareBypassPassword,
        shareToken,
        orderMode,
        defaultRadiusMeters: defaultRadius,
        speedLimitMode,
        wrongCooldownSeconds: wrongCooldown,
        timeWindow: {
          isPermanent,
          startAtMs: !isPermanent && startAtStr ? new Date(startAtStr).getTime() : null,
          endAtMs: !isPermanent && endAtStr ? new Date(endAtStr).getTime() : null,
        },
        challengeTimeLimitMinutes: timeLimitMinutes
          ? Math.max(1, parseInt(timeLimitMinutes, 10))
          : null,
        startPoint,
        checkpoints: checkpoints.map((cp, idx) => ({ ...cp, order: idx + 1 })),
        createdAtMs: isEditing ? createdAtMs : now,
        updatedAtMs: now,
      };
      await saveMap(payload);
      navigate('/studio');
    } catch (err) {
      alert(err instanceof Error ? err.message : '儲存失敗');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="py-16 text-center text-sm text-slate-500">載入地圖資料中...</div>;
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/studio')}
          className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>返回我的地圖</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={aiBusy}
            onClick={handleAiTranslateAll}
            className="flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>{aiBusy ? 'AI 處理中...' : 'AI 一鍵中翻英'}</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* 1. 基本資料 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-slate-900">1. 基本資訊與開放設定</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                活動名稱（中文）*
              </label>
              <input
                type="text"
                required
                value={titleZh}
                onChange={(e) => setTitleZh(e.target.value)}
                placeholder="例如：大安森林公園定向挑戰"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                活動名稱（English）
              </label>
              <input
                type="text"
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                placeholder="e.g. Daan Forest Park Orienteering"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                活動說明（中文）
              </label>
              <textarea
                rows={2}
                value={descZh}
                onChange={(e) => setDescZh(e.target.value)}
                placeholder="說明路線特色、集合地點或注意事項"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                活動說明（English）
              </label>
              <textarea
                rows={2}
                value={descEn}
                onChange={(e) => setDescEn(e.target.value)}
                placeholder="Activity description in English"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                公開權限
              </label>
              <select
                value={isPublic ? 'public' : 'private'}
                onChange={(e) => setIsPublic(e.target.value === 'public')}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              >
                <option value="public">公開活動（所有人可參加）</option>
                <option value="private">私人活動（需輸入密碼）</option>
              </select>
            </div>
            {!isPublic && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    活動密碼 *
                  </label>
                  <input
                    type="text"
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value)}
                    placeholder="設定參加密碼"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    分享連結是否免密碼
                  </label>
                  <select
                    value={shareBypassPassword ? 'bypass' : 'require'}
                    onChange={(e) =>
                      setShareBypassPassword(e.target.value === 'bypass')
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="require">有連結仍需輸入密碼</option>
                    <option value="bypass">憑專屬分享連結免密碼直入</option>
                  </select>
                </div>
              </>
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                單場挑戰限時（分鐘，留空為不限時）
              </label>
              <input
                type="number"
                min={1}
                value={timeLimitMinutes}
                onChange={(e) => setTimeLimitMinutes(e.target.value)}
                placeholder="例如：60"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
            <div className="flex items-center gap-2 pt-5">
              <input
                id="perm-check"
                type="checkbox"
                checked={isPermanent}
                onChange={(e) => setIsPermanent(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              <label htmlFor="perm-check" className="text-sm font-medium text-slate-700">
                永久開放活動
              </label>
            </div>
            {!isPermanent && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    開放開始時間
                  </label>
                  <input
                    type="datetime-local"
                    value={startAtStr}
                    onChange={(e) => setStartAtStr(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    開放結束時間
                  </label>
                  <input
                    type="datetime-local"
                    value={endAtStr}
                    onChange={(e) => setEndAtStr(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </>
            )}
          </div>
        </section>

        {/* 2. 競賽規則 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-slate-900">2. 定向越野規則</h2>
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                打卡順序
              </label>
              <select
                value={orderMode}
                onChange={(e) => setOrderMode(e.target.value as OrderMode)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="sequential">依序打卡（順點）</option>
                <option value="free">自由順序（自選路線）</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                預設打卡半徑：{defaultRadius} m
              </label>
              <input
                type="range"
                min={10}
                max={50}
                value={defaultRadius}
                onChange={(e) => setDefaultRadius(Number(e.target.value))}
                className="mt-2 w-full accent-emerald-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                防作弊限速模式
              </label>
              <select
                value={speedLimitMode}
                onChange={(e) => setSpeedLimitMode(e.target.value as SpeedLimitMode)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="walk">徒步限速 (25 km/h)</option>
                <option value="bike">單車限速 (50 km/h)</option>
                <option value="unlimited">不限速</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                答錯冷卻：{wrongCooldown} 秒
              </label>
              <input
                type="range"
                min={0}
                max={60}
                step={5}
                value={wrongCooldown}
                onChange={(e) => setWrongCooldown(Number(e.target.value))}
                className="mt-2 w-full accent-emerald-600"
              />
            </div>
          </div>
        </section>

        {/* 3. 地圖設點 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                3. 在地圖上設定「起點」與「打卡點」
              </h2>
              <p className="text-xs text-slate-500">
                點擊地圖即可設點，也可以直接拖曳地圖上的圓形標記微調座標。
              </p>
            </div>
            <div className="flex rounded-xl border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setPlacementMode('start')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  placementMode === 'start'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                📍 {hasStartPoint ? '重設起點 (S)' : '1. 設定起點 (S)'}
              </button>
              <button
                type="button"
                onClick={() => setPlacementMode('checkpoint')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  placementMode === 'checkpoint'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                🚩 {hasStartPoint ? `2. 新增第 ${checkpoints.length + 1} 站` : '2. 新增打卡點'}
              </button>
            </div>
          </div>

          {/* 步驟引導提示列 */}
          {!hasStartPoint ? (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
              <div>
                <span className="font-bold">步驟 1：</span>
                請先在地圖上點擊設定「<strong>起點 (S)</strong>」，設定後將自動切換為新增第 1、2、3 站。
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!navigator.geolocation) {
                    alert('您的裝置不支援 GPS 定位');
                    return;
                  }
                  navigator.geolocation.getCurrentPosition(
                    (pos) => {
                      setStartPoint((prev) => ({
                        ...prev,
                        lat: pos.coords.latitude,
                        lng: pos.coords.longitude,
                      }));
                      setHasStartPoint(true);
                      setPlacementMode('checkpoint');
                    },
                    () => alert('無法取得目前 GPS 位置，請直接點擊地圖設點')
                  );
                }}
                className="rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white hover:bg-sky-700"
              >
                📍 以我的位置設為起點
              </button>
            </div>
          ) : (
            <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
              <span className="font-bold">步驟 2：</span>
              起點 (S) 已完成！現在請點擊地圖依序新增第 1、2、3 站（下一個將新增
              <strong className="mx-1">第 {checkpoints.length + 1} 站</strong>
              ）。
            </div>
          )}

          <LeafletEditorMap
            startPoint={startPoint}
            hasStartPoint={hasStartPoint}
            checkpoints={checkpoints}
            orderMode={orderMode}
            placementMode={placementMode}
            selectedCheckpointId={selectedCpId}
            onMoveStartPoint={(lat, lng) => {
              setStartPoint((prev) => ({ ...prev, lat, lng }));
              if (!hasStartPoint) {
                setHasStartPoint(true);
                setPlacementMode('checkpoint');
              }
            }}
            onAddCheckpoint={handleAddCheckpoint}
            onMoveCheckpoint={(id, lat, lng) =>
              updateCheckpoint(id, { lat, lng })
            }
            onSelectCheckpoint={setSelectedCpId}
          />

          {/* 起點半徑調整 */}
          <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl bg-sky-50 px-4 py-3 text-xs">
            <span className="font-bold text-sky-800">起點 (S) 報到半徑：</span>
            <input
              type="range"
              min={10}
              max={50}
              value={startPoint.radiusMeters}
              onChange={(e) =>
                setStartPoint((prev) => ({
                  ...prev,
                  radiusMeters: Number(e.target.value),
                }))
              }
              className="w-40 accent-sky-600"
            />
            <span className="font-semibold text-sky-900">
              {startPoint.radiusMeters} 公尺
            </span>
          </div>
        </section>

        {/* 4. 打卡點列表與單點任務設定 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-slate-900">
            4. 打卡點任務編輯（已設定 {checkpoints.length} 點）
          </h2>

          {checkpoints.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-sm text-slate-500">
              請切換至「🚩 新增打卡點」並在上方地圖點擊新增點位。
            </div>
          ) : (
            <div className="space-y-3">
              {checkpoints.map((cp, idx) => {
                const isExpanded = cp.id === selectedCpId;
                return (
                  <div
                    key={cp.id}
                    className={`overflow-hidden rounded-2xl border transition ${
                      isExpanded
                        ? 'border-emerald-500 bg-white shadow-sm'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    {/* 點位標題列（點擊展開/收合） */}
                    <div
                      onClick={() => setSelectedCpId(isExpanded ? null : cp.id)}
                      className={`flex cursor-pointer items-center justify-between p-3.5 transition ${
                        isExpanded ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs text-white">
                            {idx + 1}
                          </span>
                          <span className="truncate">{cp.name.zh || '未命名'}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-2 pl-8 text-[11px] text-slate-500">
                          <span>{cp.radiusMeters}m</span>
                          {cp.hasQuiz && (
                            <span className="text-indigo-600">• 選擇題</span>
                          )}
                          {cp.hasPhoto && (
                            <span className="text-amber-600">• 拍照</span>
                          )}
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => moveCheckpointOrder(idx, -1)}
                          disabled={idx === 0}
                          className="rounded p-1.5 text-slate-400 hover:bg-white hover:text-slate-700 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveCheckpointOrder(idx, 1)}
                          disabled={idx === checkpoints.length - 1}
                          className="rounded p-1.5 text-slate-400 hover:bg-white hover:text-slate-700 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeCheckpoint(cp.id)}
                          className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedCpId(isExpanded ? null : cp.id)
                          }
                          className="ml-1 rounded p-1 text-slate-500 hover:bg-white"
                          title={isExpanded ? '收合' : '展開編輯'}
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* 展開的細項編輯區（直接顯示在該點位下方） */}
                    {isExpanded && (
                      <div className="space-y-4 border-t border-emerald-200 bg-slate-50/70 p-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                            <MapPin className="h-4 w-4 text-emerald-600" />
                            <span>編輯第 {cp.order} 站細項</span>
                          </div>
                          <span className="font-mono text-[11px] text-slate-400">
                            {cp.lat.toFixed(5)}, {cp.lng.toFixed(5)}
                          </span>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                              站點名稱（中文）
                            </label>
                            <input
                              type="text"
                              value={cp.name.zh}
                              onChange={(e) =>
                                updateCheckpoint(cp.id, {
                                  name: { ...cp.name, zh: e.target.value },
                                })
                              }
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                              站點名稱（English）
                            </label>
                            <input
                              type="text"
                              value={cp.name.en}
                              onChange={(e) =>
                                updateCheckpoint(cp.id, {
                                  name: { ...cp.name, en: e.target.value },
                                })
                              }
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                              位置提示（中文）
                            </label>
                            <input
                              type="text"
                              value={cp.hint.zh}
                              onChange={(e) =>
                                updateCheckpoint(cp.id, {
                                  hint: { ...cp.hint, zh: e.target.value },
                                })
                              }
                              placeholder="例如：司令台後方大樹旁"
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                              此站打卡半徑：{cp.radiusMeters} 公尺
                            </label>
                            <input
                              type="range"
                              min={10}
                              max={50}
                              value={cp.radiusMeters}
                              onChange={(e) =>
                                updateCheckpoint(cp.id, {
                                  radiusMeters: Number(e.target.value),
                                })
                              }
                              className="mt-2 w-full accent-emerald-600"
                            />
                          </div>
                        </div>

                        {/* 任務自由組合開關 */}
                        <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-3">
                          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              checked={cp.hasQuiz}
                              onChange={(e) =>
                                updateCheckpoint(cp.id, {
                                  hasQuiz: e.target.checked,
                                })
                              }
                              className="h-4 w-4 accent-indigo-600"
                            />
                            <HelpCircle className="h-4 w-4 text-indigo-600" />
                            <span>加上選擇題任務</span>
                          </label>

                          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              checked={cp.hasPhoto}
                              onChange={(e) =>
                                updateCheckpoint(cp.id, {
                                  hasPhoto: e.target.checked,
                                })
                              }
                              className="h-4 w-4 accent-amber-600"
                            />
                            <Camera className="h-4 w-4 text-amber-600" />
                            <span>加上拍照上傳任務</span>
                          </label>
                        </div>

                        {/* 拍照任務提示 */}
                        {cp.hasPhoto && (
                          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                            <div className="mb-2 text-xs font-bold text-amber-900">
                              拍照任務說明
                            </div>
                            <div className="grid gap-2 sm:grid-cols-2">
                              <input
                                type="text"
                                value={cp.photoPrompt.zh}
                                onChange={(e) =>
                                  updateCheckpoint(cp.id, {
                                    photoPrompt: {
                                      ...cp.photoPrompt,
                                      zh: e.target.value,
                                    },
                                  })
                                }
                                placeholder="中文提示（例如：請與地標合照）"
                                className="w-full rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs"
                              />
                              <input
                                type="text"
                                value={cp.photoPrompt.en}
                                onChange={(e) =>
                                  updateCheckpoint(cp.id, {
                                    photoPrompt: {
                                      ...cp.photoPrompt,
                                      en: e.target.value,
                                    },
                                  })
                                }
                                placeholder="English prompt"
                                className="w-full rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs"
                              />
                            </div>
                          </div>
                        )}

                        {/* 選擇題設定 */}
                        {cp.hasQuiz && cp.quiz && (
                          <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-indigo-900">
                                選擇題設定（4 選 1）
                              </span>
                              <button
                                type="button"
                                disabled={aiBusy}
                                onClick={() => handleAiGenerateQuiz(cp)}
                                className="flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                              >
                                <Sparkles className="h-3.5 w-3.5" />
                                <span>AI 幫我出題（含英文）</span>
                              </button>
                            </div>

                            <div className="grid gap-2 sm:grid-cols-2">
                              <input
                                type="text"
                                value={cp.quiz.question.zh}
                                onChange={(e) =>
                                  updateCheckpoint(cp.id, {
                                    quiz: {
                                      ...cp.quiz!,
                                      question: {
                                        ...cp.quiz!.question,
                                        zh: e.target.value,
                                      },
                                    },
                                  })
                                }
                                placeholder="題目內容（中文）"
                                className="w-full rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs"
                              />
                              <input
                                type="text"
                                value={cp.quiz.question.en}
                                onChange={(e) =>
                                  updateCheckpoint(cp.id, {
                                    quiz: {
                                      ...cp.quiz!,
                                      question: {
                                        ...cp.quiz!.question,
                                        en: e.target.value,
                                      },
                                    },
                                  })
                                }
                                placeholder="Question (English)"
                                className="w-full rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs"
                              />
                            </div>

                            <div className="space-y-1.5">
                              {cp.quiz.options.map((opt, oi) => (
                                <div key={oi} className="flex items-center gap-2">
                                  <input
                                    type="radio"
                                    name={`correct_${cp.id}`}
                                    checked={cp.quiz!.correctIndex === oi}
                                    onChange={() =>
                                      updateCheckpoint(cp.id, {
                                        quiz: {
                                          ...cp.quiz!,
                                          correctIndex: oi,
                                        },
                                      })
                                    }
                                    className="h-4 w-4 accent-indigo-600"
                                    title="設為正確答案"
                                  />
                                  <input
                                    type="text"
                                    value={opt.zh}
                                    onChange={(e) => {
                                      const nextOpts = cp.quiz!.options.map(
                                        (o, optIdx) =>
                                          optIdx === oi
                                            ? { ...o, zh: e.target.value }
                                            : o
                                      );
                                      updateCheckpoint(cp.id, {
                                        quiz: { ...cp.quiz!, options: nextOpts },
                                      });
                                    }}
                                    placeholder={`選項 ${oi + 1}（中文）`}
                                    className="flex-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs"
                                  />
                                  <input
                                    type="text"
                                    value={opt.en}
                                    onChange={(e) => {
                                      const nextOpts = cp.quiz!.options.map(
                                        (o, optIdx) =>
                                          optIdx === oi
                                            ? { ...o, en: e.target.value }
                                            : o
                                      );
                                      updateCheckpoint(cp.id, {
                                        quiz: { ...cp.quiz!, options: nextOpts },
                                      });
                                    }}
                                    placeholder={`Option ${oi + 1} (EN)`}
                                    className="flex-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs"
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-md hover:bg-emerald-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? '儲存中...' : '儲存並發布地圖'}</span>
          </button>
        </div>
      </form>
    </main>
  );
}

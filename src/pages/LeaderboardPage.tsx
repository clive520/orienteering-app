import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, Clock, Play, Trash2, Trophy } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  deleteAllPhotosForMap,
  deleteSinglePhoto,
  getMapById,
  getPhotosByMap,
  getRunsByMap,
  type OrienteeringPhotoDoc,
} from '../services/orienteeringService';
import type { OrienteeringMap, OrienteeringRun } from '../types';
import { formatDuration } from '../utils/geo';
import { maskDisplayName } from '../utils/privacy';

interface RankedEntry {
  userUid: string;
  userName: string;
  userPhotoUrl?: string;
  bestDurationMs: number;
  isOvertime: boolean;
  attempts: number;
  completedAtMs: number;
}

export function LeaderboardPage() {
  const { mapId } = useParams<{ mapId: string }>();
  const { user, lang, pickText } = useApp();

  const [map, setMap] = useState<OrienteeringMap | null>(null);
  const [runs, setRuns] = useState<OrienteeringRun[]>([]);
  const [photos, setPhotos] = useState<OrienteeringPhotoDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'ranking' | 'photos'>('ranking');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [clearingAll, setClearingAll] = useState(false);

  useEffect(() => {
    if (!mapId) return;
    setLoading(true);
    Promise.all([getMapById(mapId), getRunsByMap(mapId), getPhotosByMap(mapId)])
      .then(([m, r, p]) => {
        setMap(m);
        setRuns(r);
        setPhotos(p);
      })
      .finally(() => setLoading(false));
  }, [mapId]);

  const ranked = useMemo<RankedEntry[]>(() => {
    const byUser = new Map<string, RankedEntry>();
    for (const r of runs) {
      if (r.status !== 'completed' || !r.durationMs) continue;
      const existing = byUser.get(r.userUid);
      if (!existing) {
        byUser.set(r.userUid, {
          userUid: r.userUid,
          userName: r.userName,
          userPhotoUrl: r.userPhotoUrl,
          bestDurationMs: r.durationMs,
          isOvertime: Boolean(r.isOvertime),
          attempts: 1,
          completedAtMs: r.completedAtMs || 0,
        });
      } else {
        existing.attempts += 1;
        if (r.durationMs < existing.bestDurationMs) {
          existing.bestDurationMs = r.durationMs;
          existing.isOvertime = Boolean(r.isOvertime);
          existing.completedAtMs = r.completedAtMs || 0;
        }
      }
    }
    return Array.from(byUser.values()).sort(
      (a, b) => a.bestDurationMs - b.bestDurationMs
    );
  }, [runs]);

  const isOwner = Boolean(user && map && user.uid === map.ownerUid);

  const visiblePhotos = useMemo(() => {
    if (!map || !user) return [];
    const cpMap = new Map(map.checkpoints.map((c) => [c.id, c]));
    const filtered = isOwner
      ? photos
      : photos.filter((p) => p.userUid === user.uid);
    return filtered.map((p) => {
      const cp = cpMap.get(p.checkpointId);
      return {
        ...p,
        checkpointName: cp ? pickText(cp.name) : p.checkpointId,
      };
    });
  }, [photos, map, user, isOwner, lang]);

  const handleDeleteOne = async (photo: OrienteeringPhotoDoc) => {
    const ok = window.confirm(
      lang === 'zh'
        ? '確定要永久刪除這張照片嗎？（將連同雲端原圖一併刪除）'
        : 'Permanently delete this photo and its cloud file?'
    );
    if (!ok) return;
    setDeletingId(photo.id);
    try {
      await deleteSinglePhoto(photo);
      setPhotos((prev) => prev.filter((item) => item.id !== photo.id));
    } catch (err) {
      alert(err instanceof Error ? err.message : '刪除照片失敗');
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearAllPhotos = async () => {
    if (!map) return;
    const ok = window.confirm(
      lang === 'zh'
        ? `確定要一鍵清空「${pickText(map.title)}」的所有 ${photos.length} 張照片嗎？\n此動作將連同雲端原圖一併刪除且無法復原！`
        : `Delete all ${photos.length} photos for this activity? This cannot be undone!`
    );
    if (!ok) return;
    setClearingAll(true);
    try {
      await deleteAllPhotosForMap(map.id);
      setPhotos([]);
    } catch (err) {
      alert(err instanceof Error ? err.message : '清空照片失敗');
    } finally {
      setClearingAll(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        {lang === 'zh' ? '載入排行榜中...' : 'Loading leaderboard...'}
      </div>
    );
  }

  if (!map) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        {lang === 'zh' ? '找不到活動資料' : 'Activity not found'}
      </div>
    );
  }

  const showPhotosTab = Boolean(user && (isOwner || visiblePhotos.length > 0));

  return (
    <main className="mx-auto max-w-4xl px-4 py-6">
      <div className="mb-5 flex items-center justify-between">
        <Link
          to="/"
          className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{lang === 'zh' ? '返回大廳' : 'Back to Lobby'}</span>
        </Link>

        <Link
          to={`/play/${map.id}`}
          className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          <Play className="h-3.5 w-3.5" />
          <span>{lang === 'zh' ? '前往挑戰' : 'Play'}</span>
        </Link>
      </div>

      <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2 text-xl font-bold text-slate-900">
          <Trophy className="h-6 w-6 text-amber-500" />
          <span>{pickText(map.title)}</span>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {lang === 'zh'
            ? '依每位選手的最佳完賽時間排名（並標註挑戰次數）'
            : 'Ranked by each participant’s best completion time'}
        </p>

        {showPhotosTab && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTab('ranking')}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                  tab === 'ranking'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {lang === 'zh' ? '速度排行榜' : 'Leaderboard'}
              </button>
              <button
                type="button"
                onClick={() => setTab('photos')}
                className={`flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                  tab === 'photos'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                <span>
                  {isOwner
                    ? lang === 'zh'
                      ? `玩家拍照紀錄 (${visiblePhotos.length})`
                      : `Submitted Photos (${visiblePhotos.length})`
                    : lang === 'zh'
                      ? `我的照片 (${visiblePhotos.length})`
                      : `My Photos (${visiblePhotos.length})`}
                </span>
              </button>
            </div>

            {isOwner && tab === 'photos' && visiblePhotos.length > 0 && (
              <button
                type="button"
                disabled={clearingAll}
                onClick={handleClearAllPhotos}
                className="flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>
                  {clearingAll
                    ? lang === 'zh'
                      ? '清空中...'
                      : 'Clearing...'
                    : lang === 'zh'
                      ? '一鍵清空全部照片'
                      : 'Clear All Photos'}
                </span>
              </button>
            )}
          </div>
        )}
      </section>

      {tab === 'ranking' ? (
        ranked.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
            {lang === 'zh'
              ? '目前尚無完賽紀錄，快去搶下第一名吧！'
              : 'No completed runs yet. Be the first to finish!'}
          </div>
        ) : (
          <div className="space-y-2.5">
            {ranked.map((entry, idx) => {
              const medal =
                idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
              return (
                <div
                  key={entry.userUid}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-8 text-center text-base font-bold text-slate-700">
                      {medal}
                    </span>
                    {entry.userPhotoUrl ? (
                      <img
                        src={entry.userPhotoUrl}
                        alt={entry.userName}
                        className="h-9 w-9 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-700">
                        {entry.userName.charAt(0)}
                      </div>
                    )}
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {maskDisplayName(entry.userName)}
                      </div>
                      <div className="text-xs text-slate-500">
                        {lang === 'zh'
                          ? `挑戰 ${entry.attempts} 次`
                          : `${entry.attempts} attempt(s)`}
                        {entry.isOvertime && (
                          <span className="ml-2 text-amber-600">
                            • {lang === 'zh' ? '超時完賽' : 'Overtime'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 font-mono text-base font-extrabold text-emerald-700">
                    <Clock className="h-4 w-4 text-emerald-500" />
                    <span>{formatDuration(entry.bestDurationMs)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : visiblePhotos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          {lang === 'zh' ? '尚無拍照紀錄' : 'No photos submitted yet.'}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visiblePhotos.map((p) => {
            const src = p.imageUrl || p.dataUrl || '';
            const canDelete = Boolean(
              user && (isOwner || p.userUid === user.uid)
            );
            return (
              <div
                key={p.id}
                className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                {canDelete && (
                  <button
                    type="button"
                    disabled={deletingId === p.id}
                    onClick={() => handleDeleteOne(p)}
                    title={lang === 'zh' ? '刪除此照片' : 'Delete photo'}
                    className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1 rounded-xl bg-black/65 px-2.5 py-1.5 text-xs font-semibold text-white backdrop-blur transition hover:bg-red-600 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{deletingId === p.id ? '...' : '刪除'}</span>
                  </button>
                )}
                {p.imageUrl ? (
                  <a href={p.imageUrl} target="_blank" rel="noreferrer">
                    <img
                      src={src}
                      alt={p.checkpointName}
                      className="h-48 w-full object-cover transition hover:opacity-90"
                    />
                  </a>
                ) : (
                  <img
                    src={src}
                    alt={p.checkpointName}
                    className="h-48 w-full object-cover"
                  />
                )}
                <div className="p-3">
                  <div className="text-sm font-bold text-slate-900">
                    {p.checkpointName}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {maskDisplayName(p.userName)} · {new Date(p.createdAtMs).toLocaleString()}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}

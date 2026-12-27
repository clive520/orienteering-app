import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Edit3,
  ExternalLink,
  Flag,
  Lock,
  Plus,
  Share2,
  Trash2,
  Trophy,
  Unlock,
} from 'lucide-react';
import { ShareMapModal } from '../components/ShareMapModal';
import { useApp } from '../contexts/AppContext';
import { deleteMap, listMapsByOwner } from '../services/orienteeringService';
import type { OrienteeringMap } from '../types';

export function StudioListPage() {
  const { user, lang, pickText, loginWithGoogle } = useApp();
  const [maps, setMaps] = useState<OrienteeringMap[]>([]);
  const [loading, setLoading] = useState(true);
  const [shareTarget, setShareTarget] = useState<OrienteeringMap | null>(null);

  const load = async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await listMapsByOwner(user.uid);
      setMaps(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user?.uid]);

  const handleDelete = async (m: OrienteeringMap) => {
    const ok = window.confirm(
      lang === 'zh'
        ? `確定要刪除「${pickText(m.title)}」嗎？此動作無法復原。`
        : `Delete "${pickText(m.title)}"? This cannot be undone.`
    );
    if (!ok) return;
    await deleteMap(m.id);
    setMaps((prev) => prev.filter((item) => item.id !== m.id));
  };

  if (!user) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="mb-4 text-slate-600">
          {lang === 'zh'
            ? '請先登入 Google 帳號以設計與管理您的定向越野地圖。'
            : 'Please sign in with Google to design and manage maps.'}
        </p>
        <button
          type="button"
          onClick={() => loginWithGoogle()}
          className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          {lang === 'zh' ? 'Google 一鍵登入' : 'Sign in with Google'}
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {lang === 'zh' ? '我的地圖設計室' : 'My Map Studio'}
          </h1>
          <p className="text-sm text-slate-500">
            {lang === 'zh'
              ? '管理您建立的定向越野路線、題目與玩家拍照紀錄'
              : 'Manage your orienteering maps, quizzes, and submitted photos.'}
          </p>
        </div>

        <Link
          to="/studio/new"
          className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          <span>{lang === 'zh' ? '建立新地圖' : 'New Map'}</span>
        </Link>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">
          {lang === 'zh' ? '載入中...' : 'Loading...'}
        </div>
      ) : maps.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-base font-semibold text-slate-700">
            {lang === 'zh' ? '您尚未建立任何地圖' : 'You have not created any maps yet'}
          </p>
          <Link
            to="/studio/new"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            <span>{lang === 'zh' ? '立即設計第一張地圖' : 'Create First Map'}</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {maps.map((m) => (
            <div
              key={m.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex items-center gap-2">
                  {m.isPublic ? (
                    <Unlock className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Lock className="h-4 w-4 text-amber-600" />
                  )}
                  <h2 className="text-base font-bold text-slate-900">
                    {pickText(m.title, '未命名地圖')}
                  </h2>
                </div>
                <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Flag className="h-3.5 w-3.5" />
                    {m.checkpoints.length} {lang === 'zh' ? '個打卡點' : 'checkpoints'}
                  </span>
                  <span>
                    {m.orderMode === 'sequential'
                      ? lang === 'zh'
                        ? '依序順點'
                        : 'Sequential'
                      : lang === 'zh'
                        ? '自由路線'
                        : 'Free Order'}
                  </span>
                  {!m.isPublic && (
                    <span className="font-mono text-amber-700">
                      {lang === 'zh' ? '密碼：' : 'Code: '}
                      {m.accessCode}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShareTarget(m)}
                  className="flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>{lang === 'zh' ? '分享連結' : 'Share'}</span>
                </button>
                <Link
                  to={`/play/${m.id}`}
                  state={{ unlocked: true }}
                  className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{lang === 'zh' ? '預覽遊玩' : 'Play'}</span>
                </Link>
                <Link
                  to={`/leaderboard/${m.id}`}
                  className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Trophy className="h-3.5 w-3.5 text-amber-500" />
                  <span>{lang === 'zh' ? '成績與照片' : 'Results'}</span>
                </Link>
                <Link
                  to={`/studio/edit/${m.id}`}
                  className="flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>{lang === 'zh' ? '編輯' : 'Edit'}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => handleDelete(m)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  title={lang === 'zh' ? '刪除' : 'Delete'}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ShareMapModal map={shareTarget} onClose={() => setShareTarget(null)} />
    </main>
  );
}

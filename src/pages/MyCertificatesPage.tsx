import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Clock, Flag, ArrowRight } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  getCompletedRunsByUser,
  listAllMaps,
} from '../services/orienteeringService';
import type { OrienteeringMap, OrienteeringRun } from '../types';
import { formatDuration } from '../utils/geo';

export function MyCertificatesPage() {
  const { user, lang, pickText, loginWithGoogle } = useApp();
  const [runs, setRuns] = useState<OrienteeringRun[]>([]);
  const [mapsById, setMapsById] = useState<Map<string, OrienteeringMap>>(
    new Map()
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([getCompletedRunsByUser(user.uid), listAllMaps()])
      .then(([userRuns, allMaps]) => {
        setRuns(userRuns);
        setMapsById(new Map(allMaps.map((m) => [m.id, m])));
      })
      .finally(() => setLoading(false));
  }, [user?.uid]);

  if (!user) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="mb-4 text-slate-600">
          {lang === 'zh'
            ? '請先登入 Google 帳號以查看您所有的完賽證明書。'
            : 'Please sign in with Google to view your certificates.'}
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
      <div className="mb-6 flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
          <Award className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {lang === 'zh' ? '我的完賽證明書' : 'My Completion Certificates'}
          </h1>
          <p className="text-xs text-slate-500">
            {lang === 'zh'
              ? '保留您歷次挑戰成功的地圖、打卡路線與現場照片'
              : 'All your completed runs with routes and photos'}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">
          {lang === 'zh' ? '載入中...' : 'Loading...'}
        </div>
      ) : runs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Award className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-base font-semibold text-slate-700">
            {lang === 'zh'
              ? '您還沒有任何完賽證明書'
              : 'No completion certificates yet'}
          </p>
          <Link
            to="/"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <span>{lang === 'zh' ? '前往挑戰第一個活動' : 'Explore Activities'}</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {runs.map((r) => {
            const m = mapsById.get(r.mapId);
            return (
              <Link
                key={r.id}
                to={`/certificate/${r.id}`}
                className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-emerald-400 hover:shadow-md"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Award className="h-4 w-4 shrink-0 text-amber-500" />
                    <h2 className="truncate text-base font-bold text-slate-900">
                      {m ? pickText(m.title) : r.mapId}
                    </h2>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700">
                      <Clock className="h-3.5 w-3.5" />
                      {formatDuration(r.durationMs || 0)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Flag className="h-3.5 w-3.5" />
                      {r.checkedPoints.length} {lang === 'zh' ? '站' : 'pts'}
                    </span>
                    <span>
                      {r.completedAtMs
                        ? new Date(r.completedAtMs).toLocaleDateString()
                        : ''}
                    </span>
                  </div>
                </div>

                <span className="flex shrink-0 items-center gap-1 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                  <span>{lang === 'zh' ? '查看證明書' : 'View'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </main>
  );
}

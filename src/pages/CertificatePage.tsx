import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  MapPin,
  Play,
  Printer,
  Route,
  Share2,
  Trophy,
} from 'lucide-react';
import { LeafletCertificateMap } from '../components/LeafletCertificateMap';
import { useApp } from '../contexts/AppContext';
import {
  getMapById,
  getPhotosByRun,
  getRunById,
  type OrienteeringPhotoDoc,
} from '../services/orienteeringService';
import type { OrienteeringMap, OrienteeringRun } from '../types';
import { formatDuration } from '../utils/geo';

export function CertificatePage() {
  const { runId } = useParams<{ runId: string }>();
  const { lang, pickText } = useApp();

  const [run, setRun] = useState<OrienteeringRun | null>(null);
  const [map, setMap] = useState<OrienteeringMap | null>(null);
  const [photos, setPhotos] = useState<OrienteeringPhotoDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!runId) return;
    setLoading(true);
    getRunById(runId)
      .then(async (r) => {
        if (!r) return;
        setRun(r);
        const [m, p] = await Promise.all([
          getMapById(r.mapId),
          getPhotosByRun(r.id),
        ]);
        setMap(m);
        setPhotos(p);
      })
      .finally(() => setLoading(false));
  }, [runId]);

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        {lang === 'zh' ? '載入完賽證明書中...' : 'Loading certificate...'}
      </div>
    );
  }

  if (!run || !map) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        {lang === 'zh' ? '找不到該完賽紀錄' : 'Certificate record not found'}
      </div>
    );
  }

  const cpMap = new Map(map.checkpoints.map((c) => [c.id, c]));
  const certUrl = `${window.location.origin}/certificate/${run.id}?openExternalBrowser=1`;
  const promoHomeUrl = `${window.location.origin}/?openExternalBrowser=1`;
  const shareText =
    lang === 'zh'
      ? `🏅 我剛完成「${pickText(map.title)}」定向越野挑戰，總耗時 ${formatDuration(
          run.durationMs || 0
        )}！\n快來看看我的完賽路線與打卡照片：\n${certUrl}\n\n也推薦大家用手機開啟免費「定向越野挑戰賽」自己設計地圖、一起揪團玩：${promoHomeUrl}`
      : `🏅 I completed the "${pickText(map.title)}" orienteering challenge in ${formatDuration(
          run.durationMs || 0
        )}!\nCheck out my route & photos:\n${certUrl}\n\nTry creating or joining maps for free: ${promoHomeUrl}`;

  const handleShareCertificate = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title:
            lang === 'zh'
              ? `${run.userName} 的定向越野完賽證明書`
              : `${run.userName}'s Orienteering Certificate`,
          text: shareText,
          url: certUrl,
        });
        return;
      } catch {
        // 使用者取消原生分享時不顯示錯誤
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert(lang === 'zh' ? `請手動複製分享網址：\n${certUrl}` : certUrl);
    }
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-6">
      {/* 頂部操作列（列印時隱藏） */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          to="/certificates"
          className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{lang === 'zh' ? '我的完賽證明書' : 'My Certificates'}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleShareCertificate}
            className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-amber-600"
          >
            {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
            <span>
              {copied
                ? lang === 'zh'
                  ? '已複製分享內容！'
                  : 'Copied!'
                : lang === 'zh'
                  ? '分享到社群'
                  : 'Share'}
            </span>
          </button>
          <Link
            to={`/leaderboard/${map.id}`}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Trophy className="h-4 w-4 text-amber-500" />
            <span>{lang === 'zh' ? '排行榜' : 'Leaderboard'}</span>
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Printer className="h-4 w-4" />
            <span>{lang === 'zh' ? '列印 / 存成 PDF' : 'Print / Save PDF'}</span>
          </button>
        </div>
      </div>

      {/* 正式完賽證明書卡片 */}
      <article className="overflow-hidden rounded-3xl border-4 border-emerald-600/20 bg-white shadow-lg print:border-2 print:shadow-none">
        {/* 證明書表頭 */}
        <header className="bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-700 px-6 py-8 text-center text-white">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
            <Award className="h-8 w-8 text-amber-300" />
          </div>
          <div className="text-xs font-semibold uppercase tracking-widest text-emerald-100">
            Certificate of Completion
          </div>
          <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">
            {lang === 'zh' ? '定向越野完賽證明書' : 'Orienteering Completion Certificate'}
          </h1>
          <p className="mt-2 text-sm text-emerald-100">{pickText(map.title)}</p>
        </header>

        <div className="space-y-6 p-6 sm:p-8">
          {/* 選手姓名（完整姓名不遮罩）與成績摘要 */}
          <section className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-5 text-center">
            <div className="text-xs font-semibold text-slate-500">
              {lang === 'zh' ? '完賽選手' : 'Participant'}
            </div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">
              {run.userName}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-emerald-100 pt-4 sm:grid-cols-3">
              <div>
                <div className="text-[11px] text-slate-500">
                  {lang === 'zh' ? '完賽總時間' : 'Total Time'}
                </div>
                <div className="mt-0.5 flex items-center justify-center gap-1 font-mono text-lg font-extrabold text-emerald-700">
                  <Clock className="h-4 w-4" />
                  <span>{formatDuration(run.durationMs || 0)}</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">
                  {lang === 'zh' ? '打卡站數' : 'Checkpoints'}
                </div>
                <div className="mt-0.5 text-lg font-bold text-slate-800">
                  {run.checkedPoints.length} / {map.checkpoints.length}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <div className="text-[11px] text-slate-500">
                  {lang === 'zh' ? '完賽時間' : 'Completed At'}
                </div>
                <div className="mt-0.5 text-xs font-semibold text-slate-700">
                  {run.completedAtMs
                    ? new Date(run.completedAtMs).toLocaleString()
                    : '-'}
                </div>
              </div>
            </div>

            {run.status === 'flagged_speed' && (
              <p className="mt-3 text-xs font-semibold text-red-600">
                {lang === 'zh'
                  ? '⚠️ 備註：此場移動速度曾超過活動限制'
                  : '⚠️ Note: Speed limit exceeded during this run'}
              </p>
            )}
          </section>

          {/* 他的地圖 & 打卡路線 */}
          <section>
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
              <Route className="h-4 w-4 text-emerald-600" />
              <span>
                {lang === 'zh'
                  ? '活動地圖與實際打卡路線'
                  : 'Course Map & Check-in Route'}
              </span>
            </div>

            <LeafletCertificateMap
              startPoint={map.startPoint}
              checkpoints={map.checkpoints}
              checkedPoints={run.checkedPoints}
              routePoints={run.routePoints}
            />

            {/* 打卡順序時間軸 */}
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {run.checkedPoints.map((rec, idx) => {
                const cp = cpMap.get(rec.checkpointId);
                return (
                  <div
                    key={`${rec.checkpointId}_${idx}`}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-bold text-white">
                        {idx + 1}
                      </span>
                      <span className="font-semibold text-slate-800">
                        {cp ? pickText(cp.name) : rec.checkpointId}
                      </span>
                    </div>
                    <span className="font-mono text-slate-500">
                      {new Date(rec.checkedAtMs).toLocaleTimeString()}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 他所拍的照片 */}
          <section>
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
              <Camera className="h-4 w-4 text-amber-600" />
              <span>
                {lang === 'zh'
                  ? `沿途打卡照片紀錄 (${photos.length})`
                  : `Journey Photos (${photos.length})`}
              </span>
            </div>

            {photos.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 py-6 text-center text-xs text-slate-500">
                {lang === 'zh'
                  ? '本次挑戰未拍攝照片'
                  : 'No photos were taken during this run.'}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {photos.map((p) => {
                  const cp = cpMap.get(p.checkpointId);
                  const src = p.imageUrl || p.dataUrl || '';
                  return (
                    <div
                      key={p.id}
                      className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
                    >
                      <img
                        src={src}
                        alt={cp ? pickText(cp.name) : 'Checkpoint photo'}
                        className="h-40 w-full object-cover"
                      />
                      <div className="flex items-center justify-between px-3 py-2 text-xs">
                        <span className="flex items-center gap-1 font-semibold text-slate-800">
                          <MapPin className="h-3 w-3 text-emerald-600" />
                          {cp ? pickText(cp.name) : p.checkpointId}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(p.createdAtMs).toLocaleTimeString()}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <footer className="flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-400">
            <span className="flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              {lang === 'zh' ? '系統自動認證完賽' : 'Verified Completion'}
            </span>
            <span className="font-mono">ID: {run.id}</span>
          </footer>
        </div>
      </article>

      {/* 推廣引導區塊（供社群朋友點開連結後直接體驗或建圖，列印時隱藏） */}
      <section className="mt-6 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 p-5 text-center shadow-sm print:hidden">
        <h2 className="text-base font-bold text-slate-900">
          {lang === 'zh'
            ? '你也想挑戰這張地圖，或自己設計定向越野路線嗎？'
            : 'Want to try this course or create your own orienteering map?'}
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          {lang === 'zh'
            ? '使用手機瀏覽器（Chrome / Safari）開啟 GPS 定位與 Google 登入，免費即可馬上玩！'
            : 'Open in mobile Chrome / Safari with GPS & Google Sign-in to play for free!'}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          {map.isPublic && (
            <Link
              to={`/play/${map.id}`}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
            >
              <Play className="h-4 w-4" />
              <span>{lang === 'zh' ? '我也來挑戰這張地圖' : 'Challenge This Map'}</span>
            </Link>
          )}
          <Link
            to="/"
            className="flex items-center gap-1.5 rounded-xl border border-emerald-600 bg-white px-5 py-2.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50"
          >
            <Compass className="h-4 w-4" />
            <span>{lang === 'zh' ? '探索更多活動 / 設計地圖' : 'Explore & Create Maps'}</span>
          </Link>
        </div>
      </section>
    </main>
  );
}

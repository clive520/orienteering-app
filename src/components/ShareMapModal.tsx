import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Link2, Lock, Unlock, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { OrienteeringMap } from '../types';

interface Props {
  map: OrienteeringMap | null;
  onClose: () => void;
}

export function buildMapShareUrl(map: OrienteeringMap): string {
  const url = new URL(`${window.location.origin}/play/${map.id}`);
  if (!map.isPublic && map.shareBypassPassword && map.shareToken) {
    url.searchParams.set('invite', map.shareToken);
  }
  url.searchParams.set('openExternalBrowser', '1');
  return url.toString();
}

export function ShareMapModal({ map, onClose }: Props) {
  const { lang, pickText } = useApp();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const shareUrl = map ? buildMapShareUrl(map) : '';

  useEffect(() => {
    if (!shareUrl) return;
    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [shareUrl]);

  if (!map) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      alert(lang === 'zh' ? '複製失敗，請手動選取網址' : 'Copy failed');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Link2 className="h-5 w-5 text-emerald-600" />
            <span>{lang === 'zh' ? '活動分享連結' : 'Share Activity Link'}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-2 text-sm font-semibold text-slate-800">
          {pickText(map.title)}
        </p>

        <div className="mb-4">
          {map.isPublic ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
              <Unlock className="h-3.5 w-3.5" />
              {lang === 'zh'
                ? '公開活動：點擊連結登入 Google 即可參加'
                : 'Public: Anyone can join after Google sign-in'}
            </span>
          ) : map.shareBypassPassword ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1 text-xs font-medium text-sky-700">
              <Link2 className="h-3.5 w-3.5" />
              {lang === 'zh'
                ? '專屬免密碼連結：透過此連結免輸入密碼直接參加'
                : 'Invite link: Bypasses activity password'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
              <Lock className="h-3.5 w-3.5" />
              {lang === 'zh'
                ? `需密碼驗證：透過連結進入仍須輸入密碼（${map.accessCode}）`
                : `Password required: Visitors must enter "${map.accessCode}"`}
            </span>
          )}
        </div>

        {qrDataUrl && (
          <div className="mb-4 flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <img
              src={qrDataUrl}
              alt="QR Code"
              className="h-44 w-44 rounded-xl bg-white p-2 shadow-sm"
            />
            <span className="mt-2 text-xs text-slate-500">
              {lang === 'zh'
                ? '手機掃描 QR Code 即可開啟活動'
                : 'Scan with phone camera to join'}
            </span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={shareUrl}
            onClick={(e) => e.currentTarget.select()}
            className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-700"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span>
              {copied
                ? lang === 'zh'
                  ? '已複製'
                  : 'Copied'
                : lang === 'zh'
                  ? '複製'
                  : 'Copy'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

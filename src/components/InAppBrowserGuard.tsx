import { useState } from 'react';
import { Check, Compass, Copy, ExternalLink } from 'lucide-react';
import { useApp } from '../contexts/AppContext';

function detectInAppBrowser(): string | null {
  if (typeof navigator === 'undefined') return null;
  const ua = navigator.userAgent || '';
  if (/Line\//i.test(ua)) return 'LINE';
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'Facebook / Messenger';
  if (/Instagram/i.test(ua)) return 'Instagram';
  return null;
}

export function InAppBrowserGuard() {
  const { lang } = useApp();
  const [appName] = useState<string | null>(() => detectInAppBrowser());
  const [dismissed, setDismissed] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!appName || dismissed) return null;

  const cleanUrl = (() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('openExternalBrowser');
    return url.toString();
  })();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(cleanUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert(cleanUrl);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/90 p-5 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-600">
          <ExternalLink className="h-7 w-7" />
        </div>

        <h2 className="text-lg font-extrabold text-slate-900">
          {lang === 'zh'
            ? `請改用 Chrome 或 Safari 開啟`
            : `Please Open in Chrome or Safari`}
        </h2>

        <p className="mt-2 text-sm text-slate-600">
          {lang === 'zh'
            ? `您目前使用的是 ${appName} 內建瀏覽器，Google 帳號登入、GPS 定位與相機可能會被系統阻擋。`
            : `You are using ${appName}'s in-app browser, which blocks Google Sign-in and may restrict GPS/Camera.`}
        </p>

        <div className="mt-5 space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-left text-xs text-emerald-900">
          <div className="font-bold">
            {lang === 'zh' ? '如何切換到外部瀏覽器：' : 'How to open externally:'}
          </div>
          <div>
            1.{' '}
            {lang === 'zh'
              ? '點擊畫面右上角「⋮」或右下角「⋯ / 分享」圖示'
              : 'Tap the menu (⋮) or Share icon in the corner'}
          </div>
          <div>
            2.{' '}
            {lang === 'zh'
              ? '選擇「以預設瀏覽器開啟」或「在 Chrome / Safari 中開啟」'
              : 'Choose "Open in default browser" (Chrome / Safari)'}
          </div>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          <span>
            {copied
              ? lang === 'zh'
                ? '已複製網址，請貼到 Chrome / Safari！'
                : 'Copied! Paste into Chrome / Safari'
              : lang === 'zh'
                ? '複製活動網址（貼到瀏覽器開啟）'
                : 'Copy Link to Open in Browser'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="mt-3 inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600"
        >
          <Compass className="h-3.5 w-3.5" />
          <span>
            {lang === 'zh' ? '僅先瀏覽畫面（暫不登入）' : 'Continue browsing anyway'}
          </span>
        </button>
      </div>
    </div>
  );
}

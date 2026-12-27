import { useState } from 'react';
import { BatteryCharging, CheckCircle2, MapPin, ShieldAlert, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { isNativeAndroid } from '../utils/nativeTracking';

const GUIDE_DISMISSED_KEY = 'orienteering_android_perm_guide_v1';

export function AndroidPermissionGuideModal() {
  const { lang } = useApp();
  const [open, setOpen] = useState<boolean>(() => {
    if (!isNativeAndroid()) return false;
    return localStorage.getItem(GUIDE_DISMISSED_KEY) !== '1';
  });

  if (!open) return null;

  const handleConfirm = () => {
    localStorage.setItem(GUIDE_DISMISSED_KEY, '1');
    setOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
        <div className="mb-3 flex items-start justify-between">
          <div className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
            <ShieldAlert className="h-6 w-6 text-amber-500" />
            <span>
              {lang === 'zh'
                ? '手機背景定位重要設定'
                : 'Important Background Settings'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-slate-600">
          {lang === 'zh'
            ? '為了讓您在「關閉螢幕放口袋」跑步時，GPS 依然能持續追蹤並跳出到點通知，請先到手機「設定 → 應用程式 → 定向越野挑戰賽」完成以下 2 項設定：'
            : 'To keep GPS tracking and checkpoint alerts working while your screen is off, please configure these 2 settings in Android Settings → Apps → Orienteering:'}
        </p>

        <div className="mt-4 space-y-3">
          <div className="flex gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-3.5">
            <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" />
            <div className="text-xs text-sky-950">
              <div className="font-bold">
                1. {lang === 'zh' ? '位置權限 →「一律允許」' : 'Location → "Allow all the time"'}
              </div>
              <div className="mt-0.5 text-sky-800">
                {lang === 'zh'
                  ? '若只選「僅在使用時允許」，螢幕關閉後定位會被系統暫停。'
                  : 'Required so GPS continues updating when the screen is locked.'}
              </div>
            </div>
          </div>

          <div className="flex gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5">
            <BatteryCharging className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div className="text-xs text-emerald-950">
              <div className="font-bold">
                2. {lang === 'zh' ? '省電策略 / 電池 →「無限制」' : 'Battery → "Unrestricted"'}
              </div>
              <div className="mt-0.5 text-emerald-800">
                {lang === 'zh'
                  ? '避免手機省電機制在背景強制關閉本 App（小米 / OPPO / 三星特別重要）。'
                  : 'Prevents the OS battery saver from killing background GPS tracking.'}
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleConfirm}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>{lang === 'zh' ? '我知道了，不再提醒' : 'Got it, do not show again'}</span>
        </button>
      </div>
    </div>
  );
}

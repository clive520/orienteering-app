/**
 * 使用瀏覽器 Screen Wake Lock API 防止挑戰期間手機自動鎖屏休眠。
 * 若裝置不支援則安全忽略。
 */
export class ScreenWakeLockManager {
  private sentinel: WakeLockSentinel | null = null;

  get isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  }

  get isActive(): boolean {
    return this.sentinel !== null && !this.sentinel.released;
  }

  async acquire(): Promise<boolean> {
    if (!this.isSupported) return false;
    try {
      if (this.sentinel && !this.sentinel.released) return true;
      this.sentinel = await navigator.wakeLock.request('screen');
      return true;
    } catch {
      return false;
    }
  }

  async release(): Promise<void> {
    if (this.sentinel) {
      try {
        await this.sentinel.release();
      } catch {
        // ignore
      }
      this.sentinel = null;
    }
  }
}

/** 觸發手機震動提醒（支援 Android Chrome；iOS Safari 會安全略過） */
export function vibrateAlert(pattern: number | number[] = [220, 100, 220]): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // ignore
    }
  }
}

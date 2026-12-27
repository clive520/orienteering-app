import { Capacitor, registerPlugin } from '@capacitor/core';
import type { BackgroundGeolocationPlugin } from '@capacitor-community/background-geolocation';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { GeoPosition } from '../types';

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>(
  'BackgroundGeolocation'
);

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function requestNativeNotificationPermission(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.requestPermissions();
  } catch {
    // ignore
  }
}

export async function notifyCheckpointReached(
  title: string,
  body: string
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: Math.floor(Date.now() % 100000),
          title,
          body,
          schedule: { at: new Date(Date.now() + 100) },
          sound: undefined,
        },
      ],
    });
  } catch {
    // ignore
  }
}

export async function startNativeBackgroundGps(
  onLocation: (pos: GeoPosition) => void
): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const watcherId = await BackgroundGeolocation.addWatcher(
      {
        backgroundMessage: '正在背景追蹤您的定向越野路線...',
        backgroundTitle: '定向越野挑戰賽進行中',
        requestPermissions: true,
        stale: false,
        distanceFilter: 5,
      },
      (location, error) => {
        if (error || !location) return;
        onLocation({
          lat: location.latitude,
          lng: location.longitude,
          accuracy: location.accuracy || 15,
          timestamp: location.time || Date.now(),
        });
      }
    );
    return watcherId;
  } catch {
    return null;
  }
}

export async function stopNativeBackgroundGps(
  watcherId: string | null
): Promise<void> {
  if (!watcherId || !Capacitor.isNativePlatform()) return;
  try {
    await BackgroundGeolocation.removeWatcher({ id: watcherId });
  } catch {
    // ignore
  }
}

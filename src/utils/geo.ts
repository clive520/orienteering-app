import type { SpeedLimitMode } from '../types';

const EARTH_RADIUS_M = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** 計算兩組經緯度之間的直線距離（公尺） */
export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

/** 判斷玩家位置（含 GPS 誤差圈）是否已涵蓋目標點範圍 */
export function isWithinCheckinZone(
  distanceMeters: number,
  targetRadiusMeters: number,
  gpsAccuracyMeters: number
): boolean {
  // 限制最大採計誤差補償為 35 公尺，避免極端低精度座標直接遠距過關
  const effectiveAccuracy = Math.min(Math.max(gpsAccuracyMeters, 0), 35);
  return distanceMeters <= targetRadiusMeters + effectiveAccuracy;
}

/** 計算兩次打卡間的平均速度 (km/h) */
export function calculateSpeedKmh(
  distanceMeters: number,
  elapsedMs: number
): number {
  if (elapsedMs <= 0) return 0;
  const hours = elapsedMs / 3600000;
  if (hours <= 0) return 0;
  return distanceMeters / 1000 / hours;
}

/** 依地圖設定取得速限 (km/h)，unlimited 回傳 Infinity */
export function getSpeedLimitKmh(mode: SpeedLimitMode): number {
  switch (mode) {
    case 'walk':
      return 25;
    case 'bike':
      return 50;
    case 'unlimited':
      return Infinity;
  }
}

/** 依移動方式取得 GPS 軌跡點採樣間隔（毫秒）：徒步 30 秒 / 單車 15 秒 / 不限速 10 秒 */
export function getRouteSampleIntervalMs(mode: SpeedLimitMode): number {
  switch (mode) {
    case 'walk':
      return 30000;
    case 'bike':
      return 15000;
    case 'unlimited':
      return 10000;
  }
}

export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

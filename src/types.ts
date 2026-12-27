export type Lang = 'zh' | 'en';

export interface BilingualText {
  zh: string;
  en: string;
}

export type OrderMode = 'sequential' | 'free';
export type SpeedLimitMode = 'walk' | 'bike' | 'unlimited';

export interface StartPoint {
  lat: number;
  lng: number;
  radiusMeters: number;
  name: BilingualText;
}

export interface QuizData {
  question: BilingualText;
  options: BilingualText[]; // 4 options
  correctIndex: number; // 0..3
}

export interface Checkpoint {
  id: string;
  order: number;
  lat: number;
  lng: number;
  radiusMeters: number;
  name: BilingualText;
  hint: BilingualText;
  hasQuiz: boolean;
  hasPhoto: boolean;
  photoPrompt: BilingualText;
  quiz?: QuizData;
}

export interface TimeWindow {
  isPermanent: boolean;
  startAtMs: number | null;
  endAtMs: number | null;
}

export interface OrienteeringMap {
  id: string;
  ownerUid: string;
  ownerName: string;
  title: BilingualText;
  description: BilingualText;
  isPublic: boolean;
  accessCode: string;
  shareBypassPassword?: boolean;
  shareToken?: string;
  orderMode: OrderMode;
  defaultRadiusMeters: number;
  speedLimitMode: SpeedLimitMode;
  wrongCooldownSeconds: number;
  timeWindow: TimeWindow;
  challengeTimeLimitMinutes: number | null;
  startPoint: StartPoint;
  checkpoints: Checkpoint[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CheckedPointRecord {
  checkpointId: string;
  checkedAtMs: number;
  lat: number;
  lng: number;
  accuracy: number;
  speedKmh: number;
  photoId?: string;
}

export interface RoutePoint {
  lat: number;
  lng: number;
  t: number;
}

export type RunStatus = 'in_progress' | 'completed' | 'flagged_speed' | 'abandoned';

export interface OrienteeringRun {
  id: string;
  mapId: string;
  userUid: string;
  userName: string;
  userPhotoUrl?: string;
  status: RunStatus;
  startedAtMs: number;
  completedAtMs?: number;
  durationMs?: number;
  isOvertime?: boolean;
  checkedPoints: CheckedPointRecord[];
  routePoints?: RoutePoint[];
  cooldownUntilMs?: number;
}

export interface GeoPosition {
  lat: number;
  lng: number;
  accuracy: number;
  timestamp: number;
}

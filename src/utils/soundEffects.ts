const MUTE_KEY = 'orienteering_sound_muted_v1';

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundMuted(): boolean {
  return localStorage.getItem(MUTE_KEY) === 'true';
}

export function setSoundMuted(muted: boolean): void {
  localStorage.setItem(MUTE_KEY, muted ? 'true' : 'false');
}

function playTone(
  freq: number,
  durationSec: number,
  delaySec = 0,
  type: OscillatorType = 'sine',
  gainPeak = 0.16
) {
  if (isSoundMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;

  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

/** 1. 進入打卡範圍提示音（柔和雙音） */
export function playEnterZone() {
  playTone(659.25, 0.14, 0, 'sine', 0.14); // E5
  playTone(830.61, 0.22, 0.12, 'sine', 0.16); // G#5
}

/** 2. 起點出發哨音（上揚三連音） */
export function playStartWhistle() {
  playTone(523.25, 0.11, 0, 'triangle', 0.18); // C5
  playTone(659.25, 0.11, 0.11, 'triangle', 0.18); // E5
  playTone(783.99, 0.26, 0.22, 'triangle', 0.22); // G5
}

/** 3. 電子指卡打卡成功音 */
export function playCheckinSuccess() {
  playTone(880, 0.09, 0, 'sine', 0.18); // A5
  playTone(1318.51, 0.2, 0.08, 'sine', 0.2); // E6
}

/** 4a. 選擇題答對 */
export function playQuizCorrect() {
  playTone(783.99, 0.1, 0, 'sine', 0.16); // G5
  playTone(1046.5, 0.2, 0.09, 'sine', 0.18); // C6
}

/** 4b. 選擇題答錯（溫和低音） */
export function playQuizWrong() {
  playTone(196, 0.15, 0, 'triangle', 0.16); // G3
  playTone(146.83, 0.24, 0.14, 'triangle', 0.16); // D3
}

/** 4c. 冷卻倒數結束提示 */
export function playCooldownDone() {
  playTone(1046.5, 0.1, 0, 'sine', 0.12); // C6
}

/** 5. 相機快門聲（白噪音短脈衝） */
export function playPhotoShutter() {
  if (isSoundMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;

  const duration = 0.08;
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1800;

  const gain = ctx.createGain();
  gain.gain.value = 0.22;

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start();
}

/** 6. 全部完賽勝利旋律 */
export function playVictory() {
  playTone(523.25, 0.13, 0, 'triangle', 0.18); // C5
  playTone(659.25, 0.13, 0.12, 'triangle', 0.18); // E5
  playTone(783.99, 0.13, 0.24, 'triangle', 0.18); // G5
  playTone(1046.5, 0.38, 0.36, 'triangle', 0.22); // C6
}

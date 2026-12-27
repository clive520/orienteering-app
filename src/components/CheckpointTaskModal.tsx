import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  HelpCircle,
  ImagePlus,
  RotateCcw,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { uploadCheckpointPhoto } from '../services/orienteeringService';
import type { Checkpoint } from '../types';
import {
  playCooldownDone,
  playPhotoShutter,
  playQuizCorrect,
  playQuizWrong,
} from '../utils/soundEffects';

interface Props {
  mapId: string;
  runId: string;
  checkpoint: Checkpoint | null;
  cooldownUntilMs: number;
  onTriggerCooldown: (untilMs: number) => void;
  wrongCooldownSeconds: number;
  onComplete: (photoId?: string) => Promise<void>;
  onClose: () => void;
}

export function CheckpointTaskModal({
  mapId,
  runId,
  checkpoint,
  cooldownUntilMs,
  onTriggerCooldown,
  wrongCooldownSeconds,
  onComplete,
  onClose,
}: Props) {
  const { user, lang, pickText } = useApp();

  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [quizPassed, setQuizPassed] = useState(false);
  const [quizError, setQuizError] = useState('');
  const [nowMs, setNowMs] = useState(Date.now());

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // 內建即時相機狀態（避免跳轉原生相機導致手機網頁白屏）
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const clearPreviewUrl = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  };

  useEffect(() => {
    setSelectedOpt(null);
    setQuizPassed(!checkpoint?.hasQuiz);
    setQuizError('');
    setPhotoFile(null);
    clearPreviewUrl();
    setPhotoPreview(null);
    setCameraError('');
    stopCamera();
    return () => {
      stopCamera();
      clearPreviewUrl();
    };
  }, [checkpoint?.id]);

  useEffect(() => {
    if (cooldownUntilMs <= Date.now()) return;
    const timer = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(timer);
  }, [cooldownUntilMs]);

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive]);

  const remainingCooldownSec = Math.max(
    0,
    Math.ceil((cooldownUntilMs - nowMs) / 1000)
  );
  const isLocked = Boolean(checkpoint) && remainingCooldownSec > 0;

  const wasLockedRef = useRef(false);
  useEffect(() => {
    if (wasLockedRef.current && !isLocked && checkpoint) {
      playCooldownDone();
    }
    wasLockedRef.current = isLocked;
  }, [isLocked, checkpoint]);

  if (!checkpoint) return null;

  const handleCheckQuiz = () => {
    if (!checkpoint.quiz || selectedOpt === null || isLocked) return;
    if (selectedOpt === checkpoint.quiz.correctIndex) {
      playQuizCorrect();
      setQuizPassed(true);
      setQuizError('');
    } else {
      playQuizWrong();
      if (wrongCooldownSeconds > 0) {
        onTriggerCooldown(Date.now() + wrongCooldownSeconds * 1000);
      }
      setQuizError(
        lang === 'zh'
          ? `答錯了！${
              wrongCooldownSeconds > 0
                ? `請等待 ${wrongCooldownSeconds} 秒後再試`
                : '請再試一次'
            }`
          : `Incorrect! ${
              wrongCooldownSeconds > 0
                ? `Please wait ${wrongCooldownSeconds}s.`
                : 'Try again.'
            }`
      );
    }
  };

  const handleStartCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        lang === 'zh'
          ? '此瀏覽器不支援網頁相機，請改用下方「從相簿選擇照片」。'
          : 'In-app camera unsupported. Please choose from gallery below.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
    } catch {
      setCameraError(
        lang === 'zh'
          ? '無法開啟相機（請確認已允許相機權限），您也可改用「從相簿選擇照片」。'
          : 'Unable to open camera. Please allow permission or choose from gallery.'
      );
    }
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    playPhotoShutter();
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `capture_${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        clearPreviewUrl();
        const url = URL.createObjectURL(file);
        previewUrlRef.current = url;
        setPhotoFile(file);
        setPhotoPreview(url);
        stopCamera();
      },
      'image/jpeg',
      0.85
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    playPhotoShutter();
    clearPreviewUrl();
    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    setPhotoFile(file);
    setPhotoPreview(url);
  };

  const handleFinalSubmit = async () => {
    if (checkpoint.hasQuiz && !quizPassed) return;
    if (checkpoint.hasPhoto && !photoFile) {
      alert(lang === 'zh' ? '請先拍攝或選擇照片' : 'Please take or select a photo first');
      return;
    }

    setSubmitting(true);
    try {
      let uploadedPhotoId: string | undefined;
      if (photoFile) {
        uploadedPhotoId = await uploadCheckpointPhoto(
          mapId,
          runId,
          checkpoint.id,
          user?.uid || 'anonymous',
          user?.displayName || user?.email || '選手',
          photoFile
        );
      }
      await onComplete(uploadedPhotoId);
    } catch (err) {
      alert(err instanceof Error ? err.message : '打卡送出失敗');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-2xl">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
              {lang === 'zh' ? `第 ${checkpoint.order} 站` : `Checkpoint ${checkpoint.order}`}
            </span>
            <h3 className="mt-1 text-lg font-bold text-slate-900">
              {pickText(checkpoint.name)}
            </h3>
            {pickText(checkpoint.hint) && (
              <p className="mt-0.5 text-xs text-slate-500">
                {pickText(checkpoint.hint)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          {/* 任務一：選擇題 */}
          {checkpoint.hasQuiz && checkpoint.quiz && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-indigo-800">
                  <HelpCircle className="h-4 w-4" />
                  {lang === 'zh' ? '選擇題任務' : 'Quiz Task'}
                </span>
                {quizPassed && (
                  <span className="flex items-center gap-1 text-xs font-bold text-emerald-600">
                    <CheckCircle2 className="h-4 w-4" />
                    {lang === 'zh' ? '已答對' : 'Passed'}
                  </span>
                )}
              </div>

              <p className="mb-3 text-sm font-semibold text-slate-900">
                {pickText(checkpoint.quiz.question)}
              </p>

              <div className="space-y-2">
                {checkpoint.quiz.options.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={quizPassed || isLocked}
                    onClick={() => setSelectedOpt(idx)}
                    className={`w-full rounded-xl border px-3 py-2.5 text-left text-sm transition ${
                      selectedOpt === idx
                        ? 'border-indigo-600 bg-indigo-600 font-semibold text-white'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                    } disabled:opacity-60`}
                  >
                    {String.fromCharCode(65 + idx)}. {pickText(opt)}
                  </button>
                ))}
              </div>

              {isLocked && (
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  <Clock className="h-4 w-4" />
                  <span>
                    {lang === 'zh'
                      ? `答錯冷卻中，請等待 ${remainingCooldownSec} 秒...`
                      : `Cooldown: wait ${remainingCooldownSec}s...`}
                  </span>
                </div>
              )}

              {!isLocked && quizError && !quizPassed && (
                <p className="mt-2 text-xs font-medium text-red-600">{quizError}</p>
              )}

              {!quizPassed && (
                <button
                  type="button"
                  disabled={selectedOpt === null || isLocked}
                  onClick={handleCheckQuiz}
                  className="mt-3 w-full rounded-xl bg-indigo-600 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-300"
                >
                  {lang === 'zh' ? '確認答案' : 'Submit Answer'}
                </button>
              )}
            </div>
          )}

          {/* 任務二：拍照上傳（必拍或自由選填） */}
          <div
            className={`rounded-2xl border p-4 ${
              checkpoint.hasPhoto
                ? 'border-amber-200 bg-amber-50/50'
                : 'border-slate-200 bg-slate-50/70'
            }`}
          >
            <div
              className={`mb-1 flex items-center gap-1.5 text-xs font-bold ${
                checkpoint.hasPhoto ? 'text-amber-800' : 'text-slate-700'
              }`}
            >
              <Camera className="h-4 w-4" />
              <span>
                {checkpoint.hasPhoto
                  ? lang === 'zh'
                    ? '拍照上傳任務（必拍）'
                    : 'Photo Upload Task (Required)'
                  : lang === 'zh'
                    ? '自由拍照留念（選填）'
                    : 'Optional Photo (Your Choice)'}
              </span>
            </div>
            <p className="mb-3 text-xs text-slate-600">
              {checkpoint.hasPhoto
                ? pickText(
                    checkpoint.photoPrompt,
                    lang === 'zh'
                      ? '請拍攝現場照片作為打卡證明'
                      : 'Take a photo at this spot'
                  )
                : lang === 'zh'
                  ? '此站不強制拍照，您可自由拍張照片留念，或直接點擊下方按鈕打卡！'
                  : 'Photo is optional here—snap a memory or check in directly below!'}
            </p>

              {/* 即時相機預覽 */}
              {cameraActive ? (
                <div className="space-y-3">
                  <div className="overflow-hidden rounded-xl bg-black">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="max-h-64 w-full object-cover"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700"
                    >
                      {lang === 'zh' ? '取消' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCaptureFrame}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-amber-600"
                    >
                      <Camera className="h-4 w-4" />
                      <span>{lang === 'zh' ? '立即拍照' : 'Capture'}</span>
                    </button>
                  </div>
                </div>
              ) : photoPreview ? (
                <div className="space-y-2.5 text-center">
                  <img
                    src={photoPreview}
                    alt="Preview"
                    className="mx-auto max-h-52 rounded-xl border border-amber-200 object-contain"
                  />
                  <div className="flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleStartCamera}
                      className="flex items-center gap-1 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{lang === 'zh' ? '重拍' : 'Retake'}</span>
                    </button>
                    <label className="flex cursor-pointer items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>{lang === 'zh' ? '重選照片' : 'Choose Another'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleStartCamera}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-amber-300 bg-white p-4 text-center transition hover:bg-amber-50"
                  >
                    <Camera className="h-6 w-6 text-amber-600" />
                    <span className="text-xs font-bold text-slate-800">
                      {lang === 'zh' ? '開啟相機拍照' : 'Open Camera'}
                    </span>
                  </button>

                  <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 bg-white p-4 text-center transition hover:bg-slate-50">
                    <ImagePlus className="h-6 w-6 text-slate-500" />
                    <span className="text-xs font-bold text-slate-700">
                      {lang === 'zh' ? '從相簿選取' : 'Choose Photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                </div>
              )}

              {cameraError && (
                <p className="mt-2 text-xs font-medium text-red-600">{cameraError}</p>
              )}
          </div>
        </div>

        <div className="mt-6">
          <button
            type="button"
            disabled={
              submitting ||
              (checkpoint.hasQuiz && !quizPassed) ||
              (checkpoint.hasPhoto && !photoFile)
            }
            onClick={handleFinalSubmit}
            className="w-full rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-md hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {submitting
              ? lang === 'zh'
                ? '壓縮上傳與打卡中...'
                : 'Uploading & Checking in...'
              : lang === 'zh'
                ? '完成任務並打卡'
                : 'Complete & Check In'}
          </button>
        </div>
      </div>
    </div>
  );
}

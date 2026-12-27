import { useState } from 'react';
import { KeyRound, X, Check } from 'lucide-react';
import {
  getAiSettings,
  saveAiSettings,
  type AiProvider,
} from '../services/aiService';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function AiSettingsModal({ open, onClose }: Props) {
  const initial = getAiSettings();
  const [provider, setProvider] = useState<AiProvider>(initial.provider);
  const [geminiKey, setGeminiKey] = useState(initial.geminiApiKey);
  const [deepseekKey, setDeepseekKey] = useState(initial.deepseekApiKey);
  const [saved, setSaved] = useState(false);

  if (!open) return null;

  const handleSave = () => {
    saveAiSettings({
      provider,
      geminiApiKey: geminiKey.trim(),
      deepseekApiKey: deepseekKey.trim(),
    });
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <KeyRound className="h-5 w-5 text-emerald-600" />
            <span>AI 金鑰設定（出題 / 中翻英）</span>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 text-xs text-slate-500">
          金鑰僅儲存在您本機瀏覽器（localStorage），不會上傳至伺服器。設定後即可在地圖編輯器中使用「AI 一鍵中翻英」與「AI 生成選擇題」。
        </p>

        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              AI 服務商
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setProvider('gemini')}
                className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${
                  provider === 'gemini'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Google Gemini
              </button>
              <button
                type="button"
                onClick={() => setProvider('deepseek')}
                className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${
                  provider === 'deepseek'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                DeepSeek
              </button>
            </div>
          </div>

          {provider === 'gemini' ? (
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Gemini API Key
              </label>
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder="AIza..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                DeepSeek API Key
              </label>
              <input
                type="password"
                value={deepseekKey}
                onChange={(e) => setDeepseekKey(e.target.value)}
                placeholder="sk-..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            {saved ? <Check className="h-4 w-4" /> : null}
            <span>{saved ? '已儲存' : '儲存設定'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

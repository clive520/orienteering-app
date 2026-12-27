export type AiProvider = 'gemini' | 'deepseek';

export interface AiSettings {
  provider: AiProvider;
  geminiApiKey: string;
  deepseekApiKey: string;
}

const AI_SETTINGS_KEY = 'orienteering_ai_settings_v1';

export function getAiSettings(): AiSettings {
  try {
    const raw = localStorage.getItem(AI_SETTINGS_KEY);
    if (!raw) {
      return { provider: 'gemini', geminiApiKey: '', deepseekApiKey: '' };
    }
    const parsed = JSON.parse(raw) as Partial<AiSettings>;
    return {
      provider: parsed.provider === 'deepseek' ? 'deepseek' : 'gemini',
      geminiApiKey: parsed.geminiApiKey || '',
      deepseekApiKey: parsed.deepseekApiKey || '',
    };
  } catch {
    return { provider: 'gemini', geminiApiKey: '', deepseekApiKey: '' };
  }
}

export function saveAiSettings(settings: AiSettings): void {
  localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(settings));
}

async function callAiJson(prompt: string): Promise<string> {
  const settings = getAiSettings();
  const activeKey =
    settings.provider === 'gemini'
      ? settings.geminiApiKey.trim()
      : settings.deepseekApiKey.trim();

  if (!activeKey) {
    throw new Error('尚未設定 AI API Key，請先點擊右上角「AI 設定」填入金鑰。');
  }

  if (settings.provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(activeKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.3,
        },
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API 錯誤 (${res.status}): ${errText}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Gemini 未回傳內容');
    return text;
  } else {
    const res = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${activeKey}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          {
            role: 'system',
            content: 'You are a helpful assistant that always outputs valid JSON only.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`DeepSeek API 錯誤 (${res.status}): ${errText}`);
    }
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    if (!text) throw new Error('DeepSeek 未回傳內容');
    return text;
  }
}

export interface TranslateBatchInput {
  texts: Record<string, string>;
}

/** 將多個繁體中文欄位一次翻譯為英文 */
export async function translateZhFieldsToEn(
  fields: Record<string, string>
): Promise<Record<string, string>> {
  const nonEmptyEntries = Object.entries(fields).filter(([, v]) => v.trim().length > 0);
  if (nonEmptyEntries.length === 0) return {};

  const inputObj = Object.fromEntries(nonEmptyEntries);
  const prompt = `Translate the following Traditional Chinese orienteering activity fields into clear, natural English. Keep the exact same JSON keys.

Input JSON:
${JSON.stringify(inputObj, null, 2)}

Return ONLY valid JSON with the exact same keys.`;

  const raw = await callAiJson(prompt);
  return JSON.parse(raw) as Record<string, string>;
}

export interface GeneratedQuizResult {
  questionZh: string;
  questionEn: string;
  optionsZh: [string, string, string, string];
  optionsEn: [string, string, string, string];
  correctIndex: number;
}

/** 依據點位名稱與提示，請 AI 生成中英雙語 4 選 1 選擇題 */
export async function generateBilingualQuiz(
  checkpointName: string,
  hintOrTopic: string
): Promise<GeneratedQuizResult> {
  const prompt = `You are designing an outdoor orienteering multiple-choice question for a checkpoint.
Checkpoint name: ${checkpointName}
Topic / Context: ${hintOrTopic || 'General outdoor observation or nature/culture trivia'}

Create 1 clear multiple-choice question with 4 options in both Traditional Chinese (zh-TW) and English.
Return ONLY valid JSON with this exact schema:
{
  "questionZh": "...",
  "questionEn": "...",
  "optionsZh": ["A", "B", "C", "D"],
  "optionsEn": ["A", "B", "C", "D"],
  "correctIndex": 0
}`;

  const raw = await callAiJson(prompt);
  return JSON.parse(raw) as GeneratedQuizResult;
}

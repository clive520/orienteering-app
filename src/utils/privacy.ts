/**
 * 個資去識別化：僅顯示姓名第一個字，其餘字元以 `*` 符號遮罩。
 * 例：「王小明」->「王**」、「陳明」->「陳*」、「Clive」->「C****」
 */
export function maskDisplayName(rawName: string | undefined | null): string {
  const trimmed = (rawName || '').trim();
  if (!trimmed) return '匿*';

  // 若為 Email，僅取 @ 前方並遮罩
  const base = trimmed.includes('@') ? trimmed.split('@')[0].trim() : trimmed;
  const chars = Array.from(base);
  if (chars.length === 0) return '匿*';
  if (chars.length === 1) return `${chars[0]}*`;

  const maskLen = Math.min(chars.length - 1, 6);
  return `${chars[0]}${'*'.repeat(maskLen)}`;
}

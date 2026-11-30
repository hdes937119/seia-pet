// 11/30：測試 Vertex AI（Agent Platform）金鑰能不能用。只送一句很短的話，金鑰不會印出來。
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const env = {};
for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*["']?([^"'\r\n#]*)/);
  if (m) env[m[1]] = m[2].trim();
}
const key = env.VERTEX_API_KEY;
if (!key) {
  console.log('✘ .env 裡沒有 VERTEX_API_KEY');
  process.exit(1);
}
console.log(`金鑰長度 ${key.length}，開頭 ${key.slice(0, 4)}…（只是確認有讀到）`);
// 11/30 第二版：Hydrogen 只在 global 端點；只給金鑰會被送到 asia-southeast1，所以加上專案＋global
const project = env.VERTEX_PROJECT || '';
const variants = [
  ['金鑰＋專案＋global', new GoogleGenAI({ vertexai: true, apiKey: key, project, location: 'global' })],
  ['只用金鑰（上一次的方式）', new GoogleGenAI({ vertexai: true, apiKey: key })],
];
let ok = 0;
for (const [label, ai] of variants) {
  console.log(`\n── ${label}`);
  for (const model of ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-3-pro-image']) {
    if (model === 'gemini-3-pro-image' && label !== variants[0][0]) continue;
    const t0 = Date.now();
    try {
      const r = await ai.models.generateContent({ model, contents: '只回覆兩個字：收到', config: { maxOutputTokens: 20 } });
      console.log(`✔ ${model}：「${String(r.text || '').trim()}」（${Date.now() - t0} 毫秒，輸入 ${r.usageMetadata?.promptTokenCount} token）`);
      ok++;
    } catch (err) {
      console.log(`✘ ${model}：${err?.status || ''} ${String(err?.message || err).slice(0, 300)}`);
    }
  }
}
console.log(ok ? '\n可以用！把這個視窗截圖給 Claude。' : '\n都失敗了，把這個視窗截圖給 Claude。');

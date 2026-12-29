/**
 * 12/29 第 93 項：她自己畫、自己登記的圖片貼圖（後端 /api/stickers）。
 * 內建的 emoji 貼圖（replyRhythm.ts 的 STICKERS）沒被她拿掉的照樣能用；同名的話用她畫的。
 */
import { useEffect, useState } from 'react';
import { STICKERS } from './replyRhythm';

export interface StickerView {
  name: string;
  label: string;
  emoji?: string;
  img?: string;
  desc?: string;
  retired?: boolean;
  createdAt?: number;
}

let custom: StickerView[] = [];
let retiredDefaults = new Set<string>();
let loaded = false;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function refreshStickers(): Promise<void> {
  if (loading) return loading;
  loading = fetch('/api/stickers')
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d) return;
      custom = Array.isArray(d.stickers) ? d.stickers : [];
      retiredDefaults = new Set(Array.isArray(d.retired) ? d.retired : []);
      loaded = true;
      listeners.forEach((f) => f());
    })
    .catch(() => {})
    .finally(() => {
      loading = null;
    });
  return loading;
}

/** 名稱 → 貼圖（她畫的、沒收起來的、最新的優先；被拿掉的舊貼圖，舊訊息照樣顯示） */
export function getSticker(name?: string): StickerView | null {
  if (!name) return null;
  const mine = custom
    .filter((s) => s.name === name)
    .sort((a, b) => Number(Boolean(a.retired)) - Number(Boolean(b.retired)) || (b.createdAt || 0) - (a.createdAt || 0))[0];
  if (mine) return mine;
  const d = STICKERS[name];
  return d ? { name, label: d.label, emoji: d.emoji } : null;
}

/** 現在能用的貼圖（貼圖面板）：她畫的在前面，沒被拿掉的內建在後面 */
export function activeStickers(): StickerView[] {
  const mine = custom.filter((s) => !s.retired);
  return [
    ...mine,
    ...Object.entries(STICKERS)
      .filter(([n]) => !retiredDefaults.has(n) && !mine.some((m) => m.name === n))
      .map(([n, d]) => ({ name: n, label: d.label, emoji: d.emoji })),
  ];
}

/** 元件用：貼圖清單變了就重畫 */
export function useStickers(): number {
  const [ver, setVer] = useState(0);
  useEffect(() => {
    const f = () => setVer((v) => v + 1);
    listeners.add(f);
    if (!loaded) void refreshStickers();
    return () => {
      listeners.delete(f);
    };
  }, []);
  return ver;
}

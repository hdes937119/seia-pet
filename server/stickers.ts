/**
 * 12/29 第 93 項：她自己畫的聊天貼圖。
 *  - 她用聊天工具 my_sticker 畫（拿立繪設定圖當參考、用畫室的圖片模型），畫好自動登記；也可以拿掉。
 *  - 內建的 emoji 貼圖（開心、笑死…）她可以畫一張同名的取代，或直接拿掉。
 *  - 主人的貼圖面板（聊天輸入框左邊的笑臉）也是用這份清單。
 *  - 存在 data/stickers/stickers.json，圖放 public/mine/stickers/。
 */
import fs from 'fs';
import path from 'path';

export interface CustomSticker {
  name: string;
  label: string;
  desc: string;
  emoji: string;
  img: string;
  file: string;
  createdAt: number;
  /** 被拿掉或被同名的新畫作取代（舊訊息照樣顯示得出來） */
  retired?: boolean;
}
interface State {
  custom: CustomSticker[];
  /** 她拿掉的內建 emoji 貼圖 */
  retiredDefaults: string[];
}

/** 貼圖名稱：1～8 個字（中文、英文、數字） */
export const STICKER_NAME_RE = /^[\p{L}\p{N}]{1,8}$/u;
export const STICKERS_PER_DAY = 8;

export function createStickers(dataDir: string, publicDir: string, defaults: string[], log: (m: string) => void = console.log) {
  const file = path.join(dataDir, 'stickers', 'stickers.json');
  const imgDir = path.join(publicDir, 'mine', 'stickers');
  let st: State = { custom: [], retiredDefaults: [] };
  try {
    if (fs.existsSync(file)) st = { ...st, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch {
    // 從頭開始
  }
  const save = () => {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(st, null, 2));
    } catch (err: any) {
      log(`[貼圖] 儲存失敗：${err?.message}`);
    }
  };
  const active = () => st.custom.filter((c) => !c.retired);
  const restDefaults = () => {
    const mine = active().map((c) => c.name);
    return defaults.filter((d) => !st.retiredDefaults.includes(d) && !mine.includes(d));
  };

  /** 現在能用的名稱：她畫的＋沒被拿掉、也沒被同名畫作取代的內建 */
  function names(): string[] {
    return [...active().map((c) => c.name), ...restDefaults()];
  }
  /** 給聊天提示詞 */
  function promptList(): string {
    return [...active().map((m) => `${m.name}（你畫的：${m.desc || m.label}）`), ...restDefaults()].join('、');
  }
  function todayCount(now = Date.now()) {
    const d = new Date(now).toDateString();
    return st.custom.filter((c) => new Date(c.createdAt).toDateString() === d).length;
  }
  function saveImage(data: Buffer, mime: string, now = Date.now()) {
    fs.mkdirSync(imgDir, { recursive: true });
    const ext = /webp/.test(mime) ? 'webp' : /jpe?g/.test(mime) ? 'jpg' : 'png';
    const fname = `s-${now}.${ext}`;
    fs.writeFileSync(path.join(imgDir, fname), data);
    return { file: fname, img: `/mine/stickers/${fname}` };
  }
  function add(rec: Omit<CustomSticker, 'createdAt' | 'retired'>, now = Date.now()) {
    // 同名的舊畫作收起來（舊訊息照樣顯示）
    for (const c of st.custom) if (c.name === rec.name && !c.retired) c.retired = true;
    st.custom.push({ ...rec, createdAt: now });
    st.retiredDefaults = st.retiredDefaults.filter((d) => d !== rec.name);
    save();
    log(`[貼圖] 登記了「${rec.name}」（${rec.img}）`);
  }
  function retire(name: string): boolean {
    const n = String(name || '').trim();
    let hit = false;
    for (const c of st.custom)
      if (c.name === n && !c.retired) {
        c.retired = true;
        hit = true;
      }
    if (!hit && defaults.includes(n) && !st.retiredDefaults.includes(n)) {
      st.retiredDefaults.push(n);
      hit = true;
    }
    if (hit) {
      save();
      log(`[貼圖] 拿掉了「${n}」`);
    }
    return hit;
  }
  /** LINE 上代替她畫的貼圖的 emoji */
  function emojiFor(name: string) {
    const c = [...st.custom].reverse().find((x) => x.name === name && !x.retired) || [...st.custom].reverse().find((x) => x.name === name);
    return c?.emoji || '';
  }
  /** 給她自己看（my_sticker list） */
  function describe(): string {
    const mine = active();
    const rest = restDefaults();
    return [
      mine.length ? `你畫的貼圖：${mine.map((m) => `${m.name}（${m.desc || m.label}）`).join('、')}` : '你還沒有自己畫的貼圖。',
      rest.length ? `還在用的內建 emoji 貼圖：${rest.join('、')}` : '',
      st.retiredDefaults.length ? `你拿掉的內建貼圖：${st.retiredDefaults.join('、')}` : '',
      `今天已經畫了 ${todayCount()} 張（一天最多 ${STICKERS_PER_DAY} 張）。`,
    ]
      .filter(Boolean)
      .join('\n');
  }
  /** 給前端：畫過的全部（含收起來的，舊訊息才顯示得出來）＋拿掉的內建 */
  function snapshot() {
    return {
      stickers: st.custom.map((c) => ({ name: c.name, label: c.label, desc: c.desc, emoji: c.emoji, img: c.img, retired: Boolean(c.retired), createdAt: c.createdAt })),
      retired: st.retiredDefaults,
    };
  }
  return { names, promptList, todayCount, saveImage, add, retire, emojiFor, describe, snapshot };
}
export type Stickers = ReturnType<typeof createStickers>;

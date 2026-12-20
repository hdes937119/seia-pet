/**
 * 12/20：「剛剛聊到哪裡」的摘要。
 * 聊天只帶最近一段對話（server.ts 的對話視窗），舊的訊息被擠出視窗時，用便宜的模型把那一段整理成幾行重點，
 * 放在下次對話的開頭——原文擠掉了，她還是記得現在的情境（在哪、在做什麼、約好什麼、聊到一半的事）。
 * 桌面（desktop）和 LINE（line）各一份，存在 data/memories/chat-summary.json（會跟著記憶同步）。
 */
import fs from 'fs';
import path from 'path';

export interface SummaryTurn {
  role: 'user' | 'model';
  text: string;
  at: number;
}

interface Entry {
  text: string;
  /** 摘要已經涵蓋到哪一則（那則訊息的時間） */
  coveredUntil: number;
  updatedAt: number;
}

/** 摘要多久沒更新就不再帶（話題早就結束了） */
const SHOW_TTL_MS = 12 * 60 * 60 * 1000;
/** 舊摘要涵蓋的最後一則跟新擠出的第一則隔太久 → 不接舊摘要，重新開始 */
const RESTART_GAP_MS = 6 * 60 * 60 * 1000;

export function createChatSummary(o: { dataDir: string; summarize: (prompt: string) => Promise<string>; log?: (m: string) => void }) {
  const file = path.join(o.dataDir, 'memories', 'chat-summary.json');
  const log = o.log || ((m: string) => console.log(m));
  let state: Record<string, Entry> = {};
  try {
    if (fs.existsSync(file)) state = JSON.parse(fs.readFileSync(file, 'utf8')) || {};
  } catch {
    state = {};
  }
  const busy = new Set<string>();
  const save = () => {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(state, null, 2), 'utf8');
    } catch (err: any) {
      log(`[聊天摘要] 存檔失敗：${err?.message}`);
    }
  };
  const hhmm = (ms: number) =>
    new Date(ms).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

  /** 對話視窗跳了、這些訊息被擠出去了 → 背景整理成摘要（不等它） */
  function noteDropped(key: string, turns: SummaryTurn[]) {
    const cur = state[key];
    const covered = cur?.coveredUntil || 0;
    const fresh = turns.filter((t) => t.at > covered && t.text.trim());
    if (!fresh.length || busy.has(key)) return;
    busy.add(key);
    const keepOld = cur && cur.text && fresh[0].at - covered < RESTART_GAP_MS;
    const convo = fresh
      .map((t) => `[${hhmm(t.at)}] ${t.role === 'user' ? '主人' : '西雅'}：${t.text.replace(/<!--[\s\S]*?-->/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400)}`)
      .join('\n')
      .slice(-12000);
    const prompt =
      `你在幫桌寵貓娘「西雅」整理她和主人「剛剛聊到哪裡」，給她接著聊天時看（聊天原文已經放不下了）。\n` +
      (keepOld ? `【之前整理好的摘要】\n${cur!.text}\n\n` : '') +
      `【接下來的聊天原文】\n${convo}\n\n` +
      `把${keepOld ? '舊摘要和這段原文合在一起，' : ''}整理成 3～8 行繁體中文重點，每行開頭標大概的時間（例如「00:21」），用第二人稱寫給西雅看（你＝西雅、主人＝主人）。優先寫：\n` +
      `1. 現在的情境：你們在哪、在做什麼（例如一起散步買宵夜、主人在打遊戲、主人在外面用手機）\n` +
      `2. 約好、答應、說好等一下要做的事\n` +
      `3. 主人說的重要消息、決定、心情\n` +
      `4. 聊到一半還沒結束的話題\n` +
      `只寫原文裡真的有的，不要編、不要加評論；已經結束、不重要的小事刪掉。只輸出那幾行，不要標題。`;
    void o
      .summarize(prompt)
      .then((text) => {
        const t = String(text || '').trim().slice(0, 1200);
        if (!t) return;
        state[key] = { text: t, coveredUntil: fresh[fresh.length - 1].at, updatedAt: Date.now() };
        save();
        log(`[聊天摘要] ${key}：整理了 ${fresh.length} 則被擠出去的對話（${t.split('\n').length} 行）`);
      })
      .catch((err: any) => log(`[聊天摘要] ${key} 整理失敗：${err?.message || err}`))
      .finally(() => busy.delete(key));
  }

  /** 要放進對話開頭的摘要（沒有、或太舊就回空字串） */
  function describe(key: string, firstShownAt = 0): string {
    const cur = state[key];
    if (!cur?.text || Date.now() - cur.updatedAt > SHOW_TTL_MS) return '';
    // 摘要涵蓋的部分跟現在視窗裡第一則隔太久 → 不是同一段聊天了
    if (firstShownAt && firstShownAt - cur.coveredUntil > RESTART_GAP_MS) return '';
    return cur.text;
  }

  return { noteDropped, describe };
}

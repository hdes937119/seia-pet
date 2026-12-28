/**
 * 她在忙（沉浸感）：主人下班在家的時候，她偶爾會去做自己的事——洗澡、出門買宵夜、晾衣服、跟鎮上的人講電話……
 * 有一個倒數計時，期間她不在（桌寵變成一張「不在」的小卡）；主人傳的訊息她回來才看到，回來後一次回覆。
 *
 *  - 只在主人「下班」時（不在上班時段）、她醒著、沒有在值夜時才會發生。
 *  - 自動：每 15 分鐘擲一次骰子；主人 3 分鐘內有在跟她聊天就不去（不會聊到一半跑掉）；
 *    每天最多 BUSY_PER_DAY 次（預設 2）。設定面板可以關掉自動，也可以手動叫她去。
 *  - 每種事情有自己的時段和長度（買宵夜只在晚上、洗澡 20～35 分鐘…）。
 *
 *  - 11/30：她在聊天裡說「我去洗澡」會真的去（step_away，回覆送出約 25 秒後出發；這段時間主人說話就先不走）；
 *    她自己決定的不算在每天的自動次數裡（另有 BUSY_SELF_PER_DAY，預設 6）。
 *  - 11/30 作息：每晚她自己排一次打算（洗澡、晾衣服…），到時間主人在聊天就提醒她自己開口，沒在聊就直接去；
 *    主人不在電腦前就當她自己做完了。
 *
 * 存在 data/world/busy.json。
 */
import fs from 'fs';
import path from 'path';

export interface BusyActivity {
  id: string;
  label: string;
  emoji: string;
  /** 分鐘（最短、最長） */
  minutes: [number, number];
  /** 可以發生的時段（小時，可跨午夜，例如 [21, 2]） */
  hours: [number, number];
  /** 出發時說的話（{min} 會換成分鐘數） */
  leave: string[];
  /** 不在時，主人傳訊息會看到的小字 */
  awayNote: string;
  weight: number;
}

export const BUSY_ACTIVITIES: BusyActivity[] = [
  {
    id: 'bath',
    label: '洗澡',
    emoji: '🛁',
    minutes: [20, 35],
    hours: [19, 1],
    leave: ['本喵要去洗澡囉～大概 {min} 分鐘，不准偷看喵！', '洗香香時間到！{min} 分鐘後回來喵～'],
    awayNote: '浴室傳來水聲…她回來就會看到你的訊息',
    weight: 3,
  },
  {
    id: 'snack-run',
    label: '出門買宵夜',
    emoji: '🏪',
    minutes: [15, 30],
    hours: [21, 2],
    leave: ['肚子餓了，本喵去便利商店買個宵夜！{min} 分鐘左右回來，要幫你帶什麼嗎？', '我出門買宵夜喵～大概 {min} 分鐘！'],
    awayNote: '她出門買宵夜了，回來才會看手機',
    weight: 2,
  },
  {
    id: 'laundry',
    label: '晾衣服',
    emoji: '👕',
    minutes: [8, 15],
    hours: [18, 23],
    leave: ['洗衣機叫了，我去晾一下衣服，{min} 分鐘就好喵！'],
    awayNote: '她在陽台晾衣服',
    weight: 2,
  },
  {
    id: 'phone',
    label: '跟鎮上的人講電話',
    emoji: '📞',
    minutes: [10, 25],
    hours: [18, 23],
    leave: ['觀測站那邊打電話來了，我去接一下喵，大概 {min} 分鐘！'],
    awayNote: '她在講電話，暫時沒空看訊息',
    weight: 1,
  },
  {
    id: 'report',
    label: '寫觀測報告',
    emoji: '📝',
    minutes: [20, 40],
    hours: [18, 24],
    leave: ['今天的觀測報告還沒寫完…本喵專心寫個 {min} 分鐘，先不要吵我喔！'],
    awayNote: '她在專心寫觀測報告',
    weight: 1,
  },
  {
    id: 'hair',
    label: '吹頭髮',
    emoji: '💨',
    minutes: [8, 12],
    hours: [19, 1],
    leave: ['頭髮還濕濕的，我去吹一下，{min} 分鐘喵～'],
    awayNote: '吹風機的聲音好大，她聽不到',
    weight: 1,
  },
  // 12/28 第 91 項：睡午覺（下午偶爾自己趴著睡，上班時段也可以）、上床睡覺（主人叫她去睡、她也想睡）。不在一般的隨機清單裡（weight 0）
  {
    id: 'nap',
    label: '睡午覺',
    emoji: '💤',
    minutes: [20, 45],
    hours: [12, 18],
    leave: ['好睏…本喵趴著瞇一下下，{min} 分鐘就好喵…', '眼皮好重…借桌子睡 {min} 分鐘，不准戳我喵…'],
    awayNote: '她趴在桌上睡著了，醒來才會看到訊息',
    weight: 0,
  },
  {
    id: 'sleep',
    label: '睡覺',
    emoji: '🛏️',
    minutes: [300, 540],
    hours: [21, 6],
    leave: ['那本喵先去睡囉…晚安喵～', '好啦好啦，本喵去床上躺平了，晚安喵…'],
    awayNote: '她睡得很熟，明天醒來才會看到訊息',
    weight: 0,
  },
];

/** 上床睡覺：睡到隔天早上 8:30～9:30（最少 1 小時、最多 10 小時） */
function sleepMinutes(now: number) {
  const d = new Date(now);
  const wake = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 8, 30).getTime() + Math.floor(Math.random() * 60) * 60_000;
  const target = wake > now + 60 * 60_000 ? wake : wake + 24 * 3600_000;
  return Math.max(60, Math.min(600, Math.round((target - now) / 60_000)));
}

/** 作息：多久該做一次（天）。沒列的就隨興 */
export const ROUTINE: Record<string, { everyDays: number; note: string }> = {
  bath: { everyDays: 1, note: '每天洗' },
  laundry: { everyDays: 2, note: '兩天左右晾一次' },
  report: { everyDays: 2, note: '觀測報告兩天左右寫一次' },
};

/** 她自己說的事 → 對應到內建的事（「泡澡」也是洗澡） */
const ALIASES: Array<[RegExp, string]> = [
  [/午睡|午覺|小睡|瞇一下|打盹|趴著睡/, 'nap'],
  [/睡覺|去睡|上床|就寢|睡了/, 'sleep'],
  [/澡|淋浴|洗香香/, 'bath'],
  [/宵夜|便利商店|超商|全家|7-?11|買吃的|買點心|買飲料/, 'snack-run'],
  [/晾|收衣|洗衣/, 'laundry'],
  [/吹頭|吹乾頭/, 'hair'],
  [/觀測報告|寫報告/, 'report'],
  [/電話/, 'phone'],
];

export interface BusyPlanItem {
  activity: string;
  label: string;
  /** "22:30"（00:00～04:59 算當晚的深夜） */
  at: string;
  minutes: number;
  status: 'todo' | 'nudged' | 'done' | 'skipped';
  /** 正在陪主人（散步…）→ 延到這個時間再看 */
  snoozeUntil?: number;
}

export interface BusyState {
  current: null | {
    activity: string;
    label: string;
    emoji: string;
    startAt: number;
    endAt: number;
    awayNote: string;
    manual: boolean;
    /** 她自己決定去的（聊天裡說要去、或照自己的作息） */
    self?: boolean;
    /** 出發時說的話（回來時要接得上） */
    leaveText?: string;
    /** 出發前的對話（回來時要接得上，例如答應帶的東西） */
    context?: string;
  };
  /** 她說了要去，回覆送出後再出發（這段時間主人說話，她就先不走） */
  pending: null | {
    activity: string;
    label: string;
    emoji: string;
    awayNote: string;
    minutes: number;
    at: number;
    via: string;
    leaveText?: string;
    context?: string;
  };
  /** 要出發的時候主人又說話了 → 先沒走 */
  interrupted: null | { label: string; at: number };
  /** 主人在她不在時傳的訊息 */
  missed: Array<{ text: string; at: number }>;
  /** 最近做完的（給聊天提示詞：「你剛剛去洗澡了」） */
  last: null | { label: string; startAt: number; endAt: number; note?: string };
  history: Array<{ date: string; activity: string; startAt: number; manual: boolean; self?: boolean; offscreen?: boolean }>;
  /** 每件事最後一次做的時間（作息用） */
  lastDone: Record<string, number>;
  /** 她今晚的打算 */
  plan: null | { day: string; items: BusyPlanItem[]; madeAt: number };
  /** 12/1：她正在陪主人做事（散步、吃飯…）→ 這段時間不自己跑開 */
  together: null | { what: string; until: number };
  autoEnabled: boolean;
}

export interface BusyDeps {
  /** 主人現在是不是下班在家（不在上班時段）、她醒著、沒有在值夜 */
  masterOffWork: (now: number) => boolean;
  /** 主人最後一次跟她聊天的時間 */
  lastChatAt: () => number;
  log?: (m: string) => void;
}

const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
/** 她的一天從早上 5 點算起（半夜一點洗澡算前一天的） */
export const routineDay = (ms: number) => dayKey(ms - 5 * 3600 * 1000);
const inHours = (h: number, [a, b]: [number, number]) => (a <= b ? h >= a && h < b : h >= a || h < b);
const rand = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
const hm = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** 把「22:30」換成這個作息日的時間點 */
export function planTime(day: string, at: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(at || '').trim());
  if (!m) return NaN;
  const [y, mo, d] = day.split('-').map(Number);
  const h = Number(m[1]);
  const t = new Date(y, mo - 1, d, h, Number(m[2])).getTime();
  return h < 5 ? t + 24 * 3600 * 1000 : t;
}

type Resolved = { id: string; label: string; emoji: string; awayNote: string; minutes: [number, number]; leave: string[] };

export function createBusy(dataDir: string, deps: BusyDeps) {
  const file = path.join(dataDir, 'world', 'busy.json');
  const log = deps.log || console.log;
  let st: BusyState = { current: null, pending: null, interrupted: null, missed: [], last: null, history: [], lastDone: {}, plan: null, together: null, autoEnabled: true };
  try {
    if (fs.existsSync(file)) st = { ...st, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch {
    // 從頭開始
  }
  st.lastDone = st.lastDone || {};
  // 舊資料：從歷史補上「最後一次做」
  for (const h of st.history || []) if (!st.lastDone[h.activity] || st.lastDone[h.activity] < h.startAt) st.lastDone[h.activity] = h.startAt;

  const save = () => {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      st.history = st.history.slice(-120);
      st.missed = st.missed.slice(-20);
      fs.writeFileSync(file, JSON.stringify(st, null, 2));
    } catch (err: any) {
      log(`[忙碌] 儲存失敗：${err?.message}`);
    }
  };
  const envNum = (k: string, d: number) => {
    const v = Number(process.env[k]);
    return Number.isFinite(v) && v >= 0 && process.env[k] !== undefined && process.env[k] !== '' ? v : d;
  };
  const perDay = () => envNum('BUSY_PER_DAY', 2);
  const selfPerDay = () => envNum('BUSY_SELF_PER_DAY', 6);
  /** 自動擲骰子去的次數（不含主人按的、她自己決定的） */
  const todayCount = (now = Date.now()) => st.history.filter((h) => h.date === dayKey(now) && !h.manual && !h.self).length;
  const selfCount = (now = Date.now()) => st.history.filter((h) => h.date === dayKey(now) && h.self && !h.offscreen).length;

  function isBusy(now = Date.now()) {
    return !!st.current && now < st.current.endAt;
  }

  /** 內建的事 or 她自己說的事 */
  function resolve(o: { activity?: string; label?: string; emoji?: string; awayNote?: string }): Resolved | null {
    const raw = String(o.activity || '').trim();
    const label = String(o.label || '').trim().slice(0, 20);
    let a = BUSY_ACTIVITIES.find((x) => x.id === raw);
    if (!a) {
      const hit = ALIASES.find(([re]) => re.test(`${label} ${raw}`));
      if (hit) a = BUSY_ACTIVITIES.find((x) => x.id === hit[1]);
    }
    if (a) return { id: a.id, label: a.label, emoji: a.emoji, awayNote: String(o.awayNote || '').trim().slice(0, 40) || a.awayNote, minutes: a.minutes, leave: a.leave };
    const name = label || (raw && raw !== 'custom' ? raw.slice(0, 20) : '');
    if (!name) return null;
    return {
      id: 'custom',
      label: name,
      emoji: String(o.emoji || '').trim().slice(0, 4) || '🚶',
      awayNote: String(o.awayNote || '').trim().slice(0, 40) || `她去${name}了，回來才會看到訊息`,
      minutes: [5, 20],
      leave: [`我去${name}一下，{min} 分鐘左右回來喵！`],
    };
  }

  function planItems(now: number) {
    return st.plan && st.plan.day === routineDay(now) ? st.plan.items : [];
  }

  /** 選一件現在可以做的事（自動擲骰子用） */
  function pick(now: number, id?: string): BusyActivity | null {
    const h = new Date(now).getHours();
    if (id) return BUSY_ACTIVITIES.find((a) => a.id === id) || null;
    // 今晚已經打算好的事，留給打算的時間
    const planned = new Set(planItems(now).filter((i) => i.status === 'todo' || i.status === 'nudged').map((i) => i.activity));
    const pool = BUSY_ACTIVITIES.filter((a) => inHours(h, a.hours) && !planned.has(a.id));
    if (!pool.length) return null;
    // 剛洗完澡比較會去吹頭髮；今天做過的事比較不會再做
    const doneToday = new Set(st.history.filter((x) => x.date === dayKey(now)).map((x) => x.activity));
    const justBathed = st.last && /洗澡/.test(st.last.label) && now - st.last.endAt < 15 * 60 * 1000;
    const weights = pool.map((a) => (a.id === 'hair' && justBathed ? 8 : doneToday.has(a.id) ? a.weight * 0.2 : a.id === 'hair' ? 0 : a.weight));
    const total = weights.reduce((x, y) => x + y, 0);
    if (total <= 0) return null;
    let r = Math.random() * total;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) return pool[i];
    }
    return pool[pool.length - 1];
  }

  function markPlanDone(activity: string, now: number) {
    const it = planItems(now).find((i) => i.activity === activity && (i.status === 'todo' || i.status === 'nudged'));
    if (it) it.status = 'done';
  }

  /** 出發（回傳出發時說的話）；manual = 主人按的；self = 她自己決定的 */
  function start(
    opts: { activity?: string; label?: string; emoji?: string; awayNote?: string; minutes?: number; manual?: boolean; self?: boolean; leaveText?: string; context?: string } = {},
    now = Date.now()
  ) {
    if (isBusy(now)) return null;
    let a: Resolved | null;
    if (opts.activity || opts.label) a = resolve(opts);
    else {
      const p = pick(now);
      a = p ? { id: p.id, label: p.label, emoji: p.emoji, awayNote: p.awayNote, minutes: p.minutes, leave: p.leave } : null;
    }
    if (!a) return null;
    const min =
      a.id === 'sleep'
        ? Math.max(1, Math.min(600, Math.round(opts.minutes || sleepMinutes(now))))
        : Math.max(1, Math.min(120, Math.round(opts.minutes || rand(a.minutes[0], a.minutes[1]))));
    const line = a.leave[Math.floor(Math.random() * a.leave.length)].replace('{min}', String(min));
    st.current = {
      activity: a.id,
      label: a.label,
      emoji: a.emoji,
      startAt: now,
      endAt: now + min * 60 * 1000,
      awayNote: a.awayNote,
      manual: !!opts.manual,
      self: !!opts.self,
      leaveText: (opts.leaveText || line).slice(0, 300),
      context: opts.context ? opts.context.slice(-1500) : undefined,
    };
    st.pending = null;
    st.interrupted = null;
    st.missed = [];
    st.history.push({ date: dayKey(now), activity: a.id, startAt: now, manual: !!opts.manual, self: !!opts.self });
    if (a.id !== 'custom') st.lastDone[a.id] = now;
    markPlanDone(a.id, now);
    save();
    log(`[忙碌] 她去${a.label}了（${min} 分鐘${opts.self ? '，她自己決定的' : opts.manual ? '，主人叫的' : ''}）`);
    return { line, current: st.current };
  }

  /** 她在聊天裡說要去 → 回覆送出 delayMs 後才真的出發 */
  function plan(
    o: { activity?: string; label?: string; emoji?: string; awayNote?: string; minutes?: number; via?: string; context?: string; leaveText?: string },
    delayMs = 25_000,
    now = Date.now()
  ): { ok: true; label: string; minutes: number; at: number } | { ok: false; reason: string } {
    if (isBusy(now)) return { ok: false, reason: `你現在已經在${st.current?.label}了` };
    if (st.pending && now - st.pending.at < 60_000) return { ok: false, reason: `你已經說好要去${st.pending.label}了` };
    if (selfCount(now) >= selfPerDay()) return { ok: false, reason: `今天已經自己跑開 ${selfCount(now)} 次了，先陪主人吧（可以跟主人說晚點再去）` };
    const a = resolve(o);
    if (!a) return { ok: false, reason: '沒說要去做什麼' };
    // 上床睡覺不看她說幾分鐘，一律睡到隔天早上
    const minutes = a.id === 'sleep' ? sleepMinutes(now) : Math.max(3, Math.min(a.id === 'custom' ? 60 : 120, Math.round(Number(o.minutes) || rand(a.minutes[0], a.minutes[1]))));
    st.pending = { activity: a.id, label: a.label, emoji: a.emoji, awayNote: a.awayNote, minutes, at: now + delayMs, via: o.via || 'desktop', leaveText: o.leaveText, context: o.context };
    st.interrupted = null;
    save();
    log(`[忙碌] 她說要去${a.label}（${minutes} 分鐘），${Math.round(delayMs / 1000)} 秒後出發`);
    return { ok: true, label: a.label, minutes, at: st.pending.at };
  }

  function hasPending() {
    return !!st.pending;
  }

  /** 回覆送出後補上她說了什麼（回來時接得上） */
  function notePendingReply(text: string) {
    if (st.pending && !st.pending.leaveText) {
      st.pending.leaveText = String(text || '').slice(0, 300);
      save();
    }
  }

  /** 出發前主人又說話了 → 先不走，讓她自己決定 */
  function cancelPending(now = Date.now()) {
    const p = st.pending;
    if (!p) return null;
    st.pending = null;
    st.interrupted = { label: p.label, at: now };
    save();
    log(`[忙碌] 她正要去${p.label}，主人又說話了 → 先不走`);
    return p.label;
  }

  /** 時間到 → 真的出發 */
  function commitPending(now = Date.now()) {
    const p = st.pending;
    if (!p || now < p.at) return null;
    st.pending = null;
    if (isBusy(now)) {
      save();
      return null;
    }
    return start({ activity: p.activity, label: p.label, emoji: p.emoji, awayNote: p.awayNote, minutes: p.minutes, self: true, leaveText: p.leaveText, context: p.context }, now);
  }

  /** 自動：該不該去忙（每 15 分鐘問一次） */
  function shouldAutoStart(now = Date.now()) {
    if (!st.autoEnabled || isBusy(now) || st.pending) return false;
    if (todayCount(now) >= perDay()) return false;
    if (!deps.masterOffWork(now)) return false;
    if (now - deps.lastChatAt() < 3 * 60 * 1000) return false; // 正在聊天，不跑掉
    // 上一件做完 40 分鐘內不再去（剛洗完澡去吹頭髮例外）
    const justBathed = st.last && /洗澡/.test(st.last.label) && now - st.last.endAt < 15 * 60 * 1000;
    if (st.last && now - st.last.endAt < 40 * 60 * 1000 && !justBathed) return false;
    return Math.random() < (justBathed ? 0.6 : 0.12);
  }

  /** 12/28 第 91 項：下午要不要趴在桌上睡午覺（每 15 分鐘問一次；累了比較容易；一天最多一次） */
  function shouldAutoNap(now = Date.now(), tired = false) {
    if (!st.autoEnabled || isBusy(now) || st.pending) return false;
    const h = new Date(now).getHours();
    if (h < 12 || h >= 18) return false;
    if (st.history.some((x) => x.date === dayKey(now) && x.activity === 'nap')) return false;
    if (now - deps.lastChatAt() < 10 * 60 * 1000) return false; // 剛聊過，不睡
    if (st.last && now - st.last.endAt < 40 * 60 * 1000) return false;
    return Math.random() < (tired ? 0.2 : 0.06);
  }

  /** 主人在她不在時傳了訊息 */
  function noteMissed(text: string, now = Date.now()) {
    st.missed.push({ text: String(text || '').slice(0, 300), at: now });
    save();
  }

  /** 時間到了 → 回來（回傳這次做了什麼、錯過的訊息）；還沒到回傳 null。force = 提早回來 */
  function finishIfDue(now = Date.now(), force = false) {
    const c = st.current;
    if (!c || (!force && now < c.endAt)) return null;
    const missed = st.missed;
    st.last = { label: c.label, startAt: c.startAt, endAt: Math.min(now, c.endAt) };
    st.current = null;
    st.missed = [];
    save();
    log(`[忙碌] ${c.label}完回來了${missed.length ? `（不在時主人傳了 ${missed.length} 則）` : ''}`);
    return { activity: c, missed };
  }

  /** 回來時說了什麼（之後聊天要一致） */
  function setLastNote(text: string) {
    if (st.last) {
      st.last.note = String(text || '').slice(0, 200);
      save();
    }
  }

  function setAutoEnabled(on: boolean) {
    st.autoEnabled = on;
    save();
  }

  // ── 作息 ──

  /** 每件該固定做的事：上次什麼時候、是不是該做了 */
  function routineStatus(now = Date.now()) {
    const today = routineDay(now);
    return Object.entries(ROUTINE).map(([id, r]) => {
      const a = BUSY_ACTIVITIES.find((x) => x.id === id)!;
      const last = st.lastDone[id] || 0;
      const days = last ? Math.round((new Date(today).getTime() - new Date(routineDay(last)).getTime()) / 86400000) : 99;
      return { id, label: a.label, last, days, due: days >= r.everyDays, everyDays: r.everyDays, note: r.note, hours: a.hours };
    });
  }

  function describeRoutine(now = Date.now()) {
    return routineStatus(now)
      .map((r) => `${r.label}：${r.last ? (r.days === 0 ? `今天做過了（${hm(r.last)}）` : `上次是 ${r.days} 天前`) : '最近沒紀錄'}${r.due ? '（該做了）' : ''}`)
      .join('；');
  }

  function hasPlanFor(now = Date.now()) {
    return !!st.plan && st.plan.day === routineDay(now);
  }

  function setPlan(items: Array<{ activity: string; at: string; minutes?: number }>, now = Date.now()) {
    const day = routineDay(now);
    const clean: BusyPlanItem[] = [];
    for (const it of items) {
      const a = BUSY_ACTIVITIES.find((x) => x.id === it.activity);
      if (!a || clean.some((c) => c.activity === a.id)) continue;
      if (!Number.isFinite(planTime(day, it.at))) continue;
      const min = Math.max(a.minutes[0], Math.min(a.minutes[1], Math.round(Number(it.minutes) || rand(a.minutes[0], a.minutes[1]))));
      clean.push({ activity: a.id, label: a.label, at: String(it.at).trim().padStart(5, '0'), minutes: min, status: 'todo' });
    }
    clean.sort((x, y) => planTime(day, x.at) - planTime(day, y.at));
    st.plan = { day, items: clean.slice(0, 5), madeAt: now };
    save();
    log(`[作息] 今晚的打算：${clean.map((i) => `${i.at} ${i.label}`).join('、') || '（沒有）'}`);
    return st.plan;
  }

  /** 到時間的打算（還沒做的第一件）；過了作息日就算了 */
  function duePlanItem(now = Date.now()) {
    if (!st.plan) return null;
    if (st.plan.day !== routineDay(now)) {
      let changed = false;
      for (const i of st.plan.items) if (i.status === 'todo' || i.status === 'nudged') ((i.status = 'skipped'), (changed = true));
      if (changed) save();
      return null;
    }
    return st.plan.items.find((i) => (i.status === 'todo' || i.status === 'nudged') && planTime(st.plan!.day, i.at) <= now && !(i.snoozeUntil && i.snoozeUntil > now)) || null;
  }

  /** 正在陪主人：這件事延後、這段時間不跑開 */
  function setTogether(what: string, until: number, item?: BusyPlanItem | null) {
    st.together = { what: String(what || '一起做事').slice(0, 20), until };
    if (item) item.snoozeUntil = until;
    save();
  }
  function isTogether(now = Date.now()) {
    return !!st.together && now < st.together.until;
  }

  function markPlan(item: BusyPlanItem, status: BusyPlanItem['status']) {
    item.status = status;
    save();
  }

  /** 主人不在電腦前（上班、睡了）的時候，她照打算自己做完了 */
  function doneOffscreen(item: BusyPlanItem, now = Date.now()) {
    item.status = 'done';
    st.lastDone[item.activity] = now;
    st.history.push({ date: dayKey(now), activity: item.activity, startAt: now, manual: false, self: true, offscreen: true });
    save();
    log(`[作息] 主人不在，她自己把「${item.label}」做完了`);
  }

  /** 給聊天提示詞 */
  function describeForChat(now = Date.now()): string {
    const out: string[] = [];
    if (isBusy(now) && st.current) return `【你現在正在${st.current.label}】（${hm(st.current.startAt)} 開始，預計 ${hm(st.current.endAt)} 回來）`;
    if (st.pending) out.push(`【你剛說要去${st.pending.label}】回覆送出後就出發（約 ${st.pending.minutes} 分鐘）。`);
    else if (st.interrupted && now - st.interrupted.at < 15 * 60 * 1000)
      out.push(`【你本來要去${st.interrupted.label}，出發前主人又傳了訊息，所以你還沒走】想照走就跟主人說一聲並用 step_away；想多陪一下、晚點再去也可以，自己決定。`);
    if (st.last && now - st.last.endAt < 40 * 60 * 1000) out.push(`【你剛剛去${st.last.label}了】（${hm(st.last.startAt)}～${hm(st.last.endAt)}），剛回來不久。${st.last.note ? `回來時你說：「${st.last.note}」` : ''}`);
    // 作息：只在晚上（她會做這些事的時段）提
    const h = new Date(now).getHours();
    if (h >= 17 || h < 3) {
      const items = planItems(now);
      const left = items.filter((i) => i.status === 'todo' || i.status === 'nudged');
      const together = isTogether(now) ? st.together : null;
      const nudge = together ? undefined : left.find((i) => planTime(st.plan!.day, i.at) <= now && !(i.snoozeUntil && i.snoozeUntil > now));
      const lines: string[] = [];
      if (together) lines.push(`你現在在陪主人${together.what}，今晚打算的事等你們結束再說，現在不用提。`);
      if (items.length) lines.push(`你今晚的打算：${items.map((i) => `${i.at} ${i.label}${i.status === 'done' ? '（做了）' : i.status === 'skipped' ? '（跳過）' : ''}`).join('、')}`);
      lines.push(`作息：${describeRoutine(now)}`);
      if (nudge)
        lines.push(
          `→ 差不多到你打算${nudge.label}的時間了。找個自然的空檔跟主人說一聲再用 step_away 去；主人正在講重要的事就晚一點，但今天別拖掉。`
        );
      out.push(`【你的作息】${lines.join('\n')}`);
    }
    return out.join('\n');
  }

  function snapshot(now = Date.now()) {
    return {
      busy: isBusy(now),
      current: isBusy(now) ? st.current : null,
      remainingSec: isBusy(now) && st.current ? Math.ceil((st.current.endAt - now) / 1000) : 0,
      missedCount: st.missed.length,
      autoEnabled: st.autoEnabled,
      perDay: perDay(),
      today: todayCount(now),
      selfToday: selfCount(now),
      pending: st.pending ? { label: st.pending.label, at: st.pending.at } : null,
      plan: hasPlanFor(now) ? st.plan : null,
      activities: BUSY_ACTIVITIES.map((a) => ({ id: a.id, label: a.label, emoji: a.emoji })),
    };
  }

  return {
    isBusy,
    shouldAutoNap,
    start,
    plan,
    hasPending,
    notePendingReply,
    cancelPending,
    commitPending,
    shouldAutoStart,
    noteMissed,
    finishIfDue,
    setLastNote,
    setAutoEnabled,
    routineStatus,
    describeRoutine,
    hasPlanFor,
    setTogether,
    isTogether,
    setPlan,
    duePlanItem,
    markPlan,
    doneOffscreen,
    describeForChat,
    snapshot,
  };
}

export type Busy = ReturnType<typeof createBusy>;

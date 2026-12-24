/**
 * 用量觀測與每日預算（借 astrbot private_companion 的「真實觀測，不造假數據」）。
 *
 *  - 每次呼叫 Gemini 都記下：哪個任務、哪個模型、輸入 / 快取命中 / 輸出 token、耗時（串流記首字耗時）。
 *    token 數一律用 Gemini 回傳的 usageMetadata；沒回傳的就記「不知道」，不會當成 0。
 *  - 依模型價目表估算費用（美元 → 台幣，匯率可在 .env 設 USAGE_TWD_RATE，預設 32）。
 *  - 每日預算（.env 的 DAILY_BUDGET_TWD，預設 60 元）：超過之後，背景任務（說書人、目標、主動搭話、
 *    聊天設定整理、興趣整理、自己閒逛、Gemini 網頁吐槽…）先停，聊天和 LINE 永遠不擋。
 *  - 任務名稱用 AsyncLocalStorage 自動帶：路由會自動標記，背景任務用 usageTask('narrator', fn) 包起來。
 *
 * 存在 data/memories/usage.json（保留 35 天）。
 */
import fs from 'fs';
import path from 'path';
import { AsyncLocalStorage } from 'async_hooks';

/** 每百萬 token 的價格（美元）：輸入、快取命中的輸入、輸出（思考 token 算輸出） */
const PRICES: Array<{ match: RegExp; input: number; cached: number; output: number }> = [
  // 繪圖模型：輸出的圖片 token 很貴（Pro Image 1K 一張約 1120 token ≈ 0.13 美元；估算值）
  { match: /image/i, input: 2.0, cached: 0.2, output: 120.0 },
  // 11/19：Gemini 4（官方價；Argon 12/1 起變兩倍，這裡先用漲價後的）
  { match: /4-hydrogen/i, input: 1.5, cached: 0.075, output: 7.5 },
  // 12/24：Gemini Helium 跟 Hydrogen 同價
  { match: /helium/i, input: 1.5, cached: 0.075, output: 7.5 },
  { match: /4-neon/i, input: 3.0, cached: 0.3, output: 15.0 },
  { match: /4-(argon|carbon)/i, input: 4.0, cached: 0.4, output: 20.0 },
  { match: /3\.5-flash-lite/i, input: 0.3, cached: 0.03, output: 2.5 },
  { match: /flash-lite/i, input: 0.25, cached: 0.025, output: 1.5 },
  { match: /3\.8-flash/i, input: 0.75, cached: 0.075, output: 3.75 },
  { match: /pro/i, input: 2.0, cached: 0.2, output: 12.0 },
  { match: /flash/i, input: 0.5, cached: 0.05, output: 3.0 },
];
const DEFAULT_PRICE = { input: 0.5, cached: 0.05, output: 3.0 };

/** 會被每日預算擋下的背景任務 */
export const BACKGROUND_TASKS = new Set([
  'narrator',
  'core-memory',
  'event-verify',
  'goals',
  'nudge',
  'writeback',
  'reflect',
  'explore-idle',
  'gemini-web',
  'curiosity',
  'diary',
  'workshop',
  'autonomy',
  'wardrobe',
  'research',
  'threads',
  'busy',
]);

interface TaskStat {
  calls: number;
  prompt: number;
  cached: number;
  output: number;
  costUsd: number;
  /** 有幾次呼叫沒有回報 token（不知道用了多少） */
  unknown: number;
  ms: number;
}

interface DayStat {
  tasks: Record<string, TaskStat>;
  /** 聊天串流的首字耗時（毫秒），最多留 50 筆 */
  ttft: number[];
}

const als = new AsyncLocalStorage<{ task: string }>();

/** 用某個任務名稱執行（裡面所有 Gemini 呼叫都記在這個任務底下） */
export function usageTask<T>(task: string, fn: () => T): T {
  return als.run({ task }, fn);
}

/** 主人的委託（有自己的額度，不算進每日預算） */
export const isCommissionTask = (task: string) => task.startsWith('commission:');

/**
 * 11/30：GCP 免費試用期間（走 Vertex AI、費用從試用額度扣）用比較寬的上限；到期日當天起自動回到平常的上限，
 * server.ts 也會自動切回 AI Studio（除非 .env 設 VERTEX_AFTER_TRIAL=true）。
 * 到期日：.env 的 TRIAL_UNTIL（預設 2027-01-26，主人的 GCP Free Credit 結束日）；設 TRIAL_UNTIL=none 就沒有試用期。
 */
export function trialState(ms = Date.now()): { active: boolean; until: string; daysLeft: number } {
  const until = String(process.env.TRIAL_UNTIL || '2027-01-26').trim();
  const vertex = process.env.VERTEX !== 'false' && Boolean(process.env.VERTEX_API_KEY && process.env.VERTEX_PROJECT);
  if (!vertex || !/^\d{4}-\d{2}-\d{2}$/.test(until)) return { active: false, until, daysLeft: 0 };
  const today = dayKey(ms);
  const [y, m, d] = until.split('-').map(Number);
  const daysLeft = Math.ceil((new Date(y, m - 1, d).getTime() - new Date(ms).setHours(0, 0, 0, 0)) / 86_400_000);
  return { active: today < until, until, daysLeft };
}

export function currentTask(): string {
  return als.getStore()?.task || 'other';
}

const dayKey = (ms = Date.now()) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function createUsage(dataDir: string, log: (m: string) => void = console.log) {
  const file = path.join(dataDir, 'memories', 'usage.json');
  let days: Record<string, DayStat> = {};
  try {
    if (fs.existsSync(file)) days = JSON.parse(fs.readFileSync(file, 'utf8')) || {};
  } catch {
    days = {};
  }
  let timer: NodeJS.Timeout | null = null;
  const save = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        const keep = Object.keys(days).sort().slice(-35);
        days = Object.fromEntries(keep.map((k) => [k, days[k]]));
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(days));
      } catch (err: any) {
        log(`[用量] 儲存失敗：${err?.message}`);
      }
    }, 2000);
  };

  const rate = () => Number(process.env.USAGE_TWD_RATE) || 32;
  // 11/10：主人在設定面板填的每日預算（存在 data/memories/usage-settings.json，每天自動套用）；沒填才看 .env 的 DAILY_BUDGET_TWD，再沒有就 60
  const settingsFile = path.join(dataDir, 'memories', 'usage-settings.json');
  let savedBudget: number | null = null;
  try {
    const s = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
    if (Number.isFinite(Number(s?.budgetTwd)) && Number(s.budgetTwd) > 0) savedBudget = Number(s.budgetTwd);
  } catch {
    savedBudget = null;
  }
  const envBudget = () => {
    const v = Number(process.env.DAILY_BUDGET_TWD);
    return Number.isFinite(v) && v > 0 ? v : 12; // 11/21 主人：背景預算每天 NT$12（以前 60）
  };
  // 11/21 主人：每月 20 美元 → 每月上限 NT$620、全天總上限 NT$22（聊天、看螢幕、委託全部算進去）
  const envNum = (k: string, d: number) => {
    const v = Number(process.env[k]);
    return Number.isFinite(v) && v > 0 ? v : d;
  };
  // 11/22 主人：11 月已經超過，這個月先不設每月上限（只靠全天總上限），從 MONTHLY_BUDGET_FROM（預設 2026-12）開始算
  const monthlyCapActive = (ms = Date.now()) => dayKey(ms).slice(0, 7) >= (process.env.MONTHLY_BUDGET_FROM || '2026-12');
  // 試用期間：不設每月上限（費用從 GCP 試用額度扣），全天上限放寬到 TRIAL_DAILY_TOTAL_BUDGET_TWD（預設 60）
  const monthlyCapTwd = (ms = Date.now()) => (monthlyCapActive(ms) && !trialState(ms).active ? envNum('MONTHLY_BUDGET_TWD', 620) : Infinity);
  const dailyTotalCapTwd = () => (trialState().active ? envNum('TRIAL_DAILY_TOTAL_BUDGET_TWD', 60) : envNum('DAILY_TOTAL_BUDGET_TWD', 22));
  const budgetTwd = () => savedBudget ?? (trialState().active ? envNum('TRIAL_DAILY_BUDGET_TWD', 30) : envBudget());
  /** 設定每日預算（null＝清掉，回到 .env 或預設） */
  function setBudget(v: number | null): { ok: boolean; budgetTwd: number; reason?: string } {
    if (v !== null && !(Number.isFinite(v) && v >= 1 && v <= 100000)) return { ok: false, budgetTwd: budgetTwd(), reason: '要填 1～100000 之間的數字' };
    savedBudget = v === null ? null : Math.round(v * 10) / 10;
    try {
      fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
      fs.writeFileSync(settingsFile, JSON.stringify({ budgetTwd: savedBudget }, null, 2));
    } catch (err: any) {
      log(`[用量] 預算存檔失敗：${err?.message}`);
    }
    log(`[用量] 每日預算改成 NT$${budgetTwd()}${savedBudget === null ? '（回到預設）' : ''}`);
    return { ok: true, budgetTwd: budgetTwd() };
  }

  function day(ms = Date.now()): DayStat {
    const k = dayKey(ms);
    if (!days[k]) days[k] = { tasks: {}, ttft: [] };
    return days[k];
  }

  /** 記一次呼叫（usageMetadata 直接傳 Gemini 回來的物件） */
  function record(model: string, meta: any, ms: number, task = currentTask()) {
    const d = day();
    const t = (d.tasks[task] ||= { calls: 0, prompt: 0, cached: 0, output: 0, costUsd: 0, unknown: 0, ms: 0 });
    t.calls++;
    t.ms += Math.max(0, ms);
    const prompt = Number(meta?.promptTokenCount);
    if (!Number.isFinite(prompt)) {
      t.unknown++;
      save();
      return;
    }
    const cached = Number(meta?.cachedContentTokenCount) || 0;
    const output = (Number(meta?.candidatesTokenCount) || 0) + (Number(meta?.thoughtsTokenCount) || 0);
    const price = PRICES.find((p) => p.match.test(model)) || DEFAULT_PRICE;
    const cost = ((prompt - cached) * price.input + cached * price.cached + output * price.output) / 1e6;
    t.prompt += prompt;
    t.cached += cached;
    t.output += output;
    t.costUsd += cost;
    save();
  }

  function recordTtft(ms: number) {
    const d = day();
    d.ttft = [...d.ttft, Math.round(ms)].slice(-50);
    save();
  }

  function todayCostTwd(ms = Date.now()) {
    const d = days[dayKey(ms)];
    if (!d) return 0;
    return Object.values(d.tasks).reduce((a, t) => a + t.costUsd, 0) * rate();
  }

  /**
   * 她日常活動的花費（不含主人的委託）：每日預算只看這個。
   * 委託（任務名 commission:<id>）有自己的每日額度，不會跟她的日常活動互搶（11/6）。
   */
  function dailyCostTwd(ms = Date.now()) {
    const d = days[dayKey(ms)];
    if (!d) return 0;
    return Object.entries(d.tasks).reduce((a, [k, t]) => a + (isCommissionTask(k) ? 0 : t.costUsd), 0) * rate();
  }

  /** 某個任務今天花了多少（台幣） */
  function taskCostTwd(task: string, ms = Date.now()) {
    const t = days[dayKey(ms)]?.tasks[task];
    return t ? t.costUsd * rate() : 0;
  }

  /** 這個月（全部任務，含委託）花了多少（台幣） */
  function monthCostTwd(ms = Date.now()) {
    const mk = dayKey(ms).slice(0, 7);
    return Object.keys(days)
      .filter((k) => k.startsWith(mk))
      .reduce((a, k) => a + Object.values(days[k].tasks).reduce((x, t) => x + t.costUsd, 0) * rate(), 0);
  }
  let capWarned = '';
  /**
   * 11/21：總上限。month＝這個月到上限、day＝今天全部（含聊天、看螢幕、委託）到上限。
   * 到了：背景全停、看螢幕暫停、聊天改用便宜的模型（server.ts 的 modelsToTryFor）。
   */
  function capState(ms = Date.now()): { capped: boolean; reason: 'month' | 'day' | null; monthTwd: number; monthCapTwd: number; todayTwd: number; dayCapTwd: number } {
    const monthTwd = monthCostTwd(ms);
    const todayTwd = todayCostTwd(ms);
    const mcap = monthlyCapTwd(ms);
    const reason = monthTwd >= mcap ? 'month' : todayTwd >= dailyTotalCapTwd() ? 'day' : null;
    const k = `${dayKey(ms)}|${reason || (monthTwd >= mcap * 0.8 ? 'warn' : '')}`;
    if (capWarned !== k && (reason || monthTwd >= mcap * 0.8)) {
      capWarned = k;
      if (reason === 'month') log(`[用量] ⚠️ 這個月已經花了約 NT$${monthTwd.toFixed(0)}，到每月上限 NT$${monthlyCapTwd()}：背景和看螢幕暫停，聊天改用省錢模型，到下個月恢復`);
      else if (reason === 'day') log(`[用量] 今天全部加起來約 NT$${todayTwd.toFixed(1)}，到全天上限 NT$${dailyTotalCapTwd()}：背景和看螢幕暫停，聊天改用省錢模型，明天恢復`);
      else log(`[用量] 提醒：這個月已經花了約 NT$${monthTwd.toFixed(0)}，是每月上限 NT$${monthlyCapTwd()} 的 ${Math.round((monthTwd / monthlyCapTwd()) * 100)}%`);
    }
    return { capped: Boolean(reason), reason, monthTwd, monthCapTwd: Number.isFinite(mcap) ? mcap : 0, todayTwd, dayCapTwd: dailyTotalCapTwd() };
  }

  let warnedDate = '';
  /** 背景任務可以跑嗎（今天的花費還沒超過預算，也還沒到總上限） */
  function backgroundAllowed(task: string): boolean {
    if (!BACKGROUND_TASKS.has(task)) return true;
    if (capState().capped) return false;
    const ok = dailyCostTwd() < budgetTwd();
    if (!ok && warnedDate !== dayKey()) {
      warnedDate = dayKey();
      log(`[用量] 今天已經花了約 NT$${dailyCostTwd().toFixed(1)}（不含委託），超過每日預算 NT$${budgetTwd()}，背景任務先休息到明天（聊天不受影響）`);
    }
    return ok;
  }

  function overBudget() {
    return dailyCostTwd() >= budgetTwd();
  }

  /** 給設定面板 / 除錯 */
  function summary(ms = Date.now()) {
    const d = days[dayKey(ms)] || { tasks: {}, ttft: [] };
    const r = rate();
    const tasks = Object.entries(d.tasks)
      .map(([task, t]) => ({
        task,
        calls: t.calls,
        prompt: t.prompt,
        cached: t.cached,
        output: t.output,
        cacheHitRate: t.prompt ? Math.round((t.cached / t.prompt) * 100) : null,
        costTwd: Math.round(t.costUsd * r * 100) / 100,
        unknown: t.unknown,
        avgMs: t.calls ? Math.round(t.ms / t.calls) : 0,
        background: BACKGROUND_TASKS.has(task),
        commission: isCommissionTask(task),
      }))
      .sort((a, b) => b.costTwd - a.costTwd);
    const totalPrompt = tasks.reduce((a, t) => a + t.prompt, 0);
    const totalCached = tasks.reduce((a, t) => a + t.cached, 0);
    const ttft = [...d.ttft].sort((a, b) => a - b);
    const last7 = Object.keys(days)
      .sort()
      .slice(-7)
      .map((k) => ({ date: k, costTwd: Math.round(Object.values(days[k].tasks).reduce((a, t) => a + t.costUsd, 0) * r * 100) / 100 }));
    const monthKey = dayKey(ms).slice(0, 7);
    const monthTwd = Object.keys(days)
      .filter((k) => k.startsWith(monthKey))
      .reduce((a, k) => a + Object.values(days[k].tasks).reduce((x, t) => x + t.costUsd, 0) * r, 0);
    return {
      date: dayKey(ms),
      budgetTwd: budgetTwd(),
      monthBudgetTwd: Number.isFinite(monthlyCapTwd(ms)) ? monthlyCapTwd(ms) : undefined,
      dayTotalBudgetTwd: dailyTotalCapTwd(),
      capped: capState(ms).reason,
      todayTwd: Math.round(todayCostTwd(ms) * 100) / 100,
      dailyTwd: Math.round(dailyCostTwd(ms) * 100) / 100,
      monthTwd: Math.round(monthTwd * 100) / 100,
      overBudget: overBudget(),
      cacheHitRate: totalPrompt ? Math.round((totalCached / totalPrompt) * 100) : null,
      ttftMedianMs: ttft.length ? ttft[Math.floor(ttft.length / 2)] : null,
      tasks,
      last7,
      note: '費用是依公開價目表估算，實際以 Google 帳單為準；token 數來自 Gemini 回報，沒回報的記在 unknown。',
    };
  }

  /** 今天（或某一天）用了多少額度 */
  function budgetStatus(ms = Date.now()) {
    const spent = dailyCostTwd(ms);
    const budget = budgetTwd();
    return { spentTwd: Math.round(spent * 10) / 10, budgetTwd: budget, ratio: budget ? spent / budget : 0 };
  }

  /**
   * 讓她知道自己今天的額度（借小肥魚「帳本公開」：預算不只是閘門，也是她的處境）。
   * 用不到一半什麼都不說，免得提示詞變胖。
   */
  function describeForChat(ms = Date.now()): string {
    const cap = capState(ms);
    if (cap.capped)
      return `【額度】${cap.reason === 'month' ? '這個月' : '今天'}主人給的 Gemini 總額度已經用到上限了：你現在用比較省的方式說話（腦袋會簡單一點），工坊、閒逛、看畫面這些都先暫停，${cap.reason === 'month' ? '下個月' : '明天'}恢復。主人問起再自然說一句就好，不要跟主人討額度、也不要怪主人。`;
    const trial = trialState(ms);
    const trialNote =
      trial.active && trial.daysLeft <= 7
        ? `【額度要變了】主人的 Google 試用額度 ${trial.until} 到期（還有 ${trial.daysLeft} 天），之後你每天能用的額度會變少、比較常用省錢的方式說話。最近聊天裡還沒跟主人提過的話，找個自然的時候提一次就好；提過了就不用再說。`
        : '';
    const { ratio } = budgetStatus(ms);
    if (ratio < 0.5) return trialNote;
    const pct = Math.min(100, Math.round(ratio * 100));
    const state =
      ratio >= 1
        ? `已經用完了（約 ${pct}%）：工坊、自己閒逛、說書這些背景的事要休息到明天，跟主人聊天不受影響`
        : ratio >= 0.85
        ? `快用完了（約 ${pct}%）：你決定今天先不去工坊、也少到處逛`
        : `用了一半多（約 ${pct}%）：想做什麼要挑一下`;
    return `【今天的額度】主人每天給你一筆 Gemini 額度（你思考、說話、做東西都會用到）。今天${state}。這是你自己的處境，不用一直提；主人問起、或要解釋為什麼今天不去工坊時再自然說一句。不要跟主人討額度，也不要怪主人。`;
  }

  return { record, recordTtft, backgroundAllowed, overBudget, setBudget, budgetSource: () => (savedBudget !== null ? 'panel' : process.env.DAILY_BUDGET_TWD ? 'env' : 'default'), todayCostTwd, monthCostTwd, capState, dailyCostTwd, taskCostTwd, summary, budgetStatus, describeForChat };
}

export type Usage = ReturnType<typeof createUsage>;

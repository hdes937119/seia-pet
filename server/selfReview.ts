/**
 * 12/3 改自己的程式：先檢查、核心要審查（工坊 2.0 第二期；主人 12/1 決定）。
 *
 * 以前工坊裡的 /mnt/self 直接可寫地掛著真的桌寵專案，助手一改就生效。現在：
 * - 開工前（selfAccess.before）：真的專案唯讀掛在 /mnt/self-live；複製一份到工坊（~/workshop/selfstage/cur），掛到 /mnt/self 給助手改。
 * - 做完（selfAccess.after）：工坊裡比對副本改了什麼、跑她寫的測試 .seia-selftest/run.sh，把改動印回來（scripts/self/selfstage.mjs）。
 * - 這裡（Windows 那邊）：
 *   1. 原本的檔案在這段時間被別人改過 → 不收（要她重做）。
 *   2. 碰到正在等審查的檔案 → 不收。
 *   3. 她的測試沒過或沒寫 → 不收。
 *   4. 型別檢查：在暫存資料夾放「現在的專案＋她的改動」跑 tsc，只看新多出來的錯誤 → 有就不收。
 *   5. 只動到她自己的地方（OWN_RE：public/mine、src/mine、public/pet）→ 直接套用（先備份，記在 self-edits.jsonl，可用回溯 bat）。
 *   6. 動到其他檔案（核心）→ 放進 data/self-review/<id>/ 等審查：主人開 Claude 的對話說「審查」，Claude 寫 decision.json，
 *      桌寵每 30 秒看一次：approve → 重新檢查衝突和型別後套用；changes／reject → 把意見寫給她。
 * 每件事都記在 data/self-review/log.jsonl，聊天時她看得到（selfEditNote）。
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { spawn } from 'child_process';
import { packTarGz } from './tarball';
import { selfFiles, type SelfEdit } from './selfAccess';
import { collector } from './winText';

/** 她自己的地方：只動這些就不用審查 */
export const OWN_RE = /^(public\/mine|src\/mine|public\/pet)\//;
/** 跟 selfAccess.ts 的 SELF_SKIP 一樣（給工坊裡的 selfstage.mjs 用） */
export const SELF_SKIP_RE_SRC =
  '^(data|node_modules|dist|build|logs|\\.git|\\.tmp\\.driveupload|\\.tmp\\.drivedownload|西雅的工作桌|工作桌|voice-files|TTS|seia projects|\\.aistudio)(/|$)|^(\\.env.*|ngrok-authtoken\\.txt|ngrok-domain\\.txt|ngrok\\.exe|sovits-dir\\.txt|sync-dir\\.txt|sync-state\\.json)$|\\.claude-new$|(^|/)__pycache__(/|$)';
const BACKEND_RE = /^(server\.ts|server\/|main\.js|preload\.cjs|widget-preload\.cjs|package\.json|vite\.config\.ts|tsconfig\.json)/;
const CODE_RE = /\.(ts|tsx|js|jsx|mjs|cjs|json)$/i;
const md5 = (b: Buffer) => crypto.createHash('md5').update(b).digest('hex');
const TEST_DIR = '.seia-selftest';
/** 工坊助手寫的「說明書要改什麼」：套用後提醒她用 update_manual 更新 */
const manualHint = (b?: Buffer) => {
  const t = b ? b.toString('utf8').trim() : '';
  return t ? `說明書要跟著改（用 update_manual）：${t.slice(0, 800)}` : undefined;
};
const safe = (p: string) => !!p && !path.isAbsolute(p) && !p.split(/[\\/]/).includes('..') && !/^[a-zA-Z]:/.test(p);

export interface Candidate {
  id: string;
  title: string;
  at: number;
  changed: string[];
  added: string[];
  deleted: string[];
  files: Map<string, Buffer>;
  base: Record<string, string>;
  tests: Array<{ path: string; data: Buffer }>;
  test: 'pass' | 'fail' | 'none' | 'skip';
  testTail: string;
  why: string;
  /** 12/3：系統的語法檢查（node --check、JSON 解析）沒過的檔案和原因 */
  syntax: string[];
}
export type ReviewStatus = 'pending' | 'applied' | 'changes' | 'rejected' | 'stale';
export interface ReviewMeta {
  id: string;
  title: string;
  at: number;
  status: ReviewStatus;
  changed: string[];
  added: string[];
  deleted: string[];
  base: Record<string, string>;
  test: Candidate['test'];
  testTail: string;
  why: string;
  tsc: { status: 'pass' | 'fail' | 'skip'; fresh: string[]; note?: string };
  /** 12/3：沒收的原因（rejected／stale 也會留下改動，方便查） */
  reason?: string;
  decidedAt?: number;
  note?: string;
}
export interface ReviewEvent {
  at: number;
  id: string;
  title: string;
  kind: 'pending' | 'rejected' | 'applied' | 'changes' | 'stale' | 'own';
  files: string[];
  reason?: string;
}

/** 解析工坊印回來的改動（selfstage.mjs check） */
export function parseSelfStage(stdout: string, id: string, title: string): Candidate | null {
  const dec = (s: string) => Buffer.from(String(s || '').trim(), 'base64');
  const c: Candidate = { id, title, at: Date.now(), changed: [], added: [], deleted: [], files: new Map(), base: {}, tests: [], test: 'skip', testTail: '', why: '', syntax: [] };
  let sum: any = null;
  for (const line of String(stdout).split(/\r?\n/)) {
    if (!line.startsWith('===SEIA:SELF')) continue;
    const [tag, a, b] = line.slice(8).split(' ');
    if (tag === 'SELFSUM') {
      try {
        sum = JSON.parse(dec(a).toString('utf8'));
      } catch {
        sum = null;
      }
    } else if (tag === 'SELFCHG') {
      const p = dec(a).toString('utf8');
      if (safe(p)) c.files.set(p, dec(b || ''));
    } else if (tag === 'SELFBASE') {
      const p = dec(a).toString('utf8');
      if (safe(p)) c.base[p] = String(b || '').trim();
    } else if (tag === 'SELFTESTFILE') {
      const p = dec(a).toString('utf8');
      if (safe(p)) c.tests.push({ path: p, data: dec(b || '') });
    }
  }
  if (!sum || sum.nostage) return null;
  const ok = (l: any) => (Array.isArray(l) ? l.map(String).filter(safe) : []);
  c.changed = ok(sum.changed);
  c.added = ok(sum.added);
  c.deleted = ok(sum.deleted);
  c.test = ['pass', 'fail', 'none', 'skip'].includes(sum.test) ? sum.test : 'fail';
  c.testTail = String(sum.testTail || '').slice(-1500);
  c.why = String(sum.why || '').slice(0, 3000);
  c.syntax = Array.isArray(sum.syntax) ? sum.syntax.map((s: any) => String(s).slice(0, 700)).slice(0, 10) : [];
  // 印回來的內容要對得上清單
  for (const p of [...c.changed, ...c.added]) if (!c.files.has(p)) return { ...c, test: 'fail', testTail: `（工坊沒有把 ${p} 的內容印回來，可能太大）` };
  return c;
}

export function createSelfReview(o: {
  root: string;
  dataDir: string;
  log?: (m: string) => void;
  /** 改動真的套用了（npm install、重開等，沿用 server.ts 的 onSelfEdited） */
  onApplied: (e: SelfEdit) => Promise<void> | void;
  /** 跟主人說一聲（泡泡、LINE） */
  notify?: (text: string) => void;
  /** 測試用：換掉型別檢查的指令（預設用專案裡的 TypeScript） */
  tsc?: (dir: string) => Promise<{ ok: boolean; out: string }>;
}) {
  const log = o.log || console.log;
  const dir = path.join(o.dataDir, 'self-review');
  const eventsFile = path.join(dir, 'log.jsonl');
  const editLog = path.join(o.dataDir, 'self-edits.jsonl');
  const backupDir = path.join(o.root, 'logs', 'self-backups');

  function event(e: Omit<ReviewEvent, 'at'>) {
    const full: ReviewEvent = { at: Date.now(), ...e, files: e.files.slice(0, 20), reason: e.reason ? String(e.reason).slice(0, 1500) : undefined };
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.appendFileSync(eventsFile, `${JSON.stringify(full)}\n`);
    } catch (err: any) {
      log(`[改自己] ⚠️ 記不下審查紀錄：${err?.message}`);
    }
    return full;
  }
  function recent(n = 8): ReviewEvent[] {
    try {
      return fs
        .readFileSync(eventsFile, 'utf8')
        .split(/\r?\n/)
        .filter(Boolean)
        .map((l) => JSON.parse(l) as ReviewEvent)
        .slice(-n);
    } catch {
      return [];
    }
  }

  const metaPath = (id: string) => path.join(dir, id, 'meta.json');
  function readMeta(id: string): ReviewMeta | null {
    try {
      return JSON.parse(fs.readFileSync(metaPath(id), 'utf8'));
    } catch {
      return null;
    }
  }
  function writeMeta(m: ReviewMeta) {
    fs.mkdirSync(path.dirname(metaPath(m.id)), { recursive: true });
    fs.writeFileSync(metaPath(m.id), JSON.stringify(m, null, 2));
  }
  function list(): ReviewMeta[] {
    let ids: string[] = [];
    try {
      ids = fs.readdirSync(dir).filter((f) => fs.existsSync(metaPath(f)));
    } catch {
      return [];
    }
    return ids.map(readMeta).filter(Boolean) as ReviewMeta[];
  }
  const pending = () => list().filter((m) => m.status === 'pending');

  /** 原本的檔案在這段時間被別人改過了嗎（她改的、刪的檔案，現在的內容要跟開工時一樣；新增的檔案現在不能已經存在） */
  function conflicts(c: { changed: string[]; added: string[]; deleted: string[]; base: Record<string, string> }, files?: Map<string, Buffer>): string[] {
    const bad: string[] = [];
    for (const p of [...c.changed, ...c.deleted]) {
      let now = '';
      try {
        now = md5(fs.readFileSync(path.join(o.root, p)));
      } catch {
        now = '';
      }
      if (now !== c.base[p]) bad.push(p);
    }
    for (const p of c.added) {
      const f = path.join(o.root, p);
      if (fs.existsSync(f) && !(files?.get(p) && md5(fs.readFileSync(f)) === md5(files.get(p)!))) bad.push(p);
    }
    return bad;
  }

  /* ===== 型別檢查（Windows 這邊；專案的 TypeScript 7 只裝了 Windows 版） ===== */
  function runTsc(cwd: string): Promise<{ ok: boolean; out: string }> {
    if (o.tsc) return o.tsc(cwd);
    return new Promise((resolve) => {
      const tsc = path.join(o.root, 'node_modules', 'typescript', 'lib', 'tsc.js');
      if (!fs.existsSync(tsc)) return resolve({ ok: false, out: '找不到 node_modules/typescript' });
      let child;
      try {
        child = spawn(process.execPath, [tsc, '--noEmit', '-p', '.'], { cwd, windowsHide: true });
      } catch (e: any) {
        return resolve({ ok: false, out: String(e?.message || e) });
      }
      const out = collector(16 * 1024 * 1024);
      child.stdout.on('data', (d: Buffer) => out.push(d));
      child.stderr.on('data', (d: Buffer) => out.push(d));
      const t = setTimeout(() => child.kill(), 420_000);
      child.on('error', (e: any) => {
        clearTimeout(t);
        resolve({ ok: false, out: String(e?.message || e) });
      });
      child.on('close', () => {
        clearTimeout(t);
        resolve({ ok: true, out: out.text() });
      });
    });
  }
  const ERR = /^(.+?)\(\d+,\d+\): error (TS\d+): (.*)$/;
  const errs = (out: string) =>
    out
      .split(/\r?\n/)
      .map((l) => ERR.exec(l.trim()))
      .filter(Boolean)
      .map((m) => `${m![1].replace(/\\/g, '/')}｜${m![2]}｜${m![3]}`);
  let baseCache: { key: string; list: string[] } | null = null;
  async function typecheck(c: { id: string; changed: string[]; added: string[]; deleted: string[] }, files: Map<string, Buffer>): Promise<ReviewMeta['tsc']> {
    const all = [...c.changed, ...c.added, ...c.deleted];
    if (!all.some((p) => CODE_RE.test(p))) return { status: 'skip', fresh: [] };
    if (all.includes('package.json')) return { status: 'skip', fresh: [], note: 'package.json 改了，要先 npm install 才能檢查型別（審查時注意）' };
    const live = selfFiles(o.root);
    const key = md5(Buffer.from(live.map((e) => `${e.path}:${md5(e.data)}`).sort().join('\n')));
    if (!baseCache || baseCache.key !== key) {
      const b = await runTsc(o.root);
      if (!b.ok) return { status: 'fail', fresh: [`型別檢查跑不起來：${b.out.slice(-300)}`] };
      baseCache = { key, list: errs(b.out) };
    }
    const tmp = path.join(os.tmpdir(), 'seia-self-check', c.id);
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
      for (const e of live) {
        const f = path.join(tmp, e.path);
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, e.data);
      }
      for (const p of c.deleted) fs.rmSync(path.join(tmp, p), { force: true });
      for (const [p, data] of files) {
        const f = path.join(tmp, p);
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, data);
      }
      fs.symlinkSync(path.join(o.root, 'node_modules'), path.join(tmp, 'node_modules'), 'junction');
      const r = await runTsc(tmp);
      if (!r.ok) return { status: 'fail', fresh: [`型別檢查跑不起來：${r.out.slice(-300)}`] };
      const left = new Map<string, number>();
      for (const k of baseCache.list) left.set(k, (left.get(k) || 0) + 1);
      const fresh: string[] = [];
      for (const k of errs(r.out)) {
        const n = left.get(k) || 0;
        if (n > 0) left.set(k, n - 1);
        else fresh.push(k);
      }
      return { status: fresh.length ? 'fail' : 'pass', fresh: fresh.slice(0, 30) };
    } catch (err: any) {
      return { status: 'fail', fresh: [`準備型別檢查失敗：${err?.message}`] };
    } finally {
      try {
        fs.rmSync(tmp, { recursive: true, force: true });
      } catch {
        // 清不掉沒關係
      }
    }
  }

  /** 真的套用：先備份整個專案（回溯 bat 用），再寫入、刪除，記到 self-edits.jsonl */
  function apply(id: string, title: string, c: { changed: string[]; added: string[]; deleted: string[] }, files: Map<string, Buffer>): SelfEdit {
    const bid = `${id}-apply`;
    fs.mkdirSync(backupDir, { recursive: true });
    fs.writeFileSync(path.join(backupDir, `${bid}.tar.gz`), packTarGz(selfFiles(o.root)));
    for (const [p, data] of files) {
      const f = path.join(o.root, p);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, data);
    }
    for (const p of c.deleted) fs.rmSync(path.join(o.root, p), { force: true });
    const e: SelfEdit = { at: Date.now(), id: bid, title, changed: c.changed, added: c.added, deleted: c.deleted, backup: `logs/self-backups/${bid}.tar.gz`, type: 'edit' };
    fs.mkdirSync(path.dirname(editLog), { recursive: true });
    fs.appendFileSync(editLog, `${JSON.stringify(e)}\n`);
    log(`[改自己] 套用「${title}」：改 ${c.changed.length}、新增 ${c.added.length}、刪除 ${c.deleted.length}（${[...c.changed, ...c.added, ...c.deleted].slice(0, 8).join('、')}）；備份 ${e.backup}`);
    return e;
  }

  /** 把這份改動存到 data/self-review/<id>/（待審的、沒收的都存，沒收的方便事後查原因） */
  function store(c: Candidate, status: ReviewStatus, tsc: ReviewMeta['tsc'], reason?: string) {
    const d = path.join(dir, c.id);
    fs.rmSync(d, { recursive: true, force: true });
    for (const [p, data] of c.files) {
      const f = path.join(d, 'files', p);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, data);
    }
    for (const t of c.tests) {
      const f = path.join(d, 'tests', t.path);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, t.data);
    }
    writeMeta({ id: c.id, title: c.title, at: c.at, status, changed: c.changed, added: c.added, deleted: c.deleted, base: c.base, test: c.test, testTail: c.testTail, why: c.why, tsc, reason });
    // 沒收的只留最近 15 份
    try {
      const old = list()
        .filter((m) => m.status === 'rejected' || m.status === 'stale')
        .sort((a, b) => a.at - b.at);
      for (const m of old.slice(0, Math.max(0, old.length - 15))) fs.rmSync(path.join(dir, m.id), { recursive: true, force: true });
    } catch {
      // 清不掉沒關係
    }
  }

  /** 工坊做完：檢查、分類（不收／直接套用／等審查）。有套用就回傳 SelfEdit */
  async function handle(c: Candidate): Promise<SelfEdit | null> {
    const all = [...c.changed, ...c.added, ...c.deleted];
    if (!all.length) return null;
    const reject = (kind: ReviewEvent['kind'], reason: string, tsc: ReviewMeta['tsc'] = { status: 'skip', fresh: [] }) => {
      event({ id: c.id, title: c.title, kind, files: all, reason });
      log(`[改自己] 「${c.title}」的改動沒有套用：${reason.slice(0, 300)}（改動留在 data/self-review/${c.id}/）`);
      try {
        store(c, kind === 'stale' ? 'stale' : 'rejected', tsc, reason);
      } catch (err: any) {
        log(`[改自己] ⚠️ 存不下沒收的改動：${err?.message}`);
      }
      return null;
    };
    const stale = conflicts(c, c.files);
    if (stale.length) return reject('stale', `你改的時候，這些檔案在桌寵這邊也被改過了：${stale.slice(0, 6).join('、')}。照現在的版本重做一次。`);
    const busyFiles = new Set(pending().flatMap((m) => [...m.changed, ...m.added, ...m.deleted]));
    const clash = all.filter((p) => busyFiles.has(p));
    if (clash.length) return reject('rejected', `這些檔案還有一份改動在等審查，先不要再改：${clash.slice(0, 6).join('、')}`);
    if (c.syntax.length) return reject('rejected', `語法檢查沒過（系統用 node --check／JSON 解析檢查的）：\n${c.syntax.slice(0, 5).join('\n')}`);
    if (c.test === 'none') return reject('rejected', '沒有寫測試（/mnt/self/.seia-selftest/run.sh），所以不收。');
    if (c.test !== 'pass') return reject('rejected', `你寫的測試沒過：${c.testTail.slice(-600) || '（沒有輸出）'}`);
    const tsc = await typecheck(c, c.files);
    if (tsc.status === 'fail') return reject('rejected', `型別檢查多了新的錯誤：\n${tsc.fresh.slice(0, 8).join('\n')}`, tsc);
    if (all.every((p) => OWN_RE.test(p))) {
      const e = apply(c.id, c.title, c, c.files);
      event({ id: c.id, title: c.title, kind: 'own', files: all, reason: manualHint(c.tests.find((t) => t.path === `${TEST_DIR}/MANUAL.md`)?.data) });
      await o.onApplied(e);
      return e;
    }
    // 核心：存起來等審查
    store(c, 'pending', tsc);
    event({ id: c.id, title: c.title, kind: 'pending', files: all });
    log(`[改自己] 「${c.title}」動到核心程式（${all.filter((p) => !OWN_RE.test(p)).slice(0, 6).join('、')}），放進待審區 data/self-review/${c.id}/`);
    o.notify?.(`西雅改了自己的核心程式「${c.title}」（${all.length} 個檔案），檢查都過了，在等審查。開 Claude 的對話說「審查」就可以。`);
    return null;
  }

  function loadFiles(m: ReviewMeta): Map<string, Buffer> {
    const files = new Map<string, Buffer>();
    for (const p of [...m.changed, ...m.added]) files.set(p, fs.readFileSync(path.join(dir, m.id, 'files', p)));
    return files;
  }

  /** 看有沒有審查結果（decision.json：{"decision":"approve"|"changes"|"reject","note":"…"}） */
  let ticking = false;
  async function tick() {
    if (ticking) return;
    ticking = true;
    try {
      for (const m of pending()) {
        const df = path.join(dir, m.id, 'decision.json');
        if (!fs.existsSync(df)) continue;
        let d: any = null;
        try {
          d = JSON.parse(fs.readFileSync(df, 'utf8'));
        } catch {
          continue;
        }
        const note = String(d?.note || '').slice(0, 1500);
        const all = [...m.changed, ...m.added, ...m.deleted];
        m.decidedAt = Date.now();
        m.note = note;
        if (d?.decision === 'approve') {
          let files: Map<string, Buffer>;
          try {
            files = loadFiles(m);
          } catch (err: any) {
            m.status = 'stale';
            writeMeta(m);
            event({ id: m.id, title: m.title, kind: 'stale', files: all, reason: `待審區的檔案不見了：${err?.message}` });
            continue;
          }
          const stale = conflicts(m, files);
          const tsc = stale.length ? null : await typecheck({ ...m, id: `${m.id}-recheck` }, files);
          if (stale.length || tsc?.status === 'fail') {
            m.status = 'stale';
            writeMeta(m);
            const reason = stale.length ? `審查通過了，但這段時間這些檔案又被改過：${stale.slice(0, 6).join('、')}，要照現在的版本重做。` : `審查通過了，但跟最新的程式放在一起時型別檢查多了錯誤：${tsc!.fresh.slice(0, 5).join('；')}`;
            event({ id: m.id, title: m.title, kind: 'stale', files: all, reason });
            log(`[改自己] 「${m.title}」審查通過但不能套用：${reason}`);
            continue;
          }
          const e = apply(m.id, `${m.title}（審查通過）`, m, files);
          m.status = 'applied';
          writeMeta(m);
          let manual: Buffer | undefined;
          try {
            manual = fs.readFileSync(path.join(dir, m.id, 'tests', TEST_DIR, 'MANUAL.md'));
          } catch {
            manual = undefined;
          }
          event({ id: m.id, title: m.title, kind: 'applied', files: all, reason: [note, manualHint(manual)].filter(Boolean).join('\n') || undefined });
          await o.onApplied(e);
        } else if (d?.decision === 'changes' || d?.decision === 'reject') {
          m.status = d.decision === 'changes' ? 'changes' : 'rejected';
          writeMeta(m);
          event({ id: m.id, title: m.title, kind: d.decision === 'changes' ? 'changes' : 'rejected', files: all, reason: note || '（沒有寫理由）' });
          log(`[改自己] 「${m.title}」審查結果：${d.decision}${note ? `：${note.slice(0, 200)}` : ''}`);
        }
      }
    } catch (err: any) {
      log(`[改自己] ⚠️ 看審查結果時出錯：${err?.message}`);
    } finally {
      ticking = false;
    }
  }

  /** 給聊天：最近一天改自己的狀況（等審查、沒收的原因、審查意見） */
  function note(now = Date.now()): string {
    const ev = recent(12).filter((e) => now - e.at < 24 * 3_600_000);
    const wait = pending();
    if (!ev.length && !wait.length) return '';
    const label: Record<ReviewEvent['kind'], string> = { pending: '在等審查', rejected: '沒有收', stale: '沒有收（版本對不上）', applied: '審查通過、套用了', changes: '審查要你修改', own: '檢查過了、套用了' };
    const lines = ev.map((e) => `- 「${e.title}」${label[e.kind]}${e.reason ? `：${e.reason.slice(0, e.kind === 'own' || e.kind === 'applied' ? 900 : 300)}` : ''}`);
    return `\n【你改自己程式的狀況】（改核心程式要經過測試、型別檢查和審查；只動 public/mine、src/mine、public/pet 檢查過就直接套用）\n${lines.join('\n')}${
      wait.length ? `\n現在還有 ${wait.length} 份在等主人請 Claude 審查（${wait.map((m) => `「${m.title}」`).join('、')}），那些檔案先不要再改。` : ''
    }`;
  }

  return { handle, tick, recent, list, pending, note, typecheck, conflicts, dir };
}

export type SelfReview = ReturnType<typeof createSelfReview>;
export const isBackendFile = (p: string) => BACKEND_RE.test(p);

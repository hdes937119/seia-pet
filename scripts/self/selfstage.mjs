// 12/3：西雅改自己的程式時，工坊（WSL）裡用的小工具。桌寵每次開工前、做完後各叫一次（見 server/selfReview.ts）。
//
//   node selfstage.mjs copy  <真的專案（唯讀）> <stage 資料夾>
//       把專案複製成兩份：base（開工時的原本，不給動）、cur（給助手改，掛到 /mnt/self），記下 base 的 md5。
//   node selfstage.mjs check <stage 資料夾>
//       比對 cur 和 base，印出改了什麼；系統語法檢查（node --check、JSON 解析）；跑她寫的測試 .seia-selftest/run.sh
//       （結束碼 0 才算過；沒寫＝沒有測試）。型別檢查在 Windows 那邊做（server/selfReview.ts）。
//
// 跳過的路徑由環境變數 SELF_SKIP_RE_B64（base64 的正規表達式）決定，跟 server/selfAccess.ts 的 SELF_SKIP 一樣。
// 輸出（給桌寵解析）：===SEIA:SELFCHG <路徑b64> <內容b64>、===SEIA:SELFDEL <路徑b64>、===SEIA:SELFBASE <路徑b64> <md5>、
//   ===SEIA:SELFTESTFILE <路徑b64> <內容b64>、===SEIA:SELFSUM <JSON b64>、===SEIA:STAGE ok|fail <原因>
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const [MODE, A, B] = process.argv.slice(2);
const SKIP = new RegExp(Buffer.from(process.env.SELF_SKIP_RE_B64 || '', 'base64').toString('utf8') || '^(data|node_modules|dist|build|logs|\\.git)(/|$)');
const MAX = 5 * 1024 * 1024;
const TEST_DIR = '.seia-selftest';
const b64 = (s) => Buffer.from(s).toString('base64');
const md5 = (b) => crypto.createHash('md5').update(b).digest('hex');

/** 走訪資料夾：回傳 相對路徑 → 完整路徑（跳過 SKIP、測試資料夾、符號連結、超過 5MB 的檔案） */
function walk(root, { tests = false } = {}) {
  const out = new Map();
  const go = (dir, rel) => {
    let list = [];
    try {
      list = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of list) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (!tests && (SKIP.test(r) || r === TEST_DIR || r.startsWith(`${TEST_DIR}/`))) continue;
      const f = path.join(dir, e.name);
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) go(f, r);
      else if (e.isFile()) {
        let size = 0;
        try {
          size = fs.statSync(f).size;
        } catch {
          continue;
        }
        if (size <= MAX) out.set(r, f);
      }
    }
  };
  go(root, '');
  return out;
}
const hashes = (m) => new Map([...m].map(([r, f]) => [r, md5(fs.readFileSync(f))]));

if (MODE === 'copy') {
  const LIVE = A;
  const SB = B;
  try {
    for (const d of ['cur', 'base']) fs.rmSync(path.join(SB, d), { recursive: true, force: true });
    fs.mkdirSync(path.join(SB, 'meta'), { recursive: true });
    const files = walk(LIVE);
    const manifest = {};
    for (const [r, f] of files) {
      const data = fs.readFileSync(f);
      manifest[r] = md5(data);
      for (const d of ['base', 'cur']) {
        const dest = path.join(SB, d, r);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, data);
      }
    }
    for (const d of ['base', 'cur']) {
      fs.mkdirSync(path.join(SB, d), { recursive: true });
      const nm = path.join(LIVE, 'node_modules');
      if (fs.existsSync(nm)) fs.symlinkSync(nm, path.join(SB, d, 'node_modules'));
    }
    const keys = Object.keys(manifest).sort();
    fs.writeFileSync(path.join(SB, 'meta', 'base.json'), JSON.stringify(Object.fromEntries(keys.map((k) => [k, manifest[k]]))));
    console.log(`===SEIA:STAGE ok ${keys.length}`);
  } catch (e) {
    console.log(`===SEIA:STAGE fail ${b64(String(e?.message || e))}`);
  }
  process.exit(0);
}

if (MODE !== 'check') {
  console.log('用法：copy <live> <stage> | check <stage>');
  process.exit(2);
}

const SB = A;
const CUR = path.join(SB, 'cur');
const BASE = path.join(SB, 'base');
const META = path.join(SB, 'meta');
let baseMan;
try {
  baseMan = new Map(Object.entries(JSON.parse(fs.readFileSync(path.join(META, 'base.json'), 'utf8'))));
} catch {
  console.log(`===SEIA:SELFSUM ${b64(JSON.stringify({ nostage: true }))}`);
  process.exit(0);
}
const curFiles = walk(CUR);
const cur = hashes(curFiles);
const changed = [];
const added = [];
const deleted = [];
for (const [p, h] of cur) {
  if (!baseMan.has(p)) added.push(p);
  else if (baseMan.get(p) !== h) changed.push(p);
}
for (const p of baseMan.keys()) if (!cur.has(p)) deleted.push(p);

const sum = { changed, added, deleted, test: 'skip', testTail: '', why: '', syntax: [] };
const total = changed.length + added.length + deleted.length;

for (const p of [...changed, ...added]) console.log(`===SEIA:SELFCHG ${b64(p)} ${fs.readFileSync(curFiles.get(p)).toString('base64')}`);
for (const p of deleted) console.log(`===SEIA:SELFDEL ${b64(p)}`);
for (const p of [...changed, ...deleted]) console.log(`===SEIA:SELFBASE ${b64(p)} ${baseMan.get(p)}`);

// 她寫的測試和說明（不算進修改，給審查看）
const testRoot = path.join(CUR, TEST_DIR);
if (total && fs.existsSync(testRoot)) {
  for (const [r, f] of walk(testRoot, { tests: true })) {
    if (fs.statSync(f).size <= 200 * 1024) console.log(`===SEIA:SELFTESTFILE ${b64(`${TEST_DIR}/${r}`)} ${fs.readFileSync(f).toString('base64')}`);
  }
  try {
    sum.why = fs.readFileSync(path.join(testRoot, 'WHY.md'), 'utf8').slice(0, 3000);
  } catch {
    sum.why = '';
  }
}

const tail = (s, n = 1500) => String(s || '').slice(-n);
// 12/3：系統自己做的語法檢查（不只靠她寫的測試）：改過的 .js／.cjs／.mjs 跑 node --check，.json 要能解析
// （型別檢查在 Windows 那邊做：專案的 TypeScript 7 只裝了 Windows 版，見 server/selfReview.ts）
sum.syntax = [];
for (const p of [...changed, ...added]) {
  const f = curFiles.get(p);
  if (/\.(c|m)?js$/i.test(p)) {
    const r = spawnSync(process.execPath, ['--check', f], { cwd: CUR, encoding: 'utf8', timeout: 60_000 });
    if (r.status !== 0) sum.syntax.push(`${p}：${tail(`${r.stderr || ''}${r.stdout || ''}`, 600).trim()}`);
  } else if (/\.json$/i.test(p)) {
    try {
      JSON.parse(fs.readFileSync(f, 'utf8'));
    } catch (e) {
      sum.syntax.push(`${p}：JSON 解析失敗：${String(e?.message || e).slice(0, 300)}`);
    }
  }
}

if (total) {
  // 2. 她寫的測試
  const run = path.join(testRoot, 'run.sh');
  if (!fs.existsSync(run)) sum.test = 'none';
  else {
    const r = spawnSync('bash', [run], { cwd: CUR, encoding: 'utf8', timeout: 180_000, env: { ...process.env, NODE_PATH: path.join(CUR, 'node_modules') }, maxBuffer: 16 * 1024 * 1024 });
    sum.test = r.status === 0 && !r.error ? 'pass' : 'fail';
    sum.testTail = tail(`${r.stdout || ''}\n${r.stderr || ''}${r.error ? `\n${r.error.message}` : ''}`).trim();
  }
}
console.log(`===SEIA:SELFSUM ${b64(JSON.stringify(sum))}`);

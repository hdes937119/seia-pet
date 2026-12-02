// 12/3：審查西雅改自己核心程式的改動（主人開 Claude 的對話說「審查」時用）。在桌寵資料夾執行：
//   node scripts/self/review.mjs list                     列出待審的
//   node scripts/self/review.mjs show <id>                看說明、測試、型別檢查結果和 diff（跟現在的程式比）
//   node scripts/self/review.mjs decide <id> approve|changes|reject "給她的話"
// 決定會寫成 data/self-review/<id>/decision.json，桌寵 30 秒內接手：approve 會再檢查衝突和型別後套用，
// changes／reject 會把「給她的話」轉給她（她在聊天時看得到）。
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const dir = path.join(root, 'data', 'self-review');
const [cmd, id, decision, ...rest] = process.argv.slice(2);
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const metas = () =>
  (fs.existsSync(dir) ? fs.readdirSync(dir) : [])
    .filter((f) => fs.existsSync(path.join(dir, f, 'meta.json')))
    .map((f) => read(path.join(dir, f, 'meta.json')));
const when = (ms) => new Date(ms).toLocaleString('zh-TW', { hour12: false });

if (!fs.existsSync(path.join(root, 'server.ts'))) {
  console.log('要在桌寵資料夾裡執行');
  process.exit(1);
}
if (cmd === 'list' || !cmd) {
  const all = metas().sort((a, b) => a.at - b.at);
  const wait = all.filter((m) => m.status === 'pending');
  console.log(wait.length ? `待審 ${wait.length} 份：` : '沒有待審的。');
  for (const m of wait) console.log(`  ${m.id}  ${when(m.at)}「${m.title}」 改${m.changed.length} 增${m.added.length} 刪${m.deleted.length}  測試:${m.test} 型別:${m.tsc?.status}${fs.existsSync(path.join(dir, m.id, 'decision.json')) ? '（已經決定，等桌寵接手）' : ''}`);
  const done = all.filter((m) => m.status !== 'pending').slice(-5);
  if (done.length) console.log(`\n最近處理過的：\n${done.map((m) => `  ${m.id}「${m.title}」→ ${m.status}${m.note ? `：${m.note.slice(0, 60)}` : ''}`).join('\n')}`);
} else if (cmd === 'show') {
  const m = read(path.join(dir, id, 'meta.json'));
  console.log(`「${m.title}」（${m.id}，${when(m.at)}，${m.status}）`);
  console.log(`改：${m.changed.join('、') || '—'}\n增：${m.added.join('、') || '—'}\n刪：${m.deleted.join('、') || '—'}`);
  console.log(`\n＝她的說明（WHY.md）＝\n${m.why || '（沒寫）'}`);
  console.log(`\n＝測試：${m.test}＝\n${m.testTail || ''}`);
  console.log(`\n＝型別檢查：${m.tsc?.status}${m.tsc?.note ? `（${m.tsc.note}）` : ''}＝\n${(m.tsc?.fresh || []).join('\n')}`);
  const t = path.join(dir, id, 'tests', '.seia-selftest', 'run.sh');
  if (fs.existsSync(t)) console.log(`\n＝run.sh＝\n${fs.readFileSync(t, 'utf8').slice(0, 4000)}`);
  for (const p of [...m.changed, ...m.added]) {
    const live = path.join(root, p);
    const cand = path.join(dir, id, 'files', p);
    const r = spawnSync('diff', ['-u', fs.existsSync(live) ? live : '/dev/null', cand], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    console.log(`\n＝＝＝ ${p} ＝＝＝\n${r.error ? '（這台沒有 diff 指令）' : r.stdout || '（一樣）'}`);
  }
  for (const p of m.deleted) console.log(`\n＝＝＝ 刪除 ${p} ＝＝＝`);
} else if (cmd === 'decide') {
  if (!['approve', 'changes', 'reject'].includes(decision)) {
    console.log('decision 要是 approve、changes 或 reject');
    process.exit(1);
  }
  const m = read(path.join(dir, id, 'meta.json'));
  if (m.status !== 'pending') {
    console.log(`這份已經是 ${m.status}，不能再決定。`);
    process.exit(1);
  }
  const note = rest.join(' ').trim();
  fs.writeFileSync(path.join(dir, id, 'decision.json'), JSON.stringify({ decision, note, at: Date.now(), by: 'claude' }, null, 2));
  console.log(`寫好了：${id} → ${decision}${note ? `（${note}）` : ''}。桌寵開著的話 30 秒內會接手。`);
} else {
  console.log('用法：list | show <id> | decide <id> approve|changes|reject "給她的話"');
}

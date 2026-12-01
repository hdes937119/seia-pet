// Test: can the workshop proxy reach Vertex AI's OpenAI-compatible endpoint with VERTEX_API_KEY?
// Run from the pet folder: node scripts/vertex/test-workshop-vertex.mjs
// Never prints the key.
import fs from 'node:fs';

const env = {};
for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}
const KEY = env.VERTEX_API_KEY;
const PROJECT = env.VERTEX_PROJECT || 'seia-vertex';
const LOC = env.VERTEX_LOCATION || 'global';
const MODEL = env.WORKSHOP_MODEL || env.MAIN_MODEL || 'gemini-4-hydrogen';
if (!KEY) { console.log('NO VERTEX_API_KEY in .env'); process.exit(1); }

const BASE = `https://aiplatform.googleapis.com/v1/projects/${PROJECT}/locations/${LOC}/endpoints/openapi`;
console.log('project', PROJECT, '| location', LOC, '| model', MODEL);

async function call(label, auth, body) {
  let url = `${BASE}/chat/completions`;
  const headers = { 'Content-Type': 'application/json' };
  if (auth === 'header') headers['x-goog-api-key'] = KEY;
  if (auth === 'query') url += `?key=${encodeURIComponent(KEY)}`;
  if (auth === 'bearer') headers['Authorization'] = `Bearer ${KEY}`;
  try {
    const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    const text = await r.text();
    console.log(`\n[${label}] auth=${auth} HTTP ${r.status}`);
    console.log(text.replaceAll(KEY, '***').slice(0, 900));
    return { ok: r.ok, json: r.ok ? JSON.parse(text) : null };
  } catch (e) {
    console.log(`\n[${label}] auth=${auth} ERROR ${e.message}`);
    return { ok: false, neterr: true };
  }
}

const simple = { model: `google/${MODEL}`, messages: [{ role: 'user', content: 'Reply with just: OK' }] };

let auth = null, neterr = 0;
for (const a of ['header', 'query', 'bearer']) {
  const r = await call('1 simple', a, simple);
  if (r.neterr) neterr++;
  if (r.ok) { auth = a; break; }
}
if (!auth && neterr === 3) { console.log('\nRESULT: NETWORK ERROR (could not reach aiplatform.googleapis.com)'); process.exit(0); }
if (!auth) { console.log('\nRESULT: API key NOT accepted by the OpenAI-compatible endpoint'); process.exit(0); }

const tools = [{ type: 'function', function: { name: 'get_time', description: 'Get current time', parameters: { type: 'object', properties: {} } } }];
const msgs = [{ role: 'user', content: 'Call get_time, then tell me the time.' }];
const t1 = await call('2 tool call', auth, { model: `google/${MODEL}`, messages: msgs, tools, tool_choice: 'required' });
const msg = t1.json?.choices?.[0]?.message;
const tc = msg?.tool_calls?.[0];
if (!tc) { console.log('\nRESULT: simple OK (auth=' + auth + '), but NO tool call returned'); process.exit(0); }
console.log('\nthought signature present:', JSON.stringify(msg).includes('thought_signature'));
msgs.push(msg, { role: 'tool', tool_call_id: tc.id, content: '22:40' });
const t2 = await call('3 tool result', auth, { model: `google/${MODEL}`, messages: msgs, tools });
console.log(t2.ok ? `\nRESULT: ALL OK (auth=${auth})` : `\nRESULT: simple + tool call OK (auth=${auth}), tool RESULT round-trip FAILED`);

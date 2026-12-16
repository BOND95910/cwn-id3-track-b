'use strict';
// mock-ai: จำลอง vLLM (OpenAI Chat Completions + logprobs) ตาม DESIGN.md 2.2-2.3 และ 4 ส่วนที่ 3
// ไม่ตรวจ Bearer (NGINX ตรวจแทน) · ไม่มี dependency
const http = require('http');

const PORT = Number(process.env.PORT || 8001);
const DELAY_MS = Number(process.env.MOCK_DELAY_MS || 200);
const MODEL = process.env.AI_MODEL || 'receiptrush-vlm';
const LOGPROB = Math.log(0.905); // conf_pct = floor(0.905*100) = 90

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function dots(n) {
  return String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function parseName(filename) {
  const lower = String(filename || '').toLowerCase();
  const base = lower.replace(/\.[a-z0-9]+$/, '');
  const m = /^i(\d+)_s(\d+)_t(\d+)(?:\D.*)?$/.exec(base); // README: any trailing text, e.g. _a (same rule as web lib/rules.ts)
  const I = m ? Number(m[1]) : 2;
  const S = m ? Number(m[2]) : 21000;
  const T = m ? Number(m[3]) : 21000;
  return { lower, I, S, T };
}

// คืน { pre, value, post } โดย pre + value + post = raw.text
function buildAnswer({ I, S, T }) {
  const items = [];
  if (I > 0) {
    const each = Math.floor(S / I);
    for (let k = 1; k <= I; k++) {
      const price = k < I ? each : S - (I - 1) * each;
      items.push({ name: `ITEM ${k}`, qty: '1', price: dots(price) });
    }
  }
  const itemsText = '[' + items.map((x) => `{"name": "${x.name}", "qty": "${x.qty}", "price": "${x.price}"}`).join(', ') + ']';
  if (T === 0) {
    return { pre: `{"items": ${itemsText}, "total": `, value: 'null', post: '}' };
  }
  return { pre: `{"items": ${itemsText}, "total": "`, value: dots(T), post: '"}' };
}

function tokCount(text) {
  return Math.max(1, Math.ceil(text.length / 4));
}

function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function err500(res, msg) {
  send(res, 500, { error: { message: msg, type: 'internal_error', code: 500 } });
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', () => resolve(''));
  });
}

async function chat(req, res) {
  const raw = await readBody(req);
  let body = {};
  try { body = JSON.parse(raw || '{}'); } catch (_) { return send(res, 400, { error: { message: 'invalid JSON', code: 400 } }); }
  const info = parseName(req.headers['x-item-filename']);
  const attempt = Number(req.headers['x-item-attempt'] || 1);

  if (DELAY_MS > 0) await sleep(DELAY_MS);

  if (info.lower.includes('poison')) return err500(res, 'poison');
  if (info.lower.includes('fail2') && (attempt === 1 || attempt === 2)) return err500(res, 'fail2 attempt ' + attempt);

  const { pre, value, post } = buildAnswer(info);
  const text = pre + value + post;
  const parts = [pre, value, post];
  const logprobs = parts.map((t, i) => ({ token: t, logprob: i === 1 ? LOGPROB : 0, bytes: Array.from(Buffer.from(t)), top_logprobs: [] }));
  const usage = {
    prompt_tokens: 800 + Math.floor(raw.length % 64),
    completion_tokens: tokCount(text),
  };
  usage.total_tokens = usage.prompt_tokens + usage.completion_tokens;
  const model = body.model || MODEL;
  const id = 'chatcmpl-mock-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const created = Math.floor(Date.now() / 1000);

  if (body.stream === true) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
    const w = (o) => res.write('data: ' + JSON.stringify(o) + '\n\n');
    const base = { id, object: 'chat.completion.chunk', created, model };
    w({ ...base, choices: [{ index: 0, delta: { role: 'assistant', content: '' }, logprobs: null, finish_reason: null }] });
    for (let i = 0; i < parts.length; i++) {
      w({ ...base, choices: [{ index: 0, delta: { content: parts[i] }, logprobs: { content: [logprobs[i]] }, finish_reason: null }] });
    }
    w({ ...base, choices: [{ index: 0, delta: { content: '' }, logprobs: null, finish_reason: 'stop' }] });
    const withUsage = !body.stream_options || body.stream_options.include_usage !== false;
    if (withUsage) w({ ...base, choices: [], usage });
    res.write('data: [DONE]\n\n');
    return res.end();
  }

  send(res, 200, {
    id, object: 'chat.completion', created, model,
    choices: [{
      index: 0, finish_reason: 'stop',
      message: { role: 'assistant', content: text },
      logprobs: { content: logprobs },
    }],
    usage,
  });
}

const server = http.createServer((req, res) => {
  const path = (req.url || '').split('?')[0];
  if (req.method === 'POST' && path === '/v1/chat/completions') {
    chat(req, res).catch((e) => { if (!res.headersSent) err500(res, String(e && e.message || e)); else res.end(); });
  } else if (req.method === 'GET' && path === '/v1/models') {
    send(res, 200, { object: 'list', data: [{ id: MODEL, object: 'model', created: 0, owned_by: 'mock' }] });
  } else if (req.method === 'GET' && (path === '/health' || path === '/')) {
    send(res, 200, { status: 'ok', port: PORT });
  } else {
    send(res, 404, { error: { message: 'not found', code: 404 } });
  }
});
server.keepAliveTimeout = 65000;
server.listen(PORT, '0.0.0.0', () => console.log(`mock-ai listening on ${PORT} delay=${DELAY_MS}ms`));

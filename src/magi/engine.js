// MAGI 的前端引擎：把一次提问变成「提訴 → 三机审议 → 決議」，过程写进 state，页面和模型里的显示画面都读它。
// 真正调接口时走本机开发服务器的中继（server/magi-relay.mjs）；没有接口时可以用模拟模式演示画面。

export const UNITS = [
  { id: 'MELCHIOR', n: 1 },      // 科学家
  { id: 'BALTHASAR', n: 2 },     // 母亲
  { id: 'CASPER', n: 3 },        // 女人
];
export const DEFAULT_MODEL = 'claude-opus-5-5';
const LS_KEY = 'magi.settings.v1';
const DEFAULTS = { key: '', model: '', effort: 'medium', baseURL: '', simulate: false, autoView: true };

export function loadSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(LS_KEY) || '{}') }; } catch { return { ...DEFAULTS }; }
}
export function saveSettings(s) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch { /* 隐私模式下存不了就算了，设置只在本次有效 */ }
}

const blankUnit = () => ({ status: 'idle', thinking: '', raw: '', statement: '', error: '', refusal: null, t: 0 });
const now = () => performance.now();

/** 从还没收完的 JSON 文本里取出某个字符串字段已经到手的部分（流式显示用） */
export function partialField(raw, field) {
  const m = new RegExp(`"${field}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)`).exec(raw);
  if (!m) return '';
  let s = m[1].replace(/\\u[0-9a-fA-F]{0,3}$/, '').replace(/\\$/, '');     // 去掉末尾还没收全的转义
  try { return JSON.parse(`"${s}"`); } catch { return s.replace(/\\n/g, '\n').replace(/\\"/g, '"'); }
}

async function* sse(response) {
  const reader = response.body.getReader(), dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i); buf = buf.slice(i + 2);
      const ev = /^event: (.+)$/m.exec(block), data = /^data: (.*)$/m.exec(block);
      if (ev && data) { try { yield [ev[1], JSON.parse(data[1])]; } catch { /* 坏掉的一条就跳过 */ } }
    }
  }
}

// ---------- 模拟模式：不调接口，只为了看画面怎么走 ----------
const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const SIM = {
  MELCHIOR: {
    think: '读取议案。检索相关数据……比较预期收益与实施成本……评估不确定性的来源……',
    approve: '（模拟）从可验证的事实看，这个提案在现有条件下可行，预期收益大于成本，风险也在可控范围内。',
    reject: '（模拟）现有的证据不足以支持这个提案，实施成本和不确定性都被低估了，建议先补足数据再议。',
  },
  BALTHASAR: {
    think: '读取议案。确认会受到影响的人……设想最坏的情况落在谁身上……把时间拉长到十年来看……',
    approve: '（模拟）这件事不会让依赖你的人受到伤害，长远来看对身边的人也是好的，可以放心去做。',
    reject: '（模拟）一旦出了差错，承担后果的是最没有退路的那个人。在安排好他们之前，我不同意。',
  },
  CASPER: {
    think: '读取议案。这是你真正想要的吗……如果不做，以后会不会一直惦记……别人的眼光先放在一边……',
    approve: '（模拟）你提出这个问题的时候，心里其实已经有答案了。想要的东西就去要，没试过才是最遗憾的。',
    reject: '（模拟）这听起来更像是别人期待你做的事，而不是你自己想做的。不为自己而做的决定，我不赞成。',
  },
};
const sleep = (ms, signal) => new Promise((res, rej) => {
  const id = setTimeout(res, ms);
  signal?.addEventListener('abort', () => { clearTimeout(id); rej(new DOMException('aborted', 'AbortError')); }, { once: true });
});

export function createMagi() {
  const settings = loadSettings();
  const state = {
    phase: 'idle',            // idle | motion | deliberating | resolved | failed
    mode: 'idle',             // api | sim —— 这一次审议有没有真的调接口
    model: '',
    code: 378, extension: 6008,
    question: '', motion: '',
    units: Object.fromEntries(UNITS.map((u) => [u.id, blankUnit()])),
    result: null,             // approved | rejected | void
    error: null,              // { kind, message }
    t0: 0, tDeliberate: 0, tDone: 0,
    version: 0,               // 每次状态变化加一，显示画面据此决定要不要重画
    relay: null,              // null = 还没问过；{ ok, serverKey, defaultModel } 或 { ok: false }
  };
  const listeners = new Set();
  const emit = () => { state.version++; listeners.forEach((f) => f(state)); };
  let ctl = null, seq = 0;

  async function checkRelay(force = false) {
    if (state.relay && !force) return state.relay;
    try {
      const r = await fetch('/api/magi/status', { cache: 'no-store' });
      const j = r.ok && (r.headers.get('content-type') || '').includes('json') ? await r.json() : null;
      state.relay = j?.ok ? j : { ok: false };
    } catch { state.relay = { ok: false }; }
    emit();
    return state.relay;
  }

  const headers = () => ({ 'content-type': 'application/json', 'x-magi': '1', ...(settings.key ? { 'x-magi-key': settings.key } : {}) });
  const common = () => ({ model: settings.model || undefined, effort: settings.effort, baseURL: settings.baseURL || undefined });

  function resolve() {
    const votes = UNITS.map((u) => state.units[u.id].status);
    const yes = votes.filter((v) => v === 'approve').length, no = votes.filter((v) => v === 'reject').length;
    state.result = yes >= 2 ? 'approved' : no >= 2 ? 'rejected' : 'void';     // 三者过半；有机体弃权或出错、两边都不到两票时不成立
    state.phase = 'resolved'; state.tDone = now();
    emit();
  }

  async function runUnitApi(u, my, signal) {
    const S = state.units[u.id];
    try {
      const r = await fetch('/api/magi/unit', { method: 'POST', headers: headers(), signal, body: JSON.stringify({ unit: u.id, motion: state.motion, question: state.question, ...common() }) });
      if (!(r.headers.get('content-type') || '').includes('event-stream')) {
        const j = await r.json().catch(() => ({}));
        throw Object.assign(new Error(j.error?.message || `HTTP ${r.status}`), { kind: j.error?.kind });
      }
      let finished = false;
      for await (const [ev, d] of sse(r)) {
        if (my !== seq) return;
        if (ev === 'thinking') S.thinking += d.d;
        else if (ev === 'text') { S.raw += d.d; S.statement = partialField(S.raw, 'statement'); }
        else if (ev === 'done') { finished = true; S.status = d.status; if (d.statement) S.statement = d.statement; S.refusal = d.refusal || null; if (d.model) state.model = d.model; S.t = now(); }
        else if (ev === 'error') { finished = true; S.status = 'error'; S.error = d.message || d.kind || 'error'; S.t = now(); }
        emit();
      }
      if (!finished && my === seq) { S.status = 'error'; S.error = '连接中断了。'; S.t = now(); emit(); }
    } catch (err) {
      if (err.name === 'AbortError' || my !== seq) return;
      S.status = 'error'; S.error = err.message || String(err); S.t = now(); emit();
    }
  }

  async function runUnitSim(u, my, signal) {
    const S = state.units[u.id], T = SIM[u.id];
    const vote = hash(state.question + u.id) % 100 < (u.id === 'BALTHASAR' ? 45 : 60) ? 'approve' : 'reject';
    try {
      await sleep(500 + (hash(u.id + state.code) % 900), signal);
      for (let i = 0; i < T.think.length; i += 2) { S.thinking = T.think.slice(0, i + 2); emit(); await sleep(55 + u.n * 8, signal); }
      await sleep(400, signal);
      const text = T[vote];
      for (let i = 0; i < text.length; i += 2) { S.statement = text.slice(0, i + 2); emit(); await sleep(38 + u.n * 9, signal); }
      await sleep(300 + u.n * 250, signal);
      if (my !== seq) return;
      S.status = vote; S.t = now(); emit();
    } catch { /* 被中止 */ }
  }

  async function submit(question) {
    question = String(question || '').trim();
    if (!question) return;
    ctl?.abort(); ctl = new AbortController();
    const my = ++seq, signal = ctl.signal;
    Object.assign(state, {
      phase: 'motion', question, motion: '', result: null, error: null, model: '',
      code: 100 + (hash(question + Date.now()) % 900), extension: [2048, 4088, 2004, 6008, 5001][hash(question) % 5],
      units: Object.fromEntries(UNITS.map((u) => [u.id, blankUnit()])), t0: now(), tDeliberate: 0, tDone: 0,
    });
    const fail = (kind, message) => { if (my !== seq) return; state.phase = 'failed'; state.error = { kind, message }; state.tDone = now(); emit(); };

    let sim = settings.simulate;
    if (!sim) {
      const relay = await checkRelay();
      if (my !== seq) return;
      if (!relay.ok) return (state.mode = 'idle', fail('no_relay', '这个页面不是由带中继的开发服务器提供的（比如是静态构建），调不了接口。可以勾选「模拟模式」看画面。'));
      if (!settings.key && !relay.serverKey) return (state.mode = 'idle', fail('no_credentials', '还没有配置 API 密钥：请在下面的「接口设置」里填写，或者勾选「模拟模式」。'));
    }
    state.mode = sim ? 'sim' : 'api';
    emit();

    // ① 提訴：把问题整理成一句可以表决的议案
    try {
      if (sim) { await sleep(900, signal); state.motion = question.replace(/\s+/g, ' ').slice(0, 60); }
      else {
        const r = await fetch('/api/magi/motion', { method: 'POST', headers: headers(), signal, body: JSON.stringify({ question, ...common() }) });
        const j = await r.json().catch(() => ({}));
        if (my !== seq) return;
        if (!r.ok || j.error) return fail(j.error?.kind || 'http', j.error?.message || `接口返回 ${r.status}`);
        if (j.refusal) return fail('refusal', 'MAGI 不受理这个问题（被安全策略拒绝）。');
        state.motion = j.motion; if (j.model) state.model = j.model;
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      return fail('network', '连不上本机的中继服务：' + (err.message || err));
    }
    if (my !== seq) return;

    // ② 審議：三机同时开始，各自独立
    state.phase = 'deliberating'; state.tDeliberate = now();
    UNITS.forEach((u) => { state.units[u.id].status = 'thinking'; });
    emit();
    await Promise.all(UNITS.map((u) => (sim ? runUnitSim : runUnitApi)(u, my, signal)));
    if (my !== seq || signal.aborted) return;

    // ③ 決議
    resolve();
  }

  function abort() {
    ctl?.abort(); seq++;
    if (state.phase === 'motion' || state.phase === 'deliberating') { state.phase = 'failed'; state.error = { kind: 'aborted', message: '审议已中止。' }; state.tDone = now(); emit(); }
  }
  function reset() { ctl?.abort(); seq++; Object.assign(state, { phase: 'idle', question: '', motion: '', result: null, error: null, units: Object.fromEntries(UNITS.map((u) => [u.id, blankUnit()])) }); emit(); }

  return {
    state, settings,
    subscribe(f) { listeners.add(f); return () => listeners.delete(f); },
    submit, abort, reset, checkRelay,
    updateSettings(patch) { Object.assign(settings, patch); saveSettings(settings); emit(); },
    get busy() { return state.phase === 'motion' || state.phase === 'deliberating'; },
  };
}

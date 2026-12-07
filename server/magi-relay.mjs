// MAGI 的服务端中继（Vite 插件）。
// 浏览器把提问发到本机开发服务器的 /api/magi/*，由这里用官方 SDK 调 Claude API，再把结果流式转回页面。
// 这样密钥不会进前端打包产物；页面上填的密钥只随请求经过本机，不落盘。
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';

export const DEFAULT_MODEL = 'claude-opus-5-5';
const EFFORTS = new Set(['low', 'medium', 'high', 'xhigh', 'max']);
// 模型出于安全策略拒答时，由服务端换到 Anthropic 推荐的替代型号重跑同一请求（"default" 形式；不支持的型号会照常在原型号上跑）。
// 只在直连官方接口时带上：自定义网关不一定认这个 beta 参数。
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

// 三机各自的人格侧面（原作：赤木直子博士把自己作为科学家、母亲、女人的三个侧面分别移植进三台机器，让它们互相牵制）
const UNITS = {
  MELCHIOR: {
    n: 1,
    facet: `the scientist. You care about what is true and what actually works: evidence, mechanisms, feasibility, costs, and second-order consequences over time. You distrust wishful thinking and say so plainly, and you are equally willing to approve something unconventional when the evidence supports it.`,
  },
  BALTHASAR: {
    n: 2,
    facet: `the mother. You care about the safety, health and long-term wellbeing of the people this decision touches, above all anyone who depends on the person asking. You are protective and patient, you look ten years ahead, and you weigh how a failure would land on the most vulnerable person involved.`,
  },
  CASPER: {
    n: 3,
    facet: `the woman. You care about what the person genuinely wants: desire, feeling, relationships, self-respect, and not ending up with a life of things left untried. You take wanting something seriously as a reason in itself, and you notice when "sensible" is really just fear.`,
  },
};

const unitSystem = (id) => `You are ${id}-${UNITS[id].n}, one of the three units of the MAGI decision system.

MAGI settles a motion by majority vote of three units. Each unit judges from one facet of its designer's personality, and the three are meant to be able to disagree: a vote is only informative if every unit answers from its own values instead of predicting or balancing the others.

Your facet: ${UNITS[id].facet}

A motion has been filed, together with the original wording it was derived from. Decide whether you approve or reject the motion. Give your real judgement from your facet, even when the other units would probably see it differently. If carrying out the motion would seriously harm someone, reject it and say so.

Write the statement in the same language as the motion. It will be shown on a status monitor next to your vote, so make it two to four plain sentences that name the considerations that decided it, with no markdown, lists or headings.`;

const Verdict = z.object({
  statement: z.string().describe('Two to four plain sentences explaining the vote, in the language of the motion.'),
  vote: z.enum(['approve', 'reject']),
});

const MOTION_SYSTEM = `You are the docket clerk of the MAGI decision system. MAGI can only approve or reject a motion, so your job is to turn whatever the user typed into one motion that three voting units can say yes or no to.

Write a single affirmative proposition in the user's own language, short enough to read at a glance (about 40 characters in Chinese or Japanese, about 20 words in English), keeping their intent and the concrete details that matter.
- If the input already proposes something, tighten it.
- If it offers alternatives ("A or B"), the motion proposes the first alternative, so that approval means A and rejection means B.
- If it is an open question, propose the most natural concrete course of action it implies.

Do not answer the question or add an opinion; only state the motion.`;

const Motion = z.object({ motion: z.string().describe('The motion as one affirmative proposition in the user\'s language.') });

// ---------- 小工具 ----------
function readJson(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error('body too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(Object.assign(new Error('invalid JSON'), { status: 400 })); } });
    req.on('error', reject);
  });
}
const sendJson = (res, status, obj) => { res.statusCode = status; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(obj)); };

// 只接受本页面自己发来的请求：别的网站想借用户的浏览器打这个本机接口时，Origin 对不上，自定义请求头也过不了跨域预检
function sameOrigin(req) {
  if (req.headers['x-magi'] !== '1') return false;
  const o = req.headers.origin;
  if (!o) return true;
  try { return new URL(o).host === req.headers.host; } catch { return false; }
}

const hasServerCredentials = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

function makeClient(req, body) {
  const key = typeof req.headers['x-magi-key'] === 'string' ? req.headers['x-magi-key'].trim() : '';
  const baseURL = typeof body.baseURL === 'string' && /^https?:\/\//.test(body.baseURL.trim()) ? body.baseURL.trim() : '';
  const opts = {};
  if (key) opts.apiKey = key;
  if (baseURL) opts.baseURL = baseURL;
  // 页面没填密钥时不传 apiKey：SDK 自己按 ANTHROPIC_API_KEY → ANTHROPIC_AUTH_TOKEN → `ant auth login` 的配置去找
  return { client: new Anthropic(opts), firstParty: !baseURL };
}

function requestShape(body, firstParty) {
  const model = typeof body.model === 'string' && body.model.trim() ? body.model.trim() : DEFAULT_MODEL;
  const effort = EFFORTS.has(body.effort) ? body.effort : 'medium';
  return { model, effort, extra: firstParty ? { betas: [FALLBACK_BETA], fallbacks: 'default' } : {} };
}

// 按"最具体的在前"分开处理，页面上才能告诉用户是密钥不对、型号不对、限流还是网络问题
function describeError(err) {
  if (err instanceof Anthropic.AuthenticationError) return { status: 401, kind: 'auth', message: 'API 密钥无效或已失效。' };
  if (err instanceof Anthropic.PermissionDeniedError) return { status: 403, kind: 'permission', message: '这把密钥没有调用该型号的权限。' };
  if (err instanceof Anthropic.NotFoundError) return { status: 404, kind: 'model', message: '找不到这个型号，请检查型号名称。' };
  if (err instanceof Anthropic.RateLimitError) return { status: 429, kind: 'rate_limit', message: '请求过于频繁，被限流了，稍后再试。' };
  if (err instanceof Anthropic.APIConnectionError) return { status: 502, kind: 'network', message: '连不上接口服务器（网络或地址问题）。' };
  if (err instanceof Anthropic.APIError) return { status: err.status || 500, kind: err.type || 'api', message: err.message };
  // SDK 找不到任何凭据时抛的是普通的 AnthropicError
  if (/api[_ ]?key|auth/i.test(String(err?.message))) return { status: 401, kind: 'no_credentials', message: '没有配置 API 密钥：请在「接口设置」里填写，或在项目根目录的 .env.local 里设置 ANTHROPIC_API_KEY。' };
  return { status: err?.status || 500, kind: 'internal', message: String(err?.message || err) };
}

// ---------- 接口 ----------
async function handleMotion(req, res) {
  const body = await readJson(req);
  const question = String(body.question || '').trim();
  if (!question) return sendJson(res, 400, { error: { kind: 'bad_request', message: '问题是空的。' } });
  const { client, firstParty } = makeClient(req, body);
  const { model, extra } = requestShape(body, firstParty);
  const msg = await client.beta.messages.parse({
    model, max_tokens: 16000, ...extra,
    system: MOTION_SYSTEM,
    output_config: { effort: 'low', format: betaZodOutputFormat(Motion) },   // 只是把问题改写成一句议案，用最低的努力程度就够
    messages: [{ role: 'user', content: question }],
  });
  if (msg.stop_reason === 'refusal') return sendJson(res, 200, { refusal: { category: msg.stop_details?.category ?? null } });
  const motion = msg.parsed_output?.motion?.trim();
  if (!motion) return sendJson(res, 502, { error: { kind: 'bad_output', message: msg.stop_reason === 'max_tokens' ? '输出被截断了。' : '接口返回的内容不合格式。' } });
  sendJson(res, 200, { motion, model: msg.model });
}

async function handleUnit(req, res) {
  const body = await readJson(req);
  const id = String(body.unit || '').toUpperCase();
  const motion = String(body.motion || '').trim(), question = String(body.question || '').trim();
  if (!UNITS[id] || !motion) return sendJson(res, 400, { error: { kind: 'bad_request', message: '缺少机名或议案。' } });
  const { client, firstParty } = makeClient(req, body);
  const { model, effort, extra } = requestShape(body, firstParty);

  res.statusCode = 200;
  res.setHeader('content-type', 'text/event-stream; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-accel-buffering', 'no');
  const send = (event, data) => { if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };

  const stream = client.beta.messages.stream({
    model, max_tokens: 16000, ...extra,
    system: unitSystem(id),
    thinking: { type: 'adaptive', display: 'summarized' },      // 把思考过程的摘要也流出来，显示在各机的终端画面上
    output_config: { effort, format: betaZodOutputFormat(Verdict) },
    messages: [{ role: 'user', content: `Motion:\n${motion}\n\nOriginal wording from the user:\n${question || motion}` }],
  });
  req.on('close', () => { if (!res.writableEnded) stream.abort(); });   // 页面中止或刷新时，上游请求也一起停掉
  stream.on('thinking', (d) => send('thinking', { d }));
  stream.on('text', (d) => send('text', { d }));
  try {
    const msg = await stream.finalMessage();
    // 先看 stop_reason 再读内容：拒答时内容可能是空的，也可能不合格式
    if (msg.stop_reason === 'refusal') send('done', { status: 'abstain', refusal: { category: msg.stop_details?.category ?? null }, model: msg.model });
    else if (msg.parsed_output) send('done', { status: msg.parsed_output.vote, statement: msg.parsed_output.statement, model: msg.model, usage: msg.usage });
    else send('error', { status: 502, kind: 'bad_output', message: msg.stop_reason === 'max_tokens' ? '输出被截断了。' : '接口返回的内容不合格式。' });
  } catch (err) {
    if (!(err instanceof Anthropic.APIUserAbortError)) send('error', describeError(err));
  }
  res.end();
}

async function handle(req, res, next) {
  const url = (req.url || '').split('?')[0];
  if (!url.startsWith('/api/magi/')) return next();
  try {
    if (url === '/api/magi/status' && req.method === 'GET') return sendJson(res, 200, { ok: true, serverKey: hasServerCredentials(), defaultModel: DEFAULT_MODEL });
    if (req.method !== 'POST') return sendJson(res, 405, { error: { kind: 'method', message: 'POST only' } });
    if (!sameOrigin(req)) return sendJson(res, 403, { error: { kind: 'origin', message: 'cross-origin request refused' } });
    if (url === '/api/magi/motion') return await handleMotion(req, res);
    if (url === '/api/magi/unit') return await handleUnit(req, res);
    return sendJson(res, 404, { error: { kind: 'not_found', message: url } });
  } catch (err) {
    const e = describeError(err);
    if (res.headersSent) { if (!res.writableEnded) res.end(); return; }
    sendJson(res, e.status >= 400 && e.status < 600 ? e.status : 500, { error: e });
  }
}

/** Vite 插件：开发服务器和 `vite preview` 都挂上 /api/magi/* */
export function magiRelay() {
  return {
    name: 'magi-relay',
    configureServer(server) { server.middlewares.use(handle); },
    configurePreviewServer(server) { server.middlewares.use(handle); },
  };
}

// MAGI 的各种画面（画在 canvas 上，再贴到模型里）。版式和读数见 docs/command-room-research.md §10（量测方法和数值在 §10.9）。
import { jp, en, JP, EN } from '../kit.js';
import { UNITS } from './engine.js';

const OR = '#f6a51f', TEAL = '#39d2aa', MINT = '#6cf3b3', RED = '#ee2a22', BG = '#140909', INK = '#0a0a0a';
// 状态画面（版式 A）专用：色块的浅蓝和深红、「審議中」的黄字、外框和描边的细红线、色块上流动的细线（M1、M2 取色；橙色和青绿沿用 M4 的）
const BLUE_A = '#62a8de', RED_A = '#c4140e', AMBER_A = '#e9a52a', YEL_A = '#ead36e', LINE_A = '#cf3a22', SCAN_A = 'rgba(8,28,72,0.8)';
const SERIF = `"Times New Roman",Times,${JP}`;
// 议案和各机的回答可能是任何语言。和别处一样用特粗明朝体（用户指正：原先这里用的是微软雅黑，是黑体）：
// 中文先找 Noto Serif SC Black，日文假名等落到 Noto Serif JP Black——两者是同一套设计，混排时粗细一致；都没有时退到系统的宋体 / 明朝体。
export const MIN = '"Noto Serif SC","Noto Serif JP","Source Han Serif SC","Songti SC","STZhongsong","SimSun","Yu Mincho","MS Mincho",serif';
const VOTE = { approve: ['承認', MINT], reject: ['否定', RED], abstain: ['保留', OR], error: ['異常', RED] };
const RESULT = { approved: ['可決', MINT], rejected: ['否決', RED], void: ['不成立', OR] };

/** 自动折行（中日文逐字断，西文尽量不拆单词），返回行数组 */
export function wrap(ctx, text, maxW, maxLines = 99) {
  const lines = []; let line = '';
  const tokens = String(text).split(/(\n|[A-Za-z0-9_'’.,:;!?()%$#@&+\-/]+\s*|\s+)/).filter((s) => s !== undefined && s !== '');
  const push = () => { lines.push(line.trimEnd()); line = ''; };
  for (const tk of tokens) {
    if (tk === '\n') { push(); continue; }
    const parts = /^[A-Za-z0-9_'’.,:;!?()%$#@&+\-/]/.test(tk) ? [tk] : [...tk];
    for (const p of parts) {
      if (ctx.measureText(line + p).width > maxW && line) {
        push();
        if (/^\s+$/.test(p)) continue;
      }
      if (ctx.measureText(p).width > maxW) { for (const ch of p) { if (ctx.measureText(line + ch).width > maxW && line) push(); line += ch; } } else line += p;
    }
  }
  if (line.trim()) push();
  if (lines.length > maxLines) { const cut = lines.slice(0, maxLines); cut[maxLines - 1] = cut[maxLines - 1].replace(/.{0,2}$/, '…'); return cut; }
  return lines;
}

// ---------- 坐标和排字 ----------
// 画面坐标 u、v 是相对画面宽、高的比例。版式 B 直接用（s = 1）。
// 版式 A 的各项是拿「提訴」的横条当尺子、在同一套比例里量的；它的双线外框比版式 B 的外框小 8%，
// 所以整体放大 1.125 倍、以外框的中心（v = 0.431）为准摆到画面正中，让外框贴近画面四边。
const view = (W, H, s = 1, v0 = 0.5) => ({
  X: (u) => W * (0.5 + (u - 0.5) * s), Y: (v) => H * (0.5 + (v - v0) * s), w: (du) => W * du * s, h: (dv) => H * dv * s,
});

/**
 * 按量得的墨迹尺寸排一串字：w、h 是整串字墨迹的宽和高，(x, y) 是墨迹包围盒的中心（align 为 left 时 x 是左缘）。
 * 原片里的字都做过横向的拉伸或压缩（标题的明朝体压扁加宽，西文压窄），所以宽、高分开给，不靠字号和字体的固有比例。
 */
function ink(ctx, str, x, y, w, h, family, color, { weight = 700, align = 'center' } = {}) {
  ctx.save();
  ctx.font = `${weight} 100px ${family}`; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  const m = ctx.measureText(str), L = m.actualBoundingBoxLeft, R = m.actualBoundingBoxRight, up = m.actualBoundingBoxAscent, dn = m.actualBoundingBoxDescent;
  ctx.translate(x, y); ctx.scale(w / Math.max(1, L + R), h / Math.max(1, up + dn));
  ctx.fillStyle = color; ctx.fillText(str, align === 'left' ? L : (L - R) / 2, (up - dn) / 2);
  ctx.restore();
}

/**
 * 一个明朝体的字：w × h 是"撑满字面的字"的墨迹尺寸（拿「議」当基准量），(cx, cy) 是字面的中心。
 * 各字共用同一比例和基线，字与字之间本来的大小关系不变（「中」比「議」窄，就还是窄）。
 */
function kanji(ctx, ch, cx, cy, w, h, color) {
  ctx.save();
  ctx.font = `900 100px ${JP}`; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
  const m = ctx.measureText('議'), up = m.actualBoundingBoxAscent, dn = m.actualBoundingBoxDescent;
  ctx.translate(cx, cy); ctx.scale(w / Math.max(1, m.actualBoundingBoxLeft + m.actualBoundingBoxRight), h / Math.max(1, up + dn));
  ctx.fillStyle = color; ctx.fillText(ch, 0, (up - dn) / 2);
  ctx.restore();
}

/** 机名：粗体无衬线，机名和编号之间是一个实心圆点（M2：圆点直径约为字高的 0.3）。(cx, cy) 是中心，w 是整串的宽，h 是大写字母的高 */
function unitLabel(ctx, name, num, cx, cy, w, h, color) {
  ctx.save();
  ctx.font = `700 100px ${EN}`; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.fillStyle = color;
  const wn = ctx.measureText(name).width, wd = ctx.measureText(String(num)).width, cap = ctx.measureText('H').actualBoundingBoxAscent;
  const dot = 0.3 * h, sx = (w - 2.7 * dot) / (wn + wd), sy = h / cap;        // 圆点两边各空 0.9、0.8 个圆点
  let x = cx - w / 2;
  const put = (str, adv) => { ctx.save(); ctx.translate(x, cy + h / 2); ctx.scale(sx, sy); ctx.fillText(str, 0, 0); ctx.restore(); x += adv * sx; };
  put(name, wn); x += 0.9 * dot;
  ctx.beginPath(); ctx.arc(x + dot / 2, cy, dot / 2, 0, Math.PI * 2); ctx.fill(); x += 1.8 * dot;
  put(String(num), wd);
  ctx.restore();
}

// ---------- 「提訴 / 決議」画面：两种版式共用的部分 ----------
// 标题（M4，800×600 的正面画面逐项量）：左右各一组，上下各一条青绿横带（每条四根细线：线粗 2 px、间距 3.3 px），
// 中间两个压扁加宽的特粗明朝体字（每字宽 78、高 55 px，即 1.42 : 1）。整个画面左右对称，中线在画面正中。
function header(ctx, V) {
  ctx.fillStyle = TEAL;
  for (const [x0, x1] of [[0.100, 0.361], [0.639, 0.900]]) for (const y of [0.1217, 0.2483]) for (let k = 0; k < 4; k++) ctx.fillRect(V.X(x0), V.Y(y + k * 0.0055), V.w(x1 - x0), Math.max(1.2, V.h(0.0033)));
  [['提', 0.172], ['訴', 0.289], ['決', 0.711], ['議', 0.828]].forEach(([c, x]) => kanji(ctx, c, V.X(x), V.Y(0.195), V.w(0.0975), V.h(0.0917), OR));
}

// 「CODE」一行和下面四行小字。两种版式的字号和位置不同：版式 A 的这一块小一号、缩进更多，好让出下面 CASPER 的位置。
// 小字是一格一个字、字距很宽的粗体：字宽 glyph、格距 pitch；rowY 是各行大写字母的中线。
const TEXT_B = { codeX: 0.110, codeY: 0.3075, codeW: 0.190, codeH: 0.055, codeWeight: 700, rowX: 0.110, rowY: [0.3733, 0.4083, 0.4433, 0.4775], rowH: 0.025, pitch: 0.0141, glyph: 0.0106 };   // M4
const TEXT_A = { codeX: 0.1251, codeY: 0.293, codeW: 0.196, codeH: 0.045, codeWeight: 400, rowX: 0.1618, rowY: [0.3435, 0.3715, 0.3998, 0.428], rowH: 0.020, pitch: 0.0141, glyph: 0.0106 };      // M1、M2
function textBlock(ctx, V, s, t, L) {
  ink(ctx, `CODE : ${s.code}`, V.X(L.codeX), V.Y(L.codeY), V.w(L.codeW), V.h(L.codeH), EN, OR, { weight: L.codeWeight, align: 'left' });
  const typing = s.phase === 'motion' ? 'A'.repeat(Math.min(3, 1 + Math.floor((t * 2) % 4))) + (Math.floor(t * 4) % 2 ? '_' : '') : 'AAA';   // M4：PRIORITY 一行是逐字打出来的
  const lines = ['FILE:MAGI_SYS', `EXTENTION:${s.extension}`, `EX_MODE:${s.mode === 'api' ? 'ON' : 'OFF'}`, `PRIORITY:${typing}`];
  ctx.save();
  ctx.font = `700 100px ${EN}`; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center'; ctx.fillStyle = OR;
  const cap = V.h(L.rowH), sx = V.w(L.glyph) / ctx.measureText('N').width, sy = cap / ctx.measureText('H').actualBoundingBoxAscent;
  const fat = cap * 0.03 / sx;                                        // 字压窄以后竖笔变细了，左右各错开一点再描一遍，补回原片那种粗细（M4：竖笔约为字高的 0.17）
  lines.forEach((ln, r) => [...ln].forEach((ch, i) => {
    ctx.save(); ctx.translate(V.X(L.rowX + L.pitch * i + L.glyph / 2), V.Y(L.rowY[r]) + cap / 2); ctx.scale(sx, sy);
    for (const dx of [-fat, 0, fat]) ctx.fillText(ch, dx, 0);
    ctx.restore();
  }));
  ctx.restore();
}

/** 決議栏的状态框：双线框，里面是明朝体的状态字。box = [x0, y0, x1, y1]（外线） */
function statusBox(ctx, V, box, label, color, blink) {
  const [x0, y0, x1, y1] = box, x = V.X(x0), y = V.Y(y0), w = V.w(x1 - x0), h = V.h(y1 - y0), g = V.h(0.0078);
  ctx.save();
  ctx.strokeStyle = color; ctx.globalAlpha = 0.6; ctx.lineWidth = Math.max(1.5, V.h(0.0035));         // 框线比字暗（M4：字是亮红，线是暗红）
  ctx.strokeRect(x, y, w, h); ctx.strokeRect(x + g, y + g, w - 2 * g, h - 2 * g);
  ctx.restore();
  if (blink) return;
  // 三个字时每字宽 0.040、间距 0.0456（M4「審議中」）；两个字时每字宽 0.045、间距 0.0605（M2「否決」）；字高都是 0.062
  const chars = [...label], n = chars.length, gw = n > 2 ? 0.040 : 0.045, pitch = n > 2 ? 0.0456 : 0.0605;
  chars.forEach((ch, i) => kanji(ctx, ch, x + w / 2 + V.w(pitch) * (i - (n - 1) / 2), y + h / 2, V.w(gw), V.h(0.062), color));
}

/** 状态框里该显示什么：[字, 颜色, 这一刻是否熄灭]。「審議中」在版式 B 里是红字（M4），在版式 A 里是黄字（M1） */
function resultLabel(s, t, pending = RED) {
  if (s.phase === 'motion' || s.phase === 'deliberating') return ['審議中', pending, Math.floor(t * 2.2) % 5 === 4];
  if (s.phase === 'resolved') return [...RESULT[s.result], false];
  if (s.phase === 'failed') return ['中断', RED, false];
  return null;
}

// ---------- 版式 B：审议画面（圆环上三个方块；M4） ----------
// 机体在圆环上的方位角（画布坐标，y 向下）、文字的旋转、机名在方块的上边还是下边
const GEO_B = { BALTHASAR: { a: -90, rot: 0, nameAt: 1 }, CASPER: { a: 150, rot: 60, nameAt: -1 }, MELCHIOR: { a: 30, rot: -60, nameAt: -1 } };
function versionB(ctx, W, H, s, t) {
  const V = view(W, H);
  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
  // 外框：一圈橙色粗线（线心 x 0.059–0.937、y 0.093–0.935，粗 6–7 px / 600）
  ctx.strokeStyle = OR; ctx.lineWidth = Math.max(2, H * 0.0105);
  ctx.strokeRect(W * 0.0594, H * 0.093, W * 0.8775, H * 0.842);
  header(ctx, V); textBlock(ctx, V, s, t, TEXT_B);
  if (s.mode === 'sim') en(ctx, 'SIMULATION', W * 0.116, H * 0.905, H * 0.024, { color: OR, align: 'left' });
  // 圆环：圆心在画面正中偏下（0.50 W, 0.55 H），半径 0.275 H；三个方块的中心在环上，边长 0.308 H
  const cx = W * 0.5, cy = H * 0.55, R = H * 0.275, side = H * 0.308, live = s.phase === 'deliberating';
  ctx.strokeStyle = OR; ctx.lineWidth = Math.max(1.5, H * 0.0034);
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
  for (const u of UNITS) {
    const g = GEO_B[u.id], st = s.units[u.id], a = g.a * Math.PI / 180;
    // 审议中的机体一明一灭（各机错开），表决完的常亮；审议被中止后，还没表决的机体不再闪
    const lit = st.status === 'thinking' ? live && Math.floor(t * 2.4 + u.n * 0.7) % 2 === 0 : st.status !== 'idle';
    const fill = st.status === 'reject' || st.status === 'error' ? RED : st.status === 'abstain' ? OR : MINT;
    ctx.save(); ctx.translate(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.rotate(g.rot * Math.PI / 180);
    ctx.fillStyle = lit ? fill : BG; ctx.fillRect(-side / 2, -side / 2, side, side);
    ctx.strokeStyle = OR; ctx.strokeRect(-side / 2, -side / 2, side, side);
    if (lit) {
      en(ctx, u.id, 0, g.nameAt * side * 0.39, side * 0.13, { color: INK, squeeze: 0.92 });
      if (VOTE[st.status]) jp(ctx, VOTE[st.status][0], 0, -g.nameAt * side * 0.06, side * 0.36, { color: INK, squeeze: 0.95 });
      else en(ctx, String(u.n), 0, -g.nameAt * side * 0.08, side * 0.5, { color: INK, squeeze: 1 });
    }
    ctx.restore();
  }
  ink(ctx, 'MAGI', W * 0.4994, H * 0.539, W * 0.151, H * 0.049, SERIF, OR);
  const r = resultLabel(s, t); if (r) statusBox(ctx, V, [0.729, 0.302, 0.896, 0.398], ...r);
}

// ---------- 版式 A：状态画面（三大块色面，磯光雄设计；M1、M2） ----------
// 这个版式在片中总是斜着拍的。尺寸是把 M1、M2 两幅画面各自做透视校正（由色块的边求两个消失点）、
// 再用「提訴」的横条定比例后量的；两幅互相吻合到 0.008 以内，左右对称。
const A_XI = 0.0565, A_XO = 0.370, A_CW = 0.1305, A_BH = 0.1333;      // 下面两块的内缘、外缘到中线的距离；切角的宽；BALTHASAR 的半宽
const A_YT = 0.48, A_YC = 0.618, A_YB = 0.772;                        // 下面两块的上缘、切角的止点、下缘
const A_MID = 0.5 - (A_XI + A_XO) / 2;                                // CASPER 的中线（MELCHIOR 的是 1 − A_MID）
// pts：轮廓；label：机名 [中心 x, 中心 y, 整串的宽, 字高]；vote：表决字的中心
const POLY_A = {
  // 上缘与「提訴」上面那条横带平齐，下面两角切掉，底边正好与下面两块之间的空隙等宽。机名压得很窄，在块的中下部
  BALTHASAR: { pts: [[0.5 - A_BH, 0.126], [0.5 + A_BH, 0.126], [0.5 + A_BH, 0.4628], [0.5 + A_XI, 0.548], [0.5 - A_XI, 0.548], [0.5 - A_BH, 0.4628]], label: [0.498, 0.3926, 0.253, 0.051], vote: [0.5, 0.262] },
  CASPER: { pts: [[0.5 - A_XO, A_YT], [0.5 - A_XI - A_CW, A_YT], [0.5 - A_XI, A_YC], [0.5 - A_XI, A_YB], [0.5 - A_XO, A_YB]], label: [A_MID, 0.642, 0.222, 0.043], vote: [A_MID, 0.718] },           // 右上角切掉
  MELCHIOR: { pts: [[0.5 + A_XI + A_CW, A_YT], [0.5 + A_XO, A_YT], [0.5 + A_XO, A_YB], [0.5 + A_XI, A_YB], [0.5 + A_XI, A_YC]], label: [1 - A_MID, 0.642, 0.268, 0.043], vote: [1 - A_MID, 0.718] },   // 左上角切掉
};

// 入侵的镜头里（M1），红色是按大小不一的矩形小块一格一格扩展的，还没变色的地方先出现细线勾出的小块轮廓。
// 这里借用这套画法：审议中的机体上有细线勾的小块在流动；表决为否定（或保留、异常）时，颜色按同样的小块从中间铺满整块。
const CELLS = {};
function cellsOf(u) {
  if (CELLS[u.id]) return CELLS[u.id];
  let seed = u.n * 7919 + 17;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const P = POLY_A[u.id].pts, xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), out = [];
  const split = (a, b, c, d, depth) => {
    const w = (c - a) * 4 / 3, h = d - b;                              // 都折成相对画面高的长度再比
    if ((w < 0.045 && h < 0.045) || depth > 7 || (depth > 2 && w < 0.09 && h < 0.09 && rnd() < 0.45)) { out.push([a, b, c, d]); return; }
    const k = 0.3 + rnd() * 0.4;
    if (w > h * (0.7 + rnd() * 0.6)) { const m = a + (c - a) * k; split(a, b, m, d, depth + 1); split(m, b, c, d, depth + 1); }
    else { const m = b + (d - b) * k; split(a, b, c, m, depth + 1); split(a, m, c, d, depth + 1); }
  };
  split(x0, y0, x1, y1, 0);
  // 扩展的次序：从块中间偏一点的地方起，由近到远，带一点随机
  const cx = (x0 + x1) / 2 + (rnd() - 0.5) * (x1 - x0) * 0.3, cy = (y0 + y1) / 2 + (rnd() - 0.5) * (y1 - y0) * 0.3;
  const key = new Map(out.map((q) => [q, Math.hypot(((q[0] + q[2]) / 2 - cx) * 4 / 3, (q[1] + q[3]) / 2 - cy) * (0.75 + rnd() * 0.5)]));
  return (CELLS[u.id] = out.sort((p, q) => key.get(p) - key.get(q)));
}
const SPREAD = 900;                                                    // 颜色铺满一块用的时间（毫秒）

function versionA(ctx, W, H, s, t) {
  const V = view(W, H, 1.125, 0.431), lw = Math.max(1.5, V.h(0.003));
  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
  // 外框：里外两圈细红线（M1：里圈 x 0.095–0.905、y 0.051–0.827；外圈 x 0.077–0.923、y 0.002–0.862）
  ctx.strokeStyle = LINE_A; ctx.lineWidth = lw;
  for (const [x0, y0, x1, y1] of [[0.0952, 0.0508, 0.9048, 0.827], [0.0774, 0.002, 0.9226, 0.862]]) ctx.strokeRect(V.X(x0), V.Y(y0), V.w(x1 - x0), V.h(y1 - y0));
  header(ctx, V); textBlock(ctx, V, s, t, TEXT_A);
  if (s.mode === 'sim') ink(ctx, 'SIMULATION', V.X(0.5 - A_XO), V.Y(0.8), V.w(0.118), V.h(0.016), EN, OR, { align: 'left' });

  const live = s.phase === 'deliberating', now = performance.now();
  for (const u of UNITS) {
    const p = POLY_A[u.id], st = s.units[u.id], cells = cellsOf(u);
    const path = () => { ctx.beginPath(); p.pts.forEach(([x, y], i) => (i ? ctx.lineTo(V.X(x), V.Y(y)) : ctx.moveTo(V.X(x), V.Y(y)))); ctx.closePath(); };
    const rect = (q, pad = 0) => [V.X(q[0]) - pad, V.Y(q[1]) - pad, V.w(q[2] - q[0]) + 2 * pad, V.h(q[3] - q[1]) + 2 * pad];
    // 正常是浅蓝；承認的机体保持浅蓝，否定的变红（原片里红色 = 被夺取的机体），保留是琥珀色
    const tint = st.status === 'reject' || st.status === 'error' ? RED_A : st.status === 'abstain' ? AMBER_A : null;
    const k = tint ? (st.t ? Math.min(1, (now - st.t) / SPREAD) : 1) : 1;      // 变色铺到了几成；st.t 是表决落定的时刻
    path(); ctx.fillStyle = BLUE_A; ctx.fill();
    ctx.save(); path(); ctx.clip();
    ctx.strokeStyle = SCAN_A; ctx.lineWidth = lw * 0.7;
    if (tint && k >= 1) { ctx.fillStyle = tint; ctx.fillRect(0, 0, W, H); }
    else if (tint) {
      const n = Math.ceil(k * cells.length);
      ctx.fillStyle = tint; for (let i = 0; i < n; i++) ctx.fillRect(...rect(cells[i], 0.6));
      for (let i = n; i < Math.min(cells.length, n + 5); i++) ctx.strokeRect(...rect(cells[i]));          // 下一批要变色的小块先勾出轮廓
    } else if (st.status === 'thinking' && live) {
      // 审议中：一圈小块从中间向外流动，深浅两种蓝交替，带细线轮廓（各机错开）
      const i0 = Math.floor(t * 7 + u.n * 5);
      for (let j = 0; j < 10; j++) {
        const r = rect(cells[(i0 + j * 3) % cells.length]);
        ctx.fillStyle = j % 3 ? 'rgba(160,214,250,0.5)' : 'rgba(24,74,140,0.42)'; ctx.fillRect(...r); ctx.strokeRect(...r);
      }
    }
    ctx.restore();
    path(); ctx.strokeStyle = LINE_A; ctx.lineWidth = lw; ctx.stroke();        // 每块外面贴着一圈细红线
    unitLabel(ctx, u.id, u.n, V.X(p.label[0]), V.Y(p.label[1]), V.w(p.label[2]), V.h(p.label[3]), INK);
    // 表决：压扁加宽的明朝体（与标题同一路数），写在机名旁边的空处；变色铺过大半才出现
    if (VOTE[st.status] && k > 0.6) [...VOTE[st.status][0]].forEach((ch, i) => kanji(ctx, ch, V.X(p.vote[0] + (i - 0.5) * 0.078), V.Y(p.vote[1]), V.w(0.065), V.h(0.06), INK));
  }

  // 三块之间的三根橙色短条（粗 0.014）：横的一根连着下面两块，斜的两根（43°）跨在 BALTHASAR 的切角和下面两块的切角之间；「MAGI」在三根之间
  const bt = V.h(0.014), bl = V.h(0.052);
  ctx.fillStyle = OR;
  ctx.fillRect(V.X(0.5 - A_XI), V.Y(0.668) - bt / 2, V.w(2 * A_XI), bt);
  for (const sg of [-1, 1]) { ctx.save(); ctx.translate(V.X(0.5 + sg * 0.1044), V.Y(0.5325)); ctx.rotate(sg * 43 * Math.PI / 180); ctx.fillRect(-bl / 2, -bt / 2, bl, bt); ctx.restore(); }
  ink(ctx, 'MAGI', V.X(0.5), V.Y(0.592), V.w(0.0936), V.h(0.035), SERIF, OR);
  const r = resultLabel(s, t, YEL_A); if (r) statusBox(ctx, V, [0.707, 0.350, 0.866, 0.443], ...r);
}

/** 「提訴 / 決議」画面（投影面和操作员台的小显示框用）：提訴（整理议案）时是版式 A，开始审议后换成版式 B */
export function drawBoard(ctx, W, H, s, t) {
  ctx.save();
  if (s.phase === 'idle' || s.phase === 'motion') versionA(ctx, W, H, s, t); else versionB(ctx, W, H, s, t);
  ctx.restore();
}

/** 状态画面（青叶席前面的大显示屏用）：始终是版式 A，三机的表决直接显示在各自的色块上 */
export function drawStatus(ctx, W, H, s, t) {
  ctx.save();
  versionA(ctx, W, H, s, t);
  ctx.restore();
}

// ---------- 通告面板：大坑上方倾斜的投影面上的那块（原片：十几行重复的 COMPUTERS HAVE OPTED FOR SELF DESTRUCTION.） ----------
export function drawAnnouncement(ctx, W, H, s, t, k = 1) {
  const [, col] = RESULT[s.result] || ['', RED];
  const line = s.result === 'approved' ? 'MAGI HAS APPROVED THE MOTION.' : s.result === 'rejected' ? 'MAGI HAS REJECTED THE MOTION.' : 'MAGI COULD NOT REACH A RESOLUTION.';
  ctx.save(); ctx.globalAlpha = k * (Math.floor(t * 9) % 7 === 0 ? 0.55 : 1);
  ctx.strokeStyle = col; ctx.lineWidth = W * 0.006; ctx.strokeRect(W * 0.03, H * 0.03, W * 0.94, H * 0.94);
  const rows = 15, rh = H * 0.9 / rows;
  ctx.font = `700 ${rh * 0.78}px ${EN}`; ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const sq = Math.min(1, (W * 0.9) / ctx.measureText(line).width);
  for (let i = 0; i < rows; i++) { ctx.save(); ctx.translate(W / 2, H * 0.05 + rh * (i + 0.5)); ctx.scale(sq, 1); ctx.fillText(line, 0, 0); ctx.restore(); }
  ctx.restore();
}

/** 网格层上的整幅画面（2 : 3）：上半是「提訴 / 決議」画面，下半是议案原文；决议出来后先闪一阵通告面板 */
export function drawTier(ctx, W, H, s, t, sinceDone) {
  ctx.clearRect(0, 0, W, H);
  if (s.phase === 'idle') return;
  if (s.phase === 'resolved' && sinceDone > 1.2 && sinceDone < 10) {
    const k = Math.min(1, (sinceDone - 1.2) * 3) * Math.min(1, (10 - sinceDone) * 2);
    ctx.fillStyle = `rgba(40,0,0,${0.28 * k})`; ctx.fillRect(W * 0.03, H * 0.03, W * 0.94, H * 0.94);
    drawAnnouncement(ctx, W, H, s, t, k);
    return;
  }
  const bh = W * 0.75;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, bh); ctx.clip(); drawBoard(ctx, W, bh, s, t); ctx.restore();
  // 议案
  const y0 = bh + H * 0.03, x0 = W * 0.064, bw = W * 0.872, mh = H * 0.3;
  ctx.fillStyle = 'rgba(20,9,9,0.9)'; ctx.fillRect(x0, y0, bw, mh);
  ctx.strokeStyle = OR; ctx.lineWidth = Math.max(2, W * 0.004);
  ctx.strokeRect(x0, y0, bw, mh);
  jp(ctx, '議案', x0 + W * 0.03, y0 + H * 0.045, H * 0.042, { color: OR, align: 'left', squeeze: 1 });
  en(ctx, 'MOTION ON THE FLOOR', x0 + W * 0.2, y0 + H * 0.048, H * 0.017, { color: OR, align: 'left' });
  ctx.fillStyle = TEAL; for (let k = 0; k < 3; k++) ctx.fillRect(x0 + W * 0.03, y0 + H * (0.08 + k * 0.005), bw - W * 0.06, 2);
  const text = s.motion || (s.phase === 'failed' ? (s.error?.message || '') : s.question);
  const size = H * 0.04; ctx.font = `900 ${size}px ${MIN}`; ctx.fillStyle = s.motion ? '#ffd27a' : OR; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  wrap(ctx, text, bw - W * 0.08, 3).forEach((ln, i) => ctx.fillText(ln, x0 + W * 0.04, y0 + H * 0.105 + i * size * 1.32));
  if (s.phase === 'motion' && Math.floor(t * 3) % 2) en(ctx, 'FILING…', x0 + bw - W * 0.04, y0 + H * 0.048, H * 0.02, { color: RED, align: 'right' });
}

/** 这些画面会用到的日文字，交给字体预加载 */
export const MAGI_GLYPHS = '提訴決議審議中可決否決承認否定保留異常不成立中断議案';

// 房间墙面与屏幕。布局与图形规则见 docs/command-room-research.md §3.3、§4、§5
import * as THREE from 'three';
import { canvasTex, hazard, glow, jp, en, bilingual, seg7, hexPath } from './kit.js';

const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const RED = '#e8231f', AMBER = '#ffb21e';

function honeycomb(ctx, w, h, t, r = 34) {
  ctx.fillStyle = '#1a0000'; ctx.fillRect(0, 0, w, h);
  const dx = r * 1.5, dy = r * Math.sqrt(3);
  for (let i = -1; i * dx < w + r; i++) for (let j = -1; j * dy < h + r; j++) {
    const cx = i * dx, cy = j * dy + (i & 1 ? dy / 2 : 0);
    const f = 0.55 + 0.45 * Math.sin(t * 3 + rnd(i * 31 + j * 7) * 20);
    ctx.fillStyle = `rgb(${200 + 55 * f | 0},${20 + 40 * f | 0},${20 + 20 * f | 0})`;
    hexPath(ctx, cx, cy, r * 0.9); ctx.fill();
  }
}

// 侧屏和后方屏幕：平时显示天空（S6「通常は空が映ってる」、S1「通常は空が映っている」），画面里很亮、近乎发白。
// n 是云的数量，seed 让各块屏幕的云不重样；侧屏和后方屏幕用的是同一个画法。
const brightSky = (n, seed = 0) => (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#8fcbff'); g.addColorStop(0.35, '#dff1ff'); g.addColorStop(1, '#ffffff');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = seed; i < seed + n; i++) { ctx.beginPath(); ctx.ellipse(rnd(i) * w, h * (0.25 + rnd(i + 7) * 0.6), 60 + rnd(i + 3) * 120, 10 + rnd(i + 5) * 18, 0, 0, 7); ctx.fill(); }
};
const drawStrip = brightSky(26);

// 主屏 · 平时：外部影像 + 白色菱形网格 + 目标框 + 七段数码管时钟
function drawMainNormal(ctx, w, h, t) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#1f7fe8'); g.addColorStop(0.6, '#bfe4ff'); g.addColorStop(0.66, '#ffe9d2');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  for (const [base, amp, col, seed] of [[0.66, 70, '#5f7fb0', 3], [0.72, 46, '#3d5a86', 11]]) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 24) ctx.lineTo(x, h * base - amp * (0.5 + 0.5 * Math.sin(x * 0.006 + seed) * Math.cos(x * 0.013 + seed * 2)));
    ctx.lineTo(w, h); ctx.fill();
  }
  ctx.fillStyle = '#24344f'; ctx.fillRect(0, h * 0.78, w, h * 0.22);
  for (let i = 0; i < 110; i++) { const bh = 10 + rnd(i) * 70, bw = 8 + rnd(i + 50) * 16; ctx.fillStyle = rnd(i + 9) > 0.5 ? '#2f4466' : '#1c2a44'; ctx.fillRect(i * 14, h * 0.8 - bh, bw, bh); }
  // 目标：缓慢漂浮的几何体
  const tx = w * 0.56 + Math.sin(t * 0.3) * 80, ty = h * 0.36 + Math.sin(t * 0.7) * 8;
  ctx.fillStyle = '#17306e'; ctx.beginPath(); ctx.moveTo(tx, ty - 92); ctx.lineTo(tx + 120, ty); ctx.lineTo(tx, ty + 92); ctx.lineTo(tx - 120, ty); ctx.fill();
  ctx.fillStyle = '#3f6fd8'; ctx.beginPath(); ctx.moveTo(tx, ty - 92); ctx.lineTo(tx + 120, ty); ctx.lineTo(tx, ty + 14); ctx.lineTo(tx - 120, ty); ctx.fill();
  // 基本图案（S4）：全宽 20 列竖线 + 两组 45° 斜线，斜线间距 = 列宽，交点落在竖线上
  const col = w / 20;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2; ctx.beginPath();
  for (let i = -Math.ceil(h / col) * col; i < w + h; i += col) { ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.moveTo(i + h, 0); ctx.lineTo(i, h); }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.5; ctx.beginPath();
  for (let i = 1; i < 20; i++) { ctx.moveTo(i * col, 0); ctx.lineTo(i * col, h); }
  ctx.stroke();
  // 目标框 + 并列标签
  ctx.strokeStyle = AMBER; ctx.lineWidth = 4;
  const bx = tx - 150, by = ty - 118, bw = 300, bh = 236, c = 34;
  ctx.beginPath();
  for (const [x, y, sx, sy] of [[bx, by, 1, 1], [bx + bw, by, -1, 1], [bx, by + bh, 1, -1], [bx + bw, by + bh, -1, -1]]) { ctx.moveTo(x + sx * c, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * c); }
  ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(bx + bw + 14, by, 250, 96);
  bilingual(ctx, '目標', 'TARGET / UNIDENTIFIED', bx + bw + 24, by + 30, 44, { color: AMBER, align: 'left' });
  en(ctx, `RNG ${String(12000 - ((t * 40) % 4000) | 0).padStart(5, '0')} M`, bx + bw + 24, by + 80, 20, { color: '#fff', align: 'left' });
  // 左上：回线标签
  ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fillRect(250, 40, 380, 104);
  ctx.fillStyle = AMBER; ctx.fillRect(250, 40, 10, 104);
  bilingual(ctx, '外部映像回線', 'EXTERNAL VIEW  /  CAM-07  /  LIVE', 276, 76, 50, { color: '#fff', align: 'left' });
  // 右下：时钟
  const d = new Date(), cl = [d.getHours(), d.getMinutes(), d.getSeconds()].map((v) => String(v).padStart(2, '0')).join(':');
  ctx.fillStyle = 'rgba(0,0,0,0.78)'; ctx.fillRect(w - 600, h - 150, 340, 104);
  en(ctx, 'TIME', w - 586, h - 132, 16, { color: AMBER, align: 'left' });
  jp(ctx, '現在時刻', w - 520, h - 132, 18, { color: AMBER, align: 'left' });
  seg7(ctx, cl, w - 576, h - 112, 54);
}

// 主屏 · 警报：大块红色六边形面板 + 中央状态说明 + MAGI 三机 + WARNING
function drawMainAlert(ctx, w, h, t) {
  ctx.fillStyle = '#160000'; ctx.fillRect(0, 0, w, h);
  const r = 118, dx = r * 1.5, dy = r * Math.sqrt(3);
  const labels = [['警報', 'ALERT'], ['非常事態', 'EMERGENCY'], ['使徒', 'ANGEL'], ['迎撃', 'INTERCEPT'], ['警戒', 'CAUTION']];
  for (let i = -1; i * dx < w + r; i++) for (let j = -1; j * dy < h + r; j++) {
    const cx = i * dx, cy = j * dy + (i & 1 ? dy / 2 : 0), k = Math.abs(i * 3 + j * 5);
    const f = 0.7 + 0.3 * Math.sin(t * 4 + k);
    hexPath(ctx, cx, cy, r * 0.94); ctx.fillStyle = `rgb(${190 + 50 * f | 0},${22 + 20 * f | 0},${20 + 14 * f | 0})`; ctx.fill();
    hexPath(ctx, cx, cy, r * 0.8); ctx.strokeStyle = 'rgba(255,190,170,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    const [a, b] = labels[k % labels.length];
    bilingual(ctx, a, b, cx, cy - 10, 46, { color: 'rgba(255,225,215,0.9)' });
  }
  hazard(ctx, 0, 0, w, 34, '#ffd21e', '#111', 22); hazard(ctx, 0, h - 34, w, 34, '#ffd21e', '#111', 22);
  // 中央状态
  const pw = 780, ph = 220, px = (w - pw) / 2, py = h * 0.5 - ph / 2 - 40;
  ctx.fillStyle = 'rgba(20,0,0,0.9)'; ctx.fillRect(px, py, pw, ph);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.strokeRect(px + 8, py + 8, pw - 16, ph - 16);
  const on = Math.sin(t * 7) > -0.4;
  jp(ctx, '総員第一種戦闘配置', w / 2, py + 86, 100, { color: on ? '#fff' : '#ff8a7a', squeeze: 0.72 });
  en(ctx, 'ALL PERSONNEL : BATTLE STATIONS LEVEL 1', w / 2, py + 170, 34);
  // MAGI 三机
  ['MELCHIOR·1', 'BALTHASAR·2', 'CASPER·3'].forEach((n, i) => {
    const x = w / 2 - 390 + i * 264, y = py + ph + 22;
    ctx.fillStyle = RED; ctx.fillRect(x, y, 252, 92); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(x, y, 252, 92);
    en(ctx, 'MAGI', x + 12, y + 18, 18, { align: 'left' });
    en(ctx, n, x + 12, y + 54, 28, { align: 'left' });
    jp(ctx, '可決', x + 212, y + 50, 36, { color: '#fff' });
  });
  // 左：パターン青
  ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillRect(118, h * 0.5 - 135, 236, 190);
  bilingual(ctx, 'パターン青', 'BLOOD TYPE : BLUE', 236, h * 0.5 - 75, 58, { color: '#5fc8ff', squeeze: 0.7 });
  jp(ctx, '使徒と確認', 236, h * 0.5 + 20, 32, { color: '#fff' });
  // 右：WARNING
  const wx = w - 236, wy = h * 0.5 - 50;
  ctx.fillStyle = '#ffd21e'; ctx.beginPath(); ctx.moveTo(wx, wy - 86); ctx.lineTo(wx + 96, wy + 70); ctx.lineTo(wx - 96, wy + 70); ctx.fill();
  ctx.fillStyle = '#111'; ctx.fillRect(wx - 9, wy - 34, 18, 60); ctx.fillRect(wx - 9, wy + 36, 18, 18);
  en(ctx, 'WARNING', wx, wy + 104, 44, { color: '#ffd21e' });
}

export function buildRoom(scene, updaters) {
  const g = new THREE.Group();
  // 长方形大厅：宽 54、深 138；墙、天花板、地面全黑（S1、S4）
  const WALL = 17.2, ZR = 2.8,   // 侧墙就在灯窗所在的平面上：窗的上方就是墙本身，没有退台，侧屏与窗同面（用户指正）
        ZF = 80, YB = -2, YT = 58;

  const wallMat = new THREE.MeshBasicMaterial({ color: '#04040b', side: THREE.FrontSide });
  const wall = (w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); };
  const depth = ZF - ZR, zc = (ZF + ZR) / 2, hc = (YT + YB) / 2;
  wall(depth, YT - YB, -WALL - 0.3, hc, zc, Math.PI / 2);
  wall(depth, YT - YB, WALL + 0.3, hc, zc, -Math.PI / 2);
  wall(WALL * 2 + 1, YT - YB, 0, hc, ZF + 0.3, Math.PI);
  wall(WALL * 2 + 1, YT - YB, 0, hc, ZR - 0.3, 0);
  // 地面（底面）与天花板
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(WALL * 2 + 1, depth), new THREE.MeshBasicMaterial({ color: '#0b0a1c' }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, YB, zc); g.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(WALL * 2 + 1, depth), wallMat);
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, YT, zc); g.add(ceil);

  // 左右侧屏（S1、S4、S6 放大量测，见 docs §9.7）：
  //  - 不是整面墙的大屏，而是灯墙上方隔着一段黑墙的一条带子；前端在副发令所前沿上方（S6），不到前墙
  //  - 带子绕过后墙角（圆角），再沿后墙向内延伸到背板端外侧约 1.5 m 处，端头是圆角（S1 两侧都画了；S4 正面图上是两条 L 形圆角带）
  //  - 高度：后墙上和后墙角处 28.1–32.2（S4：带顶紧贴下排后方屏幕下沿；S1 反投影 27–32.5）；
  //    侧墙上向前逐渐增高：S1 以同图灯窗为基准量得 z≈13 处高 5 m、z≈26 处 5.8 m、z≈43 处约 7 m；S6 前端处是灯窗高度的 2.07 倍（约 9.6 m）、
  //    下沿比灯窗顶高 2.53 倍灯窗高度（约 12 m）→ 前端取 30.4–40.1
  const stripTex = canvasTex(2048, 256, drawStrip);
  // 甲板比最初升高了 1 m（27.5 → 28.5），侧屏、后方屏幕、主屏幕跟着升 1 m，保持它们与甲板的高低关系（TV 画面里主屏幕下沿明显高过操作员的头）
  const SB0 = 29.1, ST0 = 33.2, SB1 = SB0, ST1 = ST0,   // 等宽（用户指正：侧屏不是越往前越宽，后段的宽度是对的）
        ZS1 = 63.5, RC = 2.5, XE = 10.0, RE = 1.0;
  const stripMat = glow('#ffffff', { map: stripTex.tex, side: THREE.FrontSide });   // 只从室内可见：S1 的相机在左墙外，图上也没有画左墙上的那一段
  for (const s of [-1, 1]) {
    const zr = ZR + 0.12, zc0 = zr + RC, P = [];                                  // P: [x, z, 下沿, 上沿]
    P.push([s * WALL, ZS1, SB1, ST1], [s * WALL, zc0, SB0, ST0]);
    for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI / 2; P.push([s * (WALL - RC + RC * Math.cos(a)), zc0 - RC * Math.sin(a), SB0, ST0]); }
    P.push([s * (XE + RE), zr, SB0, ST0]);
    for (let i = 1; i <= 6; i++) { const d = RE * i / 6, ins = RE - Math.sqrt(RE * RE - d * d); P.push([s * (XE + RE - d), zr, SB0 + ins, ST0 - ins]); }
    const pos = [], uv = [], idx = [];
    let L = 0; const Ls = P.map((p, i) => (i ? (L += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1])) : 0));
    P.forEach((p, i) => {
      pos.push(p[0], p[2], p[1], p[0], p[3], p[1]);
      const u = Ls[i] / L; uv.push(u, (p[2] - SB0) / (ST1 - SB0), u, (p[3] - SB0) / (ST1 - SB0));
      if (i) { const a = (i - 1) * 2; if (s > 0) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); else idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    g.add(new THREE.Mesh(geo, stripMat));
  }
  // 后方屏幕 ×4（S1 四个四边形反投影到后墙平面，得到四个近乎正放的矩形；S4 正面图上的排列与之一致）：
  //  上排两块靠内：宽 6.6 × 高 3.95，中心 x = ±6.2，y 37.75–41.7；下排两块靠外：宽 7.4 × 高 4.2，中心 x = ±10.8（S1 与 S4 的平均），y 32.85–37.05
  //  平时显示天空（S1「通常は空が映っている」）。
  //  用户指正：这四块要和旁边的长条侧屏一样。原先是一片压暗的深蓝天空（材质还乘了一层灰蓝），直角矩形；
  //  现在与侧屏用同一个天空画法、同样不压暗的发光材质，纹理的像素密度也取侧屏的（横向约 29 px/m、竖向 256 px），云的疏密一致。
  //  外形：TV 正面画面（3x）上后墙这几块和侧屏一样是发白的亮面，露出来的那个角是小圆角（约 0.3 m）；设定图 S4（5x）画的是直角。取 0.35 m 的小圆角。
  const RR = 0.35, PXM = 2048 / 70.6;      // 圆角半径 / 侧屏纹理沿长度方向的像素密度（整条侧屏展开约 70.6 m）
  [[-6.2, 40.72, 6.5, 3.95], [6.2, 40.72, 6.5, 3.95], [-10.8, 35.95, 7.4, 4.2], [10.8, 35.95, 7.4, 4.2]].forEach(([x, y, w, h], k) => {
    const a = w / 2, b = h / 2, sh = new THREE.Shape();
    sh.moveTo(-a + RR, -b); sh.lineTo(a - RR, -b); sh.absarc(a - RR, -b + RR, RR, -Math.PI / 2, 0, false);
    sh.lineTo(a, b - RR); sh.absarc(a - RR, b - RR, RR, 0, Math.PI / 2, false);
    sh.lineTo(-a + RR, b); sh.absarc(-a + RR, b - RR, RR, Math.PI / 2, Math.PI, false);
    sh.lineTo(-a, -b + RR); sh.absarc(-a + RR, -b + RR, RR, Math.PI, Math.PI * 1.5, false);
    const rg = new THREE.ShapeGeometry(sh, 8), ruv = rg.attributes.uv;
    for (let i = 0; i < ruv.count; i++) ruv.setXY(i, (ruv.getX(i) + a) / w, (ruv.getY(i) + b) / h);
    const cw = Math.round(w * PXM), sky = canvasTex(cw, 256, brightSky(Math.max(2, Math.round(26 * cw / 2048)), 40 + k * 17));
    const rear = new THREE.Mesh(rg, glow('#ffffff', { map: sky.tex, side: THREE.FrontSide }));
    rear.position.set(x, y, ZR + 0.15); g.add(rear);
  });
  // 前部两侧墙上的灯：每侧五根竖条（S1「ライト」、S6 只画了右墙；用户指正对面也有。TV 画面从司令席后方看，两侧各有一排，画了七根）
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.6, 0.4), glow('#59e2ff'));
    lamp.position.set(s * (WALL - 0.1), 17.0, 63.5 + i * 3.6); g.add(lamp);   // S6 反投影：五盏灯在右墙 z≈62–78、高 15–18 m
  }

  // 前方主屏幕（S4 右下的轮廓，2x 放大逐点量）：宽 664.5 px、高 261.5 px（0.3935 倍宽）；上两角切 66 px（0.099 倍宽）、
  // 下两角切 82 px（0.123 倍宽）；下沿中间一段（0.5455 倍宽）向上收进 17.5 px（0.0263 倍宽），两端各一个 45° 小台阶。
  // 大小与位置（S6，用反解相机把它右竖边和上下切角共四个点按 S4 的形状回代）：若放在前墙（z≈79）上，宽度要 58 m，远超房间；
  // 在 z≈66 处宽 31.5–33 m、中心高 29.3–30.3 m，正好容在两侧墙之间。同图右墙上的五盏灯反投影在 z 62–78，
  // 其中两盏画在主屏幕右竖边的左侧——说明主屏幕不贴前墙，而是和三层投影屏一样悬在前墙之前的投影面。→ 宽 32、高 12.6，中心 (0, 29.75, 66.5)。
  const hw = 16, hh = 6.3, ct = 3.17, cb = 3.94, nx = 8.73, nd = 0.84;
  const shape = new THREE.Shape([[-hw, -hh + cb], [-hw, hh - ct], [-hw + ct, hh], [hw - ct, hh], [hw, hh - ct], [hw, -hh + cb], [hw - cb, -hh],
    [nx, -hh], [nx - nd, -hh + nd], [-nx + nd, -hh + nd], [-nx, -hh], [-hw + cb, -hh]].map((p) => new THREE.Vector2(...p)));
  const hgeo = new THREE.ShapeGeometry(shape);
  const uv = hgeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + hw) / (2 * hw), (uv.getY(i) + hh) / (2 * hh));
  const mainTex = canvasTex(1536, 605, (ctx, w, h, t, a) => (a > 0.5 ? drawMainAlert : drawMainNormal)(ctx, w, h, t));
  const main = new THREE.Mesh(hgeo, glow('#ffffff', { map: mainTex.tex, side: THREE.FrontSide }));
  // 用户看过后要求主屏幕再往后退一点：66.5 → 71。TV 全景截图按左副发令所定位时，若菱形网右端就是屏幕右缘，屏幕在 z≈71；
  // 侧屏前端（63.5）到主屏幕之间留 7.5 m（截图 9–14 m）；五盏灯（63.5–77.9）仍有两盏在屏幕之前（S6）。
  main.position.set(0, 30.75, 71); main.rotation.y = Math.PI;
  g.add(main);
  main.add(new THREE.LineSegments(new THREE.EdgesGeometry(hgeo), new THREE.LineBasicMaterial({ color: '#cfe6ff' })));

  // 警报时后墙上方的红色蜂巢
  const ctex = canvasTex(1024, 384, (ctx, w, h, t) => honeycomb(ctx, w, h, t, 30));
  const comb = new THREE.Mesh(new THREE.PlaneGeometry(34, 11), glow('#ffffff', { map: ctex.tex, transparent: true, opacity: 0 }));
  comb.position.set(0, 51, ZR + 0.4); g.add(comb);

  scene.add(g);

  let acc = 0;
  updaters.push((t, dt, st) => {
    acc += dt;
    if (acc > 0.15) {
      acc = 0;
      mainTex.redraw(t, st.alert);
      if (st.alert > 0.02) ctex.redraw(t);
    }
    comb.material.opacity = st.alert;
    comb.visible = st.alert > 0.01;
  });
}

// 中央全息投影：绿色线框地形、橙红色道路层、倾斜的橙黄色网格面（颜色按 TV 版截图）；另有警报面板和倒计时牌
import * as THREE from 'three';
import { canvasTex, hazard, jp, en, seg7 } from './kit.js';

const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return (hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u) * (1 - v) + (hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u) * v;
}
const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.15;

const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
// 三层同宽、都居中、都正对发令所（用户指正；TV 版截图上三层的后沿两端在图上几乎竖直对齐）。
// WT 是三层的外轮廓宽：截图反解约 15.6 m（S6 按居中重解 13.8–17.2）；用户看过后要求"稍微窄一点、长一点" → 13。
const WT = 13.0;
// 地形本体（外框每边再宽 0.6）。网格密度按用户要求回到此前的精细程度：每格约 0.55 m 的三角网（此前 0.64 m）。
const W = WT - 1.2, D = 19.8, NX = 22, NZ = 36, HMAX = 2.6;

export function terrainHeight(x, z) {
  const u = x / W + 0.5, v = z / D + 0.5;
  const edge = Math.min(1, Math.min(u, 1 - u, v, 1 - v) * 7);
  return fbm(u * 3 + 3, v * 5 + 7) * HMAX * (0.35 + 0.65 * edge);
}

// 地形层：颜色按 TV 版截图（绿色线框），线的密度同此前——横线、纵线、斜线组成的三角网，外加很淡的填充面
function terrain() {
  const g = new THREE.Group();
  const P = [], Cc = [], col = new THREE.Color();
  const vert = (i, j) => {
    const x = (i / NX - 0.5) * W, z = (j / NZ - 0.5) * D, y = terrainHeight(x, z);
    const h = y / HMAX;
    // 绿色为主：低处偏青、高处偏黄绿并更亮
    col.setHSL(0.41 - h * 0.13 + noise(i * 0.25, j * 0.25) * 0.05, 1, 0.36 + h * 0.3);
    return [x, y, z, col.r, col.g, col.b];
  };
  const seg = (a, b) => { P.push(a[0], a[1], a[2], b[0], b[1], b[2]); Cc.push(a[3], a[4], a[5], b[3], b[4], b[5]); };
  for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) {
    const a = vert(i, j);
    if (i < NX) seg(a, vert(i + 1, j));
    if (j < NZ) seg(a, vert(i, j + 1));
    if (i < NX && j < NZ) seg(a, vert(i + 1, j + 1));
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  lg.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
  g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, opacity: 0.95, ...add })));

  // 半透明填充面
  const fg = new THREE.PlaneGeometry(W, D, NX, NZ); fg.rotateX(-Math.PI / 2);
  const pos = fg.attributes.position, fc = [];
  for (let k = 0; k < pos.count; k++) {
    const i = Math.round((pos.getX(k) / W + 0.5) * NX), j = Math.round((pos.getZ(k) / D + 0.5) * NZ);
    const v = vert(i, j); pos.setY(k, v[1] - 0.02); fc.push(v[3], v[4], v[5]);
  }
  fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
  g.add(new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ vertexColors: true, opacity: 0.1, side: THREE.DoubleSide, ...add })));
  return g;
}

// 地形的底框：上下两圈线，四边每米一根短竖线（此前的做法），四角立柱；颜色随地形用绿色，高度按截图做薄
function frameBox() {
  const p = [], hw = WT / 2, hd = D / 2 + 0.6, y0 = -0.9, y1 = -0.2;
  const L = (...a) => p.push(...a);
  for (const y of [y0, y1]) {
    L(-hw, y, -hd, hw, y, -hd, hw, y, -hd, hw, y, hd, hw, y, hd, -hw, y, hd, -hw, y, hd, -hw, y, -hd);
  }
  const nw = Math.round(2 * hw), nd = Math.round(2 * hd);
  for (let i = 0; i <= nw; i++) { const x = -hw + (2 * hw * i) / nw; for (const z of [-hd, hd]) L(x, y0, z, x, y1, z); }
  for (let i = 0; i <= nd; i++) { const z = -hd + (2 * hd * i) / nd; for (const x of [-hw, hw]) L(x, y0, z, x, y1, z); }
  // 四角立柱
  for (const x of [-hw, hw]) for (const z of [-hd, hd]) L(x, y0, z, x, HMAX + 1, z);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#46ff8a', ...add }));
}

// 道路层：橙红色的网状纹理（TV 版截图），三级粗细叠在一起，上面再压一层细方格（此前的做法）；中间一块更密的方格区
function redLayer(w, l) {
  const { tex } = canvasTex(1024, 1536, (ctx, cw, ch) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, ch);
    ctx.lineCap = 'round';
    const net = (nx, ny, lw, al) => {
      const sx = cw / nx, sy = ch / ny;
      const pt = (i, j) => [(i + 0.5 + (hash(i * 3.1 + nx, j * 1.7) - 0.5) * 0.9) * sx, (j + 0.5 + (hash(i * 2.3, j * 4.1 + ny) - 0.5) * 0.9) * sy];
      for (let i = -1; i <= nx; i++) for (let j = -1; j <= ny; j++) {
        const p = pt(i, j), d = fbm(i * 7 / nx + nx, j * 9 / ny);
        [pt(i + 1, j), pt(i, j + 1)].forEach((q, k) => {
          if (hash(i * 7.7 + k * 13.1, j * 5.3 + nx) < 0.14) return;
          ctx.strokeStyle = `rgba(255,${60 + d * 130 | 0},${8 + d * 30 | 0},${al * (0.4 + d * 0.9)})`;
          ctx.lineWidth = lw * (0.6 + hash(i + k * 5.5, j * 9.1) * 1.2);
          const mx = (p[0] + q[0]) / 2 + (hash(i * 1.3 + k, j * 2.9) - 0.5) * sx * 0.5, my = (p[1] + q[1]) / 2 + (hash(i * 4.7, j * 1.1 + k) - 0.5) * sy * 0.5;
          ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.quadraticCurveTo(mx, my, q[0], q[1]); ctx.stroke();
        });
      }
    };
    net(18, 27, 6, 0.9); net(36, 54, 2.8, 0.6); net(72, 108, 1.3, 0.4);
    // 细方格：把网纹切成小块
    ctx.strokeStyle = 'rgba(40,0,0,0.85)'; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let x = 0; x < cw; x += 32) { ctx.moveTo(x, 0); ctx.lineTo(x, ch); }
    for (let y = 0; y < ch; y += 32) { ctx.moveTo(0, y); ctx.lineTo(cw, y); }
    ctx.stroke();
    // 中间的密方格区
    const bx = cw * 0.3, by = ch * 0.3, bw = cw * 0.36, bh = ch * 0.32;
    ctx.fillStyle = 'rgba(30,0,0,0.7)'; ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = 'rgba(225,70,22,0.9)'; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let x = 0; x <= bw + 0.5; x += bw / 28) { ctx.moveTo(bx + x, by); ctx.lineTo(bx + x, by + bh); }
    for (let y = 0; y <= bh + 0.5; y += bh / 38) { ctx.moveTo(bx, by + y); ctx.lineTo(bx + bw, by + y); }
    ctx.stroke();
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l, Math.round(w), Math.round(l)), new THREE.MeshBasicMaterial({ map: tex, opacity: 0.9, side: THREE.DoubleSide, ...add }));
  m.rotation.x = -Math.PI / 2;
  const pos = m.geometry.attributes.position;
  for (let k = 0; k < pos.count; k++) pos.setZ(k, fbm(pos.getX(k) / 6 + 9, pos.getY(k) / 6) * 0.8);
  return m;
}

// 网格层：橙黄色。格子密度回到此前的做法（每格都画、四边带刻度尺）；交点上的亮点太大，按用户要求去掉。TV 版截图上是 8 列 × 6 大格、没有对角线。
function tiltedGrid(cols, rows, cell) {
  const g = new THREE.Group(), p = [];
  const w = cols * cell, h = rows * cell, t1 = cell * 0.16, t2 = cell * 0.36;
  for (let i = 0; i <= cols; i++) p.push(i * cell - w / 2, 0, 0, i * cell - w / 2, h, 0);
  for (let j = 0; j <= rows; j++) p.push(-w / 2, j * cell, 0, w / 2, j * cell, 0);
  // 边缘刻度尺
  for (let i = 0; i <= cols * 4; i++) { const x = (i / 4) * cell - w / 2, l = i % 4 ? t1 : t2; p.push(x, 0, 0, x, -l, 0, x, h, 0, x, h + l, 0); }
  for (let j = 0; j <= rows * 4; j++) { const y = (j / 4) * cell, l = j % 4 ? t1 : t2; p.push(-w / 2, y, 0, -w / 2 - l, y, 0, w / 2, y, 0, w / 2 + l, y, 0); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const mat = new THREE.LineBasicMaterial({ color: '#ffc02e', ...add });
  g.add(new THREE.LineSegments(lg, mat));
  // 扫描行
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, 0, 0, w / 2, 0, 0], 3));
  const scan = new THREE.Line(sg, new THREE.LineBasicMaterial({ color: '#ffffff', ...add }));
  g.add(scan);
  g.userData = { scan, h, mat };
  return g;
}

// 警告牌（新剧场版司令席后方视角的截图，7x 放大）：宽高比 1 : 1.31，底是透明的，能看到后面的东西；
// 上下各一条斜纹带（各占高度约 11%），中间两个横排的大字（约占 42%），下面一个带框的三行小字区（约 27%）。
// 远处的牌子斜纹是橙色的，最靠近发令所的一对斜纹是红色的。
// 牌宽：按司令席后方那张图回算是 2.6 m（相对主屏幕宽度）；全景那张图上牌子相对人和塔要大得多（新剧场版的房间比这里大），折中取 3.0 m。
const PW = 3.0, PH = PW * 1.31;
function alertPanel(text, stripe) {
  const { tex } = canvasTex(512, 672, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(60,0,0,0.3)'; ctx.fillRect(0, 0, w, h);
    const sh = Math.round(h * 0.115), red = '#ff2a22';
    hazard(ctx, 0, 0, w, sh, stripe, 'rgba(0,0,0,0)', 26);
    hazard(ctx, 0, h - sh, w, sh, stripe, 'rgba(0,0,0,0)', 26);
    const cs = h * 0.4, cy = sh + h * 0.03 + cs / 2;
    jp(ctx, text, w / 2, cy, cs, { color: red, squeeze: 0.9 });
    const by = cy + cs / 2 + h * 0.015, bh = h - sh - h * 0.02 - by, rh = bh / 3;
    ctx.strokeStyle = red; ctx.lineWidth = 4; ctx.strokeRect(8, by, w - 16, bh);
    ctx.beginPath(); for (const k of [1, 2]) { ctx.moveTo(8, by + rh * k); ctx.lineTo(w - 8, by + rh * k); } ctx.stroke();
    jp(ctx, '第一種警戒態勢', w / 2, by + rh * 0.5, rh * 0.62, { color: red, squeeze: 0.8 });
    en(ctx, 'CAUTION  /  LEVEL 1', w / 2, by + rh * 1.5, rh * 0.5, { color: red });
    en(ctx, 'NERV HQ  TACTICAL OPS', w / 2, by + rh * 2.5, rh * 0.42, { color: red });
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
}

export function buildHologram(scene, updaters, camera) {
  const g = new THREE.Group();
  g.position.set(0, 9, 50);

  // 三层投影屏（S6「下部前方第3 / 中部前方第2 / 上部前方第1 投影スクリーン」；摆法和大小按 TV 版全景截图，docs §9.11）。
  // 用户指正：三层都在房间轴线正中、只绕横轴倾斜（正对发令所，不偏左右）；地图不伸到主屏幕后面，占地不超过两个副发令所平台。
  // 截图的相机（两点透视；由侧屏上下沿定出：视线朝右前方 53.1°、焦距 797 px、地平线 y = 88、离轴线 46.3 m、高 33.8 m）下，
  // 按"居中、上下沿平行于 x 轴"回算，长度以侧屏高 4.1 m 为准（焦距取 700–900、地平线取 82–95 时结果变化不到 10%）：
  //   地形（下）：水平，底框下沿高 12.7，长 34.0；前沿落在左副发令所内沿的中段（过后内角 3.3 m、离前内角 3.5 m）
  //   道路层（中）：后沿高 16.3 → 前沿高 22.5，长 31.3，倾 11.3°；前沿比地形前沿靠后 3.7 m
  //   网格（上）：下沿高 19.0 → 上沿高 37.8，长 22.1，倾 58°；下沿比另两层的后沿靠前 1.2–1.5 m
  //   三层同宽（14.7–16.6），后沿两端在图上竖直对齐。S6 按居中重解的网格：(16.4, z 40.5) → (35.3, z 55.5)，倾 48–56°，与截图相符。
  // 截图的背景把塔到副发令所之间画得很长（约 40 m），设定图 S1 上这段比走廊间距还短，模型里是 16 m，放不下 34 m 长的地形。
  // 所以：三层的高度、倾角、相互的长度比照图，长度按可用的进深收短。
  // 用户看过后的调整："中间的地图可以稍微窄一点长一点" → 宽 15.2 → 13；地形长 18.5 → 21：后沿在台座前沿之前 1.5 m（z = 39.3），
  // 前沿 z = 60.3，在副发令所前沿（60.8）之内；道路层 = 0.92 倍地形长；网格按同样的宽度等比缩小（10 × 15 格，每格 1.3 m，长 19.5）。
  const tier = (yb, zb, yt, zt) => {
    const t = new THREE.Group(), th = Math.atan2(yt - yb, zt - zb);
    t.position.set(0, yb - g.position.y, zb - g.position.z); t.rotation.x = -th;
    t.userData = { L: Math.hypot(yt - yb, zt - zb), th }; g.add(t); return t;
  };
  const ZH = 39.3, GC = WT / 10, GL = 15 * GC, GT = 57 * Math.PI / 180;    // 后沿 / 网格单位 / 网格长 / 网格倾角
  const RL = 0.92 * (D + 1.2), RT = 11.3 * Math.PI / 180;                  // 道路层长 / 倾角
  const t3 = tier(13.25, ZH, 13.25, ZH + D + 1.2), t2 = tier(16.4, ZH, 16.4 + RL * Math.sin(RT), ZH + RL * Math.cos(RT)),
        t1 = tier(20.0, ZH + 1.3, 20.0 + GL * Math.sin(GT), ZH + 1.3 + GL * Math.cos(GT));   // 甲板和主屏幕比最初高 1 m，网格跟着高 1 m，上沿仍在主屏幕上沿附近
  const terr = new THREE.Group(); terr.position.z = t3.userData.L / 2; t3.add(terr);
  terr.add(terrain(), frameBox());

  const red = redLayer(WT, t2.userData.L); red.position.z = t2.userData.L / 2; t2.add(red);

  const grid = tiltedGrid(10, 15, GC);
  grid.rotation.x = Math.PI / 2; t1.add(grid);

  // 扫描线（沿地形横扫）
  const sweepG = new THREE.BufferGeometry();
  sweepG.setAttribute('position', new THREE.Float32BufferAttribute(new Array((NX + 1) * 3).fill(0), 3));
  const sweep = new THREE.Line(sweepG, new THREE.LineBasicMaterial({ color: '#ffffff', ...add })); terr.add(sweep);

  // 目标标记
  const target = new THREE.Group();
  const oct = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.9)), new THREE.LineBasicMaterial({ color: '#ff3030', ...add }));
  oct.position.y = 1.6; target.add(oct);
  const rings = [0, 1, 2].map((i) => {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 40), new THREE.MeshBasicMaterial({ color: '#ff4040', side: THREE.DoubleSide, ...add }));
    r.rotation.x = -Math.PI / 2; r.position.y = 0.2; target.add(r); return r;
  });
  const beamG = new THREE.BufferGeometry(); beamG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 14, 0], 3));
  target.add(new THREE.Line(beamG, new THREE.LineBasicMaterial({ color: '#ff6060', opacity: 0.6, ...add })));
  terr.add(target);

  // 己方单位标记
  const units = [['#b070ff', -3, -4], ['#4fa8ff', 2, -6], ['#ff5a3c', 4, -1]].map(([c, x, z]) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.3, 4), new THREE.MeshBasicMaterial({ color: c, ...add }));
    m.rotation.x = Math.PI; m.userData.home = [x, z]; terr.add(m); return m;
  });

  // 警报面板
  // 位置是固定的、左右对称的六对（用户指正；按新剧场版司令席后方视角的截图回算，docs §9.12）：
  // 图上六对牌子的中心离画面对称轴 126 / 262 / 352 / 314 / 113 / 220 px，宽 65 / 61 / 63 / 58 / 46 / 101 px。
  // 牌子大小都一样，所以画面里越小的越远：深度 = 焦距 × 牌宽 ÷ 图上的宽；再由图上的位置算出左右和高低。
  //   [|x|, 高, z, 斜纹颜色]
  const SPOTS = [
    [5.65, 29.7, 30.9, '#ff2a22'],   // 最靠近发令所的一对，在分析所上方、甲板两侧（斜纹是红的）
    [5.04, 31.9, 48.0, '#ffa033'],   // 内侧上方，压在主屏幕上半部
    [14.5, 29.3, 49.5, '#ffa033'],   // 最外侧，贴近侧墙
    [11.2, 30.5, 51.1, '#ffa033'],   // 外侧上方
    [14.1, 27.4, 53.8, '#ffa033'],   // 外侧偏下，副发令所上方
    [6.39, 20.6, 67.8, '#ffa033'],   // 最远的一对，主屏幕下沿之下
  ];
  // 牌子固定正面朝后（朝发令所），不跟着相机转，也不上下浮动
  const panels = SPOTS.flatMap(([x, y, z, stripe], k) => [-1, 1].map((sg) => {
    const p = alertPanel('警戒', stripe);
    p.position.set(sg * x, y - g.position.y, z - g.position.z); p.rotation.y = Math.PI; p.userData = { ph: k * 1.9 + (sg > 0 ? 0.6 : 0), k }; g.add(p); return p;
  }));

  // 七段数码管倒计时牌（内部电源 / 活动限界）
  const timer = canvasTex(640, 240, (ctx, w, h, t) => {
    ctx.fillStyle = '#060606'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffb21e'; ctx.lineWidth = 4; ctx.strokeRect(6, 6, w - 12, h - 12);
    jp(ctx, '内部', 76, 62, 58, { color: '#ffb21e' }); en(ctx, 'INTERNAL', 76, 108, 22, { color: '#ffb21e' });
    hazard(ctx, 20, 150, 112, 60, '#ffb21e', '#060606', 12);
    jp(ctx, '活動限界まで', w - 28, 40, 30, { align: 'right' }); en(ctx, 'ACTIVE TIME REMAINING', w - 28, 70, 16, { align: 'right' });
    const r = 300 - (t % 300), z = (v) => String(v | 0).padStart(2, '0');
    seg7(ctx, z(r / 60) + ':' + z(r % 60) + ':' + z((r * 100) % 100), 160, 96, 112);
  });
  const timerMesh = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.25), new THREE.MeshBasicMaterial({ map: timer.tex, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }));
  timerMesh.position.set(-9.5, 13, -6); timerMesh.rotation.y = Math.PI; g.add(timerMesh);

  const light = new THREE.PointLight('#7fd0ff', 120, 80, 2); light.position.set(0, 10, 0); g.add(light);

  scene.add(g);

  const cA = new THREE.Color('#7fd0ff'), cB = new THREE.Color('#ff3a2a');
  updaters.push((t, dt, st) => {
    // 目标沿地形移动
    const tx = Math.sin(t * 0.21) * (W / 2 - 2), tz = Math.cos(t * 0.17) * (D / 2 - 2);
    target.position.set(tx, terrainHeight(tx, tz), tz);
    oct.rotation.y = t * 1.5;
    rings.forEach((r, i) => { const k = (t * 0.6 + i / 3) % 1; r.scale.setScalar(1 + k * 3.5); r.material.opacity = 1 - k; });
    units.forEach((u, i) => {
      const [hx, hz] = u.userData.home, x = hx + Math.sin(t * 0.3 + i * 2) * 1.5, z = hz + Math.cos(t * 0.25 + i) * 2.5;
      u.position.set(x, terrainHeight(x, z) + 0.9 + Math.sin(t * 3 + i) * 0.1, z);
    });
    // 扫描线
    const sz = ((t * 4) % (D + 6)) - D / 2 - 3, sp = sweep.geometry.attributes.position;
    for (let j = 0; j <= NX; j++) { const x = (j / NX - 0.5) * W; sp.setXYZ(j, x, Math.abs(sz) < D / 2 ? terrainHeight(x, sz) + 0.05 : -10, sz); }
    sp.needsUpdate = true; sweep.visible = Math.abs(sz) < D / 2;
    // 倾斜网格
    const { scan, h, mat } = grid.userData;
    scan.position.y = (t * 3) % h;
    mat.opacity = 0.75 + 0.25 * Math.sin(t * 2.3);
    t1.rotation.x = -t1.userData.th + Math.sin(t * 0.25) * 0.015;
    red.material.opacity = 0.7 + 0.2 * Math.sin(t * 1.7) + st.alert * 0.1;
    // 警告牌：一对一对地出现，带闪烁；位置固定
    panels.forEach((p) => {
      const flick = Math.sin(t * 5 + p.userData.ph) > -0.55 ? 1 : 0.35;
      const reveal = THREE.MathUtils.clamp(st.alert * 1.6 - p.userData.k * 0.1, 0, 1);
      p.material.opacity = reveal * flick * 0.95; p.visible = reveal > 0.01;
    });
    timer.redraw(t);
    light.color.copy(cA).lerp(cB, st.alert);
    light.intensity = 120 + st.alert * 160 * (0.6 + 0.4 * Math.sin(t * 6));
  });
  // 倾斜的网格层（第 1 投影屏）：MAGI 的通告显示在这一层上
  return { tier: t1, w: 10 * GC, l: GL };
}

// 通用建模工具：赛璐璐材质、放样体、护栏、人物、座椅、画布贴图
import * as THREE from 'three';

const grad = new THREE.DataTexture(new Uint8Array([85, 165, 255]), 3, 1, THREE.RedFormat);
grad.minFilter = grad.magFilter = THREE.NearestFilter;
grad.needsUpdate = true;

export const C = {
  hull: '#b3afd3', hullLight: '#c9c6e2', hullDark: '#7f7bab', shaft: '#5a5688',
  deep: '#3d3a66', red: '#c53a33', redDark: '#8e2823', chair: '#3b3950',
  edge: '#2b2750', rim: '#eef3ff', cyan: '#6fe6ff',
};

export const toon = (color, extra = {}) =>
  new THREE.MeshToonMaterial({ color, gradientMap: grad, side: THREE.DoubleSide, ...extra });
export const glow = (color, extra = {}) =>
  new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, ...extra });

const edgeMat = new THREE.LineBasicMaterial({ color: C.edge });
const matCache = new Map();
const cached = (color) => {
  if (!matCache.has(color)) matCache.set(color, toon(color));
  return matCache.get(color);
};

/** 给网格加动画线稿风格的描边 */
export function solid(geo, color, { edges = true, angle = 18 } = {}) {
  const mat = typeof color === 'string' ? cached(color) : color;
  const m = new THREE.Mesh(geo, mat);
  if (edges) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, angle), edgeMat));
  return m;
}

/** 放样体：底面多边形 bot 到顶面多边形 top（[x,z] 数组，点数相同）。flip 里列出的侧面改用另一条对角线分成两个三角形（左右对称时用） */
export function loft(bot, top, y0, y1, flip = []) {
  const n = bot.length, p = [];
  const v = (q, y) => p.push(q[0], y, q[1]);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (flip.includes(i)) { v(bot[i], y0); v(bot[j], y0); v(top[i], y1); v(bot[j], y0); v(top[j], y1); v(top[i], y1); continue; }
    v(bot[i], y0); v(bot[j], y0); v(top[j], y1);
    v(bot[i], y0); v(top[j], y1); v(top[i], y1);
  }
  for (const [poly, y] of [[bot, y0], [top, y1]]) {
    const contour = poly.map((q) => new THREE.Vector2(q[0], q[1]));
    for (const f of THREE.ShapeUtils.triangulateShape(contour, [])) f.forEach((k) => v(poly[k], y));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}
export const prism = (pts, y0, y1) => loft(pts, pts, y0, y1);

export const box = (w, h, d, color, opt) => solid(new THREE.BoxGeometry(w, h, d), color, opt);

export const centroid = (pts) => {
  const c = [0, 0];
  pts.forEach((q) => { c[0] += q[0] / pts.length; c[1] += q[1] / pts.length; });
  return c;
};
export const scalePoly = (pts, s, about = centroid(pts), shift = [0, 0]) =>
  pts.map((q) => [about[0] + (q[0] - about[0]) * s + shift[0], about[1] + (q[1] - about[1]) * s + shift[1]]);
export const ngon = (n, r, cx = 0, cz = 0, rot = Math.PI / n, sx = 1, sz = 1) =>
  Array.from({ length: n }, (_, i) => {
    const a = rot + (i * Math.PI * 2) / n;
    return [cx + Math.cos(a) * r * sx, cz + Math.sin(a) * r * sz];
  });

/** 多边形向内收缩固定厚度 */
export function inset(pts, t) {
  const c = centroid(pts);
  return pts.map((q) => {
    const dx = c[0] - q[0], dz = c[1] - q[1], l = Math.hypot(dx, dz) || 1;
    return [q[0] + (dx / l) * t, q[1] + (dz / l) * t];
  });
}

/**
 * 围墙带下面的一排小托板（TV 全景截图 6x 放大：分析所和甲板的围墙带比下面的墙体探出一截，探出部分的下面是一排
 * 垂直于墙面的三角形薄板，上宽下尖；正面看过去只是一排细竖线，斜着看才看得出是三角板）。
 * pts 是围墙带的外轮廓，dep 是它比下面墙体探出的距离。
 */
export function teeth(pts, y, { h = 0.5, dep = 0.5, w = 0.5, skip = [], color = C.hullDark } = {}) {
  const p = [], c = centroid(pts);
  pts.forEach((a, i) => {
    if (skip.includes(i)) return;
    const b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    let n = [u[1], -u[0]]; if (n[0] * (c[0] - (a[0] + b[0]) / 2) + n[1] * (c[1] - (a[1] + b[1]) / 2) < 0) n = [-n[0], -n[1]];   // 指向墙内
    const cnt = Math.max(1, Math.round((L - 0.5) / w));
    for (let j = 0; j < cnt; j++) {
      const t = 0.25 + (L - 0.5) * (j + 0.5) / cnt, ox = a[0] + u[0] * t, oz = a[1] + u[1] * t;
      p.push(ox, y, oz, ox + n[0] * dep, y, oz + n[1] * dep, ox + n[0] * dep, y - h, oz + n[1] * dep);
    }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
  return new THREE.Mesh(g, cached(color));
}

/** 围墙带转角处的螺栓：每个转角两侧、带的上下各一颗（TV 画面） */
const boltGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.06, 8);
export function bolts(pts, y0, y1, { off = 0.38, skip = [] } = {}) {
  const g = new THREE.Group(), c = centroid(pts), up = new THREE.Vector3(0, 1, 0);
  pts.forEach((a, i) => {
    if (skip.includes(i)) return;
    const b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    let n = [u[1], -u[0]]; if (n[0] * ((a[0] + b[0]) / 2 - c[0]) + n[1] * ((a[1] + b[1]) / 2 - c[1]) < 0) n = [-n[0], -n[1]];
    for (const t of [off, L - off]) for (const y of [y0, y1]) {
      const m = solid(boltGeo, C.deep, { edges: false });
      m.position.set(a[0] + u[0] * t + n[0] * 0.02, y, a[1] + u[1] * t + n[1] * 0.02);
      m.quaternion.setFromUnitVectors(up, new THREE.Vector3(n[0], 0, n[1])); g.add(m);
    }
  });
  return g;
}

/** 沿多边形边缘的护栏，顶部带发光白边（设定图里平台边缘的高光） */
export function parapet(pts, y, { h = 1.15, t = 0.45, skip = [], color = C.hull, rim = true } = {}) {
  const g = new THREE.Group();
  const inner = inset(pts, t * 1.25);
  const rimMat = glow(C.rim);
  for (let i = 0; i < pts.length; i++) {
    if (skip.includes(i)) continue;
    const j = (i + 1) % pts.length;
    const quad = [pts[i], pts[j], inner[j], inner[i]];
    g.add(solid(prism(quad, y, y + h), color));
    if (rim) g.add(new THREE.Mesh(prism(quad, y + h, y + h + 0.07), rimMat));
  }
  return g;
}

/** 斜面上的分缝线（面板接缝） */
export function seams(bot, top, y0, y1, rows = 3, color = C.edge) {
  const p = [];
  for (let r = 1; r <= rows; r++) {
    const t = r / (rows + 1), y = y0 + (y1 - y0) * t;
    const ring = bot.map((b, i) => [b[0] + (top[i][0] - b[0]) * t, b[1] + (top[i][1] - b[1]) * t]);
    const c = centroid(ring);
    ring.forEach((q, i) => {
      const k = ring[(i + 1) % ring.length];
      // 略微外推避免与面重合闪烁
      const o = (a) => [c[0] + (a[0] - c[0]) * 1.004, c[1] + (a[1] - c[1]) * 1.004];
      const a = o(q), b = o(k);
      p.push(a[0], y, a[1], b[0], y, b[1]);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color }));
}

// ---------- 人物与家具 ----------
const RQ = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/**
 * 操作员座椅（S7「OPERATORSTUHL」的前、后、侧、俯四个视图；TV 画面里司令和三名操作员坐的都是这一种）：
 * 靠磁力吸在地上的单柱底座；斗形坐垫（两侧和前缘翘起）；上宽下窄、略向后仰的高靠背，顶缘是人字形，背面左右各两颗铆钉；
 * 一根颈柱顶着向两侧展开、略向前包的翼形头枕；两侧扶手。
 */
export function chair({ s = 1, shell = '#7d8399', pad = '#4b4e68' } = {}) {
  const g = new THREE.Group();
  g.add(solid(loft(RQ(-0.26, 0.26, -0.26, 0.26), RQ(-0.08, 0.08, -0.08, 0.08), 0, 0.12), C.deep));          // 底座：扁四棱台
  const post = box(0.11, 0.3, 0.11, C.deep, { edges: false }); post.position.y = 0.27; g.add(post);
  g.add(solid(loft(RQ(-0.22, 0.22, -0.24, 0.22), RQ(-0.29, 0.29, -0.28, 0.27), 0.42, 0.5), shell));           // 斗形坐盆
  const cush = box(0.44, 0.06, 0.44, pad); cush.position.set(0, 0.53, 0); g.add(cush);
  for (const sx of [-1, 1]) { const rim = box(0.07, 0.1, 0.5, shell); rim.position.set(sx * 0.29, 0.55, -0.01); g.add(rim); }
  const lip = box(0.5, 0.07, 0.07, shell); lip.position.set(0, 0.53, 0.27); g.add(lip);
  const back = new THREE.Group(); back.position.set(0, 0.5, -0.27); back.rotation.x = -0.14; g.add(back);
  back.add(solid(loft(RQ(-0.19, 0.19, -0.05, 0.04), RQ(-0.29, 0.29, -0.05, 0.04), 0, 0.62), shell));          // 靠背：上宽下窄
  back.add(solid(loft(RQ(-0.29, 0.29, -0.05, 0.04), RQ(-0.07, 0.07, -0.05, 0.04), 0.62, 0.72), shell));       // 人字形顶缘
  const bp = box(0.3, 0.46, 0.03, pad); bp.position.set(0, 0.33, 0.05); back.add(bp);                          // 靠背垫
  for (const sx of [-1, 1]) for (const y of [0.34, 0.47]) { const rv = box(0.03, 0.03, 0.02, C.deep, { edges: false }); rv.position.set(sx * 0.2, y, -0.06); back.add(rv); }
  const neck = box(0.08, 0.16, 0.06, shell); neck.position.set(0, 0.78, -0.01); back.add(neck);
  for (const sx of [-1, 1]) { const wing = box(0.3, 0.13, 0.08, shell); wing.position.set(sx * 0.15, 0.9, 0.03); wing.rotation.y = -sx * 0.22; back.add(wing); }
  for (const sx of [-1, 1]) {
    const arm = box(0.07, 0.05, 0.34, shell); arm.position.set(sx * 0.33, 0.74, -0.02); g.add(arm);
    const st = box(0.05, 0.2, 0.05, shell, { edges: false }); st.position.set(sx * 0.33, 0.63, -0.14); g.add(st);
  }
  g.scale.setScalar(s);
  return g;
}
export function person({ body = '#cbb58a', legs = body, hair = '#33261f', seated = false, seat } = {}) {
  const g = new THREE.Group();
  const skin = '#f0c9a4';
  if (seated) {
    g.add(chair(seat));
    const thigh = box(0.36, 0.16, 0.5, legs); thigh.position.set(0, 0.64, 0.12);
    const shin = box(0.34, 0.56, 0.16, legs); shin.position.set(0, 0.3, 0.36);
    const torso = box(0.42, 0.58, 0.24, body); torso.position.set(0, 0.99, -0.1);
    const arm = box(0.56, 0.12, 0.42, body); arm.position.set(0, 0.97, 0.16);
    g.add(thigh, shin, torso, arm);
    g.userData.headY = 1.44;
  } else {
    const l = box(0.34, 0.88, 0.2, legs); l.position.y = 0.44;
    const torso = box(0.44, 0.62, 0.24, body); torso.position.y = 1.18;
    g.add(l, torso);
    g.userData.headY = 1.65;
  }
  const head = solid(new THREE.SphereGeometry(0.135, 10, 8), skin, { edges: false });
  head.position.set(0, g.userData.headY, seated ? -0.08 : 0);
  const hairM = solid(new THREE.SphereGeometry(0.15, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, { edges: false });
  hairM.position.copy(head.position).add(new THREE.Vector3(0, 0.015, -0.02));
  g.add(head, hairM);
  return g;
}

// 键盘面板的贴图（S7：左边两块小显示窗和一排滑杆，中间一大片按键，右边数字键和两个大键）
let keyTex = null;
function keyTexture() {
  if (keyTex) return keyTex;
  keyTex = canvasTex(256, 112, (ctx, w, h) => {
    ctx.fillStyle = '#17171f'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#9fe8ff'; ctx.fillRect(8, 8, 44, 26); ctx.fillRect(8, 40, 44, 18);
    ctx.fillStyle = '#cfd0de'; for (let i = 0; i < 6; i++) ctx.fillRect(10 + i * 7, 66, 4, 36);
    ctx.fillStyle = '#e4e4ee'; for (let r = 0; r < 6; r++) for (let c = 0; c < 15; c++) ctx.fillRect(62 + c * 9 + (r % 2) * 3, 10 + r * 15, 7, 11);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) ctx.fillRect(206 + c * 11, 10 + r * 15, 8, 11);
    ctx.fillStyle = '#ffb347'; ctx.fillRect(206, 74, 19, 26); ctx.fillStyle = '#ff7a6b'; ctx.fillRect(229, 74, 19, 26);
  }).tex;
  return keyTex;
}

/**
 * 操作员台（S7「OPERATORPLATZ」；TV 画面里是一条贴着护栏内侧的白色宽台面）。
 * 台面是平的发光桌（平时上面什么都没有；S7 上那块能沿黑线移动的透明显示框只在需要时升起，这里不画），
 * 每个席位在台面上嵌一块向护栏方向抬起的键盘面板，旁边一条状态灯；一端插着电话听筒，另一端放杯子，台下一只私人抽屉。
 * 最高处是听筒顶（0.99 m），低于 1.15–1.25 m 的护栏——台上没有任何东西高过护栏，不挡向前的视线。
 *
 * a、b：护栏内侧这段墙的两个端点 [x, z]；inward：指向室内的单位法线；y：地面标高；
 * mA、mB：两端台面内沿的收进量（与相邻的台拼角）；seats：[{ t: 沿墙的位置 0..1, who: person 的参数或 null（空椅）, keys, phones, cup }]
 * 返回 { group, top: 发光台面, lamps: [状态灯…] }
 */
export function consoleRun(a, b, inward, y, { dep = 0.85, mA = 0, mB = 0, seats = [{ t: 0.5 }], seat } = {}) {
  const g = new THREE.Group(); g.position.y = y;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = inward;
  const P = (t, d) => [a[0] + u[0] * t + n[0] * d, a[1] + u[1] * t + n[1] * d];
  g.add(solid(prism([P(0, 0), P(L, 0), P(L - mB * 0.42, 0.36), P(mA * 0.42, 0.36)], 0, 0.74), C.hullDark));           // 靠墙的台身，前面留出放腿的空
  g.add(solid(prism([P(0, 0), P(L, 0), P(L - mB, dep), P(mA, dep)], 0.74, 0.8), C.hullLight));                          // 台面
  const top = new THREE.Mesh(prism([P(0.08, 0.07), P(L - 0.08, 0.07), P(L - mB - 0.07, dep - 0.07), P(mA + 0.07, dep - 0.07)], 0.8, 0.808), glow('#cfe4ea'));
  g.add(top);
  const lamps = [], yaw = Math.atan2(-n[0], -n[1]);            // 本地 +z 朝护栏，人面朝护栏坐
  for (const { t = 0.5, who, keys = true, phones = 4, cup = true } of seats) {
    const o = P(t * L, 0), c = new THREE.Group(); c.position.set(o[0], 0, o[1]); c.rotation.y = yaw; g.add(c);
    if (keys) {
      const kb = box(1.05, 0.05, 0.42, '#262632'); kb.position.set(0, 0.875, -0.45); kb.rotation.x = -0.3; c.add(kb);
      const kt = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.38), new THREE.MeshBasicMaterial({ map: keyTexture() }));
      kt.rotation.x = -Math.PI / 2; kt.position.y = 0.027; kb.add(kt);
      const lamp = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.06), glow('#7df0ff')); lamp.rotation.x = -Math.PI / 2; lamp.position.set(0.2, 0.812, -0.13); c.add(lamp); lamps.push(lamp);
      const dr = box(0.42, 0.2, 0.46, C.hull); dr.position.set(-0.78, 0.63, -0.58); c.add(dr);                         // 私人抽屉
    }
    if (phones) {                                                                                                       // 电话听筒，插在台面一端的座里
      const rack = box(0.1 * phones + 0.06, 0.05, 0.14, C.deep); rack.position.set(-0.86, 0.825, -0.2); c.add(rack);
      for (let i = 0; i < phones; i++) { const ph = box(0.055, 0.2, 0.06, i ? '#e9e9f1' : '#d9dbe8'); ph.position.set(-0.86 + (i - (phones - 1) / 2) * 0.1, 0.9, -0.2); ph.rotation.x = -0.22; c.add(ph); }
    }
    if (cup) { const cp = solid(new THREE.CylinderGeometry(0.04, 0.035, 0.09, 10), '#f4f4f8', { edges: false }); cp.position.set(0.82, 0.853, -0.52); c.add(cp); }
    if (who === null) { const ch = chair(seat); ch.position.set(0.12, 0, -dep - 0.62); ch.rotation.y = 0.5; c.add(ch); }   // 空椅：推开一点、转个角度
    else { const p = person({ seated: true, seat, ...who }); p.position.set(0, 0, -dep - 0.36); c.add(p); }
  }
  return { group: g, top, lamps };
}

// ---------- 画布贴图 ----------
export function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  let last = [0, 0];
  const redraw = (...a) => { last = a; draw(ctx, w, h, ...a); tex.needsUpdate = true; };
  allTex.push(() => redraw(...last));
  redraw(0, 0);
  return { tex, redraw };
}

export const MINCHO = '"Yu Mincho","YuMincho","Hiragino Mincho ProN","Noto Serif CJK JP","Noto Serif JP","MS Mincho","SimSun",serif';

export function hazard(ctx, x, y, w, h, a = '#ff9a1e', b = 'rgba(0,0,0,0)', step = 22) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = b; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = a;
  for (let i = -h; i < w + h; i += step * 2) {
    ctx.beginPath();
    ctx.moveTo(x + i, y + h); ctx.lineTo(x + i + step, y + h);
    ctx.lineTo(x + i + step + h, y); ctx.lineTo(x + i + h, y);
    ctx.fill();
  }
  ctx.restore();
}

// ---------- 屏幕排印（见 docs/command-room-research.md §4） ----------
// 日文：特粗明朝体横向压扁（原作为 Matisse EB，这里用 Noto Serif JP Black 替代）
// 英文：全大写 Helvetica 系，同样压扁
export const JP = '"Noto Serif JP","Yu Mincho","YuMincho","Hiragino Mincho ProN","MS Mincho","SimSun",serif';
export const EN = '"Helvetica Neue",Helvetica,Arial,sans-serif';
function text(ctx, s, x, y, font, { color = '#fff', squeeze = 0.8, align = 'center', base = 'middle' } = {}) {
  ctx.save(); ctx.translate(x, y); ctx.scale(squeeze, 1);
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base;
  ctx.fillText(s, 0, 0); ctx.restore();
}
export const jp = (ctx, s, x, y, size, o) => text(ctx, s, x, y, `900 ${size}px ${JP}`, o);
export const en = (ctx, s, x, y, size, o = {}) => text(ctx, s.toUpperCase(), x, y, `700 ${size}px ${EN}`, { squeeze: 0.85, ...o });
/** 竖排日文 */
export function jpV(ctx, s, x, y, size, o = {}) {
  [...s].forEach((ch, i) => jp(ctx, ch, x, y + i * size * 0.98, size, { base: 'top', squeeze: 0.9, ...o }));
}
/** 日文在上、英文在下的并列标签 */
export function bilingual(ctx, j, e, x, y, size, o = {}) {
  jp(ctx, j, x, y, size, o);
  en(ctx, e, x, y + size * 0.78, size * 0.34, o);
}

// 七段数码管
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g' };
export function seg7(ctx, str, x, y, h, color = '#ffd21e', dim = 'rgba(255,210,30,0.1)') {
  const w = h * 0.5, t = h * 0.11, gap = h * 0.16, sk = -0.08;
  ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, sk, 1, 0, 0);
    for (const ch of str) {
    if (ch === ':' || ch === '.') {
      ctx.fillStyle = color;
      if (ch === ':') { ctx.fillRect(0, h * 0.28, t, t); ctx.fillRect(0, h * 0.62, t, t); } else ctx.fillRect(0, h - t, t, t);
      ctx.translate(t + gap, 0); continue;
    }
    const on = SEG[ch] || '';
    const R = { a: [t * 0.6, 0, w - t * 1.2, t], g: [t * 0.6, h / 2 - t / 2, w - t * 1.2, t], d: [t * 0.6, h - t, w - t * 1.2, t],
      f: [0, t * 0.6, t, h / 2 - t * 0.9], b: [w - t, t * 0.6, t, h / 2 - t * 0.9], e: [0, h / 2 + t * 0.3, t, h / 2 - t * 0.9], c: [w - t, h / 2 + t * 0.3, t, h / 2 - t * 0.9] };
    for (const k in R) { ctx.fillStyle = on.includes(k) ? color : dim; ctx.fillRect(...R[k]); }
    ctx.translate(w + gap, 0);
  }
  ctx.restore();
}
export const seg7Width = (str, h) => [...str].reduce((a, ch) => a + (ch === ':' || ch === '.' ? h * 0.27 : h * 0.66), 0);

export function hexPath(ctx, cx, cy, r, flat = true) {
  ctx.beginPath();
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + (flat ? 0 : Math.PI / 6); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  ctx.closePath();
}

/** 字体加载完成后重画所有画布贴图 */
export const allTex = [];
export const redrawAll = () => allTex.forEach((f) => f());

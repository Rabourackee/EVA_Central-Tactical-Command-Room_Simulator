// 底座、分析所簇、主塔、两侧灯墙与走廊、副发令所。
// 尺寸由設定図 S1（左上方）、S4（正面仰视）、S6（左後方）放大量测得出，量测表见 docs/command-room-research.md §8。
import * as THREE from 'three';
import nervLogo from './assets/nerv-logo.png';
import { C, solid, loft, prism, box, parapet, seams, ngon, scalePoly, inset, teeth, bolts, person, consoleRun, glow, canvasTex, hazard, en } from './kit.js';

export const FLOOR = -2;        // 底面（S4）
export const YC = 13;           // 底座标高：走廊、V 形廊、塔侧地面同高（S6）
export const Y = 28.5;            // 发令所甲板：S6 上甲板下沿比分析所围墙顶高约 4～5 m（80 px，21 px/m，再计前后差），围墙顶 = 底座 + 7.5 m（S1）
const YB = Y + 1;               // 司令席地面
export const XI = 14, XW = 17.5, XO = 20;   // 走廊内沿 / 灯墙内侧面 / 灯墙外侧
export const ZC = 37.8, ZJ = 30.5, ZR = 2.8;  // 台座（V 形廊）前端 / 走廊与斜边的接合处 / 后墙：紧贴背板和标志塔的背面，后面没有别的空间（用户指正）
export const ZV0 = 50.3, ZV1 = 60.8;        // 副发令所后沿 / 前沿（前沿原 62.7，按用户在俯视截图上重画的轮廓后收）
const SCREEN_COLORS = ['#7df0ff', '#ffb347', '#8dff9a', '#ff7a6b'];
const R = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const rot = (pts, a, c = [0, 0]) => pts.map(([x, z]) => {
  const dx = x - c[0], dz = z - c[1];
  return [c[0] + dx * Math.cos(a) + dz * Math.sin(a), c[1] - dx * Math.sin(a) + dz * Math.cos(a)];
});
const rimMat = glow(C.rim);

// 各处操作员台的发光台面，警报时一起变色
const DESK_TOPS = [];
/** 发令所三个操作员席（日向、青叶、伊吹）：键盘中心线落在护栏内沿上的点 [x, z]（世界坐标）和指向室内的法线 n */
export const OP_SEATS = [];
/** 沿护栏内侧放一段操作员台，把状态灯和台面登记到动画里 */
function desk(g, a, b, inward, y, opts, blinkers) {
  const d = consoleRun(a, b, inward, y, opts);
  g.add(d.group); blinkers.push(...d.lamps); DESK_TOPS.push(d.top);
  return d;
}

/**
 * 非常用昇降口 / 检修口的盖板。S7：平时就是地面上一块带黑色描边的板，上面一行红色的 CAUTION；启用时才升起栏杆、亮红灯。
 * TV 两张画面上也只是地面上的一个矩形线框。原先画成黄黑斜纹的深色板，太抢眼。
 */
function hatch(size = 1.3) {
  const { tex } = canvasTex(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(40,36,80,0.10)'; ctx.fillRect(6, 6, w - 12, h - 12);
    ctx.strokeStyle = '#2b2750'; ctx.lineWidth = 5; ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.lineWidth = 2; ctx.strokeRect(18, 18, w - 36, h - 36);
    en(ctx, 'CAUTION', w / 2, h - 34, 15, { color: '#c8322c' });
    ctx.fillStyle = '#2b2750'; ctx.fillRect(w / 2 - 12, 26, 24, 6);          // 把手
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  m.rotation.x = -Math.PI / 2;
  return m;
}
const railing = (g, quad, y, h = 1.1) => { g.add(solid(prism(quad, y, y + h), C.hull)); g.add(new THREE.Mesh(prism(quad, y + h, y + h + 0.07), rimMat)); };
const door = (g, x, y, z, ry = 0) => { const d = box(1.1, 2.1, 0.12, C.deep); d.position.set(x, y + 1.05, z); d.rotation.y = ry; g.add(d); };

/** MAGI 机柜（S3） */
function magiBox(name) {
  const g = new THREE.Group();
  const w = 2.4, d = 4.2, ch = 0.5;
  const oct = [[-w / 2 + ch, -d / 2], [w / 2 - ch, -d / 2], [w / 2, -d / 2 + ch], [w / 2, d / 2 - ch],
    [w / 2 - ch, d / 2], [-w / 2 + ch, d / 2], [-w / 2, d / 2 - ch], [-w / 2, -d / 2 + ch]];
  g.add(solid(prism(scalePoly(oct, 0.9), 0, 1.25), C.hullLight));       // 底座是浅色的（TV 俯视画面）
  g.add(solid(prism(oct, 1.25, 1.6), C.red));
  // 顶盖上的字沿对角线斜着写成一行，从前左角读向后右角（用户指正；TV 画面上顶盖那条深色对角线就是这一行字）。另一条对角线的两端各一个圆形标记。
  for (const sg of [-1, 1]) { const dot = solid(new THREE.CylinderGeometry(0.13, 0.13, 0.03, 12), C.redDark, { edges: false }); dot.position.set(sg * (w / 2 - 0.42), 1.62, sg * (d / 2 - 0.42)); g.add(dot); }
  const { tex } = canvasTex(320, 560, (ctx, cw, chh) => {
    ctx.fillStyle = '#c53a33'; ctx.fillRect(0, 0, cw, chh);
    ctx.save(); ctx.translate(cw / 2, chh / 2); ctx.rotate(-Math.atan2(chh, cw));
    en(ctx, `SUPER COMPUTER   MAGI  ${name}`, 0, 0, 34, { color: '#5a120f' });
    ctx.restore();
  });
  const lg = new THREE.ShapeGeometry(new THREE.Shape(oct.map(([x, z]) => new THREE.Vector2(x * 0.985, -z * 0.985))));
  const luv = lg.attributes.uv; for (let i = 0; i < luv.count; i++) luv.setXY(i, luv.getX(i) / w + 0.5, luv.getY(i) / d + 0.5);
  const label = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ map: tex }));
  label.rotation.x = -Math.PI / 2; label.position.y = 1.604; g.add(label);
  g.name = name;
  return g;
}

/**
 * 综合分析所（S3、S6）：八边形围墙高约 1.9 m，墙体下沿外挑，挂一圈朝下的鳍片；
 * 下面是略收进去的竖直基座，直接立在底座上，基座上有门。
 */
function pod(g, cx, y, cz, r, name, blinkers, magi, shared = [], hatchAt = null, rearDoor = false) {
  const oct = ngon(8, r, cx, cz), base = scalePoly(oct, 0.88, [cx, cz]);
  let open = 0, best = 1e9;
  oct.forEach((q, i) => {
    const k = oct[(i + 1) % 8], d = Math.hypot((q[0] + k[0]) / 2, (q[1] + k[1]) / 2 - 14);
    if (d < best) { best = d; open = i; }
  });
  g.add(solid(prism(base, YC, y - 0.9), C.hull));
  g.add(solid(prism(oct, y - 0.9, y), C.hullLight));
  // 与相邻分析所共用的边不各自起墙，由 buildTower 统一做成一道墙
  const skip = [open];
  oct.forEach((q, i) => { const k = oct[(i + 1) % 8]; if (shared.some(m => Math.hypot((q[0] + k[0]) / 2 - m[0], (q[1] + k[1]) / 2 - m[1]) < 0.2)) skip.push(i); });
  // 左右分析所朝后的那面没有矮护栏：背后是主塔侧面的平台块，它的前立面就是分析所的后墙，比围墙高出一截，墙脚偏外侧有一扇门，
  // 门前地面一条红黑斜纹（TV 正面和俯视画面）。原先这一面也是护栏，门只开在通向塔身的 45° 墙上。
  if (rearDoor) {
    let fr = 0; oct.forEach((q, i) => { const k = oct[(i + 1) % 8]; if (q[1] + k[1] < oct[fr][1] + oct[(fr + 1) % 8][1]) fr = i; });
    skip.push(fr);
    const dxr = cx + Math.sign(cx) * 0.8, zr = Math.min(...oct.map((q) => q[1]));
    door(g, dxr, y, zr - 0.02, 0);
    const fr2 = box(1.5, 2.45, 0.08, C.hullDark); fr2.position.set(dxr, y + 1.22, zr - 0.05); g.add(fr2);
    const rz = canvasTex(64, 16, (ctx, w, h) => hazard(ctx, 0, 0, w, h, '#b3221f', '#2a0606', 6)).tex;
    const cv = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.35), new THREE.MeshBasicMaterial({ map: rz })); cv.rotation.x = -Math.PI / 2; cv.position.set(dxr, y + 0.02, zr + 0.3); g.add(cv);
  }
  g.add(parapet(oct, y, { skip, h: 1.25, t: 0.4 }));   // 护栏与主塔甲板的护栏同高（用户指正）
  // 围墙带下沿是一圈细齿，转角两侧上下各一颗螺栓（TV 正面和俯视画面）。原先是每面四个 0.85 m 高的大鳍片。
  g.add(teeth(oct, y - 0.9, { skip, dep: r * Math.cos(Math.PI / 8) * 0.12 }));
  g.add(bolts(oct, y - 0.6, y + 0.95, { skip }));
  const dx = cx, dz = cz - 14, l = Math.hypot(dx, dz);
  const m = magiBox(name);
  m.position.set(cx, y, cz);
  if (hatchAt) { const hh = hatch(1.0); hh.position.set(hatchAt[0], y + 0.02, hatchAt[1]); g.add(hh); }
  g.add(m); magi.push(m);
  // 基座上朝外的两扇门（S6）
  const fa = Math.atan2(dx, dz);
  door(g, cx + Math.sin(fa) * r * 0.82, YC, cz + Math.cos(fa) * r * 0.82, fa);

  // 操作员席（S7：「分析所的操作员席与发令所的相同」；TV 俯视画面：朝前的三面墙内侧各一条白色台面、各一把椅子）。
  // 原先是除门口以外每面墙前一张带立屏的小桌，屏幕高过护栏。
  const inner = inset(oct, 0.5), M = 0.85 * Math.tan(Math.PI / 8);
  let f0 = 0; oct.forEach((q, i) => { const k = oct[(i + 1) % 8]; if (q[1] + k[1] > oct[f0][1] + oct[(f0 + 1) % 8][1]) f0 = i; });   // 正前方那面墙
  const hair = ['#5a3b24', '#1f1f2b', '#7a5a2e', '#2b2233'];
  [-1, 0, 1].forEach((o, j) => {
    const i = (f0 + o + 8) % 8, a = inner[i], b = inner[(i + 1) % 8];
    const mx = cx - (a[0] + b[0]) / 2, mz = cz - (a[1] + b[1]) / 2, ml = Math.hypot(mx, mz);
    const empty = (name.charCodeAt(0) + j) % 3 === 0;                       // 每个分析所空一把椅子
    desk(g, a, b, [mx / ml, mz / ml], y, { mA: o === -1 ? 0 : M, mB: o === 1 ? 0 : M, seats: [{ t: 0.5, phones: 1, who: empty ? null : { hair: hair[(j + name.length) % 4] } }] }, blinkers);
  });
}

// 用户标注：三个分析所相邻的斜边是同一面墙（八边形共边），中间不留空。
// 共边时中心在斜向上相距 2×边心距，所以左右两个的 x = 边心距×√2，前者比它们靠前同样的距离。
const PSX = 5 * Math.cos(Math.PI / 8) * Math.SQRT2;
// 分析所高度（S1 5x 放大，沿图上竖直方向量外墙：左分析所围墙顶到墙脚 57 px ≈ 8.2 m，前分析所 35 px ≈ 5.1 m；1 m ≈ 6.95 px）。
// 左右：围墙顶 = 底座 + 7.5 m；前者按用户说明只比左右低一点，取低 1.0 m（S1 上的差更大，但那张图前后与高低互相混淆）。
const YS = YC + 5.6, YF = YS - 1.0;
// 塔侧抬高的体块（S1、用户标注）：斜坡外侧到侧墙之间、从分析所后沿到后墙是一整块抬高的台，斜坡的门就开在它的台面上。
// 高度按标注里它的前立面与门高之比（约 1.5 倍）取 3.2 m；这样斜坡前端平台比门口地面高 4.3 m，与 S6 量到的 4.6 m 相符。
const HB = 3.2;

/**
 * 主塔（发令所甲板、司令席、标志塔、背板、塔侧的非常用シューター罩）。
 * 平面比例取自 S2（其の参 上面図，见 docs §9.1，按"甲板宽 = 分析所对边距"换算）；立面取自 S6；细节取自 S5、S3。
 * 与分析所的关系按 S3 名称简图：侧墙落在左右分析所的后内角，带门的前面在左右分析所内后顶点的连线上。
 */
function tower(g, blinkers) {
  const E = 5 * Math.sin(Math.PI / 8), AP = 5 * Math.cos(Math.PI / 8);
  const HW = PSX - E;                                   // 塔身半宽（侧墙落在左右分析所的后内角）
  const DW = HW + 0.7;                                  // 甲板半宽：甲板比塔身每边宽出 0.7 m（TV 正面画面：甲板 387 px、塔身 315 px）
  const NT = 2.27;                                      // 鼻尖半宽（S2：前沿宽 0.49 × 甲板宽）
  const ZN = 19.3, ZNB = 15.5;                          // 鼻尖 / 鼻根
  const ZF = 20.3 - E, PZ = 20.3 - AP;                  // 塔身带门的前面 / 分析所后沿
  const ZPF = ZN - 16.5, ZRE = ZPF + 0.6;               // 背板前面（S2：后缘）/ 标志塔前面
  const BW = 1.5, ZQ = ZN - 10.2, ZM = ZQ - BW;         // 45° 斜板：起点 / 终点（S2）
  const BH = 1.85, BZF = ZN - 10.5, BZR = ZN - 15.2;    // 司令席箱体：半宽 / 前沿 / 后沿（S2）
  const EW = 2 * E, YL = YS + 3.0, YBX = Y - 2.6;       // シューター罩宽 = 分析所一条边 / 前端平台顶（比分析所围墙顶高 1.75 m：TV 正面画面约 3 m，全景截图约 1.35 m，S6 是 0.65 m；甲板板底比它高 6.15 m，与全景截图的 6.3 m 相符）/ 带窗箱体下沿
  const ZL0 = PZ - 0.08, ZL1 = ZN - 9.4;                // 平台前端（紧接分析所后沿）/ 起坡点
  const PXW = DW + BW;                                  // 甲板后段两肩（带窗箱体）的外沿：只到背板中间
  const PLW = HW + EW;                                  // 背板半宽：伸到滑道罩的外沿，坡面与背板边缘对齐（用户指正；上一轮我把背板收窄到两肩外沿，背板旁边空出了一块）
  const tops = [];
  const dark = (geo) => solid(geo, C.deep, { edges: false });
  const hz = canvasTex(64, 128, (ctx, w, h) => hazard(ctx, 0, 0, w, h, '#ffd21e', '#111', 12)).tex;
  const hzPlane = (w, h) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: hz, side: THREE.DoubleSide }));

  // ---------- 塔身 ----------
  // TV 正面 / 俯视两张画面：塔身正面是一块上下略有宽窄变化的板，两侧各有一对三角形的面——靠正面的一块上宽下尖、外侧的一块下宽上尖。
  // 这正是"下端是带门的前面 + 沿分析所后内斜墙的 45° 面，上端是甲板鼻部的六边形"之间的过渡面，而且过渡占了整个可见高度
  // （从分析所里那两扇门的门楣之上一直到甲板底），不是原先那样只在最上面 3.2 m 才过渡。两侧墙始终竖直，落在分析所的后内角。
  // 高度：TV 正面 / 俯视两张画面上塔身很高（可见高度约为正面宽度的 2.3–2.75 倍，折算要把甲板升到 30.5 以上）；
  // 但 TV 全景截图里同一座塔并没有那么高（用户指正），用那张图的相机回算，甲板护栏顶约 29.4 m、侧墙从围墙带下沿到平台块顶约 6.3 m。
  // 三张图互相矛盾，取 28.5（设定图 S6 是 27.5）。
  const YK = YS + 2.7, YSL = Y - 0.75;                   // 过渡面的下端 / 甲板板底
  const shaft = [[-E, ZF], [E, ZF], [HW, PZ], [HW, ZPF], [-HW, ZPF], [-HW, PZ]];
  const shaftT = [[-NT + 0.15, ZN - 0.5], [NT - 0.15, ZN - 0.5], [HW, ZNB - 0.25], [HW, ZPF], [-HW, ZPF], [-HW, ZNB - 0.25]];
  g.add(solid(prism(shaft, YC, YK), C.hull));            // 下段与上段同色：画面上塔身根部没有深色带（用户指正）
  g.add(seams(shaft, shaft, YC, YK, 4));
  g.add(solid(loft(shaft, shaftT, YK, YSL, [5]), C.hull));
  for (const s of [-1, 1]) for (const [y, f] of [[YK + 0.5, 0], [YSL - 0.6, 1]]) {                   // 正面四角的螺栓
    const bt = dark(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 8)); bt.rotation.x = Math.PI / 2;
    bt.position.set(s * ((E + (NT - 0.15 - E) * f) - 0.35), y, ZF + (ZN - 0.5 - ZF) * (y - YK) / (YSL - YK) + 0.04); g.add(bt);
  }
  door(g, 0, YF, ZF + 0.07, 0);                         // 通向三个分析所之间方形地面的门
  // 塔身上只有正面这一扇门。左右分析所不从塔身的 45° 墙进出，而是走坡面罩前立面上（各自后墙脚）的那扇门（用户指正）；
  // 原先按 S3 在两面 45° 墙上各做了一扇门、一盏红灯和一列爬梯，已去掉。

  // ---------- 甲板 ----------
  // 甲板比塔身每边宽出 0.7 m；外圈是一条约 2 m 高的围墙带（1.25 m 护栏 + 0.75 m 板厚），探出部分的下面一排三角形小托板，转角有螺栓（TV 画面）
  const F = [[-NT, ZN], [NT, ZN], [DW, ZNB], [DW, ZQ], [-DW, ZQ], [-DW, ZNB]];
  g.add(solid(prism(F, YSL, Y), C.hullLight));
  g.add(parapet(F, Y, { skip: [3], h: 1.25, t: 0.35 }));
  g.add(solid(prism(R(-DW, DW, ZPF, ZQ), YSL, Y), C.hullLight));
  g.add(teeth(F, YSL, { skip: [3], dep: 0.5 }));
  g.add(bolts(F, YSL + 0.25, Y + 0.95, { skip: [3] }));
  // 塔身侧墙上的大螺栓孔：上沿两颗、平台块上方三颗（TV 全景截图 6x 放大）
  for (const s of [-1, 1]) for (const [z, y] of [[PZ - 1.0, YSL - 0.8], [ZQ + 0.4, YSL - 1.0], [PZ - 1.0, YL + 0.8], [PZ - 4.2, YL + 0.6], [ZQ - 0.2, YL + 1.0]]) {
    const bt = dark(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 10)); bt.rotation.z = Math.PI / 2; bt.position.set(s * (HW + 0.03), y, z); g.add(bt);
  }
  // 操作员席 ×3（S2、S7「AOBAS / HYUGAS / IBUKIS PLATZ」）：日向在正前方，青叶（左）、伊吹（右）沿鼻部斜墙。
  // 台面沿鼻部三面护栏内侧连成一圈（TV 画面从司令席后方看是一条连续的白色宽台面），三席一样大（S7）。
  // 原先每席是一张桌子加一块 1.8 m 高的斜遮板——那是把 S5 上"需要时才升起的显示框"当成了固定的遮板，它高过护栏、挡住了向前的视线。
  const fin = inset(F, 0.35 * 1.25), DEP = 0.85;
  const nu = [fin[2][0] - fin[1][0], fin[2][1] - fin[1][1]], nl = Math.hypot(nu[0], nu[1]); nu[0] /= nl; nu[1] /= nl;      // 右斜墙方向
  const MC = DEP * Math.tan(Math.acos(nu[0]) / 2), MR = DEP * Math.abs(nu[0] / nu[1]);                                   // 前角的拼角收进量 / 鼻根一端的收进量：端面沿鼻根线切齐
  const ops3 = { h: { hair: '#1c1c28' }, a: { hair: '#4a3626' }, i: { hair: '#5b4a3a' } };
  // 每席：[台面的两个端点 a、b，朝内的法线，拼角，人，听筒数]。四只听筒只有青叶的席位有（S7「VIER STÜCK … FÜR AOBA」）
  const RUNS = [
    [fin[0], fin[1], [0, -1], { mA: MC, mB: MC }, ops3.h, 1],
    [fin[1], fin[2], [nu[1], -nu[0]], { mA: MC, mB: MR }, ops3.a, 4],
    [fin[5], fin[0], [-nu[1], -nu[0]], { mA: MR, mB: MC }, ops3.i, 1],
  ];
  for (const [a, b, n, m, who, phones] of RUNS) {
    desk(g, a, b, n, Y, { dep: DEP, ...m, seats: [{ t: 0.5, who, phones }] }, blinkers);
    OP_SEATS.push({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, n });      // 席位在台面的正中，键盘以它为中心（此处还是簇的本地坐标）
  }
  // 鼻根两角：操作员台的收头（用户指正：原先的两只墩子太粗糙、太占地方；重读 S2 5x、S5 7x / 8x、TV 两张画面）。
  //  - S5 远侧：一个与护栏顶齐平的块，顶面四角是圆角、对角两颗螺栓，朝内的立面上也是对角两颗，脚下地面上一块小板；
  //    左边操作员台直接接在它上面，中间没有缺口。近侧只看得见顶上那块圆角盖板，盖在墙角上。
  //  - S2：紧接鼻根线之后；横向与斜着过来的操作员台在鼻根线上同宽（35 px），进深 22–26 px，内侧贴着一条 12 px 宽的窄板。
  //    S2 的平面比模型细长（长宽比 2.4 对 1.55），进深按这个比例折算是 0.65–0.8 m；S5 按图上的人折算也是 0.65–0.7 m。
  //  - TV 俯视画面：顶面比操作员台的白色台面高出一截，与护栏顶相平；TV 后视画面：顶面边缘是圆的。
  //  → 横向取到台面端头为止（约 1.09 m，与台面齐平），进深 0.75 m，高同护栏；朝内的两个竖棱做成圆角，顶上一块略收进的盖板。
  //  原先是 1.1 × 1.0 m 的直角方箱、顶上一整块白色发光板，而且操作员台在离鼻根 0.95 m 处就断了，箱子孤零零立在缺口后面。
  for (const sg of [-1, 1]) {
    const BZ = 0.75, z0 = fin[2][1], xo = fin[2][0] + 0.12, xe = fin[2][0] + nu[1] * DEP - nu[0] * MR;      // 进深 / 台面端面的 z / 伸进护栏里的外沿 / 台面端头的内沿
    // 圆角分 8 段：每段折角 11.25°，明显小于描边的阈值（kit.js 的 solid 默认 18°），圆角上不出分面线。原先分 5 段，折角正好 18°，压在阈值上，有的分面线画出来、有的不画。
    const arc = (cx, cz, r, a0, a1, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });
    const pier = (d, r1 = 0.1, r2 = 0.24) => [[xo, z0 - d], ...arc(xe + d + r1, z0 - d - r1, r1, Math.PI / 2, Math.PI), ...arc(xe + d + r2, z0 - BZ + d + r2, r2, Math.PI, Math.PI * 1.5), [xo, z0 - BZ + d]].map(([x, z]) => [sg * x, z]);
    g.add(solid(prism(pier(0), Y, Y + 1.25), C.hull));
    g.add(solid(prism(pier(0.05, 0.07, 0.2), Y + 1.25, Y + 1.31), C.hullLight));                              // 盖板（S5 的圆角板）
    const bolt = (x, y, z, ax) => { const b = dark(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 10)); if (ax === 'x') b.rotation.z = Math.PI / 2; if (ax === 'z') b.rotation.x = Math.PI / 2; b.position.set(sg * x, y, z); g.add(b); };
    bolt(xe + 0.26, Y + 1.325, z0 - 0.2); bolt(fin[2][0] - 0.22, Y + 1.325, z0 - BZ + 0.2);                   // 顶面：对角两颗
    bolt(xe - 0.01, Y + 1.0, z0 - 0.22, 'x'); bolt(xe - 0.01, Y + 0.28, z0 - BZ + 0.3, 'x');                  // 朝内的立面：对角两颗
    bolt(xe + 0.42, Y + 1.0, z0 - BZ - 0.01, 'z');                                                            // 朝后的立面（TV 后视画面）
    const foot = box(0.5, 0.03, BZ - 0.12, C.hullLight); foot.position.set(sg * (xe - 0.28), Y + 0.015, z0 - BZ / 2); g.add(foot);   // 脚下的小板（S2 的窄板、S5 远侧脚下那块）
  }
  const tl = new THREE.PointLight('#bfefff', 2.5, 7, 2); tl.position.set(0, Y + 2.4, ZN - 2.6); g.add(tl);
  // 作战部长（左）、技术部长（右）站在操作员身后（TV 画面）
  const ops = person({ body: '#b8322e', legs: '#24222e', hair: '#3a2a5c' }); ops.position.set(1.0, Y, ZNB + 0.9); g.add(ops);
  const sci = person({ body: '#f2f2f6', legs: '#2a3a66', hair: '#d9b84a' }); sci.position.set(-1.3, Y, ZNB + 1.1); g.add(sci);

  // 鼻部后面的大发光桌（S2 / S7 平面上鼻根后那个横向矩形，6.8 × 1.6 格；TV 俯视画面：青色发光台面、深色台身，
  // 四角各有一个斜着探出去的角块、上面一盏小白灯，桌上摊着纸）。原先只在地上画了一圈线。
  // 用户指正：这张桌子太窄太长，要宽一点、短一点。重读 TV 俯视画面（5x）：青色台面的长边 114 px、短边 33.5 px（短边沿进深方向，按同图方形升降口
  // 量得进深要除以 0.77），即约 3.8 × 1.6 m（2.4 : 1）；连深色边框约 155 × 50 px → 5.1 × 2.4 m；左右边框很宽（各约 0.65 m），四角的角块也更大。
  // 原先是 6.6 × 1.7 m、台面 6.04 × 1.26 m（4.8 : 1），是按 S2 平面上那个横向矩形取的。现在取 5.1 × 2.3 m、台面 3.9 × 1.6 m。
  // 前沿略向前（离鼻根线 0.8 m），后沿到 3.1 m 为止：再往后角块会压到两个升降口上。
  const ZT0 = ZNB - 3.1, ZT1 = ZNB - 0.8, TW = 2.55, TH = 0.9;
  g.add(solid(prism(R(-TW, TW, ZT0, ZT1), Y, Y + TH - 0.06), C.hullDark));
  g.add(solid(prism(R(-TW - 0.06, TW + 0.06, ZT0 - 0.06, ZT1 + 0.06), Y + TH - 0.06, Y + TH), C.shaft));
  const tableTop = new THREE.Mesh(prism(R(-TW + 0.6, TW - 0.6, ZT0 + 0.35, ZT1 - 0.35), Y + TH, Y + TH + 0.012), glow('#7fe6f2')); g.add(tableTop);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const cbk = box(0.8, TH + 0.08, 0.8, C.shaft); cbk.position.set(sx * TW, Y + (TH + 0.08) / 2, sz > 0 ? ZT1 : ZT0); cbk.rotation.y = Math.PI / 4; g.add(cbk);
    const cl2 = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.14), glow('#ffffff')); cl2.rotation.x = -Math.PI / 2; cl2.rotation.z = sx * sz * Math.PI / 4; cl2.position.set(sx * TW, Y + TH + 0.09, sz > 0 ? ZT1 : ZT0); g.add(cl2);
  }
  for (const [px, pz, ry, w2] of [[-1.5, 0.25, 0.3, 0.3], [-0.9, -0.2, -0.4, 0.34], [0.2, 0.3, 0.15, 0.3], [0.75, -0.15, 0.7, 0.3], [1.6, 0.2, -0.2, 0.36], [-0.2, -0.35, 1.1, 0.26]]) {
    const pp = new THREE.Mesh(new THREE.PlaneGeometry(w2, w2 * 0.72), new THREE.MeshBasicMaterial({ color: '#f6f6fa' })); pp.rotation.x = -Math.PI / 2; pp.rotation.z = ry; pp.position.set(px, Y + TH + 0.02, (ZT0 + ZT1) / 2 + pz); g.add(pp);
  }
  // 小冰箱 + 咖啡保温壶（S7「KÜHLSCHRANK UND KAFFEESPENDER」：带脚轮的小冰箱，上面是保温壶、糖、奶、纸杯）。TV 俯视画面上它在大桌右端（−x 一侧）
  const FX = -(TW + 0.95), FZ = ZT0 + 0.75;
  const fridge = box(0.6, 0.92, 0.55, '#e6e6ee'); fridge.position.set(FX, Y + 0.54, FZ); g.add(fridge);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const wh = box(0.08, 0.08, 0.08, C.deep, { edges: false }); wh.position.set(FX + sx * 0.22, Y + 0.04, FZ + sz * 0.2); g.add(wh); }
  const pot = solid(new THREE.CylinderGeometry(0.09, 0.09, 0.34, 12), '#3b3950', { edges: false }); pot.position.set(FX - 0.12, Y + 1.17, FZ); g.add(pot);
  for (const [dx2, c2] of [[0.1, '#f4f4f8'], [0.2, '#f4f4f8']]) { const cu = solid(new THREE.CylinderGeometry(0.035, 0.03, 0.09, 8), c2, { edges: false }); cu.position.set(FX + dx2, Y + 1.045, FZ + 0.08); g.add(cu); }
  // 地面上的线（S2、S5）：鼻根横线；鼻根后的横向矩形；两条纵线（距侧墙 0.39 × 半宽），非常用昇降口贴着纵线
  const fl = (x0, x1, z0, z1) => g.add(dark(prism(R(x0, x1, z0, z1), Y, Y + 0.012)));
  const XA = DW * 0.61, ZA1 = ZN - 14.0;
  fl(-DW + 0.35, DW - 0.35, ZNB - 0.03, ZNB + 0.03);
  for (const s of [-1, 1]) fl(s * XA - 0.03, s * XA + 0.03, ZA1, ZT0 - 0.3);
  for (const s of [-1, 1]) {
    const h = hatch(1.1); h.position.set(s * (XA - 0.62), Y + 0.02, ZN - 8.15); g.add(h);
    // 緊急脱出口（S2 侧墙上的斜纹板、S5 远侧墙上的门板、S6 甲板外的箱体和通到平台的爬梯）
    const ZX = ZN - 9.1;
    // 内侧（S5 7x）：一块与护栏同高的门板，上沿一条抓手槽，中间一块小标牌和一根横把手，下沿一排五个铰链座，门前地面一条斜纹；门板旁上角一盏圆灯、下面一个小盒。
    // 原先这块板的位置算错了，整块埋在护栏里面，从来没有显示出来。
    const xin = s * (DW - 0.35 * 1.25 - 0.03), sx = -s * 0.035;
    const pan = box(0.06, 1.2, 1.2, C.hullDark); pan.position.set(xin, Y + 0.6, ZX); g.add(pan);
    const slot = dark(new THREE.BoxGeometry(0.03, 0.07, 0.8)); slot.position.set(xin + sx, Y + 1.08, ZX); g.add(slot);
    const emb = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.14), glow('#c8322c')); emb.rotation.y = -s * Math.PI / 2; emb.position.set(xin + sx * 1.2, Y + 0.8, ZX); g.add(emb);
    const bar = dark(new THREE.BoxGeometry(0.05, 0.06, 0.5)); bar.position.set(xin + sx, Y + 0.6, ZX + 0.1); g.add(bar);
    for (let i = 0; i < 5; i++) { const hg = dark(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8)); hg.rotation.z = Math.PI / 2; hg.position.set(xin + sx, Y + 0.09, ZX - 0.44 + i * 0.22); g.add(hg); }
    const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 12), glow('#ff5a4a')); lp.rotation.z = Math.PI / 2; lp.position.set(xin + sx * 0.4, Y + 1.02, ZX - 0.78); g.add(lp);
    const lb = box(0.05, 0.22, 0.14, C.hullDark); lb.position.set(xin + sx * 0.3, Y + 0.74, ZX - 0.78); g.add(lb);
    const st = hzPlane(1.2, 0.4); st.rotation.x = -Math.PI / 2; st.rotation.z = Math.PI / 2; st.position.set(s * (DW - 0.62), Y + 0.016, ZX); g.add(st);
    // 外侧（S5 5x）：挂在围墙外的箱体，顶与护栏顶齐平；朝外的面上：上部一块小标牌，前沿一列横纹，下沿一排五个小方孔，箱下一颗螺栓，再往下接爬梯。
    // 原先是一只 1.3 × 1.4 m 的光面方块，顶比护栏低 0.25 m。
    const ob = box(0.6, 1.2, 1.1, C.hull); ob.position.set(s * (DW + 0.3), Y + 0.65, ZX); g.add(ob);
    const xo2 = s * (DW + 0.62);
    const ep = dark(new THREE.BoxGeometry(0.03, 0.26, 0.24)); ep.position.set(xo2, Y + 0.98, ZX - 0.12); g.add(ep);
    const et = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), glow('#c8322c')); et.rotation.y = s * Math.PI / 2; et.position.set(xo2 + s * 0.02, Y + 0.98, ZX - 0.12); g.add(et);
    for (let i = 0; i < 9; i++) { const rb = dark(new THREE.BoxGeometry(0.03, 0.035, 0.12)); rb.position.set(xo2, Y + 0.3 + i * 0.1, ZX + 0.45); g.add(rb); }
    for (let i = 0; i < 5; i++) { const sq = dark(new THREE.BoxGeometry(0.03, 0.08, 0.1)); sq.position.set(xo2, Y + 0.14, ZX - 0.38 + i * 0.16); g.add(sq); }
    const ebt = dark(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10)); ebt.rotation.z = Math.PI / 2; ebt.position.set(s * (DW + 0.03), Y - 0.2, ZX + 0.3); g.add(ebt);
    for (let y = YL + 0.4; y < Y - 0.4; y += 0.34) { const rung = dark(new THREE.BoxGeometry(0.1, 0.07, 0.45)); rung.position.set(s * (DW + 0.06), y, ZX); g.add(rung); }
  }

  // ---------- 后段：45° 斜板向外折出的两肩（S2、S5、S6），下面挂着带四个窗口的箱体 ----------
  for (const s of [-1, 1]) {
    const xi = s * DW, xo = s * PXW;
    const strip = [[xi, ZQ], [xo, ZM], [xo, ZPF], [xi, ZPF]];
    g.add(solid(prism(strip, YSL, Y), C.hullLight));
    g.add(solid(prism(strip, YBX, YSL), C.hull));
    g.add(solid(prism([[xi, ZQ], [xo, ZM], [xo, ZM - 0.5], [xi, ZQ - 0.5]], Y, Y + 1.25), C.hull));
    g.add(solid(prism(R(s * (PXW - 0.35), xo, ZPF, ZM), Y, Y + 1.25), C.hull));
    for (let i = 0; i < 4; i++) { const wdw = dark(new THREE.BoxGeometry(0.1, 0.5, 0.8)); wdw.position.set(xo + s * 0.04, YBX + 0.7, ZPF + 0.75 + i * 1.12); g.add(wdw); }
  }
  // 背板前面上的两扇门，门前地面是 V 形警示纹（S2 后缘的「ドア」、S5 右下的「ドア」和旁边站着的人）
  // TV 正面画面：两扇门紧挨在司令席箱体两侧（门内沿离箱体约 0.5 m），带圆角门框，门上一块小红牌，门前地面一条红黑斜纹。
  // S2 平面上门的位置更靠外（±3.8 m），这里按 TV 画面取 ±3.0 m。
  const rz = canvasTex(64, 16, (ctx, w, h) => hazard(ctx, 0, 0, w, h, '#b3221f', '#2a0606', 6)).tex;
  for (const s of [-1, 1]) {
    const DX = s * 3.0;
    door(g, DX, Y, ZPF + 0.07, 0);
    const fr = box(1.5, 2.45, 0.08, C.hullDark); fr.position.set(DX, Y + 1.22, ZPF + 0.03); g.add(fr);                       // 门框
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.14), glow('#c8322c')); tag.position.set(DX, Y + 1.45, ZPF + 0.14); g.add(tag);
    const cv = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.35), new THREE.MeshBasicMaterial({ map: rz })); cv.rotation.x = -Math.PI / 2; cv.position.set(DX, Y + 0.02, ZPF + 0.32); g.add(cv);
  }
  const tech = person({ body: '#5b4a3a', legs: '#2a2a36', hair: '#1c1c28' }); tech.position.set(DW + 0.6, Y, ZPF + 1.4); tech.rotation.y = Math.PI; g.add(tech);

  // ---------- 司令席箱体（平面 S2） ----------
  // 高度：S5 上箱体近侧面约 115 px、旁边站的人 75 px → 约 2.7 m；S6 上箱顶只比甲板护栏顶高 0.8–1 m、背板端顶与它几乎齐平。
  // 取护栏顶 = 甲板 + 2.7 m（地面 +1.55），背板顶 = 甲板 + 3.2 m：保持用户指正的"司令席比背板略矮"。
  // TV 两张画面：箱体前面两条竖棱的上半段是切角的，切角面向下收成一个尖，下半段是直角；总高约 3.2 m（按背板上的门高 2.1 m 折算；原 2.7 m）。
  const YBF = Y + 2.05, BC = 0.45, YBC = Y + 1.3;        // 箱内地面 / 前棱切角 / 切角从这个高度往上
  const boothSq = R(-BH, BH, BZR, BZF), e0 = 0.002;
  const booth = [[-BH, BZR], [BH, BZR], [BH, BZF - BC], [BH - BC, BZF], [-BH + BC, BZF], [-BH, BZF - BC]];
  const booth0 = [[-BH, BZR], [BH, BZR], [BH, BZF - e0], [BH - e0, BZF], [-BH + e0, BZF], [-BH, BZF - e0]];
  g.add(solid(prism(boothSq, Y, YBC), C.hull));
  g.add(solid(loft(booth0, booth, YBC, YBC + 0.6), C.hull));
  g.add(solid(prism(booth, YBC + 0.6, YBF), C.hull));
  g.add(parapet(booth, YBF, { h: 1.15, t: 0.3 }));
// 司令的桌子（S7「SITZ DES KOMMANDANTEN」：贴着前护栏的一张发光桌，下面是放手枪和电话的抽屉；TV 画面里是横贯箱体的一张白色长桌）。
  // 原先桌前还有一块高出护栏 0.75 m 的斜遮板，挡住了司令向前的视线，去掉了。司令坐的是和操作员同一种高背椅，副司令站在右后方（TV 画面）。
  const bin = inset(booth, 0.3 * 1.25);
  desk(g, bin[4], bin[3], [0, -1], YBF, { dep: 0.9, seats: [{ t: 0.5, who: { body: '#20202c', legs: '#20202c', hair: '#22201e' }, keys: false, phones: 0, cup: false, }], seat: { s: 1.08, shell: '#6f7690' } }, blinkers);
  const phone = box(0.25, 0.1, 0.18, C.red, { edges: false }); phone.position.set(-0.8, YBF + 0.86, BZF - 0.8); g.add(phone);   // 红色热线电话（S7）
  const sub = person({ body: '#5b4a3a', legs: '#5b4a3a', hair: '#b9b9c0' }); sub.position.set(-0.95, YBF, BZF - 2.7); g.add(sub);
  const bh = hatch(1.3); bh.position.set(0, YBF + 0.02, BZR + 1.13); g.add(bh);                                                     // 司令席后部的「ドア」（S2、S5）；原先有一截压在后护栏下面
  // 后部两个内角各一只落地的小箱（S2 4x：贴着侧墙和后墙的两个小方块，约 0.45 × 0.6 m；S5 6x：远侧那只四角有螺栓，顶与护栏差不多高，
  // 旁边后墙上一块带抓手槽、两个小方块和一个圆钮的面板）。原先只做了远侧一只，而且是 0.9 × 1.2 × 1.3 m 的深色大箱，悬在护栏顶上。
  for (const s of [-1, 1]) {
    const bxi = BH - 0.3 * 1.25, cxb = s * (bxi - 0.225), czb = BZR + 0.3 * 1.25 + 0.31;
    const cbb = box(0.45, 1.1, 0.62, C.hull); cbb.position.set(cxb, YBF + 0.55, czb); g.add(cbb);
    for (const [dy, dz] of [[0.38, -0.2], [-0.38, 0.2], [0.38, 0.2], [-0.38, -0.2]]) { const bt = dark(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8)); bt.rotation.z = Math.PI / 2; bt.position.set(cxb - s * 0.235, YBF + 0.55 + dy, czb + dz); g.add(bt); }
  }
  {
    const px = -(BH - 0.3 * 1.25 - 0.45 - 0.42), pz = BZR + 0.3 * 1.25 + 0.03;
    const pn = box(0.55, 0.7, 0.05, C.hullDark); pn.position.set(px, YBF + 0.68, pz); g.add(pn);
    const ps = dark(new THREE.BoxGeometry(0.3, 0.06, 0.03)); ps.position.set(px, YBF + 0.93, pz + 0.035); g.add(ps);
    for (const dx of [-0.1, 0.08]) { const pq = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.09), glow(dx < 0 ? '#ffb347' : '#7df0ff')); pq.position.set(px + dx, YBF + 0.74, pz + 0.03); g.add(pq); }
    const pk = dark(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10)); pk.rotation.x = Math.PI / 2; pk.position.set(px + 0.12, YBF + 0.55, pz + 0.035); g.add(pk);
  }
  for (const sx of [-1, 1]) for (const z of [BZR, BZF]) { const ft = box(0.3, 0.18, 0.3, C.hullDark, { edges: false }); ft.position.set(sx * BH, Y + 0.09, z); g.add(ft); }
  const chute = box(0.08, 1.05, 1.1, C.deep); chute.position.set(BH + 0.04, Y + 0.55, BZR + 0.9); g.add(chute);
  const chz = hzPlane(1.1, 0.25); chz.rotation.x = -Math.PI / 2; chz.rotation.z = Math.PI / 2; chz.position.set(BH + 0.2, Y + 0.016, BZR + 0.9); g.add(chz);   // 非常用シューター入口（S2：司令席左外墙后部）
  const bex = hzPlane(0.9, 1.0); bex.position.set(-0.9, Y + 0.6, BZR - 0.02); g.add(bex);                                            // 司令席后的緊急脱出口（S2）

  // ---------- 标志塔（竖直）与背板（用户指正；S1 上背板两端的切角各有两颗螺栓） ----------
  // TV 正面画面（按门高折算）：背板顶比甲板高约 4.3 m（原 3.2 m），司令席箱顶比它低约 1 m；标志塔比司令席箱体略窄（125 px 对 144 px）。
  const PT = 4.5, YCOL = Y + 18, YPL = Y + 4.2, CH = 2.0;
  // 标志塔顶端：前面两条竖棱只在最上面一段切角，切角面向下收成一个尖，与司令席箱体前棱的做法相同（用户指正）
  const CW = 1.65, CC = 0.55, YC1 = YCOL - 2.65, YC2 = YCOL - 1.75;   // 用户画的线（按塔宽 3.3 m 折算）：切角宽约 0.55 m、总高约 2.6 m，下面约三分之一收成尖
  const colB = R(-CW, CW, ZRE - 3.6, ZRE);
  const col0 = [[-CW, ZRE - 3.6], [CW, ZRE - 3.6], [CW, ZRE - e0], [CW - e0, ZRE], [-CW + e0, ZRE], [-CW, ZRE - e0]];
  const col1 = [[-CW, ZRE - 3.6], [CW, ZRE - 3.6], [CW, ZRE - CC], [CW - CC, ZRE], [-CW + CC, ZRE], [-CW, ZRE - CC]];
  g.add(solid(prism(colB, Y, YC1), C.hullDark));
  g.add(seams(colB, colB, Y, YC1, 5, '#3a3668'));
  g.add(solid(loft(col0, col1, YC1, YC2), C.hullDark));
  g.add(solid(prism(col1, YC2, YCOL), C.hullDark));
  const plate = R(-PLW, PLW, ZPF - PT, ZPF), plateT = R(-(PLW - CH), PLW - CH, ZPF - PT, ZPF);
  g.add(solid(prism(plate, YC, YPL - CH), C.hull));
  g.add(seams(plate, plate, YC, YPL - CH, 4, '#3a3668'));
  g.add(solid(loft(plate, plateT, YPL - CH, YPL), C.hull));
  for (const s of [-1, 1]) for (const z of [ZPF - 1.4, ZPF - 3.1]) { const b = dark(new THREE.BoxGeometry(0.3, 0.3, 0.3)); b.position.set(s * (PLW - CH / 2 + 0.05), YPL - CH / 2 + 0.05, z); b.rotation.z = s * Math.PI / 4; g.add(b); }
  // 标志塔正面的 NERV 标志：用用户提供的图（src/assets/nerv-logo.png，底是透明的）
  const markTex = new THREE.TextureLoader().load(nervLogo); markTex.colorSpace = THREE.SRGBColorSpace; markTex.anisotropy = 8;
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.0 * 453 / 423), new THREE.MeshBasicMaterial({ map: markTex, transparent: true }));
  mark.position.set(0, Y + 12, ZRE + 0.03); g.add(mark);

  // ---------- 塔侧的非常用シューター罩（S6 逐线复核，见 docs §9.4） ----------
  //  前端平台紧接左右分析所后沿、与其后底边等宽；外侧面上部一排波纹扶手口；平台后端下方是门，门前一列爬梯；
  //  从平台后端起坡，上端接到带窗箱体的下沿、抵在背板上；门后沿外侧面有一条与坡面平行的斜带，上到 4.65 m 后转为水平带
  const SL = (YBX - YL) / (ZL1 - (ZPF + 0.8)), YD = YC + HB;
  for (const s of [-1, 1]) {
    const x0 = s * HW, x1 = s * (HW + EW), xf = x1 + s * 0.07;   // 平台块和坡面都与分析所后沿等宽，坡面铺满整个凸起的体块（用户指正）
    g.add(solid(prism(R(x0, x1, ZPF, ZL0), YC, YL), C.hull));
    g.add(seams(R(x0, x1, ZL1, ZL0), R(x0, x1, ZL1, ZL0), YD, YL, 3));
    g.add(solid(loft(R(x0, x1, ZPF, ZL1), R(x0, x1, ZPF, ZPF + 0.8), YL, YBX), C.hullLight));
    for (let i = 0; i < 5; i++) { const b = box(0.14, 0.75, 0.42, C.hullDark); b.position.set(x1 + s * 0.08, YL - 0.6, ZL0 - 1.0 - i * 0.6); g.add(b); }
    for (let i = 0; i < 3; i++) { const lv = dark(new THREE.BoxGeometry(0.5, 0.06, 0.1)); lv.position.set(s * (HW + EW - 0.38), YL - 0.25 - i * 0.2, ZL0 + 0.03); g.add(lv); }   // 前立面外上角的三道百叶（TV 画面）
    g.add(solid(prism(R(s * (HW + 0.9), s * (HW + EW - 0.6), ZL1 + 0.7, ZL0 - 0.8), YL, YL + 0.03), C.hullDark, { edges: false }));   // 顶面中间一块下沉的深色面板（TV 全景截图）
    // 平台面：前内角两根短柱，四角螺栓（S6）
    for (const dz of [0.25, 0.6]) { const st = box(0.12, 0.6, 0.12, C.hullDark); st.position.set(s * (HW + 0.35), YL + 0.3, ZL0 - dz); g.add(st); }
    for (const [fx, z] of [[0.12, ZL0 - 0.3], [0.88, ZL0 - 0.3], [0.12, ZL1 + 0.3], [0.88, ZL1 + 0.3]]) { const bt = dark(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 10)); bt.position.set(s * (HW + EW * fx), YL + 0.025, z); g.add(bt); }
    // 门在平台后端（起坡点）下方，门下一条斜纹踏步，门上红灯，门前一列爬梯通到平台，门后一个小箱（S6）
    const ZD = ZL1 + 0.8;
    door(g, xf, YD, ZD, Math.PI / 2);
    const step = hzPlane(1.4, 0.45); step.rotation.x = -Math.PI / 2; step.rotation.z = Math.PI / 2; step.position.set(x1 + s * 0.3, YD + 0.02, ZD); g.add(step);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.45), glow('#ff5a4a')); lamp.position.set(xf, YD + 2.4, ZD); g.add(lamp);
    for (let y = YD + 0.45; y < YL - 0.2; y += 0.36) { const rung = dark(new THREE.BoxGeometry(0.1, 0.07, 0.42)); rung.position.set(xf, y, ZD + 1.15); g.add(rung); }
    const sb = box(0.14, 0.4, 0.38, C.hullDark); sb.position.set(xf, YD + 1.25, ZD - 0.95); g.add(sb);
    // 斜带 + 水平带 + 转折处的接头和螺栓（S6：从门后脚起 40° 上升 4.65 m）
    const run = 4.65 / Math.tan(0.698), zs = ZD - 0.65, ze = zs - run, len = Math.hypot(run, 4.65);
    const sl = box(0.14, 0.77, len, C.hull); sl.rotation.x = 0.698;
    sl.position.set(xf, YD + 4.65 / 2 - 0.766 * 0.385, (zs + ze) / 2 - 0.643 * 0.385); g.add(sl);
    if (ze > ZPF + 0.2) { const hb = box(0.14, 1.15, ze - ZPF, C.hull); hb.position.set(xf, YD + 4.65 - 0.575, (ze + ZPF) / 2); g.add(hb); }
    const jt = box(0.2, 1.35, 0.6, C.hull); jt.position.set(xf + s * 0.02, YD + 4.65 - 0.62, ze); g.add(jt);
    for (const [z, y] of [[ze - 0.1, YD + 2.9], [zs - 0.9, YD - 0.0 + 0.75]]) { const bt = dark(new THREE.BoxGeometry(0.1, 0.28, 0.28)); bt.position.set(xf, y, z); g.add(bt); }
    // 外侧面脚下的斜裙（S1 塔侧脚下那块梯形）
    g.add(solid(loft(R(x1, x1 + s * 0.9, ZD + 1.6, ZL0), R(x1, x1 + s * 0.22, ZD + 1.9, ZL0 - 0.3), YD, YD + 0.6), C.hull));
  }
  return tops;
}

export function buildTower(scene, updaters, camera) {
  const g = new THREE.Group();
  const blinkers = [], magi = [];

  // ---------- 大底座：V 形廊、塔侧地面是同一个标高的一整块，竖直立到地面（S1、S6） ----------
  // 台座（V 形廊）：两条斜边是 45°（用户指正；S1 3x 放大，近侧斜边在图上向后 98 px ≈ 9.1 m、向外 95 px ≈ 9.2 m，确是 45°）。
  // 轮廓按用户在俯视截图上画的线（用台座四个角点做单应换算回模型坐标）：前沿在 z≈37.6–38.2、x 从 −3.3 到 2.5；
  // 左斜边 (−8.8, 31.1)→(−2.4, 37.7)，右斜边 (7.8, 30.6)→(2.5, 38.0)；接合线上的小台阶相应加长。
  // → 前沿 z = 37.8（原 40，离前分析所围墙 1.85 m）、平段半宽 2.2、斜线 x + z = 40（离分析所斜墙 1.5 m）、斜边后端 x = 9.5。
  // 原先按 S4 取平段 12 m、斜边向后 9.5 m 向外 5.6 m（约 30°）。
  const VF = 2.2, XA = VF + (ZC - ZJ), TS = 5.4;      // 平段半宽 / 斜边后端 x（45°）/ 前伸板厚
  // 实心底座只到接合线为止（z ≤ ZJ）；V 形廊是从它向前悬挑的一块厚板。
  // S4（2x 放大）：中央体块正面从护栏顶到下沿 75–83 px，同处前分析所围墙顶到底座面 70 px = 5.85 m → 板厚约 5.4 m；板下是带斜线阴影的挑空。
  const core = R(-XW, XW, ZR, ZJ);
  g.add(solid(prism(core, FLOOR, YC - 0.4), C.shaft));
  g.add(seams(core, core, FLOOR, YC - 0.4, 4, '#4a467a'));
  g.add(solid(prism(core, YC - 0.4, YC), C.hullLight));
  const chev = [[-VF, ZC], [VF, ZC], [XA, ZJ], [-XA, ZJ]];
  g.add(solid(prism(chev, YC - TS, YC - 0.4), C.shaft));
  g.add(seams(chev, chev, YC - TS, YC - 0.4, 2, '#4a467a'));
  g.add(solid(prism(chev, YC - 0.4, YC), C.hullLight));
  // 坑底：前部是平的底面，向后逐渐升高，伸进悬挑板下面接到实心底座。
  // S4：「底面」的左边线一直通到中央体块脚下，那里底面只比体块下沿低 13–20 px（约 1.5 m）；用户指正"后方的地板是倾斜向上的"。
  const dk = '#1d1b3a';
  // 用户指正：这个大斜坡要整个往后移。原先从 z = 52 起坡、到台座前沿正下方升到 5.5 m，坡脚一直伸到三层投影的下面。
  // 现在坡脚在 z = 44（后移 8 m），一个坡面直通到实心底座的前立面，坡顶 6.1 m——比悬挑板下沿低 1.5 m，就是 S4 上
  // "底面边线通到中央体块脚下、只比体块下沿低 13–20 px" 的那条线；坡度约 31°（原先约 28°）。
  const ZRAMP = 44, YRAMP = YC - TS - 1.5;
  g.add(solid(loft(R(-XW, XW, ZJ, ZRAMP), R(-XW, XW, ZJ, ZJ + 0.2), FLOOR, YRAMP), dk, { edges: false }));
  railing(g, R(-VF, VF, ZC - 0.35, ZC), YC);
  const KD = 0.6, KW = 0.2, K2 = Math.SQRT2 - 1;      // 矮坎离边的距离 / 宽 / 45° 拐角处的内缩系数
  for (const s of [-1, 1]) {
    railing(g, [[s * VF, ZC - 0.35], [s * VF, ZC], [s * XA, ZJ], [s * XA, ZJ - 0.35]], YC);
    // 接合处的台阶（S1 5x：斜边到头后先横着走一段再接走廊内沿；用户标注的"小倒角"。斜边改 45° 并内收后，这一段从 2.4 m 变成 4.5 m）
    railing(g, R(s * XA, s * XI, ZJ - 0.35, ZJ), YC);
    // 护栏内侧的一道矮坎，与边线平行
    g.add(solid(prism([[s * (VF - KD * K2), ZC - KD], [s * (VF - (KD + KW) * K2), ZC - KD - KW], [s * (XA - (KD + KW) * Math.SQRT2), ZJ], [s * (XA - KD * Math.SQRT2), ZJ]], YC, YC + 0.3), C.hull));
  }
  g.add(solid(prism(R(-(VF - KD * K2), VF - KD * K2, ZC - KD - KW, ZC - KD), YC, YC + 0.3), C.hull));

  // ---------- 分析所簇：三者相连并贴在主塔前端（S1 量得：前者中心比左右两个靠前约 8 m，左右相距约 13.6 m） ----------
  // 整簇（三个分析所 + 主塔）在本地坐标里建好，再整体前移 DZ。
  // S1 复核（1 m 前后 ≈ 9.7 px）：前分析所围墙顶前沿在图上 x≈393、墙脚前沿 x≈360，左分析所围墙前沿 x≈482，
  // 按新高度投影后三处都比模型偏前 4～5 m，取 4.5 m；前分析所前沿到 V 形廊前沿剩约 4 m。
  const DZ = 4.5, cl = new THREE.Group(); cl.position.z = DZ; g.add(cl);
  const PR = 5, AP = PR * Math.cos(Math.PI / 8);
  const PS = [PSX, 20.3], PF = [0, 20.3 + PSX];   // 用户说明：三个都比大底座高出一整段；中间（前）的比左右两个低一点点。共用墙是同一道墙，墙顶取左右的高度
  const shared = [-1, 1].map(s => [s * PS[0] / 2, (PS[1] + PF[1]) / 2]);
  // 非常用昇降口共三个：方形地面中央一个，左右分析所内各一个，贴着内侧直墙、略靠后（S3 名称简图）
  pod(cl, -PS[0], YS, PS[1], PR, 'MELCHIOR·1', blinkers, magi, [], [-(PS[0] - AP + 0.85), PS[1] - 0.5], true);
  pod(cl, PS[0], YS, PS[1], PR, 'CASPER·3', blinkers, magi, [], [PS[0] - AP + 0.85, PS[1] - 0.5], true);
  pod(cl, PF[0], YF, PF[1], PR, 'BALTHASAR·2', blinkers, magi, shared);
  // 相邻分析所共用的那条边：墙就是左右分析所自己的围墙（与别处同样的护栏、围墙带、螺栓），前分析所在这条边上不再另起护栏。
  // 原先在共用边上另立了一块 0.9 m 厚、两头伸出的光面墙，墙下又夹一块厚板——看上去是两个来历不明的大方块（用户指正）。
  // 两个底座之间的空隙按底座面的实际大小补齐：共用边到各自底座面之间各补一条，正好拼成一个整体。
  for (const s of [-1, 1]) {
    const v1 = [s * (PS[0] - AP), PS[1] + PR * Math.sin(Math.PI / 8)], v2 = [s * (PS[0] - PR * Math.sin(Math.PI / 8)), PS[1] + AP];   // 共用边的两个端点
    for (const [c0, yTop] of [[[s * PS[0], PS[1]], YS - 0.9], [PF, YF - 0.9]]) {
      const b = (v) => [c0[0] + (v[0] - c0[0]) * 0.88, c0[1] + (v[1] - c0[1]) * 0.88];
      cl.add(solid(prism([v1, v2, b(v2), b(v1)], YC, yTop), C.hull));
    }
  }
  const mid = R(-(PS[0] - AP) - 0.6, PS[0] - AP + 0.6, 15.5, PF[1] - AP + 0.3);
  cl.add(solid(prism(mid, YC, YF), C.hull));   // 与前分析所地面齐平：从前分析所可以平着走到主塔的门（用户指正）
  { const hh = hatch(1.0); hh.position.set(0, YF + 0.02, PS[1] + 0.4); cl.add(hh); }
  const tops = tower(cl, blinkers);
  OP_SEATS.forEach((p) => { p.z += DZ; });                 // 簇整体前移了 DZ，换成世界坐标

  // ---------- 两侧：灯墙 + 走廊 + 齿；副发令所（S1、S6、S4） ----------
  const panelTex = canvasTex(64, 128, (ctx, w, h) => {
    const gr = ctx.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#d4f3ff'); gr.addColorStop(1, '#4fc8ff');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
  }).tex;
  const YWT = YC + 6;                      // 灯墙顶
  const faces = [], cuts = [];
  if (camera) updaters.push(() => faces.forEach(([s, f], k) => { f.visible = s * camera.position.x < XW + 0.3; cuts[k][1].visible = !f.visible; }));
  for (const s of [-1, 1]) {
    // 走廊是从侧墙悬挑出来的一条板，下面一排梁，梁之间挑空。
    // S1 5x：走廊内沿下面那一排平行四边形是相邻两根梁之间的空档（约 11 个，宽约 2 m），空档之间的窄条才是梁端；S4 正面图上是一叠钩形的梁端。
    const cor = R(s * XI, s * XW, ZJ, ZV0);
    g.add(solid(prism(cor, YC - 0.8, YC - 0.4), C.hull));
    g.add(solid(prism(cor, YC - 0.4, YC), C.hullLight));
    const nb = 12, bw = 0.45;
    for (let i = 0; i < nb; i++) {
      const z = ZJ + 0.5 + (ZV0 - ZJ - 1.0) * i / (nb - 1);
      g.add(solid(prism(R(s * XI, s * XW, z - bw / 2, z + bw / 2), YC - 1.4, YC - 0.8), C.hull));
      g.add(solid(loft(R(s * (XW - 0.3), s * XW, z - bw / 2, z + bw / 2), R(s * (XI + 0.7), s * XW, z - bw / 2, z + bw / 2), YC - 3.0, YC - 1.4), C.hull));
    }
    g.add(solid(prism(R(s * XW, s * XO, ZR, ZJ), FLOOR, YC), C.shaft));
    // 灯墙：从副发令所外端一直到后墙；内侧立面 12 格间接照明，每格约 3.24 m（S1：12 格共 420 px）
    // 灯窗的背衬：只朝室内的一张面。侧墙本身从墙外看是不画的（S1、S6、TV 全景截图的相机都在左墙之外），背衬也一样，
    // 否则在这些机位上它会像一堵 6 m 高的矮墙挡住近侧的走廊和副发令所（截图左下角能直接看到左副发令所）。
    // 背衬、壁柱、灯窗合成一组"墙面"：相机到了这面墙的外侧就整组不画（updater 里切换）。
    const face = new THREE.Group(); g.add(face); faces.push([s, face]);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(ZV1 - ZR, YWT - YC), new THREE.MeshBasicMaterial({ color: C.hullDark }));
    back.position.set(s * (XW + 0.05), (YC + YWT) / 2, (ZR + ZV1) / 2); back.rotation.y = -s * Math.PI / 2; face.add(back);
    // 灯窗是落地窗（用户指正；TV 全景截图上窗的下沿也直接接着走廊地面）：窗和壁柱都从走廊地面起，窗顶不变（地面以上 5.3 m）。
    // 原先窗下留了 1 m 的黑墙裙。
    const n = 12, pw = 3.24, z1 = 59.9, HWIN = 5.3;
    const cut = new THREE.Group(); cut.visible = false; g.add(cut); cuts.push([s, cut]);
    for (let i = 0; i <= n; i++) {
      const pillar = box(0.4, HWIN + 0.2, 0.4, C.hull); pillar.position.set(s * (XW - 0.18), YC + (HWIN + 0.2) / 2, z1 - pw * i); face.add(pillar);
      // 剖面上的柱脚：S1 上近侧的墙是齐地面剖掉的，走廊外沿只剩一排按灯窗间距排列的小方块（约 1.2 m 长）。只在墙面不画的时候（相机在墙外）显示
      const stub = box(0.4, 0.25, 1.2, C.hull); stub.position.set(s * (XW - 0.2), YC + 0.125, z1 - pw * i); cut.add(stub);
      if (i === n) break;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(pw - 0.4, HWIN), glow('#ffffff', { map: panelTex }));
      p.position.set(s * (XW - 0.03), YC + HWIN / 2, z1 - pw * (i + 0.5)); p.rotation.y = -s * Math.PI / 2; face.add(p);
    }
    // 走廊内沿护栏
    railing(g, R(s * XI, s * (XI + 0.35), ZJ, ZV0), YC);
    // 走廊地面上的接缝与小检修口（S1）
    for (const z of [38.5, 46.3]) { const hh = hatch(0.9); hh.position.set(s * (XI + 1.9), YC + 0.02, z); g.add(hh); }

    // 副发令所：走廊前端向中央探出的平台，前缘与内端排操作台（S1 平面；S4 仰视可见其底面）。
    // 轮廓按用户在俯视截图上重画的线（用两个平台和台座共 12 个角点做单应换算，左右取平均）：
    //   前沿 z = 60.4–61.2（从侧墙到 x≈12.3）→ 45° 切角到 (9.9, 58.7) → 内沿 x = 9.4–10.3、z 58.7–53.7 → 45° 斜回走廊内沿 (≈13, 50.5)。
    // → 内沿 x = 10（原 8）、前沿 60.8（原 62.7）、前内角切 2.3 m。
    //   后侧（用户再次标注）：45° 斜边不是直接连到走廊内沿，而是斜到一半就停，再以一个小直角接回走廊内沿——
    //   走廊内沿先多走 1.3 m 到 z = 51.6，向内横折 1.6 m 到 x = 12.4，再 45° 斜出 2.4 m 接平台内沿。
    //   （第一次标注换算出的斜边末端也在 x ≈ 12.7 而不是 14，上一版我把它一直延到了走廊内沿。）
    //   原先按 S1 量得内端间距 15–17 m、长 12.4 m；现在两内沿相距 20 m，给中间的三层投影让出位置。
    const XV = 10, CF = 2.3, CR = 2.4, ZS = ZV0 + 1.3;      // 内沿 / 前内角切角 / 后侧切角 / 小直角所在的 z
    const plat = [[XW, ZV0], [XW, ZV1], [XV + CF, ZV1], [XV, ZV1 - CF], [XV, ZS + CR], [XV + CR, ZS], [XI, ZS], [XI, ZV0]].map(([x, z]) => [s * x, z]);
    g.add(solid(prism(plat, YC - 0.5, YC), C.hullLight));
    g.add(solid(prism(plat, YC - 3.5, YC - 0.5), C.hull));
    g.add(seams(plat, plat, YC - 3.5, YC - 0.5, 2));
    g.add(parapet(plat, YC, { skip: [0, 6, 7], h: 1.15, t: 0.5 }));
    railing(g, R(s * XI, s * (XI + 0.35), ZV0, ZS), YC);    // 走廊内沿的护栏接着走到小直角
    // 内沿两席面向中央，前沿两席面向主屏幕
// 席位（S7「HIER SITZEN IN EPISODE 1 DIE MILITÄRS」：一张普通的长桌，桌上放电话，后面三把一样的高背椅）。
    // 长桌贴着内沿护栏，三人面向中央。原先是四张带立屏的小桌。
    desk(g, [s * (XV + 0.58), ZS + CR + 0.25], [s * (XV + 0.58), ZV1 - CF - 0.25], [s, 0], YC, {
      dep: 0.8, seat: { s: 1.06, pad: '#3a3140' },
      seats: [0.17, 0.5, 0.83].map((tt, i) => ({ t: tt, keys: false, phones: 1, cup: i === 1, who: { body: '#59634c', legs: '#3d4436', hair: ['#3b2a1f', '#8a8a92', '#1f1f2b'][i] } })),
    }, blinkers);
    const stand = person({ hair: '#2b2b2b' }); stand.position.set(s * 14.2, YC, ZV0 + 4.6); g.add(stand);
  }

  // ---------- 塔后与塔侧的体块：左右不对称（S1） ----------
  // 走廊接合处那只 1.2 m 高的箱体横在走廊上挡路，已去掉（用户指正）；同样挡在走廊上的还有副发令所入口处的台阶块，也去掉了。
  // 原先放在底座标高上的检修口、板缝和坡道，后来被抬高的台面盖住、从外面看不见，一并删掉。

  const rzc = canvasTex(64, 16, (ctx, w, h) => hazard(ctx, 0, 0, w, h, '#b3221f', '#2a0606', 6)).tex;
  const redFrame = canvasTex(128, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(40,36,80,0.08)'; ctx.fillRect(6, 6, w - 12, h - 12);
    ctx.strokeStyle = '#b3221f'; ctx.lineWidth = 12; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = '#2b2750'; ctx.lineWidth = 3; ctx.strokeRect(26, 26, w - 52, h - 52);
  }).tex;
  for (const s of [-1, 1]) {
    // 前内角不是直角：从分析所的后外顶点起，一块 45° 的斜面接到体块的前立面（用户标注）
    const e = 5 * Math.sin(Math.PI / 8), ap = 5 * Math.cos(Math.PI / 8), pzc = 20.3 + 4.5;
    const vx = PSX + ap, vz = pzc - e, zf = 20.1;                       // 分析所后外顶点（世界坐标）
    const blk = [[s * (PSX + e), ZR], [s * XW, ZR], [s * XW, zf], [s * (vx + (vz - zf)), zf], [s * vx, vz], [s * (PSX + e), pzc - ap]];
    g.add(solid(prism(blk, YC, YC + HB), C.hull));
    g.add(seams(blk, blk, YC, YC + HB, 2, '#4a467a'));
    // 走廊走到头不是一面光墙：这块体块的前立面上有一扇门（TV 正面画面两下角：带门框，门上一块小牌，门脚一条红色斜纹，门框离 45° 斜面约 0.8 m），
    // 门前地面上一块红框的长盖板（宽约 1.5 m、长约 6 m，比门略靠内，离门约 3.9 m）。
    {
      const dxc = s * (vx + (vz - zf) + 0.8 + 0.75);
      door(g, dxc, YC, zf + 0.07, 0);
      const frc = box(1.5, 2.45, 0.08, C.hullDark); frc.position.set(dxc, YC + 1.22, zf + 0.03); g.add(frc);
      const tgc = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.14), glow('#c8322c')); tgc.position.set(dxc, YC + 1.45, zf + 0.14); g.add(tgc);
      const cvc = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.35), new THREE.MeshBasicMaterial({ map: rzc })); cvc.rotation.x = -Math.PI / 2; cvc.position.set(dxc, YC + 0.02, zf + 0.32); g.add(cvc);
      const fpc = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 6.0), new THREE.MeshBasicMaterial({ map: redFrame, transparent: true })); fpc.rotation.x = -Math.PI / 2; fpc.position.set(dxc - s * 1.2, YC + 0.02, zf + 3.9 + 3.0); g.add(fpc);
    }
    // 后部两个内角里的装饰性连接件（用户标注；S1 后部可见带螺栓的切角板）：
    //  ① 背板端面与后墙的夹角 ② 后墙与侧墙的夹角。各是一块 45° 的角板，立在抬高的台面上，顶部斜削。
    const yb = YC + HB, xp = PSX + 5 * Math.sin(Math.PI / 8);
    const gus = (cx, cz, dx, a, h) => {
      const tri = (k) => [[s * cx, cz], [s * (cx + dx * k), cz], [s * cx, cz + k]];
      g.add(solid(prism(tri(a), yb, yb + h - 1.6), C.hull));
      g.add(solid(loft(tri(a), tri(a * 0.3), yb + h - 1.6, yb + h), C.hullLight));
      for (const t of [0.25, 0.75]) { const bolt = box(0.22, 0.22, 0.22, C.deep, { edges: false }); bolt.position.set(s * (cx + dx * a * 0.5), yb + (h - 1.6) * t, cz + a * 0.5); g.add(bolt); }
    };
    gus(xp, ZR, 1, 2.0, 8);
    gus(XW, ZR, -1, 2.6, 9);
    // 后墙前的一块很薄的板（用户标注）：立在台面上，从背板端面一直到侧墙，上外角切掉
    {
      const bh = 8.5, bc = 2.5, pts = [[xp, yb], [XW, yb], [XW, yb + bh - bc], [XW - bc, yb + bh], [xp, yb + bh]];
      const sh = new THREE.Shape((s > 0 ? pts : pts.slice().reverse()).map(([x, y]) => new THREE.Vector2(s * x, y)));
      const bd = solid(new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false }), C.hullLight); bd.position.z = ZR; g.add(bd);
    }
    // 台面上的板缝、把手、螺栓和靠墙一侧的斜线（S1 5x 放大：以台前沿 x=620、后墙脚 x≈770、塔侧 y≈498、侧墙 y≈612 为基准换算）
    const yt = yb + 0.015;
    const ln = (x0, z0, x1, z1, w = 0.07) => {
      const l = Math.hypot(x1 - x0, z1 - z0), m = solid(new THREE.BoxGeometry(w, 0.02, l), C.deep, { edges: false });
      m.position.set(s * (x0 + x1) / 2, yt, (z0 + z1) / 2); m.rotation.y = Math.atan2(s * (x1 - x0), z1 - z0); g.add(m);
    };
    ln(xp, 14.9, 15.1, 14.9); ln(xp, 8.6, 13.6, 8.6); ln(13.6, 8.6, 14.8, 9.4); ln(13.4, 14.9, 13.4, 20.1); ln(15.1, 9.4, 15.1, 14.9);
    ln(15.1, 14.5, 17.3, 16.2); ln(15.1, 13.4, 17.3, 15.1); ln(15.1, 8.6, 17.3, 10.0); ln(15.1, 6.3, 17.3, 7.7); ln(15.1, 5.0, 17.3, 5.0); ln(15.1, 5.0, 15.1, 8.6);
    for (const x of [10.5, 14.6]) { const pill = box(0.45, 0.14, 1.6, C.hull); pill.position.set(s * x, yb + 0.07, 14.9); g.add(pill); }
    // 靠分析所一侧的那块盖板（S1 5x：四角螺栓、前沿两个把手，经 45° 斜带接到分析所外侧）
    for (const x of [14.7, 16.5]) { const pill = box(0.45, 0.14, 1.4, C.hull); pill.position.set(s * x, yb + 0.07, 19.7); g.add(pill); }
    for (const [x, z] of [[14.3, 19.75], [17.1, 19.75], [14.3, 15.3], [17.1, 15.3]]) { const bt = solid(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10), C.deep, { edges: false }); bt.position.set(s * x, yb + 0.025, z); g.add(bt); }
    ln(13.4, 14.9, 17.3, 14.9);
    for (const [x, z] of [[8.95, 8.95], [13.2, 8.95], [14.25, 9.75], [15.4, 5.35], [17.0, 6.6]]) { const bt = solid(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10), C.deep, { edges: false }); bt.position.set(s * x, yb + 0.025, z); g.add(bt); }
  }
  scene.add(g);

  // ---------- 动画 ----------
  const casper = magi[1], casperY = casper.position.y;
  // 升起时机柜下面的立柱。机柜在整体前移了 4.5 m 的簇里，立柱原先加在外层、没有跟着前移，所以对不上（用户指正）；尺寸也改成与机柜底座相配。
  const riser = solid(new THREE.BoxGeometry(2.0, 6, 3.6), C.deep); riser.visible = false;
  riser.position.copy(casper.position); casper.parent.add(riser);
  const warn = new THREE.PointLight('#ff5a2a', 0, 14, 2); warn.position.set(casper.position.x, casperY + 2, casper.position.z); casper.parent.add(warn);
  tops.push(...DESK_TOPS);
  const cTop = new THREE.Color('#cfe4ea'), cAlert = new THREE.Color('#ffb0a0');   // 台面是发白的光（S7「weissliches Licht」；TV 画面里是白色台面）
  updaters.push((t, dt, st) => {
    blinkers.forEach((s, i) => {
      const f = 0.72 + 0.28 * Math.sin(t * (2 + (i % 5)) + i * 1.7);
      s.material.color.set(st.alert > 0.5 && i % 3 === 0 ? '#ff5544' : SCREEN_COLORS[i % 4]).multiplyScalar(f);
    });
    tops.forEach((m) => m.material.color.copy(cTop).lerp(cAlert, st.alert * 0.4 * (0.6 + 0.4 * Math.sin(t * 6))));
    const h = st.magi * 4.2;
    casper.position.y = casperY + h;
    riser.visible = h > 0.02; riser.position.y = casperY + h - 3;
    warn.intensity = st.magi > 0.01 && st.magi < 0.99 ? 40 * (0.5 + 0.5 * Math.sin(t * 12)) : 0;
  });
  return g;
}

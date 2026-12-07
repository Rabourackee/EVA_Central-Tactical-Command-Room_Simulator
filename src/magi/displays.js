// 模型里的 MAGI 显示画面。哪些有原片依据见 docs/command-room-research.md §10.4；现行的摆法见 §10.8。
import * as THREE from 'three';
import { canvasTex } from '../kit.js';
import { Y, OP_SEATS } from '../tower.js';
import { drawBoard, drawStatus, drawTier, MIN } from './board.js';

/** 看 MAGI 审议用的机位：从甲板上方往前下方看，操作员台上的显示框和前面的投影面都在画面里 */
export const MAGI_VIEW = { name: 'MAGI', pos: [0, 38.5, 16], tgt: [0, 23, 37], fov: 68 };

export function buildMagiDisplays(scene, updaters, magi, holo) {
  const s = magi.state, g = new THREE.Group();
  scene.add(g);
  const now = () => performance.now();
  const sinceDone = () => (s.tDone ? (now() - s.tDone) / 1000 : 0);

  // ① 「提訴 / 決議」画面。原片里它具体在哪块屏幕上没能确认（只见过占满画面的特写）。这里放两处，都只在使用 MAGI 时出现：
  //    青叶席正前方的一块大显示屏，以及三个操作员台上"需要时才出现"的小显示框（S7）。
  //    小显示框和前面的投影面放的是审议画面（提訴时是状态画面，开始审议后换成圆环上三个方块的版式）；
  //    大显示屏始终放状态画面（三块梯形色面的那个版式），三机的表决直接显示在各自的色块上（用户指定：这块屏不该是三个方块，要一直放状态画面）。
  const board = canvasTex(1024, 768, (ctx, w, h, t = 0) => drawBoard(ctx, w, h, s, t));
  const boardMat = new THREE.MeshBasicMaterial({ map: board.tex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const status = canvasTex(1024, 768, (ctx, w, h, t = 0) => drawStatus(ctx, w, h, s, t));
  const statusMat = new THREE.MeshBasicMaterial({ map: status.tex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  // 大显示屏：立在青叶（左侧斜墙那一席，OP_SEATS[1]）的正前方、护栏外侧，面朝操作员，底边在护栏顶之上，可以高过、宽过护栏（用户指定）。
  // 原先是分析所前方一块常设的 8 × 6 m 状态牌，平时也亮着；用户要求挪到这位操作员面前，并且只在使用 MAGI 时出现。
  // 大小按用户画的框（底边约占这面斜墙的 45%）取 2.2 m 宽，4 : 3（状态画面的双线外框也接近 4 : 3）。
  const A = OP_SEATS[1], SW = 2.2, SH = SW * 0.75, OUT = 0.35 * 1.25 + 0.25;       // 屏宽 / 高 / 屏面到护栏内沿的距离（护栏厚 0.44 m，外面再让出 0.25 m）
  const big = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), statusMat);
  big.position.set(A.x - A.n[0] * OUT, Y + 1.25 + 0.1 + SH / 2, A.z - A.n[1] * OUT); big.rotation.y = Math.atan2(A.n[0], A.n[1]); big.visible = false; g.add(big);

  // 操作员台上的显示框：立在台面靠护栏的一侧，顶不高过护栏（台面 0.82 m，框高 0.38 m，护栏 1.25 m），不挡向前的视线
  const popMat = boardMat;
  // 位置取各席键盘的中心线（tower.js 登记的 OP_SEATS），立在键盘后面、紧靠护栏。
  // 原先两侧的两块是按斜墙的中点摆的，而当时席位排在缩短了 0.95 m 的台面的中点，所以偏到了键盘的外端（用户指正）。
  // 现在直接读席位，操作员台怎么改，框都跟着键盘走。
  const BACK = 0.06;                                                    // 离护栏内沿的距离：在状态灯条之后
  const pops = OP_SEATS.map(({ x, z, n }) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.507, 0.38), popMat);
    m.position.set(x + n[0] * BACK, Y + 0.82 + 0.2, z + n[1] * BACK); m.rotation.y = Math.atan2(n[0], n[1]); m.visible = false; g.add(m); return m;
  });

  // ② 大坑上方倾斜的投影面（网格层）：原片里 MAGI 的通告就显示在这一层上，朝着发令所，从前面看字是反的。
  //    决议出来后先闪一阵通告面板（有原片依据）；审议期间把「提訴 / 決議」画面和议案原文也放大叠在这一层上（我的安排）。
  const tier = canvasTex(1024, 1536, (ctx, w, h, t = 0) => drawTier(ctx, w, h, s, t, sinceDone()));
  const tg = new THREE.PlaneGeometry(holo.w, holo.l); tg.rotateX(Math.PI / 2); tg.scale(-1, 1, 1);   // 贴图的上边朝投影面的上沿，正面朝发令所
  const tierMat = new THREE.MeshBasicMaterial({ map: tier.tex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const tierMesh = new THREE.Mesh(tg, tierMat); tierMesh.position.set(0, 0.08, holo.l / 2); tierMesh.visible = false; holo.tier.add(tierMesh);

  // 原先还有第三种：三个分析所上方各浮着一块黑底绿字的终端画面，显示各机的思考摘要和理由。用户要求取消这三块单独的屏幕，已去掉；
  // 各机的理由现在只在网页的 MAGI 面板里看，模型里显示的是议案、各机的表决和决议。

  // 这些牌子带深色底，要盖住后面加色混合的全息地形和网格：排到透明物体的最后再画。否则离相机近的全息层会晚画、叠在牌子上面，看着像牌子是透的。
  [big, tierMesh, ...pops].forEach((m) => { m.renderOrder = 10; });
  // 正文用的明朝体是按字切片下载的网络字体。页面上的文字会自动触发下载，画布上的不会，
  // 所以把正在显示的议案交给 document.fonts.load；下载完把版本号加一，画面随即用新字体重画（否则会一直停在后备字体上）。
  let fontKey = '', fontAcc = 1;
  const ensureFonts = () => {
    const text = s.motion + s.question + (s.error?.message || '');
    if (!text || text === fontKey || !document.fonts?.load) return;
    fontKey = text;
    document.fonts.load(`900 32px ${MIN}`, text).then(() => { s.version++; }, () => {});
  };
  let seen = -1, acc = 1, k = 0, wasAnimating = false;
  updaters.push((t, dt) => {
    const on = s.phase !== 'idle';
    k = THREE.MathUtils.damp(k, on ? 1 : 0, 5, dt);
    const vis = k > 0.01;
    tierMesh.visible = vis; tierMat.opacity = k * 0.95;
    big.visible = vis; pops.forEach((m) => { m.visible = vis; }); boardMat.opacity = k * 0.96;
    statusMat.opacity = k;                                  // 大显示屏完全不透：它后面正对着发白的侧屏，透一点就会在画面上泛出一条亮带

    fontAcc += dt; if (on && fontAcc > 0.4) { fontAcc = 0; ensureFonts(); }
    // 重画：有动画的阶段每秒约 10 次；其余只在状态变了的时候画
    acc += dt;
    const animating = s.phase === 'motion' || s.phase === 'deliberating' || (s.phase === 'resolved' && sinceDone() < 10.5);
    // 动画阶段结束的那一刻再补画一次，免得画面停在最后一帧动画上（帧率低的时候会正好错过）
    const ended = wasAnimating && !animating; wasAnimating = animating;
    if ((animating && acc > 0.1) || (s.version !== seen && acc > 0.08) || ended) {
      acc = 0; seen = s.version;
      if (vis) { board.redraw(t); status.redraw(t); tier.redraw(t); }       // 不用 MAGI 时这些画面都不显示，也就不用画
    }
  });
  return g;
}

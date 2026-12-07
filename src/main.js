import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildTower } from './tower.js';
import { buildRoom } from './screens.js';
import { buildHologram } from './hologram.js';
import { redrawAll } from './kit.js';
import { createMagi } from './magi/engine.js';
import { buildMagiDisplays, MAGI_VIEW } from './magi/displays.js';
import { initMagiPanel } from './magi/panel.js';
import { MAGI_GLYPHS } from './magi/board.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#010106');
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 600);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.addEventListener('start', () => { lock = null; unshift(); }); controls.maxDistance = 320; controls.minDistance = 1;

// 灯光：顶部主光 + 冷色环境光（动画里的浅紫灰金属质感）
const hemi = new THREE.HemisphereLight('#dfe2ff', '#3a3566', 1.15);
const key = new THREE.DirectionalLight('#ffffff', 1.7); key.position.set(-25, 80, 50);
const fill = new THREE.DirectionalLight('#9fb4ff', 0.6); fill.position.set(40, 20, -30);
scene.add(hemi, key, fill);

const updaters = [];
const state = { alertOn: false, alert: 0, magiOn: false, magi: 0 };
buildTower(scene, updaters, camera);
buildRoom(scene, updaters);
const holo = buildHologram(scene, updaters, camera);
// MAGI：引擎（提訴 → 三机审议 → 決議）和模型里的显示画面
const magi = createMagi();
buildMagiDisplays(scene, updaters, magi, holo);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.38, 0.45, 0.93);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------- 机位 ----------
const VIEWS = [
  // TV 版全景截图的机位（docs §9.11）：两点透视，相机水平、地平线不在画面中心。由侧屏上下沿定出：视线朝右前方 53.1°，
  // 焦距 = 0.797 倍画宽，画面高 = 0.397 倍画宽，地平线在画面上沿之下 0.088 倍画宽；相机在左墙外 46.3 m、高 33.8 m，
  // 前后位置按网格层下沿对到模型（z = 10.1）。画面按宽度铺满窗口，截图的范围是中间那条横带；按 O 叠上截图。
  { name: '全景', pos: [46.3, 33.8, 10.1], tgt: [14.3, 33.8, 34.1], pano: { yaw: Math.PI - 53.1 * Math.PI / 180, f: 0.797, h: 0.397, hy: 0.088 }, fov: 50, ref: 'F1-tv-panorama.webp', fit: 'width' },
  { name: '左上方', pos: [29.78, 80.3, 67.52], tgt: [0, 13, 30], rot: [-0.8652, 0.711, 0.8771], fov: 40.95, ref: 'S1-overall-upper-left.jpg' },   // 設定図 S1：相机由 14 个特征点反解（均方根误差 17 px）
  { name: '正面仰视', pos: [0, 7, 76], tgt: [0, 20, 10], fov: 58, ref: 'S4-front.jpg' },                  // 設定図 S4
  { name: '左后方', pos: [47.79, 41.93, 2.36], tgt: [10.2, 23.1, 29.5], rot: [-0.3851, 2.1966, -0.1316], fov: 40.87, ref: 'S6-left-rear.jpg' },             // 設定図 S6
  { name: '发令所俯视', pos: [0, 48, 15.5], tgt: [0, 28.5, 15.6], fov: 50, ref: 'S2-deck-plan.jpg' },       // 設定図 S2
  { name: '发令所斜视', pos: [25, 44, 17], tgt: [0, 29.5, 15], fov: 40, ref: 'S5-deck-oblique.jpg' },        // 設定図 S5
  { name: '司令席', pos: [0, 33.0, 10.2], tgt: [0, 26, 60], fov: 58 },
  { name: '操作员席', pos: [0.9, 31.1, 19.9], tgt: [0, 28, 70], fov: 62 },
  { name: '走廊', pos: [-15.7, 14.7, 49], tgt: [-6, 15, 20], fov: 62 },
  MAGI_VIEW,
];
let tween = null, tour = false, tourT = 0, viewIdx = 0, lock = null;
// 离开用了视窗偏移的机位时把相机恢复成普通的对称视锥
function unshift() {
  if (camera.view && camera.view.enabled) { camera.clearViewOffset(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
}
function goto(i, dur = 1.8) {
  viewIdx = i;
  const v = VIEWS[i];
  lock = v.rot || v.pano ? v : null;
  if (!v.pano) unshift();
  tween = { t: 0, dur, p0: camera.position.clone(), t0: controls.target.clone(), p1: new THREE.Vector3(...v.pos), t1: new THREE.Vector3(...v.tgt), f0: camera.fov, f1: v.fov };
  document.querySelectorAll('#views button').forEach((b, k) => b.classList.toggle('on', k === i));
}
camera.position.set(...VIEWS[0].pos); controls.target.set(...VIEWS[0].tgt);

// ---------- 界面 ----------
// 所有按钮都收在左上角的主菜单里：点开菜单，再点开「视角设置」才是机位、巡游、警报这些；「MAGI 系统」是提问面板。
const $ = (id) => document.getElementById(id);
const typing = (e) => e.target instanceof Element && e.target.closest('input, textarea, select') !== null;   // 正在输入框里打字时，快捷键不生效
const setMenu = (open) => { $('menu').hidden = !open; $('menuBtn').setAttribute('aria-expanded', String(open)); $('menuBtn').classList.toggle('on', open); };
$('menuBtn').onclick = () => setMenu($('menu').hidden);
const setPane = (name, open) => { $('pane-' + name).hidden = !open; document.querySelector(`.head[data-pane=${name}]`).setAttribute('aria-expanded', String(open)); };
document.querySelectorAll('.item > .head').forEach((h) => { h.onclick = () => setPane(h.dataset.pane, $('pane-' + h.dataset.pane).hidden); });

VIEWS.forEach((v, i) => {
  const b = document.createElement('button'); b.textContent = `${(i + 1) % 10} ${v.name}`; b.onclick = () => { tour = false; sync(); goto(i); };
  $('views').appendChild(b);
});
function sync() {
  $('alert').classList.toggle('on', state.alertOn);
  $('alert').textContent = state.alertOn ? '解除警报 [A]' : '第一种战斗配置 [A]';
  $('casper').classList.toggle('on', state.magiOn);
  $('tour').classList.toggle('on', tour);
  $('status').textContent = state.alertOn ? '非常事態 — CONDITION RED' : '通常態勢 — CONDITION GREEN';
  document.body.classList.toggle('alert', state.alertOn);
}
$('alert').onclick = () => { state.alertOn = !state.alertOn; sync(); };
$('casper').onclick = () => { state.magiOn = !state.magiOn; sync(); };
$('tour').onclick = () => { tour = !tour; tourT = 0; sync(); };
$('hide').onclick = () => document.body.classList.add('hideui');
$('overlay').onclick = () => toggleOverlay();
const gotoMagiView = () => { tour = false; sync(); goto(VIEWS.indexOf(MAGI_VIEW)); };
initMagiPanel(magi, { gotoMagiView });
addEventListener('keydown', (e) => {
  if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k >= '0' && k <= '9') { const i = (+k + 9) % 10; if (i < VIEWS.length) { tour = false; goto(i); } }
  if (k === 'a') $('alert').click();
  if (k === 'm') $('casper').click();
  if (k === 't') $('tour').click();
  if (k === 'h') document.body.classList.toggle('hideui');
  if (k === 'o') toggleOverlay();
  if (k === 'escape') setMenu(false);
  sync();
});
goto(0, 0.01); sync();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
});

// ---------- 主循环 ----------
const clock = new THREE.Clock();
const ease = (x) => x * x * (3 - 2 * x);
const cHemiA = new THREE.Color('#dfe2ff'), cHemiB = new THREE.Color('#ffb0a0');
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
  state.alert = THREE.MathUtils.damp(state.alert, state.alertOn ? 1 : 0, 3, dt);
  state.magi = THREE.MathUtils.clamp(state.magi + (state.magiOn ? dt : -dt) / 5, 0, 1);

  if (tour) { tourT += dt; if (tourT > 9) { tourT = 0; goto((viewIdx + 1) % VIEWS.length, 3.5); } }
  if (tween) {
    tween.t = Math.min(1, tween.t + dt / tween.dur);
    const k = ease(tween.t);
    camera.position.lerpVectors(tween.p0, tween.p1, k);
    controls.target.lerpVectors(tween.t0, tween.t1, k);
    camera.fov = tween.f0 + (tween.f1 - tween.f0) * k; camera.updateProjectionMatrix();
    if (tween.t >= 1) tween = null;
  }
  controls.autoRotate = tour && !tween; controls.autoRotateSpeed = 0.35;
  if (lock) {            // 反解出的相机带滚转角或镜头平移，不能经过轨道控制器
    tween = null; camera.position.set(...lock.pos); controls.target.set(...lock.tgt);
    if (lock.pano) {     // 两点透视：全幅取窗口的两倍高，再用视窗偏移把地平线放到该在的位置
      const { yaw, f, h, hy } = lock.pano, W = innerWidth, H = innerHeight, yH = (H - h * W) / 2 + hy * W;
      camera.rotation.set(0, yaw, 0, 'YXZ'); camera.fov = 2 * Math.atan(H / (f * W)) * 180 / Math.PI;
      camera.aspect = W / (2 * H); camera.setViewOffset(W, 2 * H, 0, H - yH, W, H);
    } else {
      camera.rotation.set(lock.rot[0], lock.rot[1], lock.rot[2], 'YXZ'); camera.fov = lock.fov; camera.updateProjectionMatrix();
    }
  } else controls.update();

  hemi.color.copy(cHemiA).lerp(cHemiB, state.alert * (0.55 + 0.25 * Math.sin(t * 6)));
  bloom.strength = 0.38 + state.alert * 0.12;
  updaters.forEach((u) => u(t, dt, state));
  composer.render();
  requestAnimationFrame(frame);
}
frame();
// 明朝体网络字体加载完后重画一次所有屏幕
document.fonts.load('900 40px "Noto Serif JP"', '警報非常事態使徒迎撃戒総員第一種戦闘配置可決審議中正常目標外部映像回線現在時刻内部活動限界接近用意捕捉確認パターン青まで' + MAGI_GLYPHS).then(redrawAll, () => {});
setTimeout(redrawAll, 2500); setTimeout(redrawAll, 6000);
// ---------- 叠图对比：把設定図半透明盖在画面上逐线核对（图片放在 ref/，不入库） ----------
const overlay = document.createElement('img');
overlay.style.cssText = 'position:fixed;top:0;left:50%;height:100%;transform:translateX(-50%);opacity:0;pointer-events:none;z-index:1;mix-blend-mode:difference;filter:invert(1)';
document.body.appendChild(overlay);
let overlayOn = false;
function syncOverlay() {
  const v = VIEWS[viewIdx], ref = v.ref, st = overlay.style;
  // 設定図是白底线稿：按高度对齐、反相后取差值；动画截图是彩色画面：按宽度对齐、直接半透明叠加
  if (v.fit === 'width') Object.assign(st, { top: '50%', left: '0', width: '100%', height: 'auto', transform: 'translateY(-50%)', mixBlendMode: 'normal', filter: 'none' });
  else Object.assign(st, { top: '0', left: '50%', width: 'auto', height: '100%', transform: 'translateX(-50%)', mixBlendMode: 'difference', filter: 'invert(1)' });
  overlay.style.opacity = overlayOn && ref ? 0.55 : 0;
  if (overlayOn && ref) overlay.src = '/ref/' + ref;
}
function toggleOverlay() { overlayOn = !overlayOn; syncOverlay(); $('overlay').classList.toggle('on', overlayOn); }
setInterval(syncOverlay, 300);
window.__eva = { state, goto, camera, controls, scene, magi, overlay: (on) => { overlayOn = on; syncOverlay(); } };

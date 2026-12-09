import { createScene } from './scene.js?v=47-oss2';
import { createHandTracker } from './hands.js?v=47-oss2';
import { createGiftUI } from './gifts.js?v=44';
import { createMusicBox } from './audio.js?v=44';
import { PALETTES } from './palette.js';

const $ = (id) => document.getElementById(id);

const canvas = $('stage');
const camBox = $('cam');
const camDot = $('camDot');
const camBtn = $('camBtn');
const camBtnLabel = $('camBtnLabel');
const camNote = $('camNote');
const video = $('video');
const coach = $('coach');
const spread = $('spread');
const spreadBtn = $('spreadBtn');
const spreadPop = $('spreadPop');
const paletteBtn = $('paletteBtn');
const palettePop = $('palettePop');
const shapeBtn = $('shapeBtn');
const shapeBtnLabel = $('shapeBtnLabel');
const topBtn = $('topBtn');
const topBtnLabel = $('topBtnLabel');
const musicBtn = $('musicBtn');
const musicBtnLabel = $('musicBtnLabel');
const replayBtn = $('replayBtn');
const fsBtn = $('fsBtn');
const fsBtnLabel = $('fsBtnLabel');
const photoTextBtn = $('photoTextBtn');
const codeflow = $('codeflow');
const codeLines = [...document.querySelectorAll('#codeLines li')];
const codeTipLine = $('codeTipLine');
const hideBtn = $('hideBtn');
const guideBtn = $('guideBtn');
const gestureDock = $('gestureDock');
const gestureToggle = $('gestureToggle');
const gestures = $('gestures');
const privacy = $('privacy');
const restore = $('restore');
const swatches = document.querySelector('.swatches');

const scene = createScene(canvas);
const music = createMusicBox();

/* ---------- 背景音乐：首次点击淡入，可随时开关 ---------- */

let musicMutedByUser = false;

function syncMusicUI(on) {
  if (musicBtn) {
    musicBtn.dataset.on = on ? '1' : '0';
    musicBtn.setAttribute('aria-pressed', String(on));
  }
  if (musicBtnLabel) {
    musicBtnLabel.textContent = on ? '关闭音乐' : '星夜音乐';
  }
}

if (musicBtn) {
  musicBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const on = await music.toggle();
    musicMutedByUser = !on;
    syncMusicUI(on);
  });
}

// 进门先主动尝试自动播放（电脑端/已授权站点可直接开场即响）；
// 若被手机/平板浏览器策略拦截，则在首次轻点、滑动或按键时立刻温柔淡入
function unlockMusicOnce() {
  if (musicMutedByUser || music.isPlaying) return;
  music.start().then((ok) => {
    if (ok) {
      syncMusicUI(true);
      window.removeEventListener('touchstart', unlockMusicOnce);
      window.removeEventListener('click', unlockMusicOnce);
      window.removeEventListener('pointerdown', unlockMusicOnce);
      window.removeEventListener('keydown', unlockMusicOnce);
    }
  });
}

music.start().then((ok) => {
  if (ok) {
    syncMusicUI(true);
  } else {
    // 兼容 iOS Safari（依赖 touchstart / click）与安卓/桌面端
    window.addEventListener('touchstart', unlockMusicOnce, { passive: true });
    window.addEventListener('click', unlockMusicOnce, { passive: true });
    window.addEventListener('pointerdown', unlockMusicOnce, { passive: true });
    window.addEventListener('keydown', unlockMusicOnce, { passive: true });
  }
});

const gifts = createGiftUI(scene, canvas, {
  card: $('giftCard'),
  backdrop: $('giftBackdrop'),
  close: $('giftClose'),
  badge: $('giftBadge'),
  img: $('giftImg'),
  title: $('giftTitle'),
  msg: $('giftMsg'),
  nextBtn: $('giftNext'),
});

const params = new URLSearchParams(location.search);
const blessing = (params.get('msg') || 'Merry Christmas').slice(0, 24);

/* ---------- 倒计时 + 圣诞零点降临仪式感（支持 ?demo=midnight 立即体验 5 秒跨零点） ---------- */

const countWrap = $('countWrap');
const countLabel = $('countLabel');
const countRow = $('count');
const countArrived = $('countArrived');
const cd = { d: $('cdD'), h: $('cdH'), m: $('cdM'), s: $('cdS') };
const pad2 = (n) => String(n).padStart(2, '0');

const isMidnightDemo = params.get('demo') === 'midnight';
const demoTargetMs = isMidnightDemo ? Date.now() + 5800 : 0;
let midnightCelebrated = false;

/** 12 月 25 日全天保持圣诞降临态，其余日子倒数至下一个 12 月 25 日零点 */
function getTargetState(now) {
  if (isMidnightDemo) {
    return { isChristmasDay: now.getTime() >= demoTargetMs, left: Math.max(0, demoTargetMs - now.getTime()) };
  }
  const y = now.getFullYear();
  const isXmasDay = now.getMonth() === 11 && now.getDate() === 25;
  if (isXmasDay) return { isChristmasDay: true, left: 0 };
  const target = now < new Date(y, 11, 25, 0, 0, 0, 0)
    ? new Date(y, 11, 25, 0, 0, 0, 0)
    : new Date(y + 1, 11, 25, 0, 0, 0, 0);
  return { isChristmasDay: false, left: Math.max(0, target - now) };
}

function triggerMidnightFinale() {
  if (midnightCelebrated) return;
  midnightCelebrated = true;
  if (countWrap) countWrap.classList.remove('is-final-ten', 'is-beat');
  if (countLabel) countLabel.hidden = true;
  if (countRow) countRow.hidden = true;
  if (countArrived) {
    countArrived.hidden = false;
    const dateEl = $('countDate');
    if (dateEl) {
      const y = new Date().getFullYear();
      dateEl.textContent = `${y} · 12 · 25`;
    }
  }

  // 18 秒圣诞零点彩蛋盛典：
  // 0s 起夜空连续绽放 10 束香槟金/冰蓝/钻白/暖红 3D 垂柳星尘烟花；
  // 0.7s~8.8s 整棵树化为巨大的 3D 发光 Merry Christmas（方便录屏/合照）；
  // 8.8s~18s 缓缓聚回圣诞树，伴随第二三轮烟花继续庆祝，留足 18 秒记录美好瞬间！
  // 保持当前音乐状态连贯：正在播就无缝继续播、静音就保持静音，绝不打断或重头播
  if (gifts.isOpen) gifts.hide();
  scene.startCelebration();
  scene.setExpansion(0.82);
  setSpreadUI(0.82);
  setTimeout(() => {
    setShapeMode(true);
    scene.setExpansion(0);
    setSpreadUI(0);
  }, 700);
  setTimeout(() => {
    if (showingText) setShapeMode(false);
  }, 8800);
}

let lastSecShown = -1;
function tick() {
  const now = new Date();
  const { isChristmasDay, left } = getTargetState(now);
  if (isChristmasDay || left <= 0) {
    cd.d.textContent = '0';
    cd.h.textContent = '00';
    cd.m.textContent = '00';
    cd.s.textContent = '00';
    triggerMidnightFinale();
    return;
  }

  let rem = left;
  const d = Math.floor(rem / 864e5); rem -= d * 864e5;
  const h = Math.floor(rem / 36e5); rem -= h * 36e5;
  const m = Math.floor(rem / 6e4); rem -= m * 6e4;
  const s = Math.ceil(rem / 1e3);
  cd.d.textContent = d;
  cd.h.textContent = pad2(h);
  cd.m.textContent = pad2(m);
  cd.s.textContent = pad2(Math.min(59, s));

  // 最后 10 秒：倒计时数字心跳脉冲蓄势
  const finalTen = left <= 10500;
  if (countWrap) {
    countWrap.classList.toggle('is-final-ten', finalTen);
    if (finalTen && s !== lastSecShown) {
      lastSecShown = s;
      countWrap.classList.add('is-beat');
      setTimeout(() => countWrap.classList.remove('is-beat'), 240);
    }
  }
}
tick();
setInterval(tick, 250);

/* ---------- 配色 ---------- */

let paletteIndex = 0;

function selectPalette(i) {
  paletteIndex = (i + PALETTES.length) % PALETTES.length;
  scene.setPalette(PALETTES[paletteIndex]);
  swatches.querySelectorAll('.swatch').forEach((s, k) =>
    s.setAttribute('aria-checked', String(k === paletteIndex))
  );
}

PALETTES.forEach((p, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'swatch';
  b.style.background = p.swatch;
  b.setAttribute('role', 'radio');
  b.setAttribute('aria-checked', String(i === 0));
  b.setAttribute('aria-label', p.name);
  b.title = p.name;
  b.addEventListener('click', () => selectPalette(i));
  swatches.append(b);
});

/* ---------- 展开面板 ---------- */

/** 一次只开一个。两个面板都在同一侧弹出，叠在一起没法看 */
function togglePop(btn, pop, open) {
  const next = open ?? pop.hidden;
  [[paletteBtn, palettePop], [spreadBtn, spreadPop]].forEach(([b, p]) => {
    const on = b === btn && next;
    p.hidden = !on;
    b.setAttribute('aria-expanded', String(on));
  });
}

paletteBtn.addEventListener('click', () => togglePop(paletteBtn, palettePop));
spreadBtn.addEventListener('click', () => togglePop(spreadBtn, spreadPop));

/* ---------- 可折叠悬念手势提示（左侧箭头一键收起/展开） ---------- */

let sawHand = false;

function syncGuide() {
  if (gestureDock && sawHand) {
    gestureDock.classList.remove('is-collapsed');
  }
}

if (gestureToggle && gestureDock) {
  gestureToggle.addEventListener('click', () => {
    const collapsed = gestureDock.classList.toggle('is-collapsed');
    gestureToggle.setAttribute('aria-expanded', String(!collapsed));
    gestureToggle.setAttribute('aria-label', collapsed ? '展开手势提示' : '收起手势提示');
  });
}

/* ---------- 形态 ---------- */

let showingText = false;

function setShapeMode(toText) {
  if (showingText === toText) return;
  showingText = toText;
  scene.morphTo(showingText ? 'text' : 'tree', blessing);
  if (showingText) setSpreadUI(0);
  const label = showingText ? '变回树' : '变成祝福';
  shapeBtnLabel.textContent = label;
  shapeBtn.setAttribute('aria-label', label);
  shapeBtn.dataset.on = showingText ? '1' : '0';
}

function toggleShape() {
  setShapeMode(!showingText);
}

shapeBtn.addEventListener('click', toggleShape);

/* ---------- 树顶切换（水晶星 / 星尘爱心 / 发光小礼盒） ---------- */

const TOP_MODES = [
  { id: 'heart', label: '树顶：星尘爱心', code: 'tree.tip = heart(dust);' },
  { id: 'star', label: '树顶：水晶星', code: 'tree.tip = star(dust);' },
  { id: 'gift', label: '树顶：冰晶礼盒', code: 'tree.tip = gift(dust);' },
];
let topModeIdx = 0;

function applyTopMode(idx) {
  topModeIdx = idx % TOP_MODES.length;
  const cfg = TOP_MODES[topModeIdx];
  scene.setTopMode(cfg.id);
  if (topBtnLabel) topBtnLabel.textContent = cfg.label;
  if (topBtn) {
    topBtn.setAttribute('aria-label', `切换${cfg.label}`);
    topBtn.dataset.on = topModeIdx === 0 ? '0' : '1';
  }
  if (codeTipLine) codeTipLine.textContent = cfg.code;
}

if (topBtn) {
  topBtn.addEventListener('click', () => applyTopMode(topModeIdx + 1));
}
if (replayBtn) {
  replayBtn.addEventListener('click', () => {
    if (gifts.isOpen) gifts.hide();
    if (showingText) toggleShape();
    scene.replay();
  });
}

/* ---------- 全屏切换（隐藏平板浏览器地址栏与标签栏） ---------- */

function syncFsUI() {
  const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  document.body.classList.toggle('is-fullscreen', isFs);
  if (fsBtn) fsBtn.dataset.on = isFs ? '1' : '0';
  if (fsBtnLabel) fsBtnLabel.textContent = isFs ? '退出全屏' : '全屏显示';
}

function enterFullscreenSilent() {
  const el = document.documentElement;
  if (document.fullscreenElement || document.webkitFullscreenElement) return;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (req) Promise.resolve(req.call(el)).catch(() => {});
}

const canFullscreen = Boolean(
  document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen
);
if (fsBtn) {
  if (!canFullscreen) {
    // iPhone Safari 系统级禁用 Fullscreen API，自动隐藏无效全屏钮避免用户点没反应
    const item = fsBtn.closest('.rail__item');
    if (item) item.hidden = true;
  } else {
    fsBtn.addEventListener('click', () => {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) Promise.resolve(exit.call(document)).catch(() => {});
      } else {
        enterFullscreenSilent();
      }
    });
  }
}
document.addEventListener('fullscreenchange', syncFsUI);
document.addEventListener('webkitfullscreenchange', syncFsUI);

/* ---------- 诗意代码流已隐藏，无需轮询 ---------- */

/* ---------- 鼠标 / 触摸：单指旋转、双指缩放、滚轮缩放 ---------- */

const activePointers = new Map();
let dragging = false;
let lastX = 0;
let lastMoveT = 0;
let dragVx = 0;
let moved = 0;
let scaleNow = 1;
let pinchStartDist = 0;
let pinchStartScale = 1;

function getPinchDist() {
  const pts = [...activePointers.values()];
  if (pts.length < 2) return 0;
  return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
}

canvas.addEventListener('pointerdown', (e) => {
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
  if (activePointers.size === 1) {
    dragging = true;
    moved = 0;
    dragVx = 0;
    lastX = e.clientX;
    lastMoveT = performance.now();
    scene.stopSpinImpulse();
  } else if (activePointers.size === 2) {
    // 双指进入捏合缩放态，暂停旋转并锁定防误点礼盒
    dragging = false;
    moved = 99;
    dragVx = 0;
    pinchStartDist = getPinchDist();
    pinchStartScale = scaleNow;
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (activePointers.has(e.pointerId)) {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  if (activePointers.size >= 2 && pinchStartDist > 10) {
    const dist = getPinchDist();
    const ratio = dist / pinchStartDist;
    // 与电脑端一致，严格锁定在 [0.84, 1.18] 美观构图区间，跟手自然不穿帮
    scaleNow = Math.min(1.18, Math.max(0.84, pinchStartScale * ratio));
    scene.setScale(scaleNow);
    return;
  }
  if (dragging && activePointers.size === 1) {
    const now = performance.now();
    const dtMs = Math.max(4, now - lastMoveT);
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    lastMoveT = now;
    moved += Math.abs(dx);
    // 记录平滑滑动速度（px/s），松手时顺滑释放惯性甩转
    const instVx = (dx / dtMs) * 1000;
    dragVx = dragVx * 0.55 + instVx * 0.45;
    scene.nudgeSpin(dx * 0.006);
    return;
  }
  const r = canvas.getBoundingClientRect();
  const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
  const ny = -(((e.clientY - r.top) / r.height) * 2 - 1);
  const hit = scene.setHoverGift(nx, ny);
  canvas.style.cursor = hit ? 'pointer' : 'grab';
});

function endDrag(e) {
  const wasSingleDrag = dragging && activePointers.size === 1;
  activePointers.delete(e.pointerId);
  if (activePointers.size < 2) {
    pinchStartDist = 0;
  }
  if (activePointers.size === 1) {
    const [only] = activePointers.values();
    lastX = only.x;
    lastMoveT = performance.now();
    dragVx = 0;
    dragging = true;
  } else if (activePointers.size === 0) {
    // 快滑松手：赋予丝滑惯性角速度，自然滑行减速
    if (wasSingleDrag && performance.now() - lastMoveT < 90 && Math.abs(dragVx) > 220) {
      scene.impulseSpin(dragVx * 0.0036);
    }
    dragVx = 0;
    dragging = false;
  }
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

// 滚轮缩放：严格限制在 [0.84, 1.18] 美观构图区间，接近边界时柔和减速
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const dir = e.deltaY > 0 ? -1 : 1;
  const edgeDamp = dir > 0
    ? Math.max(0.2, (1.18 - scaleNow) / 0.34)
    : Math.max(0.2, (scaleNow - 0.84) / 0.34);
  scaleNow = Math.min(1.18, Math.max(0.84, scaleNow + dir * 0.045 * edgeDamp));
  scene.setScale(scaleNow);
}, { passive: false });

// 双击画布平滑复位最佳构图
canvas.addEventListener('dblclick', () => {
  if (gifts.isOpen) return;
  scaleNow = 1;
  scene.resetView();
});

function setSpreadUI(val01) {
  const pct = Math.round(Math.max(0, Math.min(1, val01)) * 100);
  if (spread) spread.value = String(pct);
  if (spreadBtn) spreadBtn.dataset.on = pct > 5 ? '1' : '0';
}

let manualSpreadUntil = 0;
spread.addEventListener('input', () => {
  manualSpreadUntil = performance.now() + 1600;
  const v = spread.value / 100;
  if (v > 0.05 && showingText) toggleShape();
  scene.setExpansion(v);
  setSpreadUI(v);
});

/* ---------- 双拍摄模式：'none' | 'text'（带字拍摄） | 'clean'（纯树居中拍摄） ---------- */

let shootMode = 'none';
let restoreTimer = 0;

function setShootMode(mode) {
  shootMode = mode;
  const hiddenAll = mode === 'clean';
  const photoText = mode === 'text';
  const active = hiddenAll || photoText;
  document.body.classList.toggle('is-hidden-ui', hiddenAll);
  document.body.classList.toggle('is-photo-text', photoText);
  scene.setCentered(hiddenAll);
  restore.hidden = !active;
  restore.dataset.show = active ? '1' : '0';
  clearTimeout(restoreTimer);
  if (active) restoreTimer = setTimeout(() => { restore.dataset.show = '0'; }, 2600);
}

if (photoTextBtn) {
  photoTextBtn.addEventListener('click', () => {
    enterFullscreenSilent();
    setShootMode('text');
  });
}

hideBtn.addEventListener('click', () => {
  enterFullscreenSilent();
  setShootMode('clean');
});

addEventListener('keydown', (e) => {
  if (e.key === 'h' || e.key === 'H') setShootMode(shootMode === 'none' ? 'clean' : 'none');
  if (e.key === 'Escape' && shootMode !== 'none') setShootMode('none');
  if (e.key === 'r' || e.key === 'R') scene.replay();
  if (e.key === ' ' && shootMode === 'none') { e.preventDefault(); toggleShape(); }
});

canvas.addEventListener('click', (e) => {
  // 拖动过就不算点击，不然转一下视角就会误开礼盒
  if (moved >= 6) return;
  if (gifts.isOpen) { gifts.hide(); return; }
  if (gifts.tryOpenAt(e.clientX, e.clientY)) return;
  if (shootMode !== 'none') setShootMode('none');
});

/* ---------- 手势 ---------- */

let tracker = null;

function handFrame({ action, dir, dragDx = 0 }) {
  if (!sawHand) {
    sawHand = true;
    coach.hidden = true;
    syncGuide();
  }
  camDot.dataset.live = '1';

  // 握拳抓住左右拉：1:1 灵敏实时旋转，快拉时顺带赋予丝滑惯性滑行
  if (dragDx && !showingText && !gifts.isOpen) {
    scene.nudgeSpin(dragDx * 8.5);
    if (Math.abs(dragDx) > 0.032) {
      scene.impulseSpin(dragDx * 28);
    }
  }

  if (action === 'hold') return;
  if (action === 'swipe' && !showingText && !gifts.isOpen) {
    scene.impulseSpin((dir || 1) * 4.2);
    return;
  }
  const now = performance.now();

  // 严格 1 对 1 绝对映射：比耶 = 祝福，握拳 = 树，张开五指 = 散云
  if (action === 'peace') {
    if (gifts.isOpen) gifts.hide();
    scene.setExpansion(0);
    setSpreadUI(0);
    setShapeMode(true);
    return;
  }

  if (action === 'fist') {
    if (gifts.isOpen) gifts.hide();
    setShapeMode(false);
    scene.setExpansion(0);
    setSpreadUI(0);
    return;
  }

  if (now < manualSpreadUntil) return;

  if (action === 'open') {
    if (gifts.isOpen) gifts.hide();
    setShapeMode(false);
    scene.setExpansion(1);
    setSpreadUI(1);
  }
}

function handLost() {
  camDot.dataset.live = '0';
}

const handSteps = { permission: ['11', 0], video: ['12', 20], runtime: ['13', 40], model: ['14', 40], engine: ['15', 65], initializing: ['16', 92] };
async function startCamera() {
  if (camBtn.disabled) return;
  camBtnLabel.textContent = '准备手势…';
  camBtn.disabled = true;
  clearTimeout(handHintTimer);
  $('handRetry').hidden = true;
  $('handCopy').hidden = true;
  $('handProgress').hidden = false;
  try {
    tracker ??= createHandTracker({ video, onFrame: handFrame, onLost: handLost, onStatus: handStatus });
    await tracker.start();
    camBox.hidden = false;
    coach.hidden = false;
    togglePop(spreadBtn, spreadPop, false);
    camBtn.dataset.on = '1';
    camBtn.setAttribute('aria-pressed', 'true');
    camBtn.setAttribute('aria-label', '关闭手势互动');
    camBtnLabel.textContent = '关闭手势';
  } catch (err) {
    window.christmasLoading?.hide();
    console.warn('手势互动暂不可用：', err);
    clearTimeout(handHintTimer);
    const loadingResources = ['runtime', 'model', 'engine', 'initializing'].includes(err.stage);
    const tips = {
      NotAllowedError: '请在浏览器的网站设置中允许摄像头，然后点击重试。若在应用内打开，请复制在线地址，用 Safari、Chrome 等系统浏览器打开。',
      SecurityError: '请用 Safari、Chrome 等系统浏览器打开 HTTPS 在线地址，再开启手势互动。',
      NotFoundError: '请连接或启用摄像头，然后点击重试。',
      NotReadableError: '请关闭正在使用摄像头的其他应用，然后点击重试。',
      TimeoutError: loadingResources ? '手势还在准备，请检查网络后重试，或换一个入口。' : '请查看浏览器的摄像头授权提示，允许后点击重试。',
    };
    $('handStatusText').textContent = (tips[err.name] || (loadingResources
      ? '手势识别资源尚未准备完成，请检查网络后重试，或换一个在线入口。'
      : '请确认摄像头权限已开启，并用系统浏览器重新尝试手势互动。')) + ` · ${handSteps[err.stage]?.[0] || '11'}`;
    $('handStatus').hidden = false;
    $('handProgress').hidden = true;
    $('handRetry').hidden = false;
    $('handCopy').hidden = false;
    if (window.christmasStatus) window.christmasStatus.handError = `${err.stage}: ${err.name}: ${err.message}`;
    camBtnLabel.textContent = '重试手势';
  } finally {
    camBtn.disabled = false;
  }
}

let handHintTimer;
function handStatus(stage, details = {}) {
  const sameStage = window.christmasStatus?.hand === stage;
  clearTimeout(handHintTimer);
  const messages = {
    permission: '请在浏览器提示中允许摄像头，用手势来控制圣诞树。',
    video: '正在准备摄像头画面…',
    runtime: '首次准备稍慢，稍等一会儿就好。',
    model: '正在加载手势识别模型，请稍后。首次准备时间稍长，同一浏览器再次开启通常会更快。',
    engine: '正在准备手势互动…',
    initializing: '马上就好…',
    ready: '手势已准备好，请将手掌放入画面，保持手部光线充足。',
  };
  $('handStatus').hidden = stage !== 'ready';
  $('handStatusText').textContent = messages[stage];
  if (window.christmasStatus) {
    window.christmasStatus.handLoad = { ...(sameStage || stage === 'ready' ? window.christmasStatus.handLoad : {}), ...details };
    window.christmasStatus.hand = stage;
    window.christmasStatus.handError = '';
  }
  if (stage === 'ready') {
    window.christmasLoading?.show('16', 100, '手势准备中');
    window.christmasLoading?.hide();
    $('handProgress').hidden = true;
    handHintTimer = setTimeout(() => { $('handStatus').hidden = true; }, 5000);
  } else {
    const [code, progress] = handSteps[stage];
    if (sameStage) { window.christmasLoading?.update(details.progress ?? progress); return; }
    window.christmasLoading?.show(code, details.progress ?? progress, '手势准备中', stage === 'permission'
      ? '请在浏览器提示里允许摄像头' : '首次准备稍慢，再次开启通常会更快');
  }
}
$('handRetry').addEventListener('click', startCamera);

function stopCamera() {
  clearTimeout(handHintTimer);
  $('handStatus').hidden = true;
  tracker?.stop();
  sawHand = false;
  camBox.hidden = true;
  coach.hidden = true;
  privacy.hidden = true;
  syncGuide();
  camDot.dataset.live = '0';
  camBtn.dataset.on = '0';
  camBtn.setAttribute('aria-pressed', 'false');
  camBtn.setAttribute('aria-label', '开启手势互动');
  camBtnLabel.textContent = '手势互动';
  scene.setExpansion(spread.value / 100);
  scene.setSpin(0);
  scene.setScale(scaleNow);
}

camBtn.addEventListener('click', () => {
  tracker?.running ? stopCamera() : startCamera();
});

/* 开场：树从星云聚拢，第一眼就有事情发生 */
scene.setExpansion(1);
requestAnimationFrame(() => setTimeout(() => scene.setExpansion(0), 420));

/* ---------- 音乐频谱 → 圣诞树与 Merry Christmas 零星星光微呼吸联动 ---------- */
const heroTitle = document.querySelector('.hero__title');
const heroGold = document.querySelector('.hero__line--gold');
const heroSparks = [...document.querySelectorAll('.h-spark')].map((el, i) => ({
  el,
  phase: parseFloat(el.style.getPropertyValue('--p') || String(i * 1.1)),
  speed: 1.7 + (i % 3) * 0.55,
}));

let lastMusicVisualMs = 0;
function syncMusicVisuals(nowMs) {
  requestAnimationFrame(syncMusicVisuals);
  if (document.hidden || (nowMs && nowMs - lastMusicVisualMs < 1000 / 30 - 1)) return;
  lastMusicVisualMs = nowMs || 0;
  const { warm, sparkle } = music.getEnergy();
  scene.setAudioEnergy(warm, sparkle);

  const heroVisible = !gifts.isOpen && shootMode !== 'clean';
  if (heroTitle && heroVisible) {
    // 整行标题随弦乐极轻柔呼吸 + 清晰可见的微光光泽变化
    const sc = (1 + warm * 0.032).toFixed(4);
    const br = (1 + warm * 0.18 + sparkle * 0.10).toFixed(3);
    heroTitle.style.transform = `scale(${sc})`;
    heroTitle.style.transformOrigin = 'left center';
    heroTitle.style.filter = `brightness(${br})`;
  }
  if (heroGold && heroVisible) {
    const glowPx = (16 + warm * 22 + sparkle * 10).toFixed(1);
    const glowAlpha = Math.min(0.90, 0.30 + warm * 0.45 + sparkle * 0.16).toFixed(3);
    heroGold.style.filter = `drop-shadow(0 0 ${glowPx}px rgb(156 216 255 / ${glowAlpha}))`;
  }
  // 零零星星的细小星芒绕着 Merry Christmas 笔画，随音乐高音星光错落闪烁
  const sec = (nowMs || performance.now()) * 0.001;
  const active = music.isPlaying && heroVisible;
  heroSparks.forEach((sp) => {
    if (!active) {
      sp.el.style.opacity = '0';
      return;
    }
    const wave = Math.pow(Math.max(0, Math.sin(sec * sp.speed + sp.phase)), 5);
    const op = Math.min(0.95, wave * (0.35 + sparkle * 0.95 + warm * 0.28));
    const sc = 0.45 + wave * (0.55 + sparkle * 0.55);
    sp.el.style.opacity = op.toFixed(3);
    sp.el.style.transform = `translate(-50%, -50%) scale(${sc.toFixed(3)})`;
  });
}
syncMusicVisuals();

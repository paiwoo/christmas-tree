/**
 * 精准三手势状态机（1对1 绝对映射，无来回切换歧义）：
 *   - fist  （握拳 ✊）     → 圣诞树
 *   - peace （比耶 ✌️）    → 发光花体祝福 Merry Christmas
 *   - open  （张开五指 🖐️） → 散成银河星云
 *   - hold  （过渡姿态）    → 保持当前状态不乱抖
 */

import { fetchHandAsset } from './hand-assets.js?v=47-oss1';

const VISION = new URL('../vendor/mediapipe', import.meta.url).href;
const MODEL = new URL('../models/hand_landmarker.task', import.meta.url).href;

const WRIST = 0;
const INDEX_MCP = 5, INDEX_PIP = 6, INDEX_TIP = 8;
const MIDDLE_PIP = 10, MIDDLE_TIP = 12;
const RING_PIP = 14, RING_TIP = 16;
const PINKY_MCP = 17, PINKY_PIP = 18, PINKY_TIP = 20;

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function createHandTracker({ video, onFrame, onLost, onStatus }) {
  let landmarker = null;
  let visionMod = null;
  let visionFiles = null;
  let currentDelegate = 'GPU';
  let detectErrors = 0;
  let switchingDelegate = false;
  let stream = null;
  let running = false;
  let raf = 0;
  let lastDetectMs = 0;
  let lastVideoTime = -1;
  let attempt = 0;
  let loadingLandmarker = null;
  let modelStage = 'runtime';
  let loadingController = null;
  let loadedAssets = null;

  let stableFrames = 0;
  let lostFrames = 0;
  let candidate = 'none';
  let candidateFrames = 0;
  let activeState = 'none';
  let swipeHist = [];
  let lastSwipeMs = 0;
  let lastFistX = null;

  async function createLandmarker(delegate, assets = loadedAssets) {
    if (!running) onStatus?.('initializing', { progress: 92, delegate });
    return await visionMod.HandLandmarker.createFromOptions(assets.fileset, {
      baseOptions: { modelAssetBuffer: assets.model, delegate },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.52,
    });
  }

  async function loadLandmarker() {
    if (landmarker) return landmarker;
    const controller = loadingController = new AbortController();
    const urls = [];
    const route = {};
    let success = false;
    let candidate;
    const assets = { fileset: null, model: null };
    const report = (stage, start, end) => info => {
      if (controller.signal.aborted) return;
      onStatus?.(stage, { ...info, progress: Math.round(start + (end - start) * Math.min(0.99, info.total ? info.received / info.total : 0)) });
    };
    try {
      modelStage = 'runtime';
      if (!visionMod && globalThis.christmasOffline) {
        visionMod = await import(`${VISION}/vision_bundle.mjs`);
      } else if (!visionMod) {
        const path = 'vendor/mediapipe/vision_bundle.mjs';
        const bytes = await fetchHandAsset(`${VISION}/vision_bundle.mjs`, {
          path, kind: 'script', expectedBytes: 139953, signal: controller.signal, route,
          onProgress: report('runtime', 40, 41),
        });
        const moduleURL = URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }));
        try { visionMod = await import(moduleURL); }
        finally { URL.revokeObjectURL(moduleURL); }
      }
      visionFiles = await visionMod.FilesetResolver.forVisionTasks(`${VISION}/wasm`);
      if (controller.signal.aborted) throw controller.signal.reason;
      modelStage = 'model';
      if (stream) onStatus?.('model');
      assets.model = globalThis.christmasOffline
        ? await globalThis.christmasOffline.bytes('models/hand_landmarker.task')
        : await fetchHandAsset(MODEL, { path: 'models/hand_landmarker.task', kind: 'model', expectedBytes: 7819105,
          signal: controller.signal, route, onProgress: report('model', 40, 65) });
      modelStage = 'engine';
      onStatus?.('engine');
      assets.fileset = { ...visionFiles };
      if (!globalThis.christmasOffline) {
        for (const [key, start, end, kind, expectedBytes] of [
          ['wasmLoaderPath', 65, 68, 'script', 203819],
          ['wasmBinaryPath', 68, 90, 'wasm', 9502124],
        ]) {
          const path = `vendor/mediapipe/wasm/${visionFiles[key].split('/').pop()}`;
          const size = path.includes('nosimd') ? (kind === 'wasm' ? 9376240 : 203672) : expectedBytes;
          const bytes = await fetchHandAsset(visionFiles[key], { path, kind, expectedBytes: size,
            signal: controller.signal, route, onProgress: report('engine', start, end) });
          const url = URL.createObjectURL(new Blob([bytes], { type: kind === 'wasm' ? 'application/wasm' : 'text/javascript' }));
          urls.push(url);
          assets.fileset[key] = url;
        }
      }
      modelStage = 'initializing';

      // 安卓手机（如小米 15 骁龙 8 至尊版）直接采用高稳定 CPU WASM 代理，避免与 Three.js 抢 WebGL 上下文导致静默无结果；
      // 平板/iOS/桌面优先 GPU，失败自动降级 CPU
      const isAndroidPhone = /Android/i.test(navigator.userAgent) && Math.min(window.screen.width, window.screen.height) < 620;
      if (isAndroidPhone) {
        currentDelegate = 'CPU';
        candidate = await createLandmarker('CPU', assets);
      } else {
        try {
          currentDelegate = 'GPU';
          candidate = await createLandmarker('GPU', assets);
        } catch {
          currentDelegate = 'CPU';
          candidate = await createLandmarker('CPU', assets);
        }
      }
      if (controller.signal.aborted) {
        candidate?.close?.();
        throw controller.signal.reason;
      }
      // CPU instances are reused directly; only GPU instances need source bytes for fallback.
      if (currentDelegate === 'CPU') urls.forEach(url => URL.revokeObjectURL(url));
      loadedAssets = currentDelegate === 'GPU' ? assets : null;
      landmarker = candidate;
      success = true;
      return landmarker;
    } finally {
      // Live instances retain these URLs for the existing GPU-to-CPU fallback.
      if (!success) urls.forEach(url => URL.revokeObjectURL(url));
      if (loadingController === controller) loadingController = null;
    }
  }

  async function start() {
    if (running) return;
    const id = ++attempt;
    let stage = 'permission';
    async function wait(promise, ms) {
      let timer;
      try {
        const result = await Promise.race([promise, new Promise((_, reject) => {
          timer = setTimeout(() => reject(new DOMException('启动等待超时', 'TimeoutError')), ms);
        })]);
        if (id !== attempt) throw new DOMException('启动已取消', 'AbortError');
        return result;
      } finally { clearTimeout(timer); }
    }
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        throw new DOMException('请用系统浏览器打开 HTTPS 在线页面', 'SecurityError');
      }
      onStatus?.(stage);
      const request = navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 24 } },
        audio: false,
      });
      // Permission may resolve after timeout or cancellation; never leave that camera running.
      request.then(s => { if (id !== attempt) s.getTracks().forEach(t => t.stop()); }, () => {});
      stream = await wait(request, 60000);
      stage = 'video';
      onStatus?.(stage);
      video.setAttribute('playsinline', '');
      video.setAttribute('autoplay', '');
      video.muted = true;
      video.srcObject = stream;
      await wait(video.play(), 15000);
      stage = 'runtime';
      onStatus?.(stage);
      if (!loadingLandmarker) {
        const pending = loadLandmarker();
        loadingLandmarker = pending;
        pending.catch(() => { if (loadingLandmarker === pending) loadingLandmarker = null; });
      }
      await wait(loadingLandmarker, 240000);
    } catch (error) {
      error.stage = stage === 'runtime' ? modelStage : stage;
      stop();
      throw error;
    }

    stableFrames = 0;
    lostFrames = 0;
    detectErrors = 0;
    candidate = 'none';
    candidateFrames = 0;
    activeState = 'none';
    running = true;
    onStatus?.('ready');
    loop();
  }

  function classify(lm) {
    const palm = Math.max(dist(lm[INDEX_MCP], lm[PINKY_MCP]), 1e-4);
    const w = lm[WRIST];

    // 逐指伸直/弯曲判定（兼顾灵敏度与滞后防抖）
    const isExt = (tip, pip) => dist(w, lm[tip]) > dist(w, lm[pip]) * 1.14;
    const isCurl = (tip, pip) => dist(w, lm[tip]) < dist(w, lm[pip]) * 1.06;

    const iExt = isExt(INDEX_TIP, INDEX_PIP);
    const mExt = isExt(MIDDLE_TIP, MIDDLE_PIP);
    const rExt = isExt(RING_TIP, RING_PIP);
    const pExt = isExt(PINKY_TIP, PINKY_PIP);

    const iCurl = isCurl(INDEX_TIP, INDEX_PIP);
    const mCurl = isCurl(MIDDLE_TIP, MIDDLE_PIP);
    const rCurl = isCurl(RING_TIP, RING_PIP);
    const pCurl = isCurl(PINKY_TIP, PINKY_PIP);

    // 1. 比耶 ✌️：食指 + 中指伸直（微张开），无名指 + 小指弯曲
    const vSpread = dist(lm[INDEX_TIP], lm[MIDDLE_TIP]) / palm > 0.20;
    if (iExt && mExt && vSpread && rCurl && pCurl) return 'peace';

    // 2. 张开五指 🖐️：四指全伸直
    if (iExt && mExt && rExt && pExt) return 'open';

    // 3. 握拳 ✊：四指全弯曲
    if (iCurl && mCurl && rCurl && pCurl) return 'fist';

    return 'none';
  }

  function loop() {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    if (switchingDelegate || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;

    const now = performance.now();
    // 15fps 轻量化推理节流（66ms/帧），去掉 video.currentTime 拦截防止小米浏览器 MediaStream 时间戳停滞导致不触发识别
    if (now - lastDetectMs < 66) return;
    lastDetectMs = now;

    let res;
    try {
      res = landmarker.detectForVideo(video, now);
      detectErrors = 0;
    } catch {
      // 小米 15 等机型若 GPU 推理连续报错，自动无缝切换 CPU WASM 代理恢复识别
      if (++detectErrors >= 3 && currentDelegate === 'GPU' && !switchingDelegate) {
        switchingDelegate = true;
        currentDelegate = 'CPU';
        try { landmarker?.close?.(); } catch {}
        createLandmarker('CPU')
          .then((lmNew) => { landmarker = lmNew; detectErrors = 0; })
          .catch(() => {})
          .finally(() => { switchingDelegate = false; });
      }
      return;
    }

    const lm = res?.landmarks?.[0];
    if (!lm) {
      stableFrames = 0;
      candidate = 'none';
      candidateFrames = 0;
      lastFistX = null;
      if (++lostFrames >= 4) swipeHist = [];
      if (lostFrames === 8) onLost?.();
      return;
    }
    lostFrames = 0;
    if (++stableFrames < 2) return;

    const hx = lm[9].x; // 掌心锚点（前置镜像：手往右移时 hx 减小）
    const g = classify(lm);

    // 1. 握拳抓住左右拉（最灵敏、零拖影）：握拳时水平平移超过极小防抖死区即 1:1 实时旋转
    let dragDx = 0;
    if (g === 'fist') {
      if (lastFistX !== null) {
        const rawDx = -(hx - lastFistX); // 镜像校正：手往右拉 → 正值向右旋
        if (Math.abs(rawDx) > 0.006) dragDx = rawDx;
      }
      lastFistX = hx;
    } else {
      lastFistX = null;
    }

    // 2. 快速左右挥手检测（放宽至 340ms 窗口 / 0.10 幅度，灵敏触发惯性甩转）
    swipeHist.push({ x: hx, t: now });
    while (swipeHist.length > 0 && now - swipeHist[0].t > 340) swipeHist.shift();
    if (g !== 'fist' && now - lastSwipeMs > 480 && swipeHist.length >= 2) {
      const dx = hx - swipeHist[0].x;
      if (Math.abs(dx) > 0.10) {
        lastSwipeMs = now;
        swipeHist = [];
        onFrame?.({ action: 'swipe', dir: dx > 0 ? -1 : 1 });
        return;
      }
    }

    if (g === candidate) {
      candidateFrames++;
    } else {
      candidate = g;
      candidateFrames = 1;
    }

    // 连续 3 帧（~0.18s）确认形态切换；同时把握拳拖拽量 dragDx 实时送出
    if (candidateFrames >= 3 && g !== 'none' && g !== activeState) {
      activeState = g;
      onFrame?.({ action: g, dragDx });
    } else {
      onFrame?.({ action: 'hold', dragDx });
    }
  }

  function stop() {
    attempt++;
    if (loadingController) {
      loadingController.abort(new DOMException('启动已取消', 'AbortError'));
      loadingLandmarker = null;
    }
    running = false;
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
    stableFrames = 0;
    lostFrames = 0;
    activeState = 'none';
  }

  return { start, stop, get running() { return running; } };
}

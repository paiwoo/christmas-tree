import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  TREE, gauss, branchAnchors,
  nebulaPoints, textPoints, snowPoints,
} from './geometry.js?v=44';
import {
  createGiftProps, createBasePedestalGift,
  createParticleHeartTop, createTopGift,
} from './props.js';
import { PALETTES } from './palette.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
const rand = (a, b) => a + Math.random() * (b - a);
const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
const easeInOutSine = (x) => 0.5 - 0.5 * Math.cos(Math.PI * x);

export function detectQuality() {
  const cores = navigator.hardwareConcurrency || 4;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const narrow = innerWidth < 760;
  const forceMobile = new URLSearchParams(location.search).has('mobile');
  // 保持平板端（mobile: true）刚好的效果 100% 不动；电脑端收紧粒子叠加密度与 Bloom 强度，消除 5 倍叠加糊光
  if (!forceMobile && coarse && cores <= 4) return { tier: 'low', count: 11500, snow: 190, pr: 1.0, bloom: 0.85, opacity: 1.0, useBloom: true, mobile: true };
  if (forceMobile || coarse || narrow) return { tier: 'mid', count: 13500, snow: 230, pr: 1.0, bloom: 0.90, opacity: 1.0, useBloom: true, mobile: true };
  return { tier: 'high', count: 28000, snow: 520, pr: 1.5, bloom: 0.72, opacity: 0.74, useBloom: true, mobile: false };
}

function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeEnvTexture() {
  const w = 1024, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.00, '#04070d');
  g.addColorStop(0.26, '#0b2238');
  g.addColorStop(0.48, '#4a80b2');
  g.addColorStop(0.54, '#d9ecff');
  g.addColorStop(0.66, '#142c44');
  g.addColorStop(1.00, '#020408');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGlowTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  // 还原图 1 的通透冰蓝星光晕，同时在 84% 半径内归零绝不露方边
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size * 0.42);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.22, 'rgba(235,246,255,0.72)');
  g.addColorStop(0.54, 'rgba(170,215,255,0.22)');
  g.addColorStop(0.84, 'rgba(110,175,255,0.03)');
  g.addColorStop(1.0, 'rgba(80,150,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeCrystalStarGeometry() {
  const outer = 0.48, inner = 0.20;
  const girdle = 0.036;
  const apex = 0.21;
  const ring = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    ring.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
  }
  const top = ring.map((p) => new THREE.Vector3(p.x, p.y, girdle));
  const bot = ring.map((p) => new THREE.Vector3(p.x, p.y, -girdle));
  const F = new THREE.Vector3(0, 0, apex);
  const B = new THREE.Vector3(0, 0, -apex);
  const verts = [];
  const push = (a, b, c) => {
    verts.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };
  for (let i = 0; i < 10; i++) {
    const j = (i + 1) % 10;
    push(F, top[i], top[j]);
    push(B, bot[j], bot[i]);
    push(top[i], bot[i], bot[j]);
    push(top[i], bot[j], top[j]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * 12 层强烈锯齿外挑松枝结构（1:1 还原第三条视频的真松树轮廓）：
 * 每层由 10~15 根清晰向外伸展、尖端微翘/微垂的长短错落松枝构成，
 * 层与层之间有清晰凹槽，外梢形成一簇簇明亮毛绒松针尖。
 */
function buildSawtoothPine(H, R) {
  const rng = mulberry32(20261225);
  const rr = (a, b) => a + rng() * (b - a);
  const layers = 12;
  const branches = [];
  const BASE_Y = 0.78; // 树冠底沿精准抬在中心礼盒上方，旋转时四周完整露出中心礼盒

  for (let k = 0; k < layers; k++) {
    const hv = k / (layers - 1);
    // 底层间距略密、顶部渐收
    const yTier = BASE_Y + Math.pow(hv, 0.95) * (H - BASE_Y - 0.14);
    const tierR = R * Math.pow(1 - hv, 0.85) * (1 + 0.08 * Math.sin(hv * Math.PI));
    const count = Math.round(lerp(15, 6, hv));
    const phase = k * 2.399963;

    for (let b = 0; b < count; b++) {
      const a = (b / count) * Math.PI * 2 + phase + rr(-0.15, 0.15);
      // 交替长短松枝，强化锯齿外挑层次
      const protrude = b % 2 === 0 ? rr(0.96, 1.18) : rr(0.72, 0.92);
      const len = Math.max(0.24, tierR * protrude);
      branches.push({
        hv,
        a,
        yRoot: yTier + lerp(0.28, 0.08, hv) + rr(-0.04, 0.04),
        yTip: yTier + rr(-0.04, 0.05),
        len,
        droop: lerp(0.20, 0.06, hv) * rr(0.8, 1.15),
        // 枝条根部宽、尖端收锐，长出清晰的松枝针尖
        fanRoot: lerp(0.26, 0.11, hv),
      });
    }
  }
  return branches;
}

const SNOW_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aSpeed;
  attribute float aSeed;
  uniform float uTime;
  uniform float uPR;
  uniform float uSize;
  varying float vRot;
  varying float vAlpha;
  void main() {
    // 100% GPU 计算雪花飘落、微风摆动与循环重生，零 CPU 开销稳跑 60fps+
    vec3 p = position;
    float spanY = 17.5;
    float y = mod(p.y - uTime * aSpeed * 1.15 + spanY * 100.0, spanY) - 0.5;
    p.y = y;
    p.x += sin(uTime * (0.45 + aSpeed * 0.25) + aSeed * 6.283) * 0.65;
    p.z += cos(uTime * (0.38 + aSpeed * 0.20) + aSeed * 4.712) * 0.45;

    vRot = uTime * (0.5 + aSeed * 0.9) * (aSeed > 0.5 ? 1.0 : -1.0) + aSeed * 6.283;
    // 顶部入画与接近地面时柔和淡入淡出
    vAlpha = smoothstep(16.8, 13.5, y) * smoothstep(-0.3, 1.2, y);

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    // 严格限制雪花最大点尺寸，避免近景雪花变成大透明方块
    gl_PointSize = clamp(aSize * uSize * uPR * (22.0 / max(-mv.z, 1.0)), 2.0 * uPR, 9.5 * uPR);
    gl_Position = projectionMatrix * mv;
  }
`;

const SNOW_FRAG = /* glsl */ `
  precision mediump float;
  uniform vec3 uColor;
  varying float vRot;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.46) discard;

    // 旋转晶莹六瓣雪花，在 0.46 半径处提前归零杜绝方形边界
    float c = cos(vRot), s = sin(vRot);
    vec2 r = mat2(c, -s, s, c) * uv;
    float ang = atan(r.y, r.x);
    float hex = 0.5 + 0.5 * cos(ang * 6.0);
    float arms = smoothstep(0.44, 0.08, d) * pow(hex, 2.8);
    float core = smoothstep(0.22, 0.0, d);
    float halo = pow(smoothstep(0.46, 0.0, d), 2.8) * 0.24;

    float alpha = (core * 0.72 + arms * 0.48 + halo) * vAlpha * 0.68;
    gl_FragColor = vec4(uColor * (0.92 + core * 0.28), alpha);
  }
`;

export function createScene(canvas) {
  const q = detectQuality();
  let resolutionScale = 1;
  function pixelRatio() {
    const native = Math.min(window.devicePixelRatio || 1, q.pr);
    // Keep phone/tablet composition intact; bound desktop fill cost on large/high-DPI displays.
    return q.mobile ? native : Math.min(native, Math.sqrt(3686400 / (innerWidth * innerHeight))) * resolutionScale;
  }
  const P_COUNT = q.count;
  // 单 Pass 直出时在自定义着色器末尾补标准 ACES 色调映射与 sRGB 转换，确保色彩与桌面端 OutputPass 100% 一致、不偏蓝
  const OUT_CHUNK = q.useBloom ? '' : '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

  // The composer already resolves its own target; a multisampled fullscreen output adds no edge detail.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !q.useBloom, powerPreference: 'high-performance' });
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 500);

  if (!q.mobile) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromEquirectangular(makeEnvTexture()).texture;
  }
  const glowTex = makeGlowTexture();

  /* ============================================================
     1. 深邃极夜星空背景（大幅压暗极光与远山，让松树成为绝对主角）
     ============================================================ */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        // 纯粹深邃极夜黑底（极微妙的顶部深蓝天光），彻底去除生硬地平线与廉价感
        vec3 top = vec3(0.001, 0.002, 0.006);
        vec3 mid = vec3(0.002, 0.005, 0.012);
        vec3 col = mix(top, mid, smoothstep(0.0, 0.6, max(0.0, d.y)));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(240, 40, 20), skyMat);
  skyMesh.renderOrder = -1000;
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);

  const starFieldMat = (() => {
    const COUNT = q.mobile ? 900 : 2000;
    const pos = new Float32Array(COUNT * 3);
    const col = new Float32Array(COUNT * 3);
    const size = new Float32Array(COUNT);
    const phase = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(1 - Math.random() * 0.92);
      const r = rand(95, 190);
      pos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      pos[i * 3 + 1] = Math.cos(phi) * r;
      pos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
      const t = Math.random();
      const c = new THREE.Color().setHSL(lerp(0.56, 0.63, Math.random()), lerp(0.12, 0.42, t), lerp(0.70, 1.0, t));
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      size[i] = Math.random() < 0.08 ? rand(1.5, 2.5) : rand(0.5, 1.3);
      phase[i] = Math.random() * 6.283;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: renderer.getPixelRatio() } },
      vertexShader: /* glsl */`
        attribute vec3 aColor; attribute float aSize; attribute float aPhase;
        uniform float uTime; uniform float uPixelRatio;
        varying vec3 vC; varying float vA;
        void main() {
          float tw = 0.55 + 0.45 * sin(uTime * 1.1 + aPhase * 3.0);
          vA = 0.35 + 0.65 * tw; vC = aColor;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (0.6 + 0.4 * tw);
        }
      `,
      fragmentShader: /* glsl */`
        varying vec3 vC; varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          gl_FragColor = vec4(vC * 1.15, pow(smoothstep(0.5, 0.0, d), 1.8) * vA);
          ${OUT_CHUNK}
        }
      `,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    return mat;
  })();

  /* 顶部极微弱的冷极光薄雾（0.13 强度），保留一丝天光层次而不喧宾夺主；彻底移除远山与生硬湖面线 */
  const auroraUniforms = { uTime: { value: 0 } };
  const auroraMat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    uniforms: { uTime: auroraUniforms.uTime, uIntensity: { value: 0.13 } },
    vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uIntensity; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float fbm(vec2 p){
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 1.3; a *= 0.5; }
        return v;
      }
      void main() {
        vec2 uv = vUv; float t = uTime;
        float flow = uv.x * 8.0 + t * 0.14;
        float curtain = fbm(vec2(flow, uv.y * 1.6 - t * 0.03));
        float detail  = fbm(vec2(flow * 2.2 + 9.0, uv.y * 4.0 + t * 0.04));
        float streak  = fbm(vec2(flow * 4.8, uv.y * 0.55));
        float rays = pow(clamp(streak * 0.6 + detail * 0.4, 0.0, 1.0), 4.0);
        float vmask = smoothstep(0.18, 0.42, uv.y) * (1.0 - smoothstep(0.62, 1.0, uv.y));
        vec3 col = mix(vec3(0.14, 0.78, 0.96), vec3(0.46, 0.28, 0.88), smoothstep(0.2, 0.9, detail));
        gl_FragColor = vec4(col * (smoothstep(0.32, 0.82, curtain) * 0.25 + rays * 1.2) * vmask * uIntensity, 1.0);
      }
    `,
  });
  const auroraMesh = new THREE.Mesh(new THREE.PlaneGeometry(190, 26), auroraMat);
  auroraMesh.position.set(0, 17.5, -62);
  auroraMesh.renderOrder = 10;
  auroraMesh.frustumCulled = false;
  // 平板/移动端关闭 12 层 FBM 噪声极光平面，彻底释放每帧片元着色器开销
  auroraMesh.visible = !q.mobile;
  scene.add(auroraMesh);

  const lakeUniforms = { uTime: { value: 0 } };

  /* ============================================================
     2. 树主体组 world
     ============================================================ */
  const world = new THREE.Group();
  scene.add(world);

  const TREE_H = TREE.height;     // 6.8
  const TREE_R = 2.75;            // 锯齿松枝外挑最大半径
  const Y_TOP = TREE_H + 0.36;    // 7.16

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.55);
  keyLight.position.set(4.5, 6.0, 9.0);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0x9ed4ff, 0.85);
  rimLight.position.set(-5.0, 2.0, -7.0);
  scene.add(rimLight);
  scene.add(new THREE.HemisphereLight(0xb5dcff, 0x0a1628, 0.72));

  /* ---- 底部精致小礼盒源点 ---- */
  const basePedestal = createBasePedestalGift(glowTex, { mobile: q.mobile, outChunk: OUT_CHUNK });
  world.add(basePedestal.group);

  /* ---- 阶段 1-2：先导星光球 + 优雅细亮螺旋飞升线（1:1 复刻第三条第 2 帧） ---- */
  const leadOrb = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xf2faff, blending: THREE.AdditiveBlending,
    transparent: true, opacity: 0, depthWrite: false,
  }));
  leadOrb.scale.setScalar(1.25);
  leadOrb.renderOrder = 36;
  world.add(leadOrb);

  const INTRO_SEGS = 240;
  const introPts = [];
  const introArr = new Float32Array((INTRO_SEGS + 1) * 3);
  for (let i = 0; i <= INTRO_SEGS; i++) {
    const p = i / INTRO_SEGS;
    const y = lerp(0.32, Y_TOP - 0.1, easeInOutSine(p));
    const r = TREE_R * Math.pow(1 - p, 0.78) * 1.15 * easeOutCubic(clamp(p / 0.15, 0, 1));
    const a = p * 3.6 * Math.PI * 2 + 0.4;
    const v = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    introPts.push(v);
    introArr[i * 3 + 0] = v.x;
    introArr[i * 3 + 1] = v.y;
    introArr[i * 3 + 2] = v.z;
  }
  const introGeo = new THREE.BufferGeometry();
  introGeo.setAttribute('position', new THREE.BufferAttribute(introArr, 3));
  introGeo.setDrawRange(0, 0);
  const introLineMat = new THREE.LineBasicMaterial({
    color: 0xdff2ff, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const introLine = new THREE.Line(introGeo, introLineMat);
  introLine.frustumCulled = false;
  introLine.renderOrder = 34;
  world.add(introLine);

  /* ---- 树顶装饰：默认银白星尘镂空爱心（可切水晶星 / 小礼盒） ---- */
  const topGroup = new THREE.Group();
  topGroup.position.set(0, Y_TOP, 0);
  world.add(topGroup);

  const heartVisual = createParticleHeartTop(glowTex, { mobile: q.mobile, outChunk: OUT_CHUNK });
  topGroup.add(heartVisual);

  const starVisual = new THREE.Group();
  const starGeo = makeCrystalStarGeometry();
  starVisual.add(new THREE.Mesh(starGeo, new THREE.MeshPhysicalMaterial({
    color: 0xeaf3ff, metalness: 0.55, roughness: 0.16,
    clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.0, flatShading: true,
  })));
  starVisual.add(new THREE.LineSegments(
    new THREE.EdgesGeometry(starGeo, 1),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })
  ));
  starVisual.visible = false;
  topGroup.add(starVisual);

  const topGiftVisual = createTopGift(glowTex);
  topGiftVisual.visible = false;
  topGroup.add(topGiftVisual);

  let topMode = 'heart';
  function setTopMode(mode) {
    topMode = mode;
    heartVisual.visible = mode === 'heart';
    starVisual.visible = mode === 'star';
    topGiftVisual.visible = mode === 'gift';
    return topMode;
  }

  /* ============================================================
     3. 12 层锯齿毛绒松枝星尘树（含水平星云盘 aDisk 形态用于 5 步聚树动画）
     ============================================================ */
  const pineBranches = buildSawtoothPine(TREE_H, TREE_R);
  const bWeights = pineBranches.map((b) => Math.pow(b.len, 1.4));
  const bTotal = bWeights.reduce((a, b) => a + b, 0);
  const pickBranch = () => {
    let r = Math.random() * bTotal;
    for (let i = 0; i < pineBranches.length; i++) {
      r -= bWeights[i];
      if (r <= 0) return pineBranches[i];
    }
    return pineBranches[pineBranches.length - 1];
  };

  const pPos = new Float32Array(P_COUNT * 3);
  const pDisk = new Float32Array(P_COUNT * 3);   // 第 3 帧：水平旋转扁平星云盘
  const pMorphB = new Float32Array(P_COUNT * 3);
  const pScatter = nebulaPoints(P_COUNT);
  const pCol = new Float32Array(P_COUNT * 3);
  const pSize = new Float32Array(P_COUNT);
  const pPhase = new Float32Array(P_COUNT);
  const pRand = new Float32Array(P_COUNT);
  const pHeight = new Float32Array(P_COUNT);

  const cDeep = new THREE.Color('#142f55');   // 层间凹槽深蓝阴影（还原图 1 立体通透冰蓝层次）
  const cMid  = new THREE.Color('#69b4f5');   // 枝身通透冰蓝
  const cTip  = new THREE.Color('#f6fbff');   // 外挑松枝尖霜白星光
  const tmpC  = new THREE.Color();

  const nBranches = Math.round(P_COUNT * 0.78);
  const nCore = Math.round(P_COUNT * 0.14);

  for (let i = 0; i < P_COUNT; i++) {
    let x, y, z, sz;

    if (i < nBranches) {
      const br = pickBranch();
      const f = Math.pow(Math.random(), 0.58);
      const r = br.len * f;
      // 根部宽、尖端收束，长出清晰锐利的放射状松枝簇尖端！
      const angWidth = br.fanRoot * (1.0 - 0.62 * f);
      const fanAngle = br.a + gauss() * angWidth;
      const needleSpread = (0.045 + 0.14 * Math.pow(f, 0.65)) * (1 - br.hv * 0.32);
      const yLine = lerp(br.yRoot, br.yTip, f) - br.droop * f * f;

      x = Math.cos(fanAngle) * r + gauss() * needleSpread * 0.55;
      z = Math.sin(fanAngle) * r + gauss() * needleSpread * 0.55;
      y = Math.max(0.56, yLine + gauss() * needleSpread * 0.48);

      // 强烈明暗对比：内层暗影衬出外层锯齿松枝的立体毛绒感
      if (f < 0.45) {
        tmpC.copy(cDeep).lerp(cMid, f / 0.45);
      } else {
        tmpC.copy(cMid).lerp(cTip, (f - 0.45) / 0.55);
      }
      const tipBright = f > 0.78 && Math.random() < 0.22;
      const lum = tipBright ? 1.52 : lerp(0.55, 1.28, Math.pow(f, 1.15));
      pCol[i * 3 + 0] = tmpC.r * lum;
      pCol[i * 3 + 1] = tmpC.g * lum;
      pCol[i * 3 + 2] = tmpC.b * lum;
      sz = tipBright ? rand(0.044, 0.072) : rand(0.024, 0.050);
    } else if (i < nBranches + nCore) {
      // 树心深暗蓝雾，托出层间立体阴影
      const hv = clamp(1 - Math.sqrt(Math.random()), 0, 1);
      const r = TREE_R * Math.pow(1 - hv, 0.86) * Math.pow(Math.random(), 0.5) * 0.56;
      const a = Math.random() * Math.PI * 2;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
      y = 0.78 + hv * (TREE_H - 0.92);
      tmpC.copy(cDeep).lerp(cMid, 0.25);
      pCol[i * 3 + 0] = tmpC.r * 0.72;
      pCol[i * 3 + 1] = tmpC.g * 0.72;
      pCol[i * 3 + 2] = tmpC.b * 0.72;
      sz = rand(0.030, 0.052);
    } else {
      // 嵌在枝梢里的丝带星尘微粒
      const u = Math.random();
      const hv = 0.02 + (1 - Math.pow(1 - u, 0.68)) * 0.94;
      const r0 = TREE_R * Math.pow(1 - hv, 0.85) * 1.02;
      const a = hv * 5.0 * Math.PI * 2 + 0.5;
      const spread = 0.065 * (1 - hv * 0.4);
      x = Math.cos(a) * r0 + gauss() * spread;
      z = Math.sin(a) * r0 + gauss() * spread;
      y = 0.78 + hv * (TREE_H - 0.92) + gauss() * spread * 0.65;
      tmpC.copy(cMid).lerp(cTip, 0.7 + Math.random() * 0.3);
      pCol[i * 3 + 0] = tmpC.r * 1.15;
      pCol[i * 3 + 1] = tmpC.g * 1.15;
      pCol[i * 3 + 2] = tmpC.b * 1.15;
      sz = rand(0.024, 0.048);
    }

    pPos[i * 3 + 0] = x; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = z;
    pMorphB[i * 3 + 0] = x; pMorphB[i * 3 + 1] = y; pMorphB[i * 3 + 2] = z;

    // 水平扁平星云盘坐标（1:1 复刻第三条第 3 帧的悬浮星盘）
    const da = Math.random() * Math.PI * 2;
    const dr = 0.4 + Math.pow(Math.random(), 0.62) * 4.4;
    pDisk[i * 3 + 0] = Math.cos(da) * dr;
    pDisk[i * 3 + 1] = 3.5 + gauss() * 0.34 * (1 - dr / 6.0);
    pDisk[i * 3 + 2] = Math.sin(da) * dr;

    pSize[i] = sz;
    pPhase[i] = Math.random() * 6.283;
    pRand[i] = Math.random();
    pHeight[i] = clamp((y - 0.68) / (TREE_H - 0.68), 0, 1);
  }

  const sharedTreeUniforms = {
    uTime: { value: 0 },
    uHeightScale: { value: 1 },
    uOpacity: { value: q.opacity ?? 1 },
    uMorph: { value: 0 },
    uExpansion: { value: 0 },
    uShapeSize: { value: 1 },
    uDiskAppear: { value: 0 }, // 0..1 星盘炸开显形
    uFormTree: { value: 0 },   // 0..1 星盘自底向上收拢长成锯齿松树
    uTextWarm: { value: 0 },   // 3D 粒子 Merry Christmas 的音乐弦乐呼吸强度
    uTextSparkle: { value: 0 }, // 3D 粒子 Merry Christmas 的音乐星光波纹强度
  };

  function makeTreeMaterial(mirror) {
    return new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      uniforms: { ...sharedTreeUniforms, uMirror: { value: mirror ? 1 : 0 } },
      vertexShader: /* glsl */`
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 aDisk;
        attribute vec3 aMorphB;
        attribute vec3 aScatter;
        attribute float aRand;
        attribute float aHeight;

        uniform float uTime;
        uniform float uHeightScale;
        uniform float uMirror;
        uniform float uOpacity;
        uniform float uMorph;
        uniform float uExpansion;
        uniform float uShapeSize;
        uniform float uDiskAppear;
        uniform float uFormTree;
        uniform float uTextWarm;
        uniform float uTextSparkle;

        varying vec3 vC;
        varying float vA;

        void main() {
          // 旋转中的水平星云盘
          float diskSpin = uTime * 1.45;
          float dcs = cos(diskSpin), dsn = sin(diskSpin);
          vec3 diskPos = aDisk;
          diskPos.xz = mat2(dcs, -dsn, dsn, dcs) * diskPos.xz;
          // 从树顶光点向外炸散展开成星盘
          vec3 origin = vec3(0.0, 5.2, 0.0);
          vec3 stageDisk = mix(origin, diskPos, uDiskAppear);

          // 自底向上逐层收拢聚成松树
          float layerK = clamp((uFormTree * 1.28 - aHeight * 0.85 - aRand * 0.12) / 0.30, 0.0, 1.0);
          float formEase = 1.0 - pow(1.0 - layerK, 3.0);

          vec3 treeTarget = mix(position, aMorphB, uMorph);
          vec3 base = mix(stageDisk, treeTarget, formEase);

          // 手势/滑块散开成不规则银河星云
          float e = clamp((uExpansion - aRand * 0.28) / 0.72, 0.0, 1.0);
          e = e * e * (3.0 - 2.0 * e);
          vec3 p = mix(base, aScatter, e);

          float swirl = sin(e * 3.14159265) * (0.8 + aRand * 1.1);
          if (swirl > 0.001) {
            float cs = cos(swirl), sn = sin(swirl);
            p.xz = mat2(cs, -sn, sn, cs) * p.xz;
          }

          float drift = mix(0.009, 0.085, e);
          p.x += sin(uTime * 0.55 + aPhase * 2.3) * drift;
          p.z += cos(uTime * 0.45 + aPhase * 1.9) * drift;
          if (e > 0.01) p.y += sin(uTime * 0.38 + aPhase * 1.4) * drift;

          float tw = 0.84 + 0.20 * sin(uTime * 1.5 + aPhase * 6.283 + p.y * 1.3);
          // 当粒子聚成 3D「Merry Christmas」时，随音乐产生横扫字母的温柔星光波纹与整体呼吸
          float textWave = 0.5 + 0.5 * sin(p.x * 0.55 - uTime * 2.1 + aPhase * 1.5);
          float textBreath = 1.0 + uTextWarm * 0.24 + uTextSparkle * textWave * 0.42;
          tw *= mix(1.0, textBreath, uMorph);

          if (uMirror > 0.5) {
            float dy = -abs(p.y) * 0.22 - 0.06;
            p.x += sin(uTime * 1.4 + dy * 2.4 + aPhase) * 0.12;
            p.y = dy;
          }

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;

          float dist = max(-mv.z, 0.1);
          // 严格限定树体粒子上限，避免近景或散开时胀成大透明方块；粒子字随音乐微幅呼吸
          float textSzMul = mix(1.0, 1.0 + uTextWarm * 0.12 + uTextSparkle * textWave * 0.10, uMorph);
          gl_PointSize = clamp(aSize * uShapeSize * textSzMul * uHeightScale / dist, 1.2, 10.5);

          // 底部逐层点亮扫过的微亮波纹
          float waveFlash = sin(layerK * 3.14159265) * 0.38 * (1.0 - step(0.99, layerK));
          float vis = max(uDiskAppear, max(e, uMorph));
          float a = vis * uOpacity;
          if (uMirror > 0.5) {
            a *= clamp(1.0 + p.y * 0.78, 0.0, 1.0) * 0.09 * formEase * (1.0 - e * 0.9) * (1.0 - uMorph * 0.9);
          }
          vA = a * tw;
          vC = uMirror > 0.5 ? aColor * vec3(0.45, 0.65, 0.88) : aColor * (1.0 + waveFlash);
        }
      `,
      fragmentShader: /* glsl */`
        varying vec3 vC; varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.48) discard;
          float core = smoothstep(0.48, 0.0, d);
          float a = pow(core, 2.1) * vA;
          // 对齐 baobaolong-art 原版外柔内锐钻石针尖光效
          vec3 c = vC * (0.35 + 1.45 * pow(core, 3.0));
          gl_FragColor = vec4(c, a);
          ${OUT_CHUNK}
        }
      `,
    });
  }

  const treeGeo = new THREE.BufferGeometry();
  treeGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  treeGeo.setAttribute('aColor', new THREE.BufferAttribute(pCol, 3));
  treeGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
  treeGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhase, 1));
  treeGeo.setAttribute('aDisk', new THREE.BufferAttribute(pDisk, 3));
  treeGeo.setAttribute('aMorphB', new THREE.BufferAttribute(pMorphB, 3));
  treeGeo.setAttribute('aScatter', new THREE.BufferAttribute(pScatter, 3));
  treeGeo.setAttribute('aRand', new THREE.BufferAttribute(pRand, 1));
  treeGeo.setAttribute('aHeight', new THREE.BufferAttribute(pHeight, 1));
  treeGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3.4, 0), 18);

  const treePoints = new THREE.Points(treeGeo, makeTreeMaterial(false));
  treePoints.frustumCulled = false;
  treePoints.renderOrder = 20;
  world.add(treePoints);

  const morphBAttr = treeGeo.attributes.aMorphB;

  /* ============================================================
     4. 柔和宽发光螺旋缎带（嵌在松枝外缘，自底向上缠绕扫亮）
     ============================================================ */
  const RIB_SEGS = q.mobile ? 180 : 420;
  const ribCurvePts = [];
  for (let i = 0; i <= RIB_SEGS; i++) {
    const hv = i / RIB_SEGS;
    const r = TREE_R * Math.pow(1 - hv, 0.85) * 1.02 + 0.02;
    const a = hv * 5.0 * Math.PI * 2 + 0.5;
    const y = 0.64 + hv * (TREE_H - 0.78);
    ribCurvePts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }

  function buildSmoothRibbon(halfWidth) {
    const verts = new Float32Array(RIB_SEGS * 6 * 3);
    const uvs = new Float32Array(RIB_SEGS * 6 * 2);
    const up = new THREE.Vector3(0, 1, 0);
    const tan = new THREE.Vector3();
    const perp = new THREE.Vector3();
    for (let s = 0; s < RIB_SEGS; s++) {
      const p0 = ribCurvePts[s];
      const p1 = ribCurvePts[s + 1];
      tan.copy(p1).sub(p0).normalize();
      perp.crossVectors(tan, up).normalize();
      const side = new THREE.Vector3().crossVectors(perp, tan).normalize().multiplyScalar(halfWidth);

      const i = s * 18;
      const u = s * 12;
      const u0 = s / RIB_SEGS;
      const u1 = (s + 1) / RIB_SEGS;

      verts[i + 0] = p0.x - side.x; verts[i + 1] = p0.y - side.y; verts[i + 2] = p0.z - side.z;
      verts[i + 3] = p0.x + side.x; verts[i + 4] = p0.y + side.y; verts[i + 5] = p0.z + side.z;
      verts[i + 6] = p1.x - side.x; verts[i + 7] = p1.y - side.y; verts[i + 8] = p1.z - side.z;
      verts[i + 9] = p0.x + side.x; verts[i + 10] = p0.y + side.y; verts[i + 11] = p0.z + side.z;
      verts[i + 12] = p1.x + side.x; verts[i + 13] = p1.y + side.y; verts[i + 14] = p1.z + side.z;
      verts[i + 15] = p1.x - side.x; verts[i + 16] = p1.y - side.y; verts[i + 17] = p1.z - side.z;

      uvs[u + 0] = u0; uvs[u + 1] = 0; uvs[u + 2] = u0; uvs[u + 3] = 1;
      uvs[u + 4] = u1; uvs[u + 5] = 0; uvs[u + 6] = u0; uvs[u + 7] = 1;
      uvs[u + 8] = u1; uvs[u + 9] = 1; uvs[u + 10] = u1; uvs[u + 11] = 0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    return geo;
  }

  const ribbonMat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uProgress: { value: 0 }, uOpacity: { value: 1 }, uTime: { value: 0 } },
    vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uProgress; uniform float uOpacity; uniform float uTime; varying vec2 vUv;
      void main() {
        if (vUv.x > uProgress) discard;
        float d = abs(vUv.y - 0.5) * 2.0;
        float glow = pow(clamp(1.0 - d, 0.0, 1.0), 2.0);
        float headFade = smoothstep(uProgress, max(0.0, uProgress - 0.06), vUv.x);
        float tipTaper = smoothstep(1.0, 0.88, vUv.x);
        float shimmer = 0.88 + 0.12 * sin(vUv.x * 26.0 - uTime * 2.2);
        vec3 col = mix(vec3(0.42, 0.78, 1.0), vec3(0.96, 0.99, 1.0), pow(glow, 1.8));
        gl_FragColor = vec4(col * 1.02 * shimmer, glow * headFade * tipTaper * uOpacity * 0.56);
        ${OUT_CHUNK}
      }
    `,
  });
  const ribbonMesh = new THREE.Mesh(buildSmoothRibbon(0.145), ribbonMat);
  ribbonMesh.frustumCulled = false;
  ribbonMesh.renderOrder = 28;
  world.add(ribbonMesh);

  /* ============================================================
     5. 加回 26 颗节日发光小彩球/小灯泡（点缀红/金/冰蓝，提节日气氛）
     ============================================================ */
  const baubleGeo = new THREE.SphereGeometry(0.095, q.mobile ? 10 : 16, q.mobile ? 8 : 12);
  const baubleColors = [
    { base: '#ff2846', emissive: '#ff3b58' },
    { base: '#ffbe44', emissive: '#ffd272' },
    { base: '#38c0ff', emissive: '#70d8ff' },
    { base: '#ff2846', emissive: '#ff3b58' },
    { base: '#76d8ff', emissive: '#a8e8ff' },
    { base: '#ffbe44', emissive: '#ffd272' },
  ];
  const baubles = [];
  for (let i = 0; i < 26; i++) {
    const hv = 0.08 + (i / 26) * 0.80;
    const a = i * 2.399963 + 1.1;
    const r = TREE_R * Math.pow(1 - hv, 0.85) * rand(0.92, 1.06);
    const y = 0.86 + hv * (TREE_H - 1.02) + rand(-0.08, 0.08);
    const cfg = baubleColors[i % baubleColors.length];

    const g = new THREE.Group();
    g.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    const mesh = new THREE.Mesh(baubleGeo, q.mobile
      ? new THREE.MeshStandardMaterial({
          color: new THREE.Color(cfg.base),
          emissive: new THREE.Color(cfg.emissive),
          emissiveIntensity: 1.25,
          metalness: 0.15,
          roughness: 0.35,
        })
      : new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(cfg.base),
          emissive: new THREE.Color(cfg.emissive),
          emissiveIntensity: 1.35,
          metalness: 0.14,
          roughness: 0.28,
          clearcoat: 0.75,
          clearcoatRoughness: 0.1,
        }));
    g.add(mesh);

    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: new THREE.Color(cfg.emissive), blending: THREE.AdditiveBlending,
      transparent: true, opacity: 0.70, depthWrite: false,
    }));
    glow.scale.setScalar(0.58);
    g.add(glow);

    g.scale.setScalar(0.001);
    world.add(g);
    baubles.push({
      group: g,
      start: 3.45 + (i / 26) * 0.85,
      mesh,
      glow,
      phase: Math.random() * 6.283,
    });
  }

  /* ============================================================
     6. 树上 6 个可拆冰晶礼盒 + 飘雪层
     ============================================================ */
  const giftProps = createGiftProps({ anchors: branchAnchors(6), glowTex });
  world.add(giftProps.group);

  const snow = snowPoints(q.snow);
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snow.positions, 3));
  snowGeo.setAttribute('aSpeed', new THREE.BufferAttribute(snow.speed, 1));
  const snowSize = new Float32Array(q.snow);
  const snowSeed = new Float32Array(q.snow);
  for (let i = 0; i < q.snow; i++) {
    snowSize[i] = 1.15 + Math.random() * 2.1;
    snowSeed[i] = Math.random();
  }
  snowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSize, 1));
  snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(snowSeed, 1));
  const snowUniforms = {
    uTime: { value: 0 },
    uPR: { value: renderer.getPixelRatio() },
    uSize: { value: 1 },
    uColor: { value: new THREE.Color('#ebf5ff') },
  };
  const snowPts = new THREE.Points(
    snowGeo,
    new THREE.ShaderMaterial({
      uniforms: snowUniforms, vertexShader: SNOW_VERT, fragmentShader: SNOW_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    })
  );
  snowPts.frustumCulled = false;
  snowPts.renderOrder = 25;
  scene.add(snowPts);

  /* ============================================================
     6b. 圣诞零点彩蛋：3D 垂柳星尘烟花礼花（平时隐藏零开销，零点触发连放 18 秒）
     ============================================================ */
  const FW_SHELLS = [
    { at: 0.15, x: -3.6, y: 6.2, z: -2.2, col: [1.0, 0.88, 0.56], r: 2.3 }, // 香槟金
    { at: 1.35, x:  3.8, y: 6.6, z: -2.6, col: [0.62, 0.86, 1.0], r: 2.4 }, // 冰蓝
    { at: 2.75, x:  0.4, y: 7.4, z: -3.2, col: [1.0, 0.98, 1.0],  r: 2.6 }, // 纯钻白
    { at: 4.30, x: -4.2, y: 5.4, z: -1.8, col: [1.0, 0.52, 0.64], r: 2.2 }, // 节日暖红
    { at: 6.00, x:  4.1, y: 5.9, z: -2.0, col: [1.0, 0.86, 0.54], r: 2.5 }, // 香槟金
    { at: 7.80, x: -2.4, y: 7.1, z: -2.8, col: [0.68, 0.90, 1.0], r: 2.4 }, // 冰蓝
    { at: 9.60, x:  3.2, y: 6.8, z: -2.4, col: [1.0, 0.54, 0.66], r: 2.5 }, // 暖红
    { at: 11.4, x: -3.5, y: 6.3, z: -2.2, col: [1.0, 0.90, 0.60], r: 2.6 }, // 香槟金
    { at: 13.2, x:  2.6, y: 7.3, z: -3.0, col: [1.0, 0.98, 1.0],  r: 2.7 }, // 钻白压轴
    { at: 14.8, x: -0.6, y: 6.9, z: -2.6, col: [0.72, 0.92, 1.0], r: 2.8 }, // 冰蓝收尾
  ];
  const PER_SHELL = q.mobile ? 56 : 110;
  const FW_N = FW_SHELLS.length * PER_SHELL;
  const fwOrig = new Float32Array(FW_N * 3);
  const fwVel = new Float32Array(FW_N * 3);
  const fwCol = new Float32Array(FW_N * 3);
  const fwDelay = new Float32Array(FW_N);
  const fwSize = new Float32Array(FW_N);
  const fwSeed = new Float32Array(FW_N);

  for (let sIdx = 0; sIdx < FW_SHELLS.length; sIdx++) {
    const sh = FW_SHELLS[sIdx];
    for (let j = 0; j < PER_SHELL; j++) {
      const i = sIdx * PER_SHELL + j;
      // 均匀球面爆开方向 + 轻微层次感速度分布
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const spd = sh.r * (0.45 + 0.65 * Math.pow(Math.random(), 0.45));

      fwOrig[i * 3 + 0] = sh.x;
      fwOrig[i * 3 + 1] = sh.y;
      fwOrig[i * 3 + 2] = sh.z;

      fwVel[i * 3 + 0] = Math.sin(phi) * Math.cos(theta) * spd;
      fwVel[i * 3 + 1] = Math.cos(phi) * spd;
      fwVel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * spd * 0.7;

      const mixW = Math.random() < 0.25 ? 0.6 : 0.0;
      fwCol[i * 3 + 0] = lerp(sh.col[0], 1.0, mixW);
      fwCol[i * 3 + 1] = lerp(sh.col[1], 1.0, mixW);
      fwCol[i * 3 + 2] = lerp(sh.col[2], 1.0, mixW);

      fwDelay[i] = sh.at;
      fwSize[i] = rand(0.042, 0.088);
      fwSeed[i] = Math.random();
    }
  }

  const fwGeo = new THREE.BufferGeometry();
  fwGeo.setAttribute('position', new THREE.BufferAttribute(fwOrig, 3));
  fwGeo.setAttribute('aVel', new THREE.BufferAttribute(fwVel, 3));
  fwGeo.setAttribute('aColor', new THREE.BufferAttribute(fwCol, 3));
  fwGeo.setAttribute('aDelay', new THREE.BufferAttribute(fwDelay, 1));
  fwGeo.setAttribute('aSize', new THREE.BufferAttribute(fwSize, 1));
  fwGeo.setAttribute('aSeed', new THREE.BufferAttribute(fwSeed, 1));

  const fwUniforms = {
    uCelebT: { value: -1 },
    uHeightScale: { value: 900 },
  };
  const fwMat = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: fwUniforms,
    vertexShader: /* glsl */`
      attribute vec3 aVel;
      attribute vec3 aColor;
      attribute float aDelay;
      attribute float aSize;
      attribute float aSeed;
      uniform float uCelebT;
      uniform float uHeightScale;
      varying vec3 vC;
      varying float vA;
      void main() {
        float age = uCelebT - aDelay;
        float life = 3.2;
        if (age < 0.0 || age > life) {
          vA = 0.0;
          gl_PointSize = 0.0;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        // 空气阻力减速 + 温柔重力垂柳下坠
        float drag = (1.0 - exp(-age * 1.45)) / 1.45;
        vec3 p = position + aVel * drag;
        p.y -= 0.42 * age * age;

        float fadeIn = smoothstep(0.0, 0.12, age);
        float fadeOut = pow(1.0 - age / life, 1.65);
        float tw = 0.65 + 0.35 * sin(age * (10.0 + aSeed * 8.0) + aSeed * 6.283);
        vA = fadeIn * fadeOut * tw;
        vC = aColor * (1.05 + 0.35 * fadeIn);

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * uHeightScale / max(-mv.z, 0.1), 1.5, 11.5);
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vC;
      varying float vA;
      void main() {
        if (vA <= 0.01) discard;
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.48) discard;
        float core = smoothstep(0.48, 0.0, d);
        gl_FragColor = vec4(vC * (0.45 + 1.35 * pow(core, 2.8)), pow(core, 2.0) * vA);
      }
    `,
  });
  const fwPts = new THREE.Points(fwGeo, fwMat);
  fwPts.frustumCulled = false;
  fwPts.visible = false;
  fwPts.renderOrder = 26;
  scene.add(fwPts);

  /* ============================================================
     7. 后期辉光（16 位 HalfFloatType 彻底消除 8 位色带圈 + HighPass 软限幅 1.35 彻底消除 32x32 过曝方块）
     ============================================================ */
  const bloomScale = q.mobile ? 0.5 : 1.0;
  const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
    type: THREE.HalfFloatType,
    samples: q.mobile ? 0 : 4,
  });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(pixelRatio());
  composer.setSize(window.innerWidth, window.innerHeight);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.round(window.innerWidth * bloomScale), Math.round(window.innerHeight * bloomScale)),
    0.58, 0.52, 0.86
  );
  // Fade the finite blur kernel to near zero at its edge, avoiding square halos.
  for (const material of bloomPass.separableBlurMaterials) {
    const radius = material.defines.KERNEL_RADIUS;
    const sigma = radius / 3;
    for (let i = 0; i < radius; i++) {
      material.uniforms.gaussianCoefficients.value[i] = Math.exp(-0.5 * i * i / (sigma * sigma));
    }
  }
  // 还原 baobaolong-art 原版 (0.58, 0.52, 0.86) 清透克制光晕，同时锁住 Alpha<=1 与极端尖峰<=1.65 防 32x32 方块
  if (bloomPass.highPassUniforms && bloomPass.highPassUniforms.smoothWidth) {
    bloomPass.highPassUniforms.smoothWidth.value = 0.12;
  }
  if (bloomPass.materialHighPassFilter && bloomPass.materialHighPassFilter.fragmentShader) {
    bloomPass.materialHighPassFilter.fragmentShader = bloomPass.materialHighPassFilter.fragmentShader.replace(
      /vec4\s+texel\s*=\s*texture2D\s*\([^;]+;/,
      '$& texel = clamp( texel, vec4( 0.0 ), vec4( 1.65, 1.65, 1.65, 1.0 ) );'
    );
    bloomPass.materialHighPassFilter.needsUpdate = true;
  }
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  /* ============================================================
     8. 状态、交互与 5 步连贯时间轴（~5.0s 一气呵成）
     ============================================================ */
  const p0 = PALETTES[0];
  const state = {
    shape: 'tree',
    text: '',
    bloomMul: 1,
    palette: p0,
    targetExpansion: 0,
    targetSpin: 0,
    spin: 0,
    spinVel: 0,
    audioWarm: 0,
    audioSparkle: 0,
    targetScale: 1,
    scale: 1,
    targetMorph: 0,
    morphTextReady: '',
    isNarrow: window.innerWidth / window.innerHeight < 0.85,
    targetOffsetX: 1.95,
    centered: false,
    giftShift: false,
    hoveredGift: -1,
    quality: q,
  };

  let T = 0;
  const qs = new URLSearchParams(location.search);
  const seekT = qs.has('t') ? parseFloat(qs.get('t')) : null;
  const frozen = seekT !== null && isFinite(seekT);
  if (frozen) T = Math.max(0, seekT);

  // 电影感开场机位：从微低左侧舒展推升至正中大景深，完整容纳螺旋、星盘、礼盒与树顶爱心
  const camFrom = new THREE.Vector3(-1.45, 2.85, 16.4);
  const camTo = new THREE.Vector3(0, 3.92, 13.7);
  const pointer = { x: 0, y: 0 };
  const pointerSm = { x: 0, y: 0 };
  window.addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / window.innerWidth - 0.5) * 2;
    pointer.y = (e.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });

  function computeHeightScale() {
    const fovRad = THREE.MathUtils.degToRad(camera.fov);
    return renderer.domElement.height / (2 * Math.tan(fovRad / 2));
  }

  function computeOffsetX() {
    const wide = window.innerWidth / window.innerHeight >= 1.35;
    if (!wide) return 0;
    if (state.giftShift) return -1.35; // 拆礼盒时树优雅左移，给右侧无框星光信让出大片星空
    if (state.centered) return 0;
    return 1.95;
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const narrow = w / h < 0.85;
    const pr = pixelRatio();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
    const bloomRatio = Math.min(pr, bloomScale);
    bloomPass.setSize(Math.round(w * bloomRatio), Math.round(h * bloomRatio));
    scene.traverse(object => {
      const uniforms = object.material?.uniforms;
      if (uniforms?.uPR) uniforms.uPR.value = pr;
      if (uniforms?.uPixelRatio) uniforms.uPixelRatio.value = pr;
    });
    const hs = computeHeightScale() * (q.mobile ? 1.18 : 1.0);
    sharedTreeUniforms.uHeightScale.value = hs;
    if (heartVisual.userData.heartMat) {
      heartVisual.userData.heartMat.uniforms.uHeightScale.value = hs;
    }
    basePedestal.setHeightScale(hs);
    fwUniforms.uHeightScale.value = hs;
    snowUniforms.uSize.value = Math.min(1.22, Math.max(0.65, w / 1280));
    const wasNarrow = state.isNarrow;
    state.isNarrow = narrow;
    if (wasNarrow !== narrow) state.morphTextReady = '';
    state.targetOffsetX = computeOffsetX();
    if (frozen) world.position.x = state.targetOffsetX;
    // 手机竖屏拉远镜头至 22.4，留足四周呼吸感且避免顶部文字压住树顶爱心
    camTo.z = narrow ? 22.4 : 13.7;
    camFrom.z = narrow ? 25.0 : 16.4;
    camTo.y = narrow ? 4.35 : 3.92;
  }

  function replay() {
    T = 0;
    giftProps.reset();
    baubles.forEach((b) => b.group.scale.setScalar(0.001));
    topGroup.scale.setScalar(0.001);
  }

  function morphTo(name, text) {
    if (T < 5.2) T = 5.6;
    const label = text || 'Merry Christmas';
    const layoutKey = `${label}|${state.isNarrow ? '2L' : '1L'}`;
    if (name === 'text' && state.morphTextReady !== layoutKey) {
      // 竖屏自动双行（Merry / Christmas）饱满占满 88% 屏宽；横屏单行 9.8 稳落右侧不撞左侧文字
      const opts = state.isNarrow
        ? { maxWidth: 7.4, maxHeight: 5.4, centerY: 3.75, twoLine: true }
        : { maxWidth: 9.8, maxHeight: 4.8, centerY: 3.75, twoLine: false };
      const target = textPoints(P_COUNT, label, opts);
      morphBAttr.array.set(target);
      morphBAttr.needsUpdate = true;
      state.morphTextReady = layoutKey;
    }
    state.shape = name;
    state.text = label;
    state.targetMorph = name === 'text' ? 1 : 0;
    // 切换成祝福文字时若当前处于散开星云态，自动同步丝滑聚拢成字，过渡自然不断层
    if (name === 'text') state.targetExpansion = 0;
  }

  /* ---- 礼盒聚焦拆开 ---- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmpV = new THREE.Vector3();
  let focus = null;
  const focusLamp = new THREE.PointLight(0xdceeff, 0, 14, 2);
  scene.add(focusLamp);

  function pickGift(nx, ny) {
    ndc.set(nx, ny);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(giftProps.gifts, true)[0];
    if (!hit) return -1;
    let o = hit.object;
    while (o && o.userData.index === undefined) o = o.parent;
    return o ? o.userData.index : -1;
  }

  function focusGift(i) {
    const gift = giftProps.gifts.find((g) => g.userData.index === i);
    if (!gift || focus) return false;
    focus = {
      gift, parent: gift.parent,
      home: gift.position.clone(), homeQ: gift.quaternion.clone(), homeS: gift.scale.x,
    };
    scene.attach(gift);
    focusLamp.intensity = 3.2;
    state.giftShift = true;
    state.targetOffsetX = computeOffsetX();
    return true;
  }

  function blurGift() {
    if (!focus) return;
    const { gift, parent, home, homeQ, homeS } = focus;
    parent.attach(gift);
    gift.position.copy(home);
    gift.quaternion.copy(homeQ);
    gift.scale.setScalar(homeS);
    if (gift.userData.lid) {
      gift.userData.lid.position.y = 0;
      gift.userData.lid.rotation.set(0, 0, 0);
    }
    if (gift.userData.halo) {
      gift.userData.halo.material.opacity = gift.userData.haloBaseOpacity ?? 0.12;
    }
    if (gift.userData.innerGlow) {
      gift.userData.innerGlow.material.opacity = 0;
    }
    focus = null;
    focusLamp.intensity = 0;
    state.giftShift = false;
    state.targetOffsetX = computeOffsetX();
  }

  function stepFocus(dt, t) {
    if (!focus) return;
    const g = focus.gift;
    camera.getWorldDirection(tmpV);
    // 宽屏时礼盒轻盈悬在右侧祝福抬头上方，以 3/4 立体侧角悬浮展示，避免呆板正方过曝
    const wide = window.innerWidth / window.innerHeight >= 1.35;
    const bob = Math.sin(t * 1.9) * 0.045;
    const tx = camera.position.x + tmpV.x * 7.4 + (wide ? 2.15 : 0);
    const ty = camera.position.y + tmpV.y * 7.4 + (wide ? 1.15 : 1.25) + bob;
    const tz = camera.position.z + tmpV.z * 7.4;
    const k = damp(5.2, dt);
    g.position.lerp(tmpV.set(tx, ty, tz), k);
    g.scale.setScalar(lerp(g.scale.x, 1.28, k));
    g.lookAt(camera.position);
    g.rotateY(0.44 + Math.sin(t * 0.75) * 0.08);
    g.rotateX(0.18);
    // 侧上方 3/4 柔和轮廓光，拉出礼盒折面明暗层次，不打正面刺眼白光
    focusLamp.position.set(g.position.x - 1.6, g.position.y + 1.8, g.position.z + 2.2);
    const lid = g.userData.lid;
    const lk = damp(3.6, dt);
    if (lid) {
      lid.position.y = lerp(lid.position.y, 0.22, lk);
      lid.rotation.x = lerp(lid.rotation.x, -0.46, lk);
    }
    if (g.userData.halo) {
      g.userData.halo.material.opacity = lerp(g.userData.halo.material.opacity, 0.04, lk);
    }
    if (g.userData.innerGlow) {
      g.userData.innerGlow.material.opacity = lerp(g.userData.innerGlow.material.opacity, 0.42, lk);
    }
  }

  /* ============================================================
     9. 主渲染循环（1:1 复刻第三条 5 步连贯走向，5 秒一气呵成）
     ============================================================ */
  const clock = new THREE.Clock();
  let raf = 0;
  let lastFrameMs = 0;
  let sampleStart = 0;
  let sampleFrames = 0;
  let slowWindows = 0;
  let stopped = false;
  const warmupStart = performance.now();
  let smoothDt = 1 / 60;
  let celebActive = false;
  let celebTime = 0;

  function startCelebration() {
    celebActive = true;
    celebTime = 0;
    fwPts.visible = true;
    fwUniforms.uCelebT.value = 0;
  }

  function frame(now = performance.now()) {
    if (stopped || document.hidden) return;
    raf = requestAnimationFrame(frame);
    const interval = 1000 / 60;
    const elapsed = now - lastFrameMs;
    if (lastFrameMs && elapsed < interval - 0.75) return;
    lastFrameMs = now - (elapsed >= interval ? elapsed % interval : 0);
    if (!sampleStart) sampleStart = now;
    sampleFrames++;
    if (now - sampleStart >= 2000) {
      const fps = sampleFrames * 1000 / (now - sampleStart);
      if (window.christmasStatus) window.christmasStatus.render = {
        fps: Math.round(fps), pixelRatio: Number(renderer.getPixelRatio().toFixed(2)),
        width: canvas.width, height: canvas.height, particles: P_COUNT,
        geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
        programs: renderer.info.programs.length,
      };
      // Require sustained slow rendering after shader/entrance warm-up before reducing resolution.
      if (!q.mobile && now - warmupStart > 8000 && !frozen) {
        slowWindows = fps < 48 ? slowWindows + 1 : 0;
        if (slowWindows >= 2 && resolutionScale > 0.6) {
          resolutionScale = Math.max(0.6, resolutionScale - 0.1);
          resize();
          slowWindows = 0;
        }
      }
      sampleStart = now;
      sampleFrames = 0;
    }
    const rawDt = frozen ? 0 : Math.min(clock.getDelta(), 0.05);
    // 对帧间隔做轻度平滑，彻底过滤浏览器合成微抖动，让运镜和旋转如丝般连贯
    smoothDt = frozen ? 0 : lerp(smoothDt, rawDt, 0.28);
    const dt = smoothDt;
    T += dt;
    const t = T;

    const cp = easeInOutSine(clamp(t / 5.2, 0, 1));
    // 成树后叠加轻柔电影感呼吸运镜（缓慢弧线摇移 + 轻盈起伏 + 微推进），静置观赏更有生命力
    const idleW = easeInOutSine(clamp((t - 4.4) / 2.2, 0, 1)) * (focus ? 0.18 : 1.0);
    const driftX = Math.sin(t * 0.21) * 1.05 * idleW;
    const driftY = Math.sin(t * 0.16) * 0.34 * idleW;
    const driftZ = Math.cos(t * 0.14) * 0.52 * idleW;
    const ptrK = damp(3.0, dt);
    pointerSm.x += (pointer.x - pointerSm.x) * ptrK;
    pointerSm.y += (pointer.y - pointerSm.y) * ptrK;
    camera.position.set(
      lerp(camFrom.x, camTo.x, cp) + driftX + pointerSm.x * 0.65,
      lerp(camFrom.y, camTo.y, cp) + driftY - pointerSm.y * 0.35,
      lerp(camFrom.z, camTo.z, cp) + driftZ
    );
    // 竖屏将视点略微抬高至 4.55（让圣诞树在屏幕中下区舒展呈现，顶部给文字留足干净星空）
    const lookY = state.isNarrow ? lerp(4.15, 4.55, cp) : lerp(3.45, 3.78, cp);
    camera.lookAt(0, lookY, 0);

    // 双向对称、随时可打断的「树 ↔ 祝福文字」丝滑阻尼过渡（帧率无关，60/90/120Hz 一致手感）
    const mCur = sharedTreeUniforms.uMorph.value;
    const mNext = mCur + (state.targetMorph - mCur) * damp(3.8, dt);
    sharedTreeUniforms.uMorph.value = Math.abs(state.targetMorph - mNext) < 0.0005 ? state.targetMorph : mNext;
    sharedTreeUniforms.uShapeSize.value = lerp(1.0, 0.85, sharedTreeUniforms.uMorph.value);
    state.bloomMul = lerp(1.0, 0.65, sharedTreeUniforms.uMorph.value);

    sharedTreeUniforms.uExpansion.value += (state.targetExpansion - sharedTreeUniforms.uExpansion.value) * damp(4.5, dt);
    const exp = sharedTreeUniforms.uExpansion.value;
    const hideProps = clamp(Math.max(exp, sharedTreeUniforms.uMorph.value), 0, 1);
    const visMul = 1 - hideProps;

    // 惯性甩动角速度平滑阻尼衰减（快滑松手或快速挥手后丝滑滑行回稳）
    if (Math.abs(state.spinVel) > 0.002) {
      state.targetSpin += state.spinVel * dt;
      state.spinVel *= Math.exp(-2.35 * dt);
    } else {
      state.spinVel = 0;
    }
    state.spin += (state.targetSpin - state.spin) * damp(4.6, dt);
    const autoSpin = t > 4.2 ? (t - 4.2) * 0.065 : 0;
    // 变成文字时自动平滑回正朝向镜头，变回树时顺滑恢复优雅自转
    const treeRot = state.spin + autoSpin;
    const textRot = Math.round(treeRot / (Math.PI * 2)) * (Math.PI * 2);
    world.rotation.y = lerp(treeRot, textRot, sharedTreeUniforms.uMorph.value);
    // 音乐温柔呼吸权重：树体状态与 3D 粒子 Merry Christmas 状态分别独立呼吸，拆礼盒时让路
    const musicActive = (t > 4.9 && !focus) ? clamp((visMul - 0.65) / 0.35, 0, 1) : 0;
    const textMusicActive = (t > 4.9 && !focus) ? sharedTreeUniforms.uMorph.value * (1 - exp) : 0;
    const mWarm = state.audioWarm * musicActive;
    const mSparkle = state.audioSparkle * musicActive;
    const tWarm = state.audioWarm * textMusicActive;
    const tSparkle = state.audioSparkle * textMusicActive;
    sharedTreeUniforms.uTextWarm.value = tWarm;
    sharedTreeUniforms.uTextSparkle.value = tSparkle;

    state.scale += (state.targetScale - state.scale) * damp(3.6, dt);
    // 3D 粒子 Merry Christmas 随音乐乐句整体做极优雅的 2.6% 呼吸缩放
    world.scale.setScalar(state.scale * (1 + tWarm * 0.026));
    world.position.x += (state.targetOffsetX - world.position.x) * damp(4.2, dt);

    // 步 1-2 (0.35~1.75s)：光点从礼盒飞出，拉出细亮螺旋线冲顶
    const spiralP = clamp((t - 0.35) / 1.40, 0, 1);
    const spiralFade = 1 - clamp((t - 1.75) / 0.45, 0, 1);
    if (spiralP > 0 && spiralFade > 0.01 && visMul > 0.1) {
      const idx = Math.min(INTRO_SEGS, Math.floor(spiralP * INTRO_SEGS));
      introGeo.setDrawRange(0, idx + 1);
      introLineMat.opacity = 0.88 * spiralFade * visMul;
      introLine.visible = true;
      leadOrb.position.copy(introPts[idx]);
      leadOrb.material.opacity = spiralFade * 0.95;
      leadOrb.visible = true;
    } else {
      introLine.visible = false;
      leadOrb.visible = false;
    }

    // 步 3 (1.60~2.45s)：炸散成水平旋转的扁平星云盘
    sharedTreeUniforms.uDiskAppear.value = easeOutCubic(clamp((t - 1.60) / 0.72, 0, 1));

    // 步 4 (2.35~4.05s)：星云盘自底向上收拢聚成 12 层锯齿毛绒松树
    sharedTreeUniforms.uFormTree.value = clamp((t - 2.35) / 1.70, 0, 1);

    // 步 5 (3.65~4.65s)：柔光螺旋宽缎带沿松枝缠绕扫亮（克制呼吸，拍照不糊光）
    const ribP = easeInOutSine(clamp((t - 3.65) / 1.05, 0, 1));
    ribbonMat.uniforms.uProgress.value = ribP;
    ribbonMat.uniforms.uOpacity.value = visMul * (0.96 + mWarm * 0.18);
    ribbonMat.uniforms.uTime.value = t;
    ribbonMesh.visible = ribP > 0.005 && visMul > 0.04;

    // 步 5b (4.25~4.95s)：树顶干净银白星尘镂空爱心浮现（细腻微呼吸）
    if (t > 4.25 && visMul > 0.06) {
      const tk = clamp((t - 4.25) / 0.70, 0, 1);
      const te = easeOutCubic(tk);
      const breathe = 1 + Math.sin(t * 1.8) * 0.02 + mWarm * 0.048;
      const hs = Math.max(0.001, te * breathe * visMul);
      topGroup.visible = true;
      topGroup.scale.setScalar(hs);
      topGroup.position.y = Y_TOP + Math.sin(t * 1.3) * 0.028 + mWarm * 0.038;
      topGroup.rotation.y = -world.rotation.y + Math.sin(t * 0.85) * 0.12;
      if (heartVisual.userData.heartMat) {
        heartVisual.userData.heartMat.uniforms.uScale.value = hs;
        heartVisual.userData.heartMat.uniforms.uOpacity.value = clamp(visMul * te * (0.96 + mSparkle * 0.14), 0, 1.12);
      }
      if (heartVisual.userData.heartHalo) {
        heartVisual.userData.heartHalo.material.opacity = (0.16 + mWarm * 0.07) * clamp((hs - 0.12) / 0.75, 0, 1);
      }
    } else {
      topGroup.visible = false;
      topGroup.scale.setScalar(0.001);
      if (heartVisual.userData.heartMat) {
        heartVisual.userData.heartMat.uniforms.uScale.value = 0.001;
        heartVisual.userData.heartMat.uniforms.uOpacity.value = 0;
      }
      if (heartVisual.userData.heartHalo) {
        heartVisual.userData.heartHalo.material.opacity = 0;
      }
    }

    // 26 颗节日发光小彩球随钢片琴/竖琴高音轻柔分批眨眼（清晰但不过曝）
    baubles.forEach((b) => {
      if (t < b.start || visMul <= 0.05) {
        b.group.scale.setScalar(0.001);
        b.group.visible = false;
        return;
      }
      b.group.visible = true;
      const k = clamp((t - b.start) / 0.45, 0, 1);
      const e = k >= 1 ? 1 : 1 - Math.pow(1 - k, 3) * Math.cos(k * 6.0) * 0.5;
      const wave = 0.5 + 0.5 * Math.sin(t * 2.4 + b.phase);
      const musicSpark = mSparkle * (0.35 + 0.65 * wave);
      b.group.scale.setScalar(Math.max(0.001, e * visMul * (1 + musicSpark * 0.16)));
      b.mesh.material.emissiveIntensity = 1.08 + 0.32 * Math.sin(t * 2.2 + b.phase) + musicSpark * 0.72;
      b.glow.material.opacity = 0.46 + 0.20 * Math.sin(t * 2.2 + b.phase) + musicSpark * 0.28;
    });

    basePedestal.update(t, visMul);
    giftProps.update(t, hideProps, focus ? -1 : state.hoveredGift);
    stepFocus(dt, t);

    // 零点 18 秒烟花彩蛋推进（播完后自动隐匿恢复零性能开销）
    if (celebActive) {
      celebTime += dt;
      fwUniforms.uCelebT.value = celebTime;
      if (celebTime > 18.6) {
        celebActive = false;
        fwPts.visible = false;
        fwUniforms.uCelebT.value = -1;
      }
    }

    // GPU 驱动飘雪，零 CPU 循环开销
    snowUniforms.uTime.value = t;
    lakeUniforms.uTime.value = t;
    skyMat.uniforms.uTime.value = t;
    auroraUniforms.uTime.value = t;
    starFieldMat.uniforms.uTime.value = t;
    sharedTreeUniforms.uTime.value = t;
    if (composer) {
      // 整树与 3D 粒子 Merry Christmas 均随音乐克制微呼吸，清晰可见又绝不糊光
      const bloomMusic = mWarm * 0.08 + tWarm * 0.14;
      bloomPass.strength = (0.54 + bloomMusic) * q.bloom * state.bloomMul;
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  window.addEventListener('resize', resize, { passive: true });
  function visibilityChanged() {
    cancelAnimationFrame(raf);
    clock.stop();
    lastFrameMs = 0;
    sampleStart = 0;
    sampleFrames = 0;
    slowWindows = 0;
    if (!document.hidden && !stopped) {
      clock.start();
      smoothDt = 1 / 60;
      frame();
    }
  }
  document.addEventListener('visibilitychange', visibilityChanged);
  resize();
  frame();

  return {
    state,
    morphTo,
    replay,
    startCelebration,
    setTopMode,
    get topMode() { return topMode; },
    get time() { return T; },
    setPalette: () => {},
    setExpansion: (v) => { state.targetExpansion = clamp(v, 0, 1); },
    nudgeSpin: (d) => { state.targetSpin += d; },
    impulseSpin: (v) => { state.spinVel = clamp(state.spinVel + v, -7.5, 7.5); },
    stopSpinImpulse: () => { state.spinVel = 0; },
    setAudioEnergy: (warm, sparkle) => {
      state.audioWarm = clamp(warm, 0, 1);
      state.audioSparkle = clamp(sparkle, 0, 1);
    },
    setSpin: (v) => { state.targetSpin = v; state.spinVel = 0; },
    // 严格锁定美观缩放区间 [0.84, 1.18]，最远依然饱满、最近完整保留树顶爱心与底盒
    setScale: (v) => { state.targetScale = clamp(v, 0.84, 1.18); },
    setCentered: (v) => {
      state.centered = Boolean(v);
      state.targetOffsetX = computeOffsetX();
    },
    setHoverGift: (nx, ny) => {
      if (focus || sharedTreeUniforms.uExpansion.value > 0.15) {
        state.hoveredGift = -1;
        return false;
      }
      state.hoveredGift = pickGift(nx, ny);
      return state.hoveredGift >= 0;
    },
    resetView: () => {
      state.targetScale = 1;
      state.targetSpin = 0;
    },
    get expansion() { return sharedTreeUniforms.uExpansion.value; },
    pickGift,
    focusGift,
    blurGift,
    get focused() { return focus ? focus.gift.userData.index : -1; },
    giftCount: () => giftProps.gifts.length,
    snapshot() {
      if (composer) composer.render();
      else renderer.render(scene, camera);
      return renderer.domElement;
    },
    stop: () => {
      stopped = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', visibilityChanged);
      window.removeEventListener('resize', resize);
    },
  };
}

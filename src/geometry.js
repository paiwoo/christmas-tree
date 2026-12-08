/**
 * 形态辅助模块：统一对齐 1:1 复刻星尘树尺度（TREE_H = 6.8, TREE_R = 2.50）。
 * 提供：不规则银河星云散开坐标、祝福文字坐标、飘雪粒子、树上礼盒挂点。
 */

export const TREE = { height: 6.8, radius: 2.50, turns: 8.0, tiers: 9 };

const rand = (a, b) => a + Math.random() * (b - a);

export function gauss() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function treeRadius(h) {
  const t = Math.max(0, Math.min(1, h));
  return TREE.radius * Math.pow(1 - t, 0.92);
}

/**
 * 树上 6 个悬浮冰晶礼盒挂点：沿 9 层裙摆外缘错落分布（黄金角错开、高低有致）。
 */
export function branchAnchors(count = 6) {
  const picks = [];
  const golden = 2.39996323;
  for (let k = 0; k < count; k++) {
    const hv = 0.14 + (k / Math.max(count - 1, 1)) * 0.62;
    const tierLocal = (hv * 9) % 1;
    const skirt = 1 + 0.30 * Math.pow(1 - tierLocal, 2.2);
    const r = treeRadius(hv) * skirt * 0.98 + 0.14;
    const a = k * golden + 0.45;
    picks.push({
      x: Math.cos(a) * r,
      y: hv * TREE.height,
      z: Math.sin(a) * r,
      a,
    });
  }
  return picks;
}

/**
 * 散开态：不规则三维银河星云（3 条倾斜对数旋臂 + 6 个三维星云团块 + 远近自由星尘）。
 * 尺度对齐 6.8 高度的星尘树与 z≈15.6 相机距离，散开时自然铺满视野、有景深不规整。
 */
export function nebulaPoints(n, { inner = 0.9, outer = 9.2 } = {}) {
  const p = new Float32Array(n * 3);
  const centerY = TREE.height * 0.52;

  const clusters = [
    { x: -4.6, y: centerY + 1.8, z: -1.6, sx: 2.1, sy: 1.0, sz: 1.7 },
    { x:  4.2, y: centerY - 1.3, z:  1.9, sx: 2.3, sy: 1.1, sz: 1.5 },
    { x: -1.8, y: centerY - 1.9, z:  3.0, sx: 1.8, sy: 0.9, sz: 1.6 },
    { x:  2.6, y: centerY + 2.2, z: -2.8, sx: 1.9, sy: 1.1, sz: 1.8 },
    { x: -5.8, y: centerY - 0.4, z:  0.9, sx: 1.6, sy: 0.9, sz: 1.5 },
    { x:  5.9, y: centerY + 0.8, z: -1.2, sx: 1.7, sy: 1.0, sz: 1.4 },
  ];

  const tiltX = 0.42;
  const tiltZ = -0.25;
  const cx = Math.cos(tiltX), sx = Math.sin(tiltX);
  const cz = Math.cos(tiltZ), sz = Math.sin(tiltZ);

  const nArms = Math.round(n * 0.55);
  const nClusters = Math.round(n * 0.30);

  for (let k = 0, i = 0; k < n; k++) {
    let x, y, z;
    if (k < nArms) {
      const arm = k % 3;
      const u = Math.pow(Math.random(), 0.72);
      const r = inner + u * (outer - inner);
      const a = r * 0.72 + (arm / 3) * Math.PI * 2 + gauss() * (0.28 + u * 0.44);
      const spreadR = gauss() * (0.30 + u * 0.95);
      const lx = Math.cos(a) * (r + spreadR);
      const lz = Math.sin(a) * (r + spreadR) * 0.80;
      const ly = gauss() * (0.42 + u * 1.05) + Math.sin(r * 0.85 + arm) * 0.48;

      const y1 = ly * cx - lz * sx;
      const z1 = ly * sx + lz * cx;
      x = lx * cz - y1 * sz;
      y = lx * sz + y1 * cz + centerY;
      z = z1;
    } else if (k < nArms + nClusters) {
      const cl = clusters[k % clusters.length];
      x = cl.x + gauss() * cl.sx;
      y = cl.y + gauss() * cl.sy;
      z = cl.z + gauss() * cl.sz;
    } else {
      const r = rand(1.6, outer * 1.25);
      const a = Math.random() * Math.PI * 2;
      const b = Math.acos(rand(-1, 1));
      x = r * Math.sin(b) * Math.cos(a) * 1.25;
      y = r * Math.cos(b) * 0.66 + centerY + rand(-0.9, 0.9);
      z = r * Math.sin(b) * Math.sin(a) * 1.05;
    }
    p[i++] = x;
    p[i++] = y;
    p[i++] = z;
  }
  return p;
}

/**
 * 文字形态：2D canvas 采样，适配 6.8 高度树体的世界坐标尺度。
 */
export function textPoints(n, text, {
  maxWidth = 10.5,
  maxHeight = 5.2,
  perLine = 0,
  centerY = 3.55,
  twoLine = false,
} = {}) {
  const isLatin = /^[A-Za-z0-9\s.,!?'"&\-]+$/.test(text);
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d', { willReadFrequently: true });
  let width, height;

  if (isLatin) {
    const words = text.trim().split(/\s+/);
    if (twoLine && words.length >= 2) {
      const mid = Math.ceil(words.length / 2);
      const l1 = words.slice(0, mid).join(' ');
      const l2 = words.slice(mid).join(' ');
      // 紧贴字形裁切画布尺寸，让两行 Merry / Christmas 在竖屏手机上饱满大气不缩水
      width = 1040;
      height = 580;
      c.width = width;
      c.height = height;
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '400 235px "Great Vibes", Georgia, cursive';
      ctx.fillText(l1, width / 2, height * 0.28);
      ctx.fillText(l2, width / 2, height * 0.72);
    } else {
      width = 2048;
      height = 520;
      c.width = width;
      c.height = height;
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '400 220px "Great Vibes", Georgia, cursive';
      ctx.fillText(text, width / 2, height / 2 + 12);
    }
  } else {
    const chars = [...text];
    const per = perLine > 0 ? perLine : chars.length;
    const lines = [];
    for (let k = 0; k < chars.length; k += per) lines.push(chars.slice(k, k + per));
    const CELL = 260;
    const cols = Math.max(...lines.map((l) => l.length), 1);
    width = CELL * cols;
    height = CELL * lines.length;
    c.width = width;
    c.height = height;
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `400 ${CELL * 0.76}px ui-sans-serif, "PingFang SC", "Microsoft YaHei", sans-serif`;
    lines.forEach((l, k) => ctx.fillText(l.join(''), width / 2, CELL * (k + 0.5)));
  }

  const scale = Math.min(maxWidth / width, maxHeight / height);
  const data = ctx.getImageData(0, 0, width, height).data;
  const hits = [];
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (data[(y * width + x) * 4 + 3] > 128) hits.push(x, y);
    }
  }

  const p = new Float32Array(n * 3);
  if (!hits.length) return p;

  const count = hits.length / 2;
  for (let k = 0, i = 0; k < n; k++) {
    const h = (Math.random() * count) | 0;
    const x = hits[h * 2] + rand(-1, 1);
    const y = hits[h * 2 + 1] + rand(-1, 1);
    p[i++] = (x - width / 2) * scale;
    p[i++] = (height / 2 - y) * scale + centerY;
    p[i++] = rand(-0.26, 0.26);
  }
  return p;
}

/** 飘雪：独立的一层，轻盈缓慢下落，适配 15.6 相机视野 */
export function snowPoints(n, { spread = 22, top = 16 } = {}) {
  const p = new Float32Array(n * 3);
  const speed = new Float32Array(n);
  for (let k = 0, i = 0; k < n; k++) {
    p[i++] = rand(-spread, spread);
    p[i++] = rand(0.1, top);
    p[i++] = rand(-spread, spread);
    speed[k] = rand(0.28, 0.85);
  }
  return { positions: p, speed, top };
}

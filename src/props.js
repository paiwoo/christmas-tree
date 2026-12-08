import * as THREE from 'three';

/**
 * 精致前景件（克制光感版，向参考视频 3 的干净质感对齐）：
 * 1. 树底小巧精致的银白微光小礼盒 + 极克制的贴地微光（无大白光晕、无散落粒子圈）
 * 2. 默认树顶：干净立体的银白冰蓝星尘镂空爱心（无刺眼放射星芒）
 * 3. 可选树顶：克制版 3D 银白水晶星 / 发光小礼盒
 * 4. 树上 6 个可拆冰晶小礼盒（融入蓬松松枝外缘，保留点击/捏合拆礼与传图留言）
 */

const GIFT_THEMES = [
  { body: 0x2a405c, emissive: 0x16263b, ribbon: 0xecf5ff, ribGlow: 0x8cc2f0 },
  { body: 0x314968, emissive: 0x1a2c44, ribbon: 0xf2f8ff, ribGlow: 0x99ccfa },
  { body: 0x243852, emissive: 0x132236, ribbon: 0xe4f0fc, ribGlow: 0x7eb8e8 },
];

export function makeCrystalGift(size, theme, glowTex, haloScale = 1.6, haloOpacity = 0.12) {
  const g = new THREE.Group();
  const w = size;
  const h = size * 0.84;
  const d = size * 0.92;

  // 柔和缎面金属材质（去掉锐利 clearcoat 高光闪烁，配合 MSAA 抗锯齿边缘更平滑顺眼）
  const bodyMat = new THREE.MeshStandardMaterial({
    color: theme.body,
    emissive: theme.emissive,
    emissiveIntensity: 0.35,
    roughness: 0.42,
    metalness: 0.32,
  });

  const ribMat = new THREE.MeshStandardMaterial({
    color: theme.ribbon,
    emissive: theme.ribGlow,
    emissiveIntensity: 0.34,
    roughness: 0.30,
    metalness: 0.55,
  });

  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  box.position.y = h / 2;
  g.add(box);

  // 略微外凸 2.4% 彻底杜绝丝带与盒体表面的 z-fighting 杂纹
  const rw = w * 0.145;
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(rw, h * 1.008, d * 1.024), ribMat);
  b1.position.y = h / 2;
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.024, h * 1.008, rw), ribMat);
  b2.position.y = h / 2;
  g.add(b1, b2);

  // 盒内柔光核心：平时隐匿，掀盖时从盒口透出一缕清透星光
  const innerGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xbce2ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  innerGlow.position.y = h * 0.92;
  innerGlow.scale.setScalar(size * 1.35);
  g.add(innerGlow);

  const lidGroup = new THREE.Group();
  const lid = new THREE.Mesh(new THREE.BoxGeometry(w * 1.08, h * 0.19, d * 1.08), bodyMat);
  lid.position.y = h;
  const lidRib1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.098, h * 0.205, rw), ribMat);
  lidRib1.position.y = h;
  const lidRib2 = new THREE.Mesh(new THREE.BoxGeometry(rw, h * 0.205, d * 1.098), ribMat);
  lidRib2.position.y = h;
  lidGroup.add(lid, lidRib1, lidRib2);

  // 更圆润精致的缎带蝴蝶结 + 中心结扣
  const knot = new THREE.Mesh(new THREE.SphereGeometry(w * 0.068, 12, 10), ribMat);
  knot.position.set(0, h + h * 0.12, 0);
  lidGroup.add(knot);
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(w * 0.135, w * 0.032, 12, 24), ribMat);
    loop.position.set(s * w * 0.125, h + h * 0.16, 0);
    loop.rotation.z = s * 0.36;
    loop.rotation.y = s * 0.22;
    lidGroup.add(loop);
  }
  g.add(lidGroup);

  let halo = null;
  if (haloOpacity > 0.01) {
    halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0x9ad2ff,
        transparent: true,
        opacity: haloOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.position.y = h * 0.55;
    halo.scale.setScalar(size * haloScale);
    g.add(halo);
  }

  g.userData.lid = lidGroup;
  g.userData.box = box;
  g.userData.halo = halo;
  g.userData.haloBaseOpacity = haloOpacity;
  g.userData.innerGlow = innerGlow;
  g.userData.size = Math.max(w, h, d);
  return g;
}

/**
 * 树底精致前景小礼盒 + 极细腻水平星尘地毯（1:1 对齐高清参考图底部）：
 * 礼盒摆在树脚正前方（z = +0.58），清晰哑光银白盒体不发死白过曝，
 * 脚下用 3600 颗极细水平星尘微粒铺出向左右轻柔漫开的星尘光纹地毯。
 */
export function createBasePedestalGift(glowTex, { mobile = false, outChunk = '' } = {}) {
  const group = new THREE.Group();
  const theme = { body: 0x8ea2ba, emissive: 0x1a304d, ribbon: 0xd8ecff, ribGlow: 0x5ca8ee };
  const gift = makeCrystalGift(0.42, theme, glowTex, 1.5, 0.08);
  // 严格置于树体绝对旋转轴心 (0, 0.01, 0)，旋转时绝不偏心移位
  gift.position.set(0, 0.01, 0);
  gift.rotation.y = 0.28;
  group.add(gift);

  const softPool = new THREE.Mesh(
    new THREE.CircleGeometry(1.45, mobile ? 32 : 64),
    new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0x9ed4ff,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  softPool.rotation.x = -Math.PI / 2;
  softPool.position.set(0, 0.012, 0);
  group.add(softPool);

  // 水平星尘地毯（平板端精简至 1400 颗大幅降低填充率过绘）
  const FLOOR_N = mobile ? 1400 : 3600;
  const fPos = new Float32Array(FLOOR_N * 3);
  const fCol = new Float32Array(FLOOR_N * 3);
  const fSize = new Float32Array(FLOOR_N);

  for (let i = 0; i < FLOOR_N; i++) {
    let x, z, bright, sz;
    if (i < FLOOR_N * 0.42) {
      // 紧绕树底的 3 圈极细星尘光丝
      const ringIdx = i % 3;
      const baseR = 0.72 + ringIdx * 0.52;
      const a = Math.random() * Math.PI * 2;
      const r = baseR + (Math.random() - 0.5) * 0.14;
      x = Math.cos(a) * r * 1.15;
      z = Math.sin(a) * r * 0.88;
      bright = 0.72 - ringIdx * 0.14;
      sz = 0.015 + Math.random() * 0.016;
    } else {
      // 向左右宽阔漫开的细腻星尘地毯
      const a = Math.random() * Math.PI * 2;
      const r = 0.45 + Math.pow(Math.random(), 0.78) * 5.8;
      x = Math.cos(a) * r * 1.38;
      z = Math.sin(a) * r * 0.72;
      const fade = Math.max(0.08, 1 - r / 6.4);
      bright = (0.35 + Math.random() * 0.45) * fade;
      sz = 0.012 + Math.random() * 0.020;
    }
    fPos[i * 3 + 0] = x;
    fPos[i * 3 + 1] = 0.015 + Math.random() * 0.03;
    fPos[i * 3 + 2] = z;

    const isWhite = Math.random() < 0.55;
    fCol[i * 3 + 0] = (isWhite ? 0.92 : 0.58) * bright;
    fCol[i * 3 + 1] = (isWhite ? 0.97 : 0.84) * bright;
    fCol[i * 3 + 2] = 1.0 * bright;
    fSize[i] = sz;
  }

  const floorGeo = new THREE.BufferGeometry();
  floorGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  floorGeo.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
  floorGeo.setAttribute('aSize', new THREE.BufferAttribute(fSize, 1));
  const floorMat = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: { uHeightScale: { value: 900 }, uOpacity: { value: 1 } },
    vertexShader: /* glsl */`
      attribute vec3 color;
      attribute float aSize;
      uniform float uHeightScale;
      varying vec3 vC;
      void main() {
        vC = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * uHeightScale / max(-mv.z, 0.1), 1.0, 6.5);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uOpacity;
      varying vec3 vC;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.46) discard;
        float core = smoothstep(0.46, 0.0, d);
        gl_FragColor = vec4(vC * (0.65 + 0.65 * core), pow(core, 2.2) * 0.85 * uOpacity);
        ${outChunk}
      }
    `,
  });
  const floorPts = new THREE.Points(floorGeo, floorMat);
  floorPts.renderOrder = 16;
  group.add(floorPts);

  return {
    group,
    setHeightScale(hs) {
      floorMat.uniforms.uHeightScale.value = hs;
    },
    update(t, visMul = 1) {
      const pulse = 0.94 + 0.08 * Math.sin(t * 2.0);
      softPool.material.opacity = 0.26 * pulse * visMul;
      floorMat.uniforms.uOpacity.value = visMul;
      floorPts.rotation.y = t * 0.025;
      const openK = t > 0.05 && t < 1.05 ? Math.sin(Math.min(1, (t - 0.05) / 1.0) * Math.PI) : 0;
      if (gift.userData.lid) {
        gift.userData.lid.position.y = openK * 0.14;
        gift.userData.lid.rotation.x = -openK * 0.34;
      }
      group.visible = visMul > 0.04;
    },
  };
}

/**
 * 干净立体的银白冰蓝星尘镂空爱心（默认树顶，对齐第三条特写）：
 * 轮廓清晰锋利、内部轻盈星尘编织、克制发光、绝不糊成大白团。
 */
export function createParticleHeartTop(glowTex, { mobile = false, outChunk = '' } = {}) {
  const group = new THREE.Group();
  const COUNT = mobile ? 1200 : 2200;
  const pos = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const size = new Float32Array(COUNT);

  for (let i = 0; i < COUNT; i++) {
    const t = Math.random() * Math.PI * 2;
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);

    // 还原图 1 的蓬松发光星尘爱心：58% 饱满柔亮银白边缘 + 42% 通透冰蓝星尘内雾，颗粒均匀不炸粗珠
    const isOutline = Math.random() < 0.58;
    const radial = isOutline
      ? 0.95 + (Math.random() - 0.5) * 0.068
      : 0.28 + Math.pow(Math.random(), 0.7) * 0.68;
    const s = radial * 0.032;

    // 饱满的双面鼓起厚度，旋转时也是立体爱心
    const bulge = Math.sqrt(Math.max(0.02, 1 - radial * radial * 0.72));
    const zDepth = (isOutline ? 0.045 : 0.17 * bulge) * (Math.random() * 2 - 1);

    pos[i * 3 + 0] = hx * s;
    pos[i * 3 + 1] = (hy + 2.8) * s;
    pos[i * 3 + 2] = zDepth;

    // 外缘星光银白，内部通透冰蓝（还原图 1 的梦幻星尘层次）
    if (isOutline) {
      col[i * 3 + 0] = 0.94;
      col[i * 3 + 1] = 0.98;
      col[i * 3 + 2] = 1.0;
      size[i] = 0.026 + Math.random() * 0.015;
    } else {
      col[i * 3 + 0] = 0.46 + Math.random() * 0.28;
      col[i * 3 + 1] = 0.76 + Math.random() * 0.20;
      col[i * 3 + 2] = 0.98;
      size[i] = 0.020 + Math.random() * 0.014;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: {
      uHeightScale: { value: 900 },
      uScale: { value: 1 },
      uOpacity: { value: 1 },
    },
    vertexShader: /* glsl */`
      attribute vec3 color;
      attribute float aSize;
      uniform float uHeightScale;
      uniform float uScale;
      varying vec3 vC;
      void main() {
        vC = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * uHeightScale * uScale / max(-mv.z, 0.1), 0.0, 13.5);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uScale;
      uniform float uOpacity;
      varying vec3 vC;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.48) discard;
        float core = smoothstep(0.48, 0.0, d);
        float scaleFade = smoothstep(0.08, 0.45, uScale);
        float alpha = pow(core, 2.1) * 0.90 * uOpacity * scaleFade;
        // 与树体粒子统一为外柔内锐钻石针尖光效，在 0.86 Bloom 阈值下自然泛出清透柔光
        gl_FragColor = vec4(vC * (0.35 + 1.45 * pow(core, 3.0)), alpha);
        ${outChunk}
      }
    `,
  });

  const pts = new THREE.Points(geo, mat);
  pts.renderOrder = 32;
  group.add(pts);
  group.userData.heartMat = mat;

  // 还原图 1 的温柔冰蓝星光背后微光，随缩放同步淡出
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x8fd0ff,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.scale.setScalar(1.35);
  group.add(halo);
  group.userData.heartHalo = halo;

  return group;
}

/** 树顶迷你冰晶礼盒（可选切换模式 'gift'） */
export function createTopGift(glowTex) {
  const theme = { body: 0x1e4c82, emissive: 0x3b86de, ribbon: 0xf4faff, ribGlow: 0x9ed6ff };
  const g = makeCrystalGift(0.46, theme, glowTex, 2.0, 0.22);
  g.position.y = -0.18;
  return g;
}

/** 树上 6 个可拆冰晶小礼盒 */
export function createGiftProps({ anchors = [], glowTex }) {
  const group = new THREE.Group();
  const gifts = [];
  const floaters = [];

  anchors.forEach((p, k) => {
    const theme = GIFT_THEMES[k % GIFT_THEMES.length];
    const size = 0.30 + (k % 2) * 0.04;
    const g = makeCrystalGift(size, theme, glowTex, 1.9, 0.20);

    const holder = new THREE.Group();
    holder.position.set(p.x, p.y, p.z);
    g.rotation.y = p.a + Math.PI * 0.25;
    holder.add(g);

    holder.scale.setScalar(0.001);
    holder.userData.baseY = p.y;
    holder.userData.phase = k * 1.17 + 0.4;
    holder.userData.start = 3.55 + k * 0.14;
    holder.userData.gift = g;

    g.userData.index = gifts.length;
    g.userData.hanging = true;
    gifts.push(g);
    floaters.push(holder);
    group.add(holder);
  });

  return {
    group,
    gifts,
    reset() {
      floaters.forEach((h) => h.scale.setScalar(0.001));
    },
    update(t, hideFactor = 0, hoveredIdx = -1) {
      const visMul = Math.max(0, 1 - hideFactor);
      floaters.forEach((h, idx) => {
        const ph = h.userData.phase;
        h.position.y = h.userData.baseY + Math.sin(t * 1.25 + ph) * 0.055;
        h.rotation.z = Math.sin(t * 0.85 + ph) * 0.04;

        if (t < h.userData.start || visMul <= 0.05) {
          h.scale.setScalar(0.001);
          h.visible = false;
          return;
        }
        h.visible = true;
        const k = Math.min(1, (t - h.userData.start) / 0.52);
        const pop = k >= 1 ? 1 : 1 - Math.pow(1 - k, 3) * Math.cos(k * 6.0) * 0.55;
        const hoverBoost = idx === hoveredIdx ? 1.24 : 1.0;
        const targetS = Math.max(0.001, pop * visMul * hoverBoost);
        h.scale.setScalar(h.scale.x + (targetS - h.scale.x) * 0.22);
      });
      gifts.forEach((g) => {
        if (g.parent && g.parent.type === 'Scene') {
          g.visible = true;
        }
      });
    },
  };
}

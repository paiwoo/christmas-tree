import * as THREE from 'three';

/**
 * 背景着色器：极夜星空 + 纵向垂幕极光（青绿/蓝紫渐变）+ 三层雪山剪影 + 无缝冰湖面。
 * 全屏四边形零贴图绘制，严格把最高亮度压在 bloom threshold 之下，确保主体星尘树永远最亮。
 */

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`;

const FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uRes;
  uniform float uTint;
  uniform vec3 uGlow;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec2(13.1, 7.7);
      a *= 0.5;
    }
    return v;
  }

  // 纵向极光光幕：沿 x 高频丝状光柱，沿 y 柔和垂落，带青绿到淡紫红的自然色彩分层
  vec3 sampleAurora(vec2 p, float hNorm) {
    // 极光只出现在地平线以上中高层
    float vMask = smoothstep(0.06, 0.30, hNorm) * smoothstep(1.02, 0.55, hNorm);
    if (vMask <= 0.001) return vec3(0.0);

    float t = uTime * 0.14;
    // 幕布横向波浪偏移
    float wave1 = sin(p.x * 1.45 + t * 0.9) * 0.14 + sin(p.x * 3.1 - t * 0.6) * 0.06;
    float wave2 = cos(p.x * 2.05 - t * 0.75 + 1.4) * 0.12;

    // 竖向拉丝光柱（x 压缩、y 拉伸）
    float rays1 = fbm(vec2(p.x * 5.8 + wave1 * 2.5, hNorm * 1.15 - t * 0.25));
    float rays2 = fbm(vec2(p.x * 11.5 - wave2 * 2.0 + 4.3, hNorm * 1.65 + t * 0.18));
    float fineRays = noise(vec2(p.x * 28.0 + wave1 * 5.0, hNorm * 1.2 - t * 0.35));

    // 光幕下沿较锐利、向上渐散
    float curtain1 = smoothstep(0.10, 0.34, hNorm + wave1 * 0.35) * smoothstep(0.95, 0.28, hNorm + wave1 * 0.25);
    float curtain2 = smoothstep(0.18, 0.42, hNorm + wave2 * 0.30) * smoothstep(0.98, 0.38, hNorm + wave2 * 0.22);

    float density1 = curtain1 * pow(smoothstep(0.28, 0.85, rays1), 1.45) * (0.55 + 0.45 * fineRays);
    float density2 = curtain2 * pow(smoothstep(0.32, 0.86, rays2), 1.55);

    // 色彩层次：下沿极光青绿 -> 中段冰蓝 -> 上沿淡紫粉
    vec3 colTeal   = vec3(0.08, 0.48, 0.46);
    vec3 colBlue   = vec3(0.11, 0.32, 0.58);
    vec3 colViolet = vec3(0.36, 0.18, 0.46);

    float hShift = clamp((hNorm - 0.14) / 0.72, 0.0, 1.0);
    vec3 grad1 = mix(colTeal, colBlue, smoothstep(0.0, 0.55, hShift));
    grad1 = mix(grad1, colViolet, smoothstep(0.42, 0.92, hShift));

    vec3 grad2 = mix(colBlue, colViolet, smoothstep(0.15, 0.85, hShift));

    vec3 col = grad1 * density1 * 0.42 + grad2 * density2 * 0.30;
    // 软压防止硬边过曝
    col = col / (1.0 + col * 1.4);
    return col * vMask;
  }

  // 棱角分明的雪山脊线（三角折峰 + 细节噪声，避免平滑正弦波感）
  float ridge(float x, float seed, float freq, float baseH, float amp) {
    float n1 = 1.0 - abs(noise(vec2(x * freq + seed, seed * 0.7)) * 2.0 - 1.0);
    float n2 = 1.0 - abs(noise(vec2(x * freq * 2.3 + seed * 1.9, seed * 1.3)) * 2.0 - 1.0);
    float n3 = fbm(vec2(x * freq * 4.5 + seed * 3.1, seed * 2.1)) - 0.5;
    float peaks = pow(n1, 1.7) * amp + pow(n2, 1.9) * amp * 0.34 + n3 * amp * 0.14;
    return baseH + peaks;
  }

  // 采样上半屏（天空 + 星星 + 极光 + 三层雪山）
  vec3 renderSkyAndMountains(vec2 p, float yAbove, float ar, bool isReflection) {
    float hNorm = clamp(yAbove / 0.66, 0.0, 1.0);

    // 天空底色：地平线略带深冰蓝辉光，顶部沉入深极夜
    vec3 colBot = vec3(0.016, 0.032, 0.064);
    vec3 colMid = vec3(0.007, 0.014, 0.032);
    vec3 colTop = vec3(0.0025, 0.005, 0.014);
    vec3 col = mix(colBot, colMid, smoothstep(0.0, 0.42, hNorm));
    col = mix(col, colTop, smoothstep(0.42, 1.0, hNorm));

    // 极光光幕
    col += sampleAurora(p, hNorm);

    // 稀疏微星（倒影里略淡化避免噪点）
    if (!isReflection) {
      vec2 cell = p * 185.0;
      vec2 gi = floor(cell);
      float s = hash(gi);
      if (s > 0.9962) {
        vec2 off = vec2(hash(gi + 3.17), hash(gi + 7.73));
        float dd = length(fract(cell) - off);
        float starDot = smoothstep(0.26, 0.0, dd);
        float tw = 0.55 + 0.45 * sin(uTime * 1.7 + s * 80.0);
        col += vec3(0.76, 0.86, 1.0) * (s - 0.9962) * 260.0 * starDot * tw
               * smoothstep(0.08, 0.42, hNorm);
      }
    }

    // 三层雪山剪影：远山浅蓝雾感 -> 中山冷蓝 -> 近山深墨蓝
    float farH  = ridge(p.x, 2.7, 0.62, 0.04, 0.24);
    float midH  = ridge(p.x, 9.4, 0.82, 0.02, 0.19);
    float nearH = ridge(p.x, 17.1, 1.08, -0.01, 0.11);

    if (yAbove < farH) {
      float t = smoothstep(farH, farH - 0.16, yAbove);
      vec3 mCol = mix(vec3(0.024, 0.046, 0.086), vec3(0.010, 0.020, 0.042), t);
      // 远山雪峰微弱冷蓝天光边
      float rim = smoothstep(farH - 0.018, farH, yAbove);
      mCol += vec3(0.022, 0.044, 0.072) * rim;
      col = mCol;
    }
    if (yAbove < midH) {
      float t = smoothstep(midH, midH - 0.14, yAbove);
      vec3 mCol = mix(vec3(0.014, 0.028, 0.056), vec3(0.005, 0.010, 0.024), t);
      float rim = smoothstep(midH - 0.012, midH, yAbove);
      mCol += vec3(0.015, 0.030, 0.052) * rim;
      col = mCol;
    }
    if (yAbove < nearH) {
      float t = smoothstep(nearH, nearH - 0.10, yAbove);
      vec3 mCol = mix(vec3(0.007, 0.014, 0.030), vec3(0.003, 0.006, 0.014), t);
      col = mCol;
    }

    // 地平线处的冷蓝薄雾，柔化山脚与湖面的接缝
    float mist = exp(-yAbove * 14.0) * 0.022;
    col += vec3(0.14, 0.28, 0.48) * mist;

    return col;
  }

  void main() {
    vec2 uv = vUv;
    float ar = uRes.x / max(uRes.y, 1.0);
    vec2 p = vec2(uv.x * ar, uv.y);

    // 冰湖地平线高度：宽屏在 0.34，竖屏略低一些给树和文字让位
    float horizon = ar < 0.9 ? 0.28 : 0.34;
    vec3 color;

    if (uv.y >= horizon) {
      color = renderSkyAndMountains(p, uv.y - horizon, ar, false);
    } else {
      // 无缝深色冰湖面：倒映极光与山影 + 细微水平波纹
      float depth = (horizon - uv.y) / max(horizon, 0.001);
      float persp = 1.0 / (depth + 0.08);
      float ripple1 = sin(p.x * 16.0 + persp * 1.4 + uTime * 1.15) * 0.004;
      float ripple2 = (fbm(vec2(p.x * 9.0, persp * 0.65 - uTime * 0.22)) - 0.5) * 0.018;
      float disp = (ripple1 + ripple2) * smoothstep(0.0, 0.22, depth);

      vec2 refP = vec2(p.x + disp * 2.2, uv.y);
      float refAbove = max(0.0, (horizon - uv.y) * 1.05 + disp);
      vec3 refl = renderSkyAndMountains(refP, refAbove, ar, true);

      // 冰面深蓝冷调衰减与近处暗部沉降
      vec3 iceBase = mix(vec3(0.007, 0.015, 0.032), vec3(0.002, 0.004, 0.010), smoothstep(0.0, 0.85, depth));
      float fresnel = mix(0.62, 0.28, smoothstep(0.0, 0.85, depth));
      color = mix(iceBase, refl * vec3(0.74, 0.86, 1.0), fresnel);

      // 细微冰面横向微光纹理
      float iceSheen = fbm(vec2(p.x * 14.0, persp * 1.2)) * smoothstep(0.0, 0.35, depth) * (1.0 - depth * 0.5);
      color += vec3(0.012, 0.022, 0.038) * iceSheen;

      // 湖岸交界极微弱水平暗线，稳住空间透视
      float shore = exp(-depth * 42.0);
      color = mix(color, vec3(0.004, 0.009, 0.020), shore * 0.55);
    }

    gl_FragColor = vec4(color, 1.0);
  }
`;

export function createSky() {
  const uniforms = {
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uTint: { value: 1 },
    uGlow: { value: new THREE.Color('#6ec6ff') },
  };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return { mesh, uniforms };
}

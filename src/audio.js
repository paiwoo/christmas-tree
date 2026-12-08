/**
 * 圣诞星夜 BGM 播放器 + 自适应满信号频谱分析：
 * 将音量控制放在 AnalyserNode 之后，确保轻柔室内乐也能采集到 100% 饱满频谱，
 * 通过滑动峰值归一化输出清晰、顺滑的 { warm, sparkle } 音乐呼吸能量。
 */

const TRACK_URL = './audio/snowy-night-waltz.mp3';
const TARGET_VOL = 0.60;

export function createMusicBox() {
  let audio = null;
  let ctx = null;
  let analyser = null;
  let gainNode = null;
  let bins = null;
  let playing = false;
  let fadeRaf = 0;
  let smWarm = 0;
  let smSparkle = 0;
  let peakWarm = 0.28;
  let peakSparkle = 0.16;

  function ensureAudio() {
    if (audio) return audio;
    audio = new Audio(TRACK_URL);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 1.0;
    // 双保险防掉线：部分移动浏览器长时循环偶发 ended，自动无缝续播
    audio.addEventListener('ended', () => {
      if (playing) {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      }
    });
    return audio;
  }

  // 切回页面或亮屏时自动恢复被系统挂起的 AudioContext，确保零点绝不静音撂挑子
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && playing) {
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (audio && audio.paused) audio.play().catch(() => {});
    }
  });

  function ensureAnalyser() {
    if (analyser || !audio) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      const src = ctx.createMediaElementSource(audio);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 128; // 64 频段，中低频与高频分辨率更细
      analyser.smoothingTimeConstant = 0.80;
      gainNode = ctx.createGain();
      gainNode.gain.value = 0;
      // 关键：Analyser 接在 Gain 之前，永远采集 100% 满幅原始音频信号
      src.connect(analyser);
      analyser.connect(gainNode);
      gainNode.connect(ctx.destination);
      bins = new Uint8Array(analyser.frequencyBinCount);
    } catch {
      analyser = null;
      gainNode = null;
      audio.volume = 0;
    }
  }

  function fadeTo(targetVol, durationMs, onDone) {
    cancelAnimationFrame(fadeRaf);
    if (!audio) return;
    if (gainNode && ctx) {
      const now = ctx.currentTime;
      gainNode.gain.cancelScheduledValues(now);
      gainNode.gain.setValueAtTime(gainNode.gain.value, now);
      gainNode.gain.linearRampToValueAtTime(targetVol, now + durationMs / 1000);
      if (onDone) setTimeout(onDone, durationMs + 30);
      return;
    }
    const startVol = audio.volume;
    const startTime = performance.now();
    function step(now) {
      const p = Math.min(1, (now - startTime) / Math.max(1, durationMs));
      const ease = 1 - Math.pow(1 - p, 2);
      audio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * ease));
      if (p < 1) {
        fadeRaf = requestAnimationFrame(step);
      } else {
        onDone?.();
      }
    }
    fadeRaf = requestAnimationFrame(step);
  }

  async function start() {
    const el = ensureAudio();
    if (playing && !el.paused) return true;
    try {
      // iOS Safari 必须在用户手势同步栈内先调用 el.play()，再接通或恢复 AudioContext
      const playPromise = el.play();
      ensureAnalyser();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      await playPromise;
      playing = true;
      fadeTo(TARGET_VOL, 1000);
      return true;
    } catch {
      playing = false;
      return false;
    }
  }

  function stop() {
    if (!audio || !playing) return;
    playing = false;
    fadeTo(0, 420, () => {
      if (!playing && audio) audio.pause();
    });
  }

  async function toggle() {
    if (playing) {
      stop();
      return false;
    }
    return await start();
  }

  /** 返回自适应归一化后的音乐能量 { warm: 0..1 弦乐温暖起伏, sparkle: 0..1 钢片琴/竖琴高音星光 } */
  function getEnergy() {
    if (!playing || !analyser || !bins || !audio || audio.paused) {
      smWarm *= 0.90;
      smSparkle *= 0.88;
      return { warm: smWarm, sparkle: smSparkle };
    }
    analyser.getByteFrequencyData(bins);

    // 低中频 (bins 1..12)：钢琴伴奏与温暖弦乐
    let wSum = 0;
    for (let i = 1; i <= 12; i++) wSum += bins[i];
    const wAvg = wSum / 12 / 255;

    // 中高频 (bins 13..34)：钢片琴、竖琴与长笛星光
    let sSum = 0;
    for (let i = 13; i <= 34; i++) sSum += bins[i];
    const sAvg = sSum / 22 / 255;

    // 缓慢追踪乐曲动态峰值，让安静前奏和高潮段都有清晰可见的呼吸曲线
    peakWarm = Math.max(0.22, Math.max(peakWarm * 0.996, wAvg));
    peakSparkle = Math.max(0.10, Math.max(peakSparkle * 0.995, sAvg));

    const normWarm = Math.min(1, Math.pow(wAvg / peakWarm, 1.25));
    const normSparkle = Math.min(1, Math.pow(sAvg / peakSparkle, 1.35));

    smWarm += (normWarm - smWarm) * 0.16;
    smSparkle += (normSparkle - smSparkle) * 0.24;
    return { warm: smWarm, sparkle: smSparkle };
  }

  return {
    start,
    stop,
    toggle,
    getEnergy,
    get isPlaying() { return playing; },
  };
}

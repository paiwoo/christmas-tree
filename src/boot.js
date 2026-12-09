/* This bootstrap stays independent of the module graph so failed imports remain visible. */
(() => {
  const byId = id => document.getElementById(id);
  const state = window.christmasStatus = { stage: '页面资源', error: '', hand: '', handError: '', render: {} };
  const alternate = location.hostname === 'paiwoo.github.io'
    ? 'https://christmas.paiven.ccwu.cc/' : 'https://paiwoo.github.io/christmas-tree/';
  byId('startupAlternate').href = alternate;
  byId('startupRetry').onclick = () => location.reload();
  async function copy(button) {
    const text = JSON.stringify({ version: 47, ...state, secure: isSecureContext,
      cameraAPI: !!navigator.mediaDevices?.getUserMedia, browser: navigator.userAgent }, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = '已复制';
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('aria-label', '问题信息，请复制后反馈');
      button.after(area);
      area.select();
    }
  }
  byId('startupCopy').onclick = e => copy(e.currentTarget);
  byId('handCopy').onclick = e => copy(e.currentTarget);
  byId('handDismiss').onclick = () => { byId('handStatus').hidden = true; };
  let slow;
  let tipTimer;
  const tips = ['轻轻拖动画面，就能转着看这棵树', '点一下树上的礼盒，拆开一份祝福', '不打开摄像头，也可以用按钮和触屏玩'];
  function show(code, value, title = '星光加载中', note = '首次加载稍慢，再次打开通常会更快') {
    state.code = code;
    state.progress = value;
    byId('startup').hidden = false;
    byId('startupProgress').value = value;
    byId('startupPercent').textContent = value;
    byId('startupLabel').textContent = title;
    byId('startupCode').textContent = `· ${code}`;
    byId('startupNote').textContent = note;
    byId('startupActions').hidden = true;
    clearTimeout(slow);
    clearInterval(tipTimer);
    let tip = 0;
    byId('startupTip').textContent = tips[tip];
    tipTimer = setInterval(() => {
      if (!document.hidden) byId('startupTip').textContent = tips[++tip % tips.length];
    }, 8000);
    slow = setTimeout(() => {
      byId('startupNote').textContent = '还在加载，稍等一会儿。也可以换个入口试试。';
      byId('startupActions').hidden = false;
    }, 15000);
  }
  function update(value) {
    state.progress = Math.max(state.progress || 0, value);
    byId('startupProgress').value = state.progress;
    byId('startupPercent').textContent = state.progress;
  }
  function hide() {
    byId('startup').hidden = true;
    clearTimeout(slow);
    clearInterval(tipTimer);
  }
  window.christmasLoading = { show, update, hide };
  byId('stage').addEventListener('webglcontextlost', () => {
    state.stage = '恢复画面';
    state.error = 'WebGL context lost';
    show('90', state.progress || 0, '星光稍作休息');
    byId('startupNote').textContent = '请关闭其他较占资源的页面，然后重新加载。也可以复制问题信息反馈给我们。';
    byId('startupActions').hidden = false;
  });
  function step(value, label, code) {
    state.stage = label;
    show(code, value);
  }
  async function start() {
    try {
      step(0, '加载页面样式', '01');
      await Promise.all(['fontStyles', 'pageStyles'].map(id => new Promise((resolve, reject) => {
        const link = byId(id);
        // The offline build embeds both stylesheets instead of creating links.
        if (!link || link.dataset.ready) return resolve();
        if (link.dataset.error) return reject(new Error('样式资源未连接成功'));
        link.addEventListener('load', resolve, { once: true });
        link.addEventListener('error', () => reject(new Error('样式资源未连接成功')), { once: true });
      })));
      step(10, '加载祝福字体', '02');
      // Canvas text must be sampled after its actual font is available.
      let loadedFonts = 0;
      const fonts = await Promise.all([
        document.fonts.load('400 48px "Great Vibes"', 'Merry Christmas'),
        document.fonts.load('400 20px "Noto Serif SC"', '距圣诞还有天小时分秒圣诞快乐愿此刻星光常伴'),
      ].map(async task => {
        const matches = await task;
        if (matches.length === 0) throw new Error('字体样式尚未就绪');
        loadedFonts++;
        if (!state.error) step(10 + loadedFonts * 15, '加载祝福字体', '02');
        return matches;
      }));
      if (fonts.some(matches => matches.length === 0)) throw new Error('字体样式尚未就绪');
      await document.fonts.ready;
      step(40, '加载粒子画面', '03');
      await import('./main.js?v=47-oss1');
      if (state.error) throw new Error(state.error);
      step(95, '确认画面', '04');
      await new Promise(resolve => requestAnimationFrame(resolve));
      step(100, '准备完成', '04');
      hide();
    } catch (error) {
      state.error = `${error.name}: ${error.message}`;
      byId('startupNote').textContent = '星光还在路上，重新加载或换个入口试试。';
      byId('startupActions').hidden = false;
    } finally {
      clearTimeout(slow);
      clearInterval(tipTimer);
    }
  }
  start();
})();

/* This bootstrap stays independent of the module graph so failed imports remain visible. */
(() => {
  const byId = id => document.getElementById(id);
  const state = window.christmasStatus = { stage: '页面资源', error: '', hand: '', handError: '', render: {} };
  const alternate = location.hostname === 'paiwoo.github.io'
    ? 'https://christmas.paiven.ccwu.cc/' : 'https://paiwoo.github.io/christmas-tree/';
  byId('startupAlternate').href = alternate;
  byId('startupRetry').onclick = () => location.reload();
  async function copy(button) {
    const text = JSON.stringify({ version: 45, ...state, secure: isSecureContext,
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
  byId('stage').addEventListener('webglcontextlost', () => {
    state.stage = '恢复画面';
    state.error = 'WebGL context lost';
    byId('startup').hidden = false;
    byId('startupLabel').textContent = '画面连接已中断';
    byId('startupNote').textContent = '请关闭其他较占资源的页面，然后重新加载。也可以复制问题信息反馈给我们。';
    byId('startupActions').hidden = false;
  });
  function step(value, label) {
    state.stage = label;
    byId('startupProgress').value = value;
    byId('startupLabel').textContent = `${value}/3 · ${label}`;
  }
  const slow = setTimeout(() => {
    byId('startupNote').textContent = `正在等待${state.stage}，可以继续等待，或切换另一个在线入口。`;
    byId('startupActions').hidden = false;
  }, 12000);
  async function start() {
    try {
      step(0, '加载页面样式');
      await Promise.all(['fontStyles', 'pageStyles'].map(id => new Promise((resolve, reject) => {
        const link = byId(id);
        // The offline build embeds both stylesheets instead of creating links.
        if (!link || link.dataset.ready) return resolve();
        if (link.dataset.error) return reject(new Error('样式资源未连接成功'));
        link.addEventListener('load', resolve, { once: true });
        link.addEventListener('error', () => reject(new Error('样式资源未连接成功')), { once: true });
      })));
      step(0, '加载祝福字体');
      // Canvas text must be sampled after its actual font is available.
      const fonts = await Promise.all([
        document.fonts.load('400 48px "Great Vibes"', 'Merry Christmas'),
        document.fonts.load('400 20px "Noto Serif SC"', '距圣诞还有天小时分秒圣诞快乐愿此刻星光常伴'),
      ]);
      if (fonts.some(matches => matches.length === 0)) throw new Error('字体样式尚未就绪');
      await document.fonts.ready;
      step(1, '加载粒子画面');
      await import('./main.js?v=45');
      if (state.error) throw new Error(state.error);
      step(2, '确认画面');
      await new Promise(resolve => requestAnimationFrame(resolve));
      step(3, '准备完成');
      byId('startup').hidden = true;
    } catch (error) {
      state.error = `${error.name}: ${error.message}`;
      byId('startupNote').textContent = `${state.stage}尚未完成。请重新加载，或换一个在线入口继续体验。`;
      byId('startupActions').hidden = false;
    } finally {
      clearTimeout(slow);
    }
  }
  start();
})();

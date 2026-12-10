let dialog;
let ready;

export async function openCommunity(entry) {
  if (!ready) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./panel.css?v=1', import.meta.url).href;
    ready = new Promise((resolve, reject) => {
      link.onload = resolve;
      link.onerror = () => {
        link.remove();
        ready = null;
        reject(new Error('Community styles did not load'));
      };
      document.head.append(link);
    });
  }
  await ready;
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.className = 'community-panel';
    dialog.setAttribute('aria-labelledby', 'communityTitle');
    dialog.setAttribute('closedby', 'any');
    dialog.innerHTML = `
      <form method="dialog" class="community-panel__close">
        <button type="submit" aria-label="关闭更多好玩" autofocus>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
        </button>
      </form>
      <h1 id="communityTitle">更多好玩</h1>
      <p class="community-panel__intro">我会在这里继续分享自己做的小作品，也分享发现的有趣工具。喜欢的话，欢迎来看看。</p>
      <h2>公众号 · 派温正在生成</h2>
      <img class="community-panel__qr" src="${new URL('./paiven-qr.jpg', import.meta.url).href}" alt="公众号派温正在生成的二维码" width="430" height="430" decoding="async">
      <p class="community-panel__hint">截图保存后用微信扫一扫</p>
      <p class="community-panel__search">微信搜索：派温正在生成</p>
      <nav class="community-panel__links" aria-label="GitHub">
        <a href="https://github.com/paiwoo/christmas-tree" target="_blank" rel="noopener noreferrer">圣诞树源码</a>
        <a href="https://github.com/paiwoo" target="_blank" rel="noopener noreferrer">GitHub · paiwoo</a>
      </nav>
      <button class="community-panel__hide" type="button">隐藏入口</button>`;
    dialog.querySelector('.community-panel__hide').addEventListener('click', () => {
      dialog.close();
      entry.hidden = true;
      document.getElementById('shapeBtn').focus();
    });
    dialog.addEventListener('keydown', event => event.stopPropagation());
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = event => {
        const rect = dialog.getBoundingClientRect();
        return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
      };
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', event => { pressedOutside = outside(event); });
      dialog.addEventListener('pointerup', event => {
        if (pressedOutside && outside(event)) dialog.close();
        pressedOutside = false;
      });
    }
    new MutationObserver(() => {
      if (document.body.matches('.is-hidden-ui, .is-photo-text, .is-fullscreen, .is-gift-open') && dialog.open) dialog.close();
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    document.body.append(dialog);
  }
  if (!document.body.matches('.is-hidden-ui, .is-photo-text, .is-fullscreen, .is-gift-open') && !dialog.open) dialog.showModal();
}

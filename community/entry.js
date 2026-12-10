if (location.protocol !== 'file:') {
  const alternate = document.getElementById('startupAlternate');
  const updateAlternate = () => {
    const url = new URL(alternate.href);
    if (!url.pathname.endsWith('/wish/')) url.pathname += 'wish/';
    if (alternate.href !== url.href) alternate.href = url.href;
  };
  updateAlternate();
  new MutationObserver(updateAlternate).observe(alternate, { attributes: true, attributeFilter: ['href'] });

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'community-entry';
  button.textContent = '更多';
  button.hidden = true;
  button.setAttribute('aria-haspopup', 'dialog');
  button.addEventListener('keydown', event => event.stopPropagation());
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = new URL('./entry.css?v=1', import.meta.url).href;
  style.fetchPriority = 'low';
  style.onload = () => { button.hidden = false; };
  document.head.append(style);
  let opening = false;
  button.addEventListener('click', async () => {
    if (opening) return;
    opening = true;
    button.setAttribute('aria-busy', 'true');
    try {
      const { openCommunity } = await import('./panel.js?v=1');
      await openCommunity(button);
      button.textContent = '更多';
    } catch {
      button.textContent = '再点一次';
    } finally {
      opening = false;
      button.removeAttribute('aria-busy');
    }
  });
  document.body.append(button);
}

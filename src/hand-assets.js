export function handAssetSources(url, path) {
  const sources = [url];
  const host = new URL(url).hostname;
  if (host === 'paiwoo.github.io') sources.push(`https://christmas.paiven.ccwu.cc/${path}`);
  else if (host === 'christmas.paiven.ccwu.cc' || host.endsWith('.paiven-christmas-tree.pages.dev') || host === 'paiven-christmas-tree.pages.dev') {
    sources.push(`https://paiwoo.github.io/christmas-tree/${path}`);
  }
  if (sources.length > 1) {
    const filename = path.split('/').pop();
    sources.unshift(`https://paiven-christmas-hand-assets.oss-cn-shanghai.aliyuncs.com/${filename}`);
  }
  return sources;
}

export async function fetchHandAsset(url, { path, kind, expectedBytes, signal, route, onProgress, idleMs = 20000, timeoutMs = 120000 }) {
  let lastError;
  const sources = handAssetSources(url, path);
  const preferred = sources.findIndex(source => new URL(source).origin === route?.origin);
  if (preferred > 0) sources.unshift(...sources.splice(preferred, 1));
  for (const [attempt, source] of sources.entries()) {
    if (signal?.aborted) throw signal.reason;
    const controller = new AbortController();
    const cancel = () => controller.abort(signal.reason);
    signal?.addEventListener('abort', cancel, { once: true });
    let idleTimer;
    const refresh = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => controller.abort(new DOMException('资源传输暂时没有响应', 'TimeoutError')), idleMs);
    };
    let reader;
    try {
      let received = 0;
      let total = expectedBytes;
      const report = () => onProgress?.({ asset: path, source, received, total, attempt: attempt + 1 });
      report();
      refresh();
      const response = await fetch(source, { signal: controller.signal, cache: attempt ? 'reload' : 'force-cache', credentials: 'omit' });
      if (!response.ok) throw new Error(`Asset HTTP ${response.status}`);
      if (response.headers.get('content-type')?.includes('text/html')) throw new Error('Asset response is HTML');
      // Cross-origin responses can hide content-encoding while reporting compressed content-length.
      total = expectedBytes || Number(response.headers.get('content-length'));
      let lastReport = 0;
      report();
      let bytes;
      if (response.body?.getReader) {
        reader = response.body.getReader();
        bytes = new Uint8Array(expectedBytes);
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value.byteLength) continue;
          refresh();
          if (received + value.byteLength > bytes.length) throw new Error('Unexpected asset size');
          bytes.set(value, received);
          received += value.byteLength;
          if (performance.now() - lastReport >= 120) { report(); lastReport = performance.now(); }
        }
      } else {
        // Without a readable stream there are no progress events to reset the idle timer.
        clearTimeout(idleTimer);
        idleTimer = setTimeout(() => controller.abort(new DOMException('资源下载超时', 'TimeoutError')), timeoutMs);
        bytes = new Uint8Array(await response.arrayBuffer());
        received = bytes.length;
      }
      if (received !== expectedBytes) throw new Error(`Incomplete asset: ${received}/${expectedBytes}`);
      if (kind === 'wasm' && !(bytes[0] === 0 && bytes[1] === 97 && bytes[2] === 115 && bytes[3] === 109)) throw new Error('Invalid WASM asset');
      if (kind === 'model' && !(bytes[2] === 80 && bytes[3] === 75)) throw new Error('Invalid hand model asset');
      report();
      if (route) route.origin = new URL(source).origin;
      return bytes;
    } catch (error) {
      lastError = controller.signal.aborted ? controller.signal.reason : error;
      if (signal?.aborted) throw signal.reason;
    } finally {
      clearTimeout(idleTimer);
      signal?.removeEventListener('abort', cancel);
      if (reader) { try { await reader.cancel(); } catch {} reader.releaseLock(); }
    }
  }
  throw lastError;
}

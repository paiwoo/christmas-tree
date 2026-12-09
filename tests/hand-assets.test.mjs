import assert from 'node:assert/strict';
import { fetchHandAsset, handAssetSources } from '../src/hand-assets.js';

const url = 'https://christmas.paiven.ccwu.cc/models/hand_landmarker.task';
const options = { path: 'models/hand_landmarker.task', kind: 'model', expectedBytes: 6 };
const model = new Uint8Array([0, 0, 80, 75, 3, 4]);
const originalFetch = globalThis.fetch;
try {
  assert.equal(handAssetSources('http://localhost/models/test', 'models/test').length, 1);
  const progress = [];
  globalThis.fetch = async () => new Response(new ReadableStream({
    start(controller) { controller.enqueue(model.slice(0, 3)); controller.enqueue(model.slice(3)); controller.close(); },
  }));
  assert.deepEqual(await fetchHandAsset(url, { ...options, onProgress: p => progress.push(p) }), model);
  assert.equal(progress.at(-1).received, 6);
  assert.equal(progress.at(-1).total, 6);

  const requests = [];
  globalThis.fetch = async source => {
    requests.push(source);
    return requests.length === 1 ? new Response('<html>', { headers: { 'content-type': 'text/html' } }) : new Response(model);
  };
  assert.deepEqual(await fetchHandAsset(url, options), model);
  assert.deepEqual(requests, ['https://paiven-christmas-hand-assets.oss-cn-shanghai.aliyuncs.com/hand_landmarker.task', url]);

  const route = {};
  const ossHost = new URL(requests[0]).hostname;
  let workingHost = 'paiwoo.github.io';
  const hosts = [];
  globalThis.fetch = async source => {
    const host = new URL(source).hostname;
    hosts.push(host);
    return new Response(host === workingHost ? model : model.slice(0, 4));
  };
  for (const asset of ['first', 'second', 'third', 'fourth']) {
    if (asset === 'third') workingHost = 'christmas.paiven.ccwu.cc';
    await fetchHandAsset(new URL(asset, url).href, { ...options, path: asset, route });
  }
  assert.deepEqual(hosts, [ossHost, 'christmas.paiven.ccwu.cc', 'paiwoo.github.io', 'paiwoo.github.io',
    'paiwoo.github.io', ossHost, 'christmas.paiven.ccwu.cc', 'christmas.paiven.ccwu.cc']);

  globalThis.fetch = async () => new Response(model.slice(0, 4));
  await assert.rejects(fetchHandAsset(url, options), /Incomplete asset/);

  const attempts = [];
  let usedFirst = false;
  globalThis.fetch = async (_source, { signal }) => {
    if (usedFirst) return new Response(model);
    usedFirst = true;
    return new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(model.slice(0, 3));
        signal.addEventListener('abort', () => controller.error(signal.reason), { once: true });
      },
    }));
  };
  const recovered = await fetchHandAsset(url, { ...options, idleMs: 10, onProgress: p => {
    if (p.attempt === 2) attempts.push(p);
  } });
  assert.deepEqual(recovered, model, 'Discard a stalled partial response before reading the mirror');
  assert.equal(attempts.at(-1).received, model.length);

  let slowRequests = 0;
  globalThis.fetch = async (_source, { signal }) => {
    slowRequests++;
    let offset = 0, timer;
    return new Response(new ReadableStream({
      start(controller) {
        timer = setInterval(() => {
          controller.enqueue(model.subarray(offset, ++offset));
          if (offset === model.length) { clearInterval(timer); controller.close(); }
        }, 10);
        signal.addEventListener('abort', () => { clearInterval(timer); controller.error(signal.reason); });
      },
      cancel() { clearInterval(timer); },
    }));
  };
  assert.deepEqual(await fetchHandAsset(url, { ...options, idleMs: 1000, timeoutMs: 15 }), model);
  assert.equal(slowRequests, 1, 'A slow but advancing stream must finish on its original connection');

  let calls = 0;
  globalThis.fetch = async (source, { signal }) => {
    calls++;
    return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
  };
  await assert.rejects(fetchHandAsset(url, { ...options, idleMs: 5 }), e => e.name === 'TimeoutError');
  assert.equal(calls, 3, 'A stalled connection tries both public deployments');

  calls = 0;
  const controller = new AbortController();
  const pending = fetchHandAsset(url, { ...options, signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, e => e.name === 'AbortError');
  assert.equal(calls, 1, 'Cancellation must not start a mirror download');
  console.log('Passed: streaming progress, mirror fallback, truncated response, idle timeout, cancellation');
} finally { globalThis.fetch = originalFetch; }

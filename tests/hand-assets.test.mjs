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
  assert.equal(requests[1], 'https://paiwoo.github.io/christmas-tree/models/hand_landmarker.task');

  globalThis.fetch = async () => new Response(model.slice(0, 4));
  await assert.rejects(fetchHandAsset(url, options), /Incomplete asset/);

  let calls = 0;
  globalThis.fetch = async (source, { signal }) => {
    calls++;
    return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
  };
  await assert.rejects(fetchHandAsset(url, { ...options, idleMs: 5 }), e => e.name === 'TimeoutError');
  assert.equal(calls, 2, 'A stalled connection tries the other existing deployment');

  calls = 0;
  const controller = new AbortController();
  const pending = fetchHandAsset(url, { ...options, signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, e => e.name === 'AbortError');
  assert.equal(calls, 1, 'Cancellation must not start a mirror download');
  console.log('Passed: streaming progress, mirror fallback, truncated response, idle timeout, cancellation');
} finally { globalThis.fetch = originalFetch; }

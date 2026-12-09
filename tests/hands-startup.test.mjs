import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SourceTextModule, SyntheticModule, createContext } from 'node:vm';

const source = await readFile(new URL('../src/hands.js', import.meta.url), 'utf8');
async function setup({ secure = true, permission, modelFails = false } = {}) {
  const events = [];
  let stopped = 0;
  const stream = { getTracks: () => [{ stop: () => stopped++ }] };
  const timers = new Map();
  let timerId = 0;
  const context = createContext({
    URL, DOMException, performance, AbortController, Blob,
    christmasOffline: { bytes: async () => new Uint8Array([0, 0, 80, 75]) },
    window: { isSecureContext: secure, screen: { width: 1920, height: 1080 } },
    navigator: { userAgent: 'Desktop', mediaDevices: { getUserMedia: permission || (() => Promise.resolve(stream)) } },
    setTimeout: fn => { timers.set(++timerId, fn); return timerId; },
    clearTimeout: id => timers.delete(id),
    requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
  });
  const vision = new SyntheticModule(['HandLandmarker', 'FilesetResolver'], function () {
    this.setExport('FilesetResolver', { forVisionTasks: async () => ({}) });
    this.setExport('HandLandmarker', { createFromOptions: async () => {
      if (modelFails) throw new Error('Model network error');
      return { detectForVideo: () => ({ landmarks: [] }) };
    } });
  }, { context });
  await vision.link(() => {});
  await vision.evaluate();
  const mod = new SourceTextModule(source, {
    context,
    initializeImportMeta: meta => { meta.url = 'https://example.test/src/hands.js'; },
    importModuleDynamically: () => vision,
  });
  const assets = new SyntheticModule(['fetchHandAsset'], function () {
    this.setExport('fetchHandAsset', () => { throw new Error('Offline startup must not fetch'); });
  }, { context });
  await assets.link(() => {});
  await mod.link(() => assets);
  await mod.evaluate();
  const video = { setAttribute() {}, play: async () => {}, readyState: 0, srcObject: null };
  const tracker = mod.namespace.createHandTracker({ video, onStatus: stage => events.push(stage) });
  return { tracker, events, stream, timers, video, stopped: () => stopped };
}

const denied = await setup({ permission: async () => { throw new DOMException('Denied', 'NotAllowedError'); } });
await assert.rejects(denied.tracker.start(), e => e.name === 'NotAllowedError' && e.stage === 'permission');
assert.equal(denied.tracker.running, false);

const insecure = await setup({ secure: false });
await assert.rejects(insecure.tracker.start(), e => e.name === 'SecurityError');

const broken = await setup({ modelFails: true });
await assert.rejects(broken.tracker.start(), e => e.stage === 'initializing');
assert.equal(broken.stopped(), 1, 'Failed model initialization must release the camera');
assert.equal(broken.video.srcObject, null);

const good = await setup();
await good.tracker.start();
assert.deepEqual(good.events, ['permission', 'video', 'runtime', 'model', 'engine', 'initializing', 'ready']);
assert.equal(good.tracker.running, true);
good.tracker.stop();
assert.equal(good.stopped(), 1);
for (let i = 0; i < 3; i++) {
  await good.tracker.start();
  good.tracker.stop();
}
assert.equal(good.stopped(), 4, 'Every successful restart must release its stream');

let allow;
const late = await setup({ permission: () => new Promise(resolve => { allow = resolve; }) });
const pending = late.tracker.start();
const rejected = assert.rejects(pending, e => e.name === 'TimeoutError');
[...late.timers.values()][0]();
await rejected;
allow(late.stream);
await Promise.resolve();
assert.equal(late.stopped(), 1, 'Late camera permission must not leave an orphan stream');
console.log('Passed: permission denial, insecure context, model failure cleanup, successful startup/stop, late permission cleanup');

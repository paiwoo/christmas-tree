import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../src/boot.js', import.meta.url), 'utf8');
const elements = new Map();
const element = id => {
  if (!elements.has(id)) elements.set(id, { hidden: false, textContent: '', addEventListener() {} });
  return elements.get(id);
};
let failFirst, finishSecond;
const first = new Promise((_, reject) => { failFirst = reject; });
const second = new Promise(resolve => { finishSecond = resolve; });
let calls = 0;
const context = {
  window: {}, location: { hostname: 'example.test' }, navigator: {}, isSecureContext: true,
  document: {
    hidden: false,
    getElementById: id => ['fontStyles', 'pageStyles'].includes(id) ? null : element(id),
    fonts: { load: () => ++calls === 1 ? first : second, ready: Promise.resolve() },
  },
  setTimeout: () => 1, clearTimeout() {}, setInterval: () => 2, clearInterval() {},
};
runInNewContext(source, context, { importModuleDynamically: () => { throw new Error('Unexpected module import'); } });
await new Promise(setImmediate);
failFirst(new Error('Blocked font'));
await new Promise(setImmediate);
assert.equal(context.window.christmasStatus.code, '02');
assert.equal(element('startupActions').hidden, false);
const message = element('startupNote').textContent;
finishSecond([{}]);
await new Promise(setImmediate);
assert.equal(element('startupActions').hidden, false, 'Late font completion must preserve recovery controls');
assert.equal(element('startupNote').textContent, message);
assert.equal(context.window.christmasStatus.progress, 10);
console.log('Passed: font failure preserves stage, progress, message and retry controls after another font finishes');

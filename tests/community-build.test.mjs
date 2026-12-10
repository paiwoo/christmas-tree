import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const root = new URL('../', import.meta.url);
for (const mode of ['public', 'pure', 'site']) {
  execFileSync(process.execPath, ['scripts/build.mjs', mode], { cwd: fileURLToPath(root), stdio: 'pipe' });
}
const read = path => readFile(new URL(path, root), 'utf8');
const source = await read('index.html');
const pure = await read('dist-pure/index.html');
const siteRoot = await read('dist-site/index.html');
const publicPage = await read('dist-public/index.html');
const wish = await read('dist-site/wish/index.html');
assert.equal(pure, source.replace(/<!-- COMMUNITY:START -->\r?\n[\s\S]*?<!-- COMMUNITY:END -->\r?\n/, ''));
assert.equal(siteRoot, pure);
assert.equal(publicPage, source);
assert.ok(!pure.includes('community/'));
assert.ok(!(await readdir(new URL('dist-pure/', root))).includes('community'));
assert.ok((await readdir(new URL('dist-site/wish/', root))).includes('community'));
assert.ok(!(await readdir(new URL('dist-site/wish/', root))).includes('vendor'), 'Large assets are shared with the site root');

for (const path of ['styles.css', 'src/main.js', 'src/boot.js', 'src/audio.js', 'src/scene.js', 'src/hands.js']) {
  assert.deepEqual(await readFile(new URL(path, root)), await readFile(new URL('dist-site/' + path, root)), `${path} stays unchanged`);
}
for (const pageURL of ['https://christmas.paiven.ccwu.cc/wish/', 'https://paiwoo.github.io/christmas-tree/wish/', 'https://example.test/any/nested/wish/']) {
  const base = new URL(wish.match(/<base href="([^"]+)"/)[1], pageURL);
  const site = new URL('../', pageURL);
  assert.equal(base.href, site.href);
  const bootPath = wish.match(/<script src="([^"]*src\/boot[^\"]+)"/)[1];
  assert.equal(new URL(bootPath, base).pathname, new URL('src/boot.js', site).pathname);
  assert.equal(new URL('./audio/snowy-night-waltz.mp3', base).href, new URL('audio/snowy-night-waltz.mp3', site).href);
  const importMap = JSON.parse(wish.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  assert.equal(new URL(importMap.imports.three, base).href, new URL('vendor/three/build/three.module.js', site).href);
  const handsURL = new URL('src/hands.js', site);
  assert.equal(new URL('../models/hand_landmarker.task', handsURL).href, new URL('models/hand_landmarker.task', site).href);
  assert.equal(new URL('../vendor/mediapipe', handsURL).href, new URL('vendor/mediapipe', site).href);
  for (const match of wish.matchAll(/(?:href|src)="([^"#]+)"/g)) {
    if (match[1] === '../' || /^[a-z]+:/i.test(match[1])) continue;
    const target = new URL(match[1], base);
    if (target.origin !== site.origin) continue;
    assert.ok(target.pathname.startsWith(site.pathname), `${target.href} stays in the deployed site`);
    const relative = decodeURIComponent(target.pathname.slice(site.pathname.length));
    if (!relative) continue;
    assert.ok((await stat(new URL('dist-site/' + relative, root))).isFile(), `${relative} exists`);
  }
}

const entry = await read('community/entry.js');
for (let [href, expected] of [
  ['https://christmas.paiven.ccwu.cc/', 'https://christmas.paiven.ccwu.cc/wish/'],
  ['https://paiwoo.github.io/christmas-tree/', 'https://paiwoo.github.io/christmas-tree/wish/'],
]) {
  let mutations = 0;
  let observer;
  const alternate = {
    get href() { return href; },
    set href(value) { href = value; mutations++; if (mutations > 2) throw new Error('Alternate entry mutation loop'); observer?.(); },
  };
  const elements = [];
  const listeners = new Map();
  runInNewContext(entry.replaceAll('import.meta.url', "'https://example.test/community/entry.js'"), {
    location: { protocol: 'https:' }, URL,
    MutationObserver: class { constructor(callback) { observer = callback; } observe() {} },
    document: { getElementById: () => alternate, createElement: () => ({ setAttribute() {}, addEventListener(type, listener) { listeners.set(type, listener); } }), head: { append() {} }, body: { append: el => elements.push(el) } },
  });
  assert.equal(href, expected);
  observer();
  assert.equal(mutations, 1, 'An already-correct alternate URL is not set again');
  assert.equal(elements.length, 1);
  for (const key of [' ', 'Enter', 'h', 'r']) {
    let stopped = false;
    listeners.get('keydown')({ key, stopPropagation() { stopped = true; }, preventDefault() { assert.fail('Native button activation must remain available'); } });
    assert.equal(stopped, true, `${key} stays on the community entry instead of reaching tree shortcuts`);
  }
}
let offlineMounted = false;
runInNewContext(entry.replaceAll('import.meta.url', "'file:///community/entry.js'"), { location: { protocol: 'file:' }, document: { getElementById() { offlineMounted = true; } } });
assert.equal(offlineMounted, false);
assert.ok(!entry.includes('panel.css') && !entry.includes('<img'), 'Dialog styles and QR image are not requested at startup');
const panelSource = await read('community/panel.js');
assert.ok(panelSource.includes('截图保存后用微信扫一扫'));
assert.ok(panelSource.includes('微信搜索：派温正在生成'));
assert.ok(!panelSource.includes('长按识别') && !panelSource.includes('download='));
let hideEntry;
const panelEntry = { hidden: false };
let focused = false;
let panel;
const panelContext = {
  URL, HTMLDialogElement: class {}, MutationObserver: class { observe() {} },
  document: {
    head: { append(link) { link.onload(); } },
    body: { append() {}, matches: () => false },
    createElement(tag) {
      if (tag === 'link') return {};
      panel = { open: false, setAttribute() {}, addEventListener() {},
        querySelector() { return { addEventListener(type, listener) { hideEntry = listener; } }; },
        showModal() { this.open = true; }, close() { this.open = false; },
      };
      return panel;
    },
    getElementById(id) { assert.equal(id, 'shapeBtn'); return { focus() { focused = true; } }; },
  },
};
runInNewContext(panelSource.replace('export async function', 'async function').replaceAll('import.meta.url', "'https://example.test/wish/community/panel.js'") + '\nglobalThis.openPanel = openCommunity;', panelContext);
await panelContext.openPanel(panelEntry);
assert.equal(panel.open, true);
hideEntry();
assert.equal(panel.open, false);
assert.equal(panelEntry.hidden, true);
assert.equal(focused, true, 'Hiding the entry moves focus to an existing visible control');
console.log('Passed: build isolation, unchanged core files, nested paths, shared resources, alternate routes, and offline entry exclusion');

import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, sep } from 'node:path';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const mode = process.argv[2] || 'public';
assert.ok(['public', 'pure', 'site'].includes(mode), 'Build mode must be public, pure, or site');
const output = resolve(root, `dist-${mode}`);
assert.ok(output.startsWith(resolve(root) + sep) && resolve(output, '..') === resolve(root), 'Output must stay inside this project');
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
const source = await readFile(resolve(root, 'index.html'), 'utf8');
const community = /<!-- COMMUNITY:START -->\r?\n[\s\S]*?<!-- COMMUNITY:END -->\r?\n/;
assert.equal(source.match(/<!-- COMMUNITY:START -->/g)?.length, 1, 'Expected one community entry block');
const pure = source.replace(community, '');
assert.notEqual(pure, source, 'Community entry must be removed from the pure build');
for (const path of ['audio', 'docs', 'fonts', 'models', 'src', 'vendor', '.nojekyll', 'favicon.svg', 'styles.css', 'LICENSE', 'THIRD_PARTY.md']) {
  await cp(resolve(root, path), resolve(output, path), { recursive: true });
}
await writeFile(resolve(output, 'index.html'), mode === 'public' ? source : pure);
if (mode === 'public') await cp(resolve(root, 'community'), resolve(output, 'community'), { recursive: true });
if (mode === 'site') {
  await mkdir(resolve(output, 'wish'), { recursive: true });
  // The document base also keeps the existing audio URL and import map on the shared asset root.
  const wish = source.replace('<head>', '<head>\n<base href="../">').replaceAll('href="community/', 'href="wish/community/').replaceAll('src="community/', 'src="wish/community/');
  await writeFile(resolve(output, 'wish/index.html'), wish);
  await cp(resolve(root, 'community'), resolve(output, 'wish/community'), { recursive: true });
}
console.log(`Built ${mode}: ${output}`);

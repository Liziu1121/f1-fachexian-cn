import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { Script } from 'node:vm';

const root = fileURLToPath(new URL('./', import.meta.url));
const read = name => readFile(join(root, name), 'utf8').then(s => s.replaceAll('\r\n', '\n'));

// The mirror has no root package, bundler or dependency step. Install only
// the pinned animation packages on a clean build. No client CDN requests.
async function dependencies() {
  const { dependencies } = JSON.parse(await read('package.json'));
  for (const [name, version] of Object.entries(dependencies)) {
    const pkg = await read(`node_modules/${name}/package.json`).catch(() => '{}');
    if (JSON.parse(pkg).version === version) continue;
    const args = ['ci', '--ignore-scripts', '--no-audit', '--no-fund'];
    execFileSync('npm', args, { cwd: root, shell: process.platform === 'win32', stdio: 'inherit' });
    break;
  }
}

export async function installMotion(site, page, replace) {
  await dependencies();
  const vendors = ['gsap/dist/gsap.min.js', 'gsap/dist/ScrollTrigger.min.js', 'lenis/dist/lenis.min.js'];
  const libs = await Promise.all(vendors.map(name => read('node_modules/' + name)));
  const components = await Promise.all(['config.ts', 'text.js', 'hero.js', 'interaction.js', 'scroll.js', 'index.js'].map(read));
  const vendorCode = libs.join('\n;\n').replace(/^\/\/# sourceMappingURL=.*$/gm, '');
  const js = `((loadVendors) => {
    'use strict';
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    ${components.join('\n')}
  })(function loadVendors() {
    ${vendorCode}
  });`;
  new Script(js, { filename: 'motion.js' });
  const css = await read('motion.css');
  const ref = (name, data) => './motion.' + name + '?v=' + createHash('sha256').update(data).digest('hex').slice(0,12);
  await Promise.all([writeFile(join(site,'motion.js'),js), writeFile(join(site,'motion.css'),css)]);
  const style = '<link rel="stylesheet" href="./home.css">';
  const app = '<script defer src="./app.js"></script>';
  page = replace(page, style, style + `\n  <link rel="stylesheet" href="${ref('css',css)}">`, 'index.html');
  return replace(page, app, `<script defer src="${ref('js',js)}"></script>\n  ` + app, 'index.html');
}

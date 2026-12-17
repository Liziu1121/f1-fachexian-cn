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
  const vendors = ['gsap/dist/gsap.min.js', 'gsap/dist/ScrollTrigger.min.js', 'gsap/dist/Flip.min.js', 'lenis/dist/lenis.min.js'];
  const libs = await Promise.all(vendors.map(name => read('node_modules/' + name)));
  const components = await Promise.all([
    'config.ts', 'scene.js', 'text.js', 'hero.js', 'interaction.js', 'standings.js',
    'gallery.js', 'scroll.js', 'switches.js', 'pageTransition.ts', 'index.js'
  ].map(read));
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

// The mirror owns its page state. Only redirect its animation clock and
// measurements; a failed or disabled bundle still has the native renderer.
export function connectFrames(app, replace) {
  const edit=(from,to)=>{ app=replace(app,from,to,'scroll motion'); };
  const start=app.indexOf('      const box=home?flow.getBoundingClientRect()');
  const end=app.indexOf('      document.body.style.setProperty("--read-progress"',start);
  if (start<0 || end<start) throw Error('Missing scene geometry hook');
  const native=app.slice(start,end);
  edit(native,`      const geometry=window.F1Motion?.geometry;
      const {slides,images,heroTop,length,travel}=geometry?.read(hero,flow,steps,glide,home,schedule) ?? (()=>{
${native}        return {slides,images,heroTop,length};
      })();
`);
  edit('scenes.opening(heroTop,headerHeight,blend)','scenes.opening(heroTop,headerHeight,blend,travel)');
  edit('function opening(top, header, blend)', 'function opening(top, header, blend, travelRange)');
  edit('stage.offsetHeight - hero.offsetHeight','travelRange ?? (stage.offsetHeight - hero.offsetHeight)');
  edit('        const {top,bottom} = el.getBoundingClientRect();',
    '        const {top,bottom} = window.F1Motion?.geometry?.rect(el) ?? el.getBoundingClientRect();');
  edit('      requestAnimationFrame(render);', '      (window.F1Motion?.frame || requestAnimationFrame)(render);');
  return app;
}

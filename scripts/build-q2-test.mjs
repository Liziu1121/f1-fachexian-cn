import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Script } from 'node:vm';

export async function installQ2Test(root, site) {
  const directory = join(site, 'q2-test');
  const sources = join(root, 'live');
  const [index, template, dashboard, script] = await Promise.all([
    readFile(join(site, 'index.html'), 'utf8'),
    ...['q2-test.html', 'dashboard.html', 'q2-test.js'].map(file => readFile(join(sources, file), 'utf8')),
  ]);
  const wanted = ['style.css', 'live.css', 'circuit-sectors.css', 'data.js', 'content.js',
    'editorial.js', 'locale.js', 'content-data.js', 'positions.js', 'live.js'];
  const tags = index.match(/^\s*<(?:link|script) [^\r\n]+/gm);
  const assets = wanted.map(file => {
    const tag = tags?.find(line => line.includes(`"./${file}"`) || line.includes(`"./${file}?`));
    if (!tag) throw new Error(`Q2 test dashboard asset missing: ${file}`);
    return tag.trim().replace('"./', '"../');
  });
  new Script(script, { filename: 'q2-test.js' });
  const version = createHash('sha256').update(script).digest('hex').slice(0, 12);
  assets.push(`<script defer src="./replay.js?v=${version}"></script>`);
  const notes = dashboard.replace('车手位置按小段计时估算。', '车位来自历史坐标采样，排名、分段和赛况按归档时间推进。');
  const page = template.replace('<!-- Dashboard assets -->', assets.join('\n  ')).replace('<!-- Live dashboard -->', notes);
  await mkdir(directory, { recursive: true });
  await Promise.all([
    writeFile(join(directory, 'index.html'), page),
    writeFile(join(directory, 'replay.js'), script),
    copyFile(join(root, 'content', 'q2-test.json'), join(directory, 'recording.json')),
  ]);
}

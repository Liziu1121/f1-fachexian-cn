import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { request, xmlText } from './feeds.mjs';

const text = markup => xmlText(markup.replace(/<[^>]*>/g, ' ')).replace(/&nbsp;|\s+/g, ' ').trim();
const week = 7 * 86400_000;
const origin = 'https://www.formula1.com';

export function parseStartingGrid(html, { id, year, url }) {
  let path;
  try { path = new URL(url); } catch { return null; }
  const payload = html.replaceAll('\\"', '"');
  if (path.origin !== origin || !path.pathname.startsWith(`/en/results/${year}/races/${id}/`) ||
      !path.pathname.endsWith('/starting-grid') ||
      !payload.includes(`"contentId":"${id}"`) ||
      !/STARTING GRID/i.test(text(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? ''))) return null;
  const head = html.match(/<thead\b[^>]*>([\s\S]*?)<\/thead>/i)?.[1] ?? '';
  const headings = [...head.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map(([, cell]) => text(cell).toLowerCase());
  if (headings.slice(0, 4).join(' ') !== 'pos. no. driver team') return null;
  const body = html.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i)?.[1] ?? '';
  const rows = [...body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].flatMap(([, row]) => {
    const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(([, cell]) => text(cell));
    if (cells.length < 4 || !/^(?:\d{1,2}|PIT LANE|PL|DNS|DQ|DSQ|NC|WD)$/i.test(cells[0]) ||
        !/^\d{1,3}$/.test(cells[1]) || !cells[2] || !cells[3]) return [];
    return [[...cells.slice(0, 4), cells[4] || '']];
  });
  if (rows.length >= 10 && new Set(rows.map(row => row[1])).size === rows.length) return rows;
  return !rows.length && /\bNo results available\b/i.test(text(body)) ? [] : null;
}

export function patchStartingGrid(app, replace) {
  const edit = (from, to) => { app = replace(app, from, to, 'app.js'); };
  edit('      const gridLabel=meta?.failed?"暂时无法读取 F1 官方发车表。":meta?.pending?"F1 尚未公布本站正赛发车表。":"正在核对 F1 官方发车表。";',
    '      const en=window.F1_LOCALE.english();\n' +
    '      const qualifying=data.races[k].sessions.q;\n' +
    '      const beforeQualifying=Number.isFinite(Date.parse(qualifying))&&Date.parse(qualifying)>Date.now();\n' +
    '      const gridLabel=beforeQualifying ? (en?"Starting grid follows official publication after qualifying. Qualifying starts at ":"正赛发车顺位将在排位赛后公布。本站排位赛开始于 ")+time(qualifying) :\n' +
    '        meta?.pending ? (en?"The official starting grid has not been published yet.":"本站正赛发车表尚未公布。") :\n' +
    '        meta?.failed ? (en?"Could not load the official starting grid.":"暂时无法读取 F1 官方发车表。") :\n' +
    '        (en?"Checking the official starting grid…":"正在核对 F1 官方发车表。");');
  edit('    } else if (grid&&Array.isArray(res?.rows)&&!hasSnapshot) {',
    '    } else if (grid&&(!res?.failed&&Array.isArray(res?.rows)||Date.parse(data.races[k].sessions.q)>Date.now())&&!hasSnapshot) {');
  edit('      state.resultMeta[metaKey] = {at:res.at,pending:true};',
    '      state.resultMeta[metaKey] = {at:res?.at,pending:true};');
  edit('  async function refreshRace(force = false) {',
    '  if (canUseServer) setInterval(()=>{if(!document.hidden&&currentPage==="race"&&state.session==="grid"&&Date.parse(data.races[state.race].sessions.q)<=Date.now()) refreshRace();},60000);\n\n' +
    '  async function refreshRace(force = false) {');
  return app;
}

const json = path => readFile(path, 'utf8').then(JSON.parse).catch(() => null);
const write = (path, value) => writeFile(path, JSON.stringify(value) + '\n');

export async function buildStartingGrids(site, cacheDir, now = Date.now(), additionalRounds = {}) {
  const source = await readFile(join(site, 'data.js'), 'utf8');
  const data = JSON.parse(source.match(/^window\.F1_DATA\s*=\s*(\{[^\r\n]+\});/m)?.[1] ?? '{}');
  const cachePath = join(cacheDir, 'starting-grids.json');
  const cache = await json(cachePath) ?? {};
  const entries = Object.entries({ ...data.races, ...additionalRounds });
  for (let start = 0; start < entries.length; start += 6) {
    await Promise.all(entries.slice(start, start + 6).map(async ([round, race]) => {
      const when = Date.parse(race.sessions.q);
      const raceAt = Date.parse(race.sessions.race);
      const year = new Date(raceAt).getUTCFullYear();
      if (!Number.isFinite(when) || !Number.isInteger(year) || !/^\d+$/.test(race.id)) return;
      const dir = join(site, 'api', 'results', round);
      const file = join(dir, 'grid.json');
      const venue = round.replace(/^2027-/, '');
      const source = `${origin}/en/results/${year}/races/${race.id}/${venue}/starting-grid`;
      const at = new Date(now).toISOString();
      const cacheKey = `${year}/${race.id}`;
      const stored = cache[cacheKey];
      let report = stored;
      if (now < when) report = { rows: [], at, pending: true, source: 'F1 官方' };
      else if (!stored?.rows?.length || now - raceAt < week) {
        const rows = await request(source, { redirect: 'follow' }).then(async response =>
          parseStartingGrid(await response.text(), { id: race.id, year, url: response.url })).catch(() => null);
        if (rows?.length) {
          report = { rows, at, source: 'F1 官方' };
          cache[cacheKey] = report;
        } else if (!report?.rows?.length) {
          const mirror = await json(file);
          report = mirror?.rows?.length ? mirror : { rows: [], at, pending: Array.isArray(rows), failed: rows === null, source: 'F1 官方' };
        }
      }
      if (report) {
        await mkdir(dir, { recursive: true });
        await write(file, report);
      }
    }));
  }
  await mkdir(cacheDir, { recursive: true });
  await write(cachePath, cache);
}

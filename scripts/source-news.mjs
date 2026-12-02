import { readFile, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { fillEdition } from './editorial-desk.mjs';
import { xmlText } from './feeds.mjs';

const hour = 3600_000;
const publishers = new Map([
  ['F1', [['www.formula1.com'], /^\/en\/latest\/article\//]],
  ['Sky Sports', [['www.skysports.com'], /^\/f1\/news\//]],
  ['Motorsport.com', [['www.motorsport.com', 'au.motorsport.com'], /^\/f1\/news\//]],
]);
const ignored = /\b(?:f1 academy|quiz|betting|schedule and how to watch|buy tickets)\b/i;
const stop = new Set('the for and that with from this says after what why how was grand prix formula will day get could goes'.split(' '));
const words = text => new Set((text.toLowerCase().match(/[a-z]{3,}/g) || []).filter(word => !stop.has(word)));
function publisherUrl(value, source) {
  const rule = publishers.get(source);
  if (!rule) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && rule[0].includes(url.hostname) && rule[1].test(url.pathname);
  } catch { return false; }
}

const plain = value => xmlText(String(value || '').replace(/<\/(?:p|li|h[1-6])>|<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

function sourceBody(html, source) {
  if (source !== 'F1') {
    const encoded = html.match(/"articleBody"\s*:\s*("(?:[^"\\]|\\[\s\S])*")/)?.[1];
    if (encoded) return plain(JSON.parse(encoded)).slice(0, 16_000);
    const body = html.match(/<(?:div|article)\b[^>]*class="[^"]*(?:sdc-article-body|ms-article-content|article-content)[^"]*"[^>]*>([\s\S]*?)(?:<footer|<aside|<div[^>]*comments|<\/article)/i)?.[1];
    return [...(body ?? '').matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(match => plain(match[1]))
      .filter(text => text.length > 40).join(' ').slice(0, 16_000);
  }
  const main = html.split(/<footer\b/i)[0].split(/Unlock exclusive F1 content/i)[0];
  return [...main.matchAll(/<p\b[^>]*class="[^"]*typography-module_body[^"]*"[^>]*>([\s\S]*?)<\/p>/g)]
    .map(([, text]) => plain(text)).filter(text => text.length >= 42).join('\n').slice(0, 5600);
}

export async function readSource(row) {
  const publisher = row[7].source;
  let url = new URL(row[7].url);
  if (publisher === 'Sky Sports') {
    url.pathname = url.pathname.replace(/^\/f1\/news\/\d{4,5}\/(?=\d+\/)/, '/f1/news/');
  }
  for (let hop = 0; hop < 3; hop++) {
    if (!publisherUrl(url, publisher)) return null;
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(7500) });
    if (response.ok) {
      const body = sourceBody(await response.text(), publisher);
      return body.length >= 330 ? { publisher, title: row[2], date: row[1], url: url.href, body } : null;
    }
    if (response.status === 404 && publisher === 'Motorsport.com' && url.hostname === 'www.motorsport.com') {
      url.hostname = 'au.motorsport.com';
      continue;
    }
    const location = response.headers.get('location');
    if (![301, 302, 303, 307, 308].includes(response.status) || !location) return null;
    url = new URL(location, url);
  }
  return null;
}

const sessionReport = /^\/en\/latest\/article\/(fp[123]|sprint-qualifying|qualifying|sprint|race)-/;
const codes = {
  fp1: 'fp1', fp2: 'fp2', fp3: 'fp3', 'sprint-qualifying': 'sq', qualifying: 'q', sprint: 'sprint', race: 'race',
};
export async function sourceNews(rows, existingNotes, results, cacheDir, options, now = Date.now()) {
  const file = join(cacheDir, 'verified-source-news.json');
  const archive = await readFile(file, 'utf8').then(JSON.parse, error => {
    if (error.code !== 'ENOENT') throw error;
    return { articles: {} };
  });
  const recent = rows.filter(row => publisherUrl(row[7]?.url, row[7]?.source) && !ignored.test(row[2]) &&
    Date.parse(row[1]) <= now && Date.parse(row[1]) >= now - 96 * hour);
  const articles = recent.filter(row => row[7].source === 'F1');
  const supported = results.items.filter(row => results.notes[row[0]]?.classification)
    .sort((a, b) => Date.parse(b[1]) - Date.parse(a[1]));
  const media = recent.filter(row => row[7].source !== 'F1');
  const fetches = new Map();
  function evidence(row) {
    const url = row[7].url;
    if (!fetches.has(url)) fetches.set(url, readSource(row).catch(() => null));
    return fetches.get(url);
  }
  let newOfficial = 0;
  for (const article of articles) {
    const [, stamp, , , , , , info] = article;
    const url = new URL(info.url);
    const code = codes[url.pathname.match(sessionReport)?.[1]];
    if (!code) continue;
    const verified = supported.find(row => {
      if (Math.abs(Date.parse(row[1]) - Date.parse(stamp)) > 16 * hour) return false;
      const round = row[7].round;
      const resultId = code === 'race' ? `report-${round}` : `report-${round}-${code}`;
      return row[0] === resultId && url.pathname.includes(round);
    });
    if (!verified) continue;
    const report = results.notes[verified[0]];
    const winner = report.classification.en.rows.find(row => String(row[0]) === '1')?.[2];
    const family = winner?.split(' ').at(-1)?.toLowerCase();
    if (!family || !words(article[2]).has(family)) continue;
    const id = article[0];
    const siteReport = (reportId, source, references) => ({
      item: [reportId, stamp, verified[2], '', '赛况报道', verified[5], verified[6],
        { ...verified[7], source, generated: true }],
      note: { ...report, sources: [...references.map(ref => ref.publisher), 'F1 官方成绩'] },
      refs: references.map(({ publisher, url }) => ({ publisher, url })),
    });
    // An official results story becomes a normal article only when the winner and session match the classification.
    if (!existingNotes[id]?.fullTextZh?.length && archive.articles[id]?.item[1] !== stamp) {
      const primary = await evidence(article);
      if (primary && words(primary.body).has(family)) {
        archive.articles[id] = siteReport(id, 'F1 官方来源', [primary]);
        newOfficial++;
      }
    }
  }
  const edition = await fillEdition({ archive, media, evidence, now, ...options });
  await writeFile(file + '.tmp', JSON.stringify(archive) + '\n');
  await rename(file + '.tmp', file);
  const entries = Object.values(archive.articles).filter(entry => !entry.item[0].startsWith('original-') &&
    (entry.item[7].editorial !== 'original' || entry.item[7].topicKey));
  console.log(`Editorial window ${edition.window}: ${edition.published}/${edition.target} verified originals. ${newOfficial} new F1 reports.`);
  if (edition.published < edition.target) console.warn('::warning::Editorial edition is short of five verified originals.');
  return { edition, items: entries.map(entry => entry.item), notes: Object.fromEntries(entries.map(entry => [entry.item[0], entry.note])) };
}

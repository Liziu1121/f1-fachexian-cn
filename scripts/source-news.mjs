import { createWriter } from './news-writer.mjs';
import { readFile, writeFile, rename, appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import { editorialUrl, fillEdition, hasEditorialSources, timelySource } from './editorial-desk.mjs';
import { publisherHeadlines, xmlText } from './feeds.mjs';
import { yahooSyndication } from './news-syndication.mjs';

const hour = 3600_000;
const ignored = /\b(?:f1 academy|quiz|betting|schedule and how to watch|buy tickets)\b/i;
const stop = new Set('the for and that with from this says after what why how was grand prix formula will day get could goes'.split(' '));
const words = text => new Set((text.toLowerCase().match(/[a-z]{3,}/g) || []).filter(word => !stop.has(word)));

// Keep the publisher stream independent from the bilingual article quota.
export function mediaUpdates(rows, now = Date.now()) {
  const selected = [], links = new Set();
  for (const row of [...rows].sort((a, b) => Date.parse(b[1]) - Date.parse(a[1]))) {
    const { source, url } = row[7] ?? {};
    if (!editorialUrl(source, url) || !row[2] || ignored.test(row[2]) ||
        /how to watch|live stream|odds|bet builder|formula [23]|indycar|indy 500/i.test(row[2]) ||
        !(Date.parse(row[1]) <= now && Date.parse(row[1]) >= now - 72 * hour)) continue;
    const path = canonicalPath(url);
    const title = words(row[2]);
    const review = /\b(?:right of review|overturn .{0,35}penalty)\b/i;
    if (links.has(path) || selected.some(prior => {
      const other = words(prior[2]);
      const overlap = [...title].filter(word => other.has(word)).length;
      return row[2] === prior[2] || (review.test(row[2]) && review.test(prior[2]) && overlap >= 2) ||
        (overlap >= 3 && overlap >= 0.5 * Math.min(title.size, other.size));
    })) continue;
    links.add(path);
    selected.push(row);
    if (selected.length === 4) break;
  }
  return selected;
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
    .map(([, text]) => plain(text)).filter(text => text.length >= 42).join('\n').slice(0, 16_000);
}

const canonicalPath = value => {
  const parsed = new URL(value);
  return parsed.hostname + parsed.pathname.replace(/\/$/, '');
};
const articleSlug = value => new URL(value).pathname.split('/').filter(Boolean).at(-2);

export function syndicatedMotorsportLinks(html) {
  return [...html.matchAll(/<link\b[^>]*>/gi)].flatMap(([link]) => {
    if (!/\brel=["']alternate["']/i.test(link)) return [];
    const href = link.match(/\bhref=["']([^"']+)["']/i)?.[1];
    return editorialUrl('Motorsport.com', href) ? [canonicalPath(href)] : [];
  });
}

export async function readSource(row, report = () => {}) {
  const publisher = row[7].source;
  const original = new URL(row[7].url);
  const candidates = [original.href];
  const fallback = new URL(original);
  if (publisher === 'Sky Sports') {
    fallback.pathname = fallback.pathname.replace(/^\/f1\/news\/\d{4,5}\/(?=\d+\/)/, '/f1/news/');
    candidates.unshift(fallback.href);
  } else if (publisher === 'Motorsport.com' && original.hostname === 'www.motorsport.com') {
    fallback.hostname = 'au.motorsport.com';
    candidates.push(fallback.href);
  }
  const fetched = new Set();
  for (const candidate of new Set(candidates)) {
    let url = new URL(candidate);
    for (let hop = 0; hop < 3; hop++) {
      if (!editorialUrl(publisher, url) || fetched.has(url.href)) break;
      fetched.add(url.href);
      try {
        const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(6500), headers: {
          Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en-GB,en;q=0.9',
          'User-Agent': 'F1-Fachexian-Newsroom/1.0',
        } });
        if (response.ok) {
          const html = await response.text();
          const body = sourceBody(html, publisher);
          report(body.length >= 330 ? 'verified' : 'empty body');
          if (body.length >= 330) return { publisher, title: row[2], date: row[1], url: url.href, body,
            ...(publisher === 'Autosport' ? { motorsportLinks: syndicatedMotorsportLinks(html) } : {}) };
          break;
        }
        const location = response.headers.get('location');
        if (![301, 302, 303, 307, 308].includes(response.status) || !location) {
          report('HTTP ' + response.status);
          break;
        }
        url = new URL(location, url);
      } catch (error) {
        report(error.name || 'network error');
        break;
      }
    }
  }
  return null;
}

const sessionReport = /^\/en\/latest\/article\/(fp[123]|sprint-qualifying|qualifying|sprint|race)-/;
const codes = {
  fp1: 'fp1', fp2: 'fp2', fp3: 'fp3', 'sprint-qualifying': 'sq', qualifying: 'q', sprint: 'sprint', race: 'race',
};

// Actions caches can be evicted. Restore both the published topic keys and
// unreleased slots from the same Pages deployment, preserving original dates.
export function recoverOriginals(feed, notes) {
  const articles = {};
  for (const row of [...feed.items, ...(feed.scheduledItems ?? [])]) {
    const [id, stamp, title, , kind, , zh, info] = row;
    const note = notes[id];
    if (!/^desk-[a-f0-9]{20}$/.test(id) || info?.editorial !== 'original' || !info.topicKey ||
        !info.bodyRevision || note?.revision !== info.bodyRevision || info.availableAt !== Date.parse(stamp) ||
        !title || !zh?.title || !note.fullTextZh?.length || !note.fullTextEn?.length ||
        !hasEditorialSources(note.references)) continue;
    const { source, round, subjects, editorial, topicKey, availableAt } = info;
    articles[id] = {
      item: [id, stamp, title, '', kind, '', zh, { source, round, subjects, editorial, topicKey, availableAt }],
      note, refs: note.references.filter(r=>['Sky Sports','Motorsport.com','F1'].includes(r.name))
        .map(({ name, url }) => ({ publisher: name, url })),
    };
  }
  return articles;
}

async function previousOriginals() {
  const repository = process.env.GITHUB_REPOSITORY;
  if (!repository || !/^[\w-]+\/[\w.-]+$/.test(repository)) return {};
  const [owner, repo] = repository.split('/');
  const get = async endpoint => {
    const response = await fetch(`https://${owner}.github.io/${repo}/api/news/${endpoint}.json?edition=${Math.floor(Date.now()/60000)}`,
      { signal: AbortSignal.timeout(10000), redirect: 'error' });
    if (!response.ok) throw new Error(endpoint + ' HTTP ' + response.status);
    return response.json();
  };
  try {
    const articles = recoverOriginals(...await Promise.all([get('latest'), get('generated')]));
    console.log('Restored original articles from Pages: ' + Object.keys(articles).length);
    return articles;
  } catch (error) {
    console.warn('::warning::Could not restore previous news edition: ' + error.message);
    return {};
  }
}

export async function sourceNews(rows, existingNotes, results, cacheDir, options, now = Date.now()) {
  const file = join(cacheDir, 'verified-source-news.json');
  const archive = await readFile(file, 'utf8').then(JSON.parse).catch(async error => {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
    return { articles: {} };
  });
  // A cache hit can still predate the deployed edition (failed deploy, cache
  // eviction or a different runner). Public dates and reservations win.
  Object.assign(archive.articles, await previousOriginals());
  const staged = await readFile(new URL('../content/editorial-staged.json', import.meta.url), 'utf8')
    .then(JSON.parse, error => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
  for (const entry of staged) {
    const [id, stamp, , , , , , info] = entry.item;
    if (!/^desk-[a-f0-9]{20}$/.test(id) || info.editorial !== 'original' ||
        !info.topicKey || Date.parse(stamp) !== info.availableAt ||
        !entry.note.fullTextZh?.length || !entry.note.fullTextEn?.length ||
        !hasEditorialSources(entry.note.references)) throw new Error('Invalid staged original: ' + id);
    archive.articles[id] ??= entry;
  }
  const recent = rows.filter(row => editorialUrl(row[7]?.source, row[7]?.url) && !ignored.test(row[2]) &&
    timelySource(row, now));
  const articles = recent.filter(row => row[7].source === 'F1');
  const supported = results.items.filter(row => results.notes[row[0]]?.classification)
    .sort((a, b) => Date.parse(b[1]) - Date.parse(a[1]));
  const alternates = recent.filter(row => row[7].source === 'Autosport');
  const fetches = new Map();
  // RSS and syndicated articles rotate out quickly. Keep only evidence from
  // validated responses, in the private build cache, never in the site JSON.
  const evidencePath = join(cacheDir, 'editorial-evidence.json');
  const prior = await readFile(evidencePath, 'utf8').then(JSON.parse).catch(() => ({}));
  const saved = {};
  const proofKey = row => JSON.stringify([row[7].source, row[7].url, row[1], row[2]]);
  for (const row of recent) {
    const key = proofKey(row);
    const proof = prior[key];
    if (proof?.body && proof.publisher === row[7].source && proof.date === row[1] &&
        proof.title === row[2] && editorialUrl(proof.publisher, proof.url)) saved[key] = proof;
  }
  const sourceChecks = new Map();
  function report(source, status) {
    const counts = sourceChecks.get(source) ?? new Map();
    counts.set(status, (counts.get(status) ?? 0) + 1);
    sourceChecks.set(source, counts);
  }
  function readOnce(row) {
    const { source, url } = row[7];
    if (!fetches.has(url)) fetches.set(url, readSource(row, status => report(source, status)));
    return fetches.get(url);
  }
  const yahoo = yahooSyndication(report);
  let feedEvidence;
  async function excerptFor(row) {
    feedEvidence ??= publisherHeadlines().then(items => new Map(items.filter(item => item.source === 'Motorsport.com')
      .map(item => [canonicalPath(item.url), item])));
    const item = (await feedEvidence).get(canonicalPath(row[7].url));
    if (!item?.editorialExcerpt || item.editorialExcerpt.length < 100 ||
        item.title !== row[2] || item.date !== Date.parse(row[1])) return null;
    report('Motorsport.com', 'verified publisher feed excerpt');
    return { publisher: item.source, url: item.url, title: item.title, date: row[1],
      body: item.editorialExcerpt, limitedEvidence: true };
  }
  async function readEvidence(row) {
    const primary = await readOnce(row);
    if (primary || row[7].source !== 'Motorsport.com') return primary;
    const syndicated = await yahoo(row);
    if (syndicated) return syndicated;
    const url = row[7].url;
    const title = words(row[2]);
    const matches = alternates.filter(candidate => {
      if (Math.abs(Date.parse(row[1]) - Date.parse(candidate[1])) > 36 * hour) return false;
      if (articleSlug(candidate[7].url) === articleSlug(url)) return true;
      const other = words(candidate[2]);
      const shared = [...title].filter(word => other.has(word)).length;
      return shared >= 4 && shared / Math.min(title.size, other.size) >= .65;
    }).slice(0, 3);
    for (const candidate of matches) {
      const edition = await readOnce(candidate);
      if (!edition?.motorsportLinks.includes(canonicalPath(url))) continue;
      report('Motorsport.com', 'verified alternate edition');
      return { publisher: 'Motorsport.com', url, title: row[2], date: row[1], body: edition.body,
        syndicatedBody: edition.url, syndicatedPublisher: 'Autosport' };
    }
    return excerptFor(row);
  }
  async function evidence(row) {
    const key = proofKey(row);
    const cached = saved[key];
    const current = await readEvidence(row).catch(error => {
      report(row[7].source, error.name || 'read error');
      return null;
    });
    if (cached && (!current || (current.limitedEvidence && !cached.limitedEvidence))) {
      report(cached.publisher, 'restored previously verified evidence');
      return cached;
    }
    if (current) saved[key] = current;
    return current;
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
  const ledgerFile = join(cacheDir, 'editorial-rejections.json');
  const ledger = await readFile(ledgerFile, 'utf8').then(JSON.parse).catch(()=>({}));
  for (const [key, value] of Object.entries(ledger)) if (now-value.time > 7*24*hour) delete ledger[key];
  const enabled = process.env.GITHUB_ACTIONS === 'true' || Boolean(process.env.F1_MODEL_DIR);
  const writer = enabled ? createWriter(ledger, Number(process.env.F1_WRITER_BUDGET_MS)||400000) : undefined;
  if (writer) writer.clock = Date.now;
  let edition = await fillEdition({ archive, media: recent, evidence, now, results, writer, ...options });
  if (writer) {
    console.log('Automatic newsroom: ' + JSON.stringify(writer.stats));
    await writeFile(ledgerFile, JSON.stringify(ledger));
    if (Date.now() >= edition.nextStartsAt) {
      edition = await fillEdition({ archive, media: [], now: Date.now(), ...options });
    }
    edition.writer = writer.stats;
  }
  await writeFile(evidencePath, JSON.stringify(saved));
  await writeFile(file + '.tmp', JSON.stringify(archive) + '\n');
  await rename(file + '.tmp', file);
  const entries = Object.values(archive.articles).filter(entry => !entry.item[0].startsWith('original-') &&
    (entry.item[7].editorial !== 'original' || entry.item[7].topicKey));
  const status = `Editorial window ${edition.window}: ${edition.published}/${edition.target} published, ${edition.preparedNext}/${edition.target} prepared for the next window and ${edition.preparedLater}/${edition.target} for the following window. ${newOfficial} new F1 reports.`;
  console.log(status);
  const intake = [...sourceChecks].map(([source, counts]) => source + ' · ' +
    [...counts].map(([label, count]) => label + ' ' + count).join(', '));
  const queued = entries.filter(entry => entry.item[7].availableAt >= edition.nextStartsAt - 2 * hour);
  const analyses = queued.filter(entry => entry.item[4] === '数据分析').length;
  intake.push(`${recent.length} eligible headlines. Current and upcoming originals: ${queued.length - analyses} reports, ${analyses} analyses.`);
  for (const check of intake) console.log('Editorial intake: ' + check);
  if (writer) intake.push('Writer: ' + JSON.stringify(writer.stats));
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY,
    '### 原创新闻\n\n' + [status, ...intake].join('\n\n') + '\n\n');
  if (edition.published < edition.target) console.warn('::warning::Editorial edition is short of five verified originals.');
  if (Math.min(edition.preparedNext, edition.preparedLater) < edition.target) {
    console.warn('::warning::Upcoming editions are short of verified originals. ' + status);
  }
  return { edition, items: entries.map(entry => entry.item), notes: Object.fromEntries(entries.map(entry => [entry.item[0], entry.note])) };
}

import { request, xmlText } from './feeds.mjs';

const yahooFeed = 'https://sports.yahoo.com/f1/rss/';
const yahooArticle = /^https:\/\/sports\.yahoo\.com\/f1\/articles\/[a-z0-9-]+\.html$/i;
const motorsportArticle = /^https:\/\/(?:www|au)\.motorsport\.com\/(?:f1|imsa)\/news\/[a-z0-9-]+\/\d+\/?$/i;
const readTag = (item, name) => xmlText(item.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'i'))?.[1] ?? '');
const titleKey = title => xmlText(title).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '');
const linkKey = url => url.replace(/\/$/, '');

export function parseSyndicatedFeed(xml) {
  return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].flatMap(([, item]) => {
    if (readTag(item, 'dc:publisher') !== 'Motorsport' || readTag(item, 'source') !== 'Motorsport') return [];
    const url = readTag(item, 'link');
    const date = Date.parse(readTag(item, 'pubDate'));
    const title = titleKey(readTag(item, 'title'));
    if (!yahooArticle.test(url) || !title || !Number.isFinite(date)) return [];
    const html = readTag(item, 'content:encoded');
    const body = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
      .map(([, paragraph]) => xmlText(paragraph.replace(/<[^>]+>/g, '')).trim())
      .filter(line => line && !/^read also|^to read more/i.test(line)).join('\n').slice(0, 16_000);
    return body.length >= 330 ? [{ url, date, title, body }] : [];
  });
}

export function originalsOfYahooArticle(html) {
  return [...html.matchAll(/<link\b[^>]*>/gi)].flatMap(([tag]) => {
    if (!/\brel=["']canonical["']/i.test(tag)) return [];
    const url = xmlText(tag.match(/\bhref=["']([^"']+)["']/i)?.[1] ?? '');
    return motorsportArticle.test(url) ? [linkKey(url)] : [];
  });
}

export function yahooSyndication(report = () => {}) {
  let feed;
  return async row => {
    const original = row[7].url;
    if (!motorsportArticle.test(original)) return null;
    feed ??= request(yahooFeed, { signal: AbortSignal.timeout(5000) })
      .then(response => response.text()).then(parseSyndicatedFeed).catch(() => {
        report('Yahoo Sports', 'feed unavailable');
        return [];
      });
    const key = titleKey(row[2]);
    const published = Date.parse(row[1]);
    const candidates = (await feed).filter(candidate => candidate.title === key &&
      Math.abs(candidate.date - published) < 2 * 3600_000);
    if (candidates.length !== 1) return null;
    const [candidate] = candidates;
    const canonical = await request(candidate.url, { signal: AbortSignal.timeout(5000) })
      .then(response => response.text()).then(originalsOfYahooArticle).catch(() => []);
    if (!canonical.includes(linkKey(original))) return null;
    report('Motorsport.com', 'verified Yahoo syndication');
    return { publisher: 'Motorsport.com', url: original, title: row[2], date: row[1], body: candidate.body,
      syndicatedBody: candidate.url, syndicatedPublisher: 'Yahoo Sports' };
  };
}

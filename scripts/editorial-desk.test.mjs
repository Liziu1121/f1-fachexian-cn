import assert from 'node:assert/strict';
import { test } from 'node:test';
import { corroboratedArticle, fillEdition } from './editorial-desk.mjs';

const rounds = { qatar: ['卡塔尔', 'Qatar'] };
const people = Object.fromEntries(['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf']
  .map((name, index) => [name.toLowerCase(), { en: name, zh: '车手' + index, surname: name }]));
const now = Date.parse('2026-12-02T17:45:00Z');
const date = new Date(now - 600_000).toISOString();

function articles(name) {
  return [
    { publisher: 'Motorsport.com', date, url: `https://www.motorsport.com/f1/news/${name}/`,
      title: `${name} apologises for Qatar contact with Bravo`,
      body: `${name} apologised to Bravo after a first-lap clash in the Qatar Grand Prix.` },
    { publisher: 'Sky Sports', date, url: `https://www.skysports.com/f1/news/${name}/`,
      title: 'What happened at the Qatar Grand Prix',
      body: `${name} and Bravo touched wheels on the opening lap of the Qatar Grand Prix.` },
  ];
}

test('checks the two actual participants in both reports', () => {
  const [primary, secondary] = articles('Alpha');
  const news = corroboratedArticle([primary, secondary], rounds, people);
  assert.deepEqual(news.subjects, ['alpha', 'bravo']);
  assert.match(news.fullTextZh[0], /首圈/);
  assert.match(news.fullTextEn[1], /Alpha apologised to Bravo/);

  const differentCollision = { ...secondary,
    body: 'Charlie and Bravo touched wheels on the opening lap of the Qatar Grand Prix. Alpha later pitted.' };
  assert.equal(corroboratedArticle([primary, differentCollision], rounds, people), null);
  assert.equal(corroboratedArticle([primary, { ...secondary, url: 'https://example.org/f1/news/alpha' }], rounds, people), null);
});

test('publishes at most five distinct originals per window and retries without reprints', async () => {
  const media = Object.values(people).filter(person => person.en !== 'Bravo').flatMap(person => articles(person.en));
  const rows = media.map(ref => [null, ref.date, ref.title, null, null, null, null,
    { source: ref.publisher, url: ref.url }]);
  const byUrl = new Map(media.map(ref => [ref.url, ref]));
  const archive = { articles: {} };
  const options = { archive, media: rows, rounds, people, evidence: row => byUrl.get(row[7].url), seeds: [], now };
  assert.equal((await fillEdition(options)).published, 5);
  assert.equal((await fillEdition(options)).published, 5);
  const next = { ...options, now: now + 2 * 3600_000 };
  assert.equal((await fillEdition(next)).published, 1);
  assert.equal((await fillEdition(next)).published, 1);
  assert.equal(Object.keys(archive.articles).length, 6);
  assert.ok(Object.values(archive.articles).every(({ note }) => note.references.length === 2));
});

test('publishes a reported contract when the official statement confirms the same person and team', () => {
  const primary = {
    publisher: 'Motorsport.com', url: 'https://www.motorsport.com/f1/news/alpha-ferrari/',
    title: 'Alpha extends Ferrari contract', body: 'Alpha has signed a new Ferrari race driver contract for 2027.',
  };
  const secondary = {
    publisher: 'F1', url: 'https://www.formula1.com/en/latest/article/ferrari-alpha',
    title: 'Ferrari confirms the extension', body: 'Ferrari has extended Alpha’s race driver contract for 2027.',
  };
  const article = corroboratedArticle([primary, secondary], rounds, people);
  assert.equal(article?.code, 'driver-contract');
  assert.match(article.fullTextZh[0], /2027/);
  assert.equal(corroboratedArticle([primary, {
    ...secondary, body: 'Ferrari might extend Alpha’s race driver contract for 2027.',
  }], rounds, people), null);
});

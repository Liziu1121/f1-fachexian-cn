import { assignments, createWriter, validateDraft } from './news-writer.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { corroboratedArticle, fillEdition, hasEditorialSources } from './editorial-desk.mjs';
import { mediaUpdates, recoverOriginals, syndicatedMotorsportLinks } from './source-news.mjs';
import { analyses, compactComparisons, comparisonGap, isComparison } from './news-analysis.mjs';

const rounds = { qatar: ['卡塔尔', 'Qatar'] };
const people = Object.fromEntries(['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf']
  .map((name, index) => [name.toLowerCase(), { en: name, zh: '车手' + index, surname: name }]));
const now = Date.parse('2026-12-02T17:45:00Z');
const date = new Date(now - 600_000).toISOString();

const headline = ref => [ref.url, ref.date, ref.title, '', '', '', {}, { source: ref.publisher, url: ref.url }];
const skyUrl = 'https://www.skysports.com/f1/news/';
const f1Url = 'https://www.formula1.com/en/latest/article/';

test('a decision needs two verdicts, not a prior hearing notice, and reaches a full edition once', async () => {
  const body = 'McLaren’s right of review rejected at Qatar GP. Norris keeps a five-second penalty. Russell took fourth, Norris fifth. Red Bull stays third.';
  const sky = { publisher: 'Sky Sports', url: skyUrl + 'review', date, title: 'McLaren fail to overturn Norris penalty at Qatar GP', body };
  const f1 = { publisher: 'F1', url: f1Url + 'review', date, title: 'Verdict at Qatar Grand Prix', body };
  const roster = { NOR: { surname: 'norris' } };
  assert.equal(corroboratedArticle([sky, { ...f1, body: 'McLaren requested a right of review at Qatar.' }], rounds, roster), null);
  const seeds = Array.from({ length: 15 }, (_, i) => ['seed-' + i, new Date(now + Math.floor(i / 5) * 7200000).toISOString(),
    '', '', '', '', {}, { topicKey: 'seed:' + i }]);
  const archive = { articles: {} };
  const options = { archive, seeds, rounds, people: roster, now, media: [sky, f1].map(headline),
    evidence: row => row[7].source === 'F1' ? f1 : sky };
  assert.equal((await fillEdition(options)).published, 6);
  assert.equal((await fillEdition(options)).published, 6);
  const [{ item, note }] = Object.values(archive.articles);
  assert.match(item[7].topicKey, /review-rejected/);
  assert.match(note.fullTextEn.join(' '), /Russell/);
  assert.match(note.fullTextZh.join(' '), /驳回/);
});

test('media links show recent publisher items only and do not manufacture original articles', async () => {
  const fresh = { title: 'Latest technical insight', date, publisher: 'Sky Sports', url: skyUrl + 'report' };
  const rows = [fresh, { ...fresh, url: skyUrl + 'duplicate' },
    { ...fresh, title: 'Not verified', url: 'https://example.com/news' },
    { ...fresh, title: 'Future', date: new Date(now + 1).toISOString() },
    { ...fresh, title: 'Old', date: new Date(now - 73 * 3600000).toISOString() }].map(headline);
  assert.deepEqual(mediaUpdates(rows, now), [rows[0]]);
  const edition = await fillEdition({ archive: { articles: {} }, media: [rows[0]], rounds, people, now, seeds: [], evidence: () => fresh });
  assert.equal(edition.published, 0);
});

test('restoring after cache loss preserves release dates and rejects unpublished or mismatched bodies', () => {
  const id = 'desk-' + 'a'.repeat(20);
  const at = now + 7200000;
  const row = [id, new Date(at).toISOString(), 'Title', '', '原创报道', '', { title: '标题' },
    { editorial: 'original', availableAt: at, topicKey: 'topic', bodyRevision: 'v2' }];
  const note = { revision: 'v2', fullTextZh: ['正文'], fullTextEn: ['Text'],
    references: [{ name: 'Sky Sports', url: skyUrl + 'a' }, { name: 'F1', url: f1Url + 'b' }] };
  const feed = { items: [], scheduledItems: [row] };
  assert.equal(recoverOriginals(feed, { [id]: note })[id].item[7].availableAt, at);
  assert.deepEqual(recoverOriginals(feed, { [id]: { ...note, revision: 'v1' } }), {});
  assert.deepEqual(recoverOriginals(feed, { [id]: { ...note, fullTextZh: [] } }), {});
});

test('season analysis requires matched drivers, reciprocal scores and official results, and reports disagreements', () => {
  const sources = [
    { publisher: 'Sky Sports', date, title: '2026 Driver Ratings', body:
      'Alpha, Ferrari - 9/10 Qualifying vs team-mate: 1-0 / Points vs team-mate: 25-18 ' +
      'Bravo, Ferrari - 8/10 Qualifying vs team-mate: 0-1 / Points vs team-mate: 18-25' },
    { publisher: 'F1', date, title: '2026 Qualifying and race head-to-heads',
      body: 'As the season concludes. Qualifying: Alpha 0-1 Bravo Race: Alpha 1-0 Bravo' },
  ];
  const rows = [['1', '', 'Alpha', 'Ferrari', '', '', '25'], ['2', '', 'Bravo', 'Ferrari', '', '', '18']];
  const results = { items: [['report-qatar', date, '', '', '', '', {}, { round: 'qatar' }]],
    notes: { 'report-qatar': { classification: { en: { rows } } } } };
  const standings = [['1', 'Alpha AAA', '', 'Ferrari', '25'], ['2', 'Bravo BBB', '', 'Ferrari', '18']];
  const cast = { AAA: { ...people.alpha, team: 'ferrari' }, BBB: { ...people.bravo, team: 'ferrari' } };
  const run = () => [...analyses(sources, results, rounds, { ferrari: ['法拉利', 'Ferrari'] }, cast, standings)];
  assert.match(run()[0].article.fullTextZh.join(' '), /有出入/);
  assert.match(run()[0].article.fullTextEn.join(' '), /difference of 7/);
  standings[0][4] = '20';
  assert.equal(run().length, 0);
  standings[0][4] = '25';
  sources[0].body = sources[0].body.replace('18-25', '18-20');
  assert.equal(run().length, 0);
});

test('team comparisons never fill news slots, even across builds', async () => {
  const sky = { publisher: 'Sky Sports', url: skyUrl + 'ratings', date, title: '2026 Driver Ratings',
    body: ['Alpha', 'Bravo', 'Charlie', 'Delta'].map((name, i) =>
      name + ', Ferrari - 9/10 Qualifying vs team-mate: ' + (i % 2 ? '0-1 / Points vs team-mate: 18-25' : '1-0 / Points vs team-mate: 25-18')).join(' ') };
  const official = { publisher: 'F1', url: f1Url + 'comparison', date, title: '2026 Qualifying and race head-to-heads',
    body: 'Season over. Qualifying: Alpha 1-0 Bravo Race: Alpha 1-0 Bravo Qualifying: Charlie 1-0 Delta Race: Charlie 1-0 Delta' };
  const names = ['Alpha', 'Bravo', 'Charlie', 'Delta'];
  const cast = Object.fromEntries(names.map(name => [name, { en: name, zh: name, team: 'ferrari' }]));
  const rows = names.map((name, i) => [String(i + 1), '', name, 'Ferrari', '', '', i % 2 ? '18' : '25']);
  const standings = rows.map(row => [row[0], row[2], '', row[3], row[6]]);
  const results = { items: [['report-qatar', date, '', '', '', '', {}, { round: 'qatar' }]],
    notes: { 'report-qatar': { classification: { en: { rows } } } } };
  const archive = { articles: {} };
  const refs = [sky, official];
  assert.equal([...analyses(refs, results, rounds, { ferrari: ['法拉利', 'Ferrari'] }, cast, standings)].length, 2);
  const options = { archive, results, rounds, people: cast, standings, seeds: [], now,
    media: refs.map(headline), evidence: row => refs.find(ref => ref.url === row[7].url) };
  assert.equal((await fillEdition(options)).published, 0);
  await fillEdition({ ...options, now: now + comparisonGap });
  assert.equal(Object.keys(archive.articles).length, 0);
});

test('old copies remain searchable while queued comparisons share a rolling twelve-hour limit', async () => {
  const entry = (id, at, code) => ({
    item: [id, new Date(at).toISOString(), '', '', '', '', {}, {
      availableAt: at, topicKey: '2026:qatar:' + code + ':' + id, editorial: 'original' }],
    note: { references: [{ name: 'F1 Results' }], raceEvidenceChecked: true }, refs: [{ url: skyUrl + id }],
  });
  const archive = { articles: {
    past: entry('past', now - 3600_000, 'five-race-form'),
    latest: entry('latest', now, 'season-head-to-head'),
    queued: entry('queued', now + 7200_000, 'five-race-form'),
    report: entry('report', now + 7200_000, 'penalty-review-rejected'),
    later: entry('later', now + 12 * 3600_000, 'five-race-form'),
  } };
  await fillEdition({ archive, now, seeds: [], media: [] });
  assert.deepEqual(Object.keys(archive.articles), ['past', 'latest', 'report', 'later']);
  const items = Object.values(archive.articles).reverse().map(({ item }) =>
    ({ id: item[0], stamp: item[1], scoreComparison: isComparison(item[7].topicKey) }));
  assert.deepEqual(compactComparisons(items, comparisonGap).map(item => item.id), ['later', 'report', 'latest']);
  assert.equal(items.length, 4);
});

test('a race analysis rejects incidental mentions and cross-checks the named driver and classification', () => {
  const cast = { alpha: people.alpha, bravo: people.bravo };
  const venues = { ...rounds };
  const results = { items: [], notes: {} };
  const rows = [['1', '', 'Bravo', 'Audi', '', '', '25'], ['2', '', 'Alpha', 'Audi', '', '+2.301s', '18']];
  for (let i = 0; i < 5; i++) {
    const round = i ? 'round' + i : 'qatar';
    venues[round] ??= ['前站', 'Earlier'];
    results.items.push(['report-' + round, new Date(now - (i + 1) * 86400000).toISOString(), '', '', '', '', {}, { round }]);
    results.notes['report-' + round] = { classification: { en: { rows } } };
  }
  results.notes['report-qatar-q'] = { classification: { en: { rows } } };
  const sources = [
    { publisher: 'Sky Sports', url: skyUrl + 'pits', date, title: 'Alpha explains late pit stop', body: 'Alpha discusses race strategy at the Qatar Grand Prix.' },
    { publisher: 'F1', url: f1Url + 'podium', date, title: 'Alpha reflects on Qatar podium', body: 'Alpha finished in second place after an extended first stint in Qatar.' },
  ];
  const stories = () => [...analyses(sources, results, venues, {}, cast, [])];
  assert.match(stories()[0].article.fullTextZh.join(''), /90 分/);
  const report = sources[0].body;
  sources[0].body = 'On the post-race show after the Qatar Grand Prix, a pundit named Alpha’s victory in Spain as his highlight of the season.';
  assert.equal(stories().length, 0);
  sources[0].body = report;
  sources[1].title = 'An auction after the Qatar Grand Prix';
  assert.equal(stories().length, 0);
  sources[1].title = 'Bravo on the Qatar Grand Prix';
  assert.equal(stories().length, 0);
  sources[1].title = 'Alpha after the Qatar Grand Prix';
  sources[1].body = 'Alpha finished in eighth place in Qatar.';
  assert.equal(stories().length, 0);
});

test('discovers a confirmed new team principal without a preconfigured name', () => {
  const sky = { publisher: 'Sky Sports', url: 'https://www.skysports.com/f1/news/williams-appointment',
    title: 'Williams appoint Morgan Rivers as team boss',
    body: 'Williams have appointed Morgan Rivers as their new team principal from January.' };
  const official = { publisher: 'F1', url: 'https://www.formula1.com/en/latest/article/williams-appointment',
    title: 'Williams announce Rivers as new team principal',
    body: 'The team confirmed that Morgan Rivers will be the new team principal from January.' };
  const article = corroboratedArticle([sky, official], rounds, people);
  assert.equal(article.titleEn, 'Williams appoints Morgan Rivers as team principal');
  assert.deepEqual(article.subjects, []);
  assert.equal(corroboratedArticle([sky, { ...official, title: 'Williams linked with Rivers for team principal' }], rounds, people), null);
  assert.equal(corroboratedArticle([sky, { ...official, body: official.body.replace('Morgan Rivers', 'Avery Rivers') }], rounds, people), null);
});

test('checks confirmed announcements even below the ordinary publisher intake limit', async () => {
  const lead = { publisher: 'Motorsport.com', url: 'https://www.motorsport.com/f1/news/milan-launch/',
    date, title: 'F1 to hold 2027 season launch in Milan',
    body: 'Formula 1 confirmed its 2027 season launch will take place in Milan on 18 February.' };
  const official = { publisher: 'F1', url: 'https://www.formula1.com/en/latest/article/milan-launch', date,
    title: '2027 launch details for the Milan event',
    body: 'F1 The Show takes place in Milan on 18 February 2027 with all 11 teams.' };
  const reports = [...Array.from({ length: 32 }, (_, i) =>
    ({ ...lead, url: 'https://www.motorsport.com/f1/news/other-' + i, title: 'Unmatched headline ' + i, body: 'Other coverage.' })),
    lead, official];
  const archive = { articles: {} };
  const options = { archive, rounds, people, seeds: [], now,
    media: reports.map(ref => [null, ref.date, ref.title, null, null, null, null, { source: ref.publisher, url: ref.url }]),
    evidence: row => reports.find(ref => ref.url === row[7].url) };
  assert.equal((await fillEdition(options)).published, 1);
  assert.match(Object.values(archive.articles)[0].note.title, /米兰/);
});

test('writes about a confirmed venue extension only when both publishers agree on venue and term', () => {
  const calendar = { ...rounds, 'abu-dhabi': ['阿布扎比', 'Abu Dhabi'] };
  const reported = { publisher: 'Motorsport.com', url: 'https://www.motorsport.com/f1/news/abu-dhabi-extension/',
    title: 'Abu Dhabi GP lands contract extension until 2040', limitedEvidence: true,
    body: 'Formula 1 agreed a contract extension to hold the Abu Dhabi Grand Prix until 2040.' };
  const official = { publisher: 'F1', url: 'https://www.formula1.com/en/latest/article/abu-dhabi-extension',
    title: 'Formula 1 to race in Abu Dhabi through 2040',
    body: 'Formula 1 has announced that the Abu Dhabi Grand Prix will remain on the calendar until at least 2040.' };
  assert.equal(corroboratedArticle([reported, official], calendar, people)?.code, 'promoter-contract-extension-2040');
  assert.equal(corroboratedArticle([reported, { ...official, limitedEvidence: true }], calendar, people), null);
  assert.equal(corroboratedArticle([reported, { ...official,
    title: 'Formula 1 to race in Qatar through 2040', body: official.body.replace('Abu Dhabi', 'Qatar'),
  }], calendar, people), null);
  assert.equal(corroboratedArticle([reported, { ...official,
    title: official.title.replace('2040','2041'), body: official.body.replace('2040','2041'),
  }], calendar, people), null);
});

test('reports consideration of a penalty review without treating it as a filed request', () => {
  const [primary, secondary] = [{
    publisher: 'Sky Sports', url: 'https://www.skysports.com/f1/news/norris-review',
    title: 'McLaren weighs penalty review after the Qatar Grand Prix',
    body: 'McLaren is considering a right of review after the stewards imposed a five-second penalty on Norris. The process requires new evidence.',
  }, {
    publisher: 'F1', url: 'https://www.formula1.com/en/latest/article/norris-review-qatar',
    title: 'McLaren statement after the Qatar Grand Prix',
    body: 'McLaren is considering a right of review of the five-second penalty handed to Lando Norris.',
  }];
  const catalog = { ...people, NOR: { surname: 'Norris', en: 'Lando Norris', zh: '兰多·诺里斯' } };
  const article = corroboratedArticle([primary, secondary], rounds, catalog);
  assert.match(article.titleEn, /considers seeking/);
  assert.deepEqual(article.subjects, ['NOR']);
  assert.equal(corroboratedArticle([primary, { ...secondary, body: secondary.body.replace('considering','rejecting') }], rounds, catalog), null);
});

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

test('holds distinct originals for two future boundaries and releases them from the archive during a source outage', async () => {
  const names = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'India', 'Juliet',
    'Kilo', 'Lima', 'Mike', 'November', 'Oscar', 'Papa'];
  const cast = Object.fromEntries(names.map((name, index) => {
    return [name.toLowerCase(), { en: name, zh: '车手' + index, surname: name }];
  }));
  const entries = Object.values(cast).filter(person => person.en !== 'Bravo').flatMap(person => articles(person.en));
  const rows = entries.map(ref => [null, ref.date, ref.title, null, null, null, null,
    { source: ref.publisher, url: ref.url }]);
  const byUrl = new Map(entries.map(ref => [ref.url, ref]));
  const archive = { articles: {} };
  const options = { archive, media: rows, rounds, people: cast, evidence: row => byUrl.get(row[7].url), seeds: [], now };
  const edition = await fillEdition(options);
  assert.equal(edition.published, 5);
  assert.equal(edition.preparedNext, 5);
  assert.equal(edition.preparedLater, 5);
  const releaseTimes = Object.values(archive.articles).map(entry => entry.item[7].availableAt);
  assert.equal(releaseTimes.filter(at => at <= edition.nextStartsAt - 1).length, 5);
  assert.equal(releaseTimes.filter(at => at === edition.nextStartsAt).length, 5);
  assert.equal(releaseTimes.filter(at => at === edition.nextStartsAt + 2 * 3600_000).length, 5);
  assert.equal((await fillEdition({ ...options, now: edition.nextStartsAt, media: [] })).published, 5);
  assert.equal((await fillEdition({ ...options, now: edition.nextStartsAt + 2 * 3600_000, media: [] })).published, 5);
  assert.equal(Object.keys(archive.articles).length, 15);
});

test('publishes a new development when an official background source was used in an earlier story', async () => {
  const [primary, secondary] = articles('Alpha');
  const earlier = ['earlier', new Date(now - 3 * 3600_000).toISOString(), '', '', '', '', {}, {
    editorial: 'original', round: 'qatar', subjects: ['alpha', 'bravo'],
    topicKey: '2026:qatar:practice-contact:alpha:bravo',
    references: [{ url: 'https://www.motorsport.com/f1/news/an-earlier-report/' }, { url: secondary.url }],
  }];
  const archive = { articles: {} };
  const edition = await fillEdition({
    archive, rounds, people, seeds: [earlier], now,
    media: [primary, secondary].map(ref => [null, ref.date, ref.title, null, null, null, null,
      { source: ref.publisher, url: ref.url }]),
    evidence: row => [primary, secondary].find(ref => ref.url === row[7].url),
  });
  assert.equal(edition.published, 1);
  assert.equal(Object.values(archive.articles)[0].refs[0].url, primary.url);
});

test('attributes a qualifying pace reaction to a driver of the team that actually expressed it', () => {
  const roster = {
    ...people,
    alpha: { ...people.alpha, team: 'red bull' },
    charlie: { ...people.charlie, team: 'mclaren' },
  };
  const primary = {
    publisher: 'Motorsport.com', url: 'https://www.motorsport.com/f1/news/qatar-pace',
    title: 'Red Bull surprised by McLaren pace in Qatar',
    body: 'Alpha of Red Bull said after FP2 that McLaren surprised him in Qatar. Charlie of McLaren was watching.',
  };
  const secondary = {
    publisher: 'F1', url: 'https://www.formula1.com/en/latest/article/qatar-pace',
    title: 'McLaren’s pace surprised me in Qatar – Alpha',
    body: 'Red Bull driver Alpha said after FP2 in Qatar that McLaren surprised him. Charlie of McLaren also spoke.',
  };
  assert.deepEqual(corroboratedArticle([primary, secondary], rounds, roster)?.subjects, ['alpha']);
  assert.equal(corroboratedArticle([primary, { ...secondary, title: 'McLaren’s pace surprised me in Qatar – Charlie' }], rounds, roster), null);
});

test('keeps the event in the headline when a report discusses an earlier race', () => {
  const calendar = { ...rounds, canada: ['加拿大', 'Canadian'], 'abu-dhabi': ['阿布扎比', 'Abu Dhabi'] };
  const primary = {
    publisher: 'Motorsport.com', url: 'https://www.motorsport.com/f1/news/abu-dhabi-upgrades-after-qatar/',
    title: 'Mercedes compares upgrades at Abu Dhabi after Qatar',
    body: 'After the Qatar Grand Prix, Mercedes ran different specifications of its aerodynamic upgrades in Abu Dhabi.',
  };
  const secondary = {
    publisher: 'Sky Sports', url: 'https://www.skysports.com/f1/news/abu-dhabi-upgrades/',
    title: 'Mercedes upgrades experiment in Abu Dhabi',
    body: 'Mercedes is comparing different specifications of its aerodynamic upgrades in Abu Dhabi after Qatar.',
  };
  assert.equal(corroboratedArticle([primary, secondary], calendar, people)?.round, 'abu-dhabi');
  assert.equal(corroboratedArticle([primary, { ...secondary, title: 'Mercedes upgrades experiment in Qatar' }], calendar, people), null);
});

test('will not combine a first-practice report with a second-practice lap deletion', () => {
  const primary = {
    publisher: 'Motorsport.com', url: 'https://www.motorsport.com/f1/news/qatar-fp2/',
    title: 'Qatar FP2 practice report',
    body: 'Alpha had a time deleted for track limits in FP2. Bravo had a separate issue in Qatar.',
  };
  const support = {
    publisher: 'F1', url: 'https://www.formula1.com/en/latest/article/qatar-fp2',
    title: 'Alpha reviews his Qatar FP2 running',
    body: 'Alpha had his best time deleted for track limits in Qatar FP2.',
  };
  assert.deepEqual(corroboratedArticle([primary, support], rounds, people)?.subjects, ['alpha']);
  assert.equal(corroboratedArticle([primary, { ...support, title: 'Alpha reviews his Qatar first practice' }], rounds, people), null);
});

test('distinguishes two corroborated technical events in the same practice report', async () => {
  const [media] = articles('Alpha');
  const primary = { ...media, title: 'Qatar FP2 practice report',
    body: 'Alpha was delayed in the garage while work was completed on the rear of the car. He then returned to the track. Bravo was sidelined by a rear suspension issue.' };
  const tailpipe = { publisher: 'F1', url: 'https://www.formula1.com/en/latest/article/alpha-tailpipe', date,
    title: 'Alpha reviews his Qatar FP2', body: 'Alpha was delayed by an exhaust tailpipe change. The team confirmed this was a planned experiment.' };
  const suspension = { ...tailpipe, url: 'https://www.formula1.com/en/latest/article/bravo-suspension',
    title: 'Bravo on his Qatar FP2', body: 'A rear suspension issue confined Bravo to the garage. Bravo finished with just seven laps.' };
  const archive = { articles: {} };
  const reports = [primary, tailpipe, suspension];
  const options = {
    archive, rounds, people, seeds: [], now,
    media: reports.map(ref => [null, ref.date, ref.title, null, null, null, null, { source: ref.publisher, url: ref.url }]),
    evidence: row => reports.find(ref => ref.url === row[7].url),
  };
  assert.equal((await fillEdition(options)).published, 2);
  assert.deepEqual(Object.values(archive.articles).map(entry => entry.item[7].subjects[0]).sort(), ['alpha', 'bravo']);
  assert.equal((await fillEdition(options)).published, 2);
});

test('syndication requires an alternate link to the exact Motorsport.com article', () => {
  const html = '<link rel="canonical" href="https://www.motorsport.com/f1/news/wrong/11/">' +
    '<link href="https://www.motorsport.com/f1/news/correct/22/" rel="alternate">' +
    '<link rel="alternate" href="https://example.com/f1/news/wrong/22/">';
  assert.deepEqual(syndicatedMotorsportLinks(html), ['www.motorsport.com/f1/news/correct/22']);
  assert.equal(hasEditorialSources([
    { name: 'Motorsport.com', url: 'https://www.motorsport.com/f1/news/correct/22' },
    { name: 'Autosport', url: 'https://www.autosport.com/f1/news/same-edition/23' },
  ]), false);
});

test('checks Yahoo syndication by declared publisher and the actual canonical Motorsport.com link', async () => {
  const { parseSyndicatedFeed, originalsOfYahooArticle } = await import('./news-syndication.mjs');
  const item = name => '<item><source>' + name + '</source><dc:publisher>' + name + '</dc:publisher>' +
    '<title>Practice news</title><link>https://sports.yahoo.com/f1/articles/practice-news-135000000.html</link>' +
    '<pubDate>Fri, 04 Dec 2026 14:11:22 GMT</pubDate><content:encoded><![CDATA[<p>' +
    'A published practice statement contains independently checked facts. '.repeat(7) + '</p>]]></content:encoded></item>';
  assert.equal(parseSyndicatedFeed('<rss><channel>' + item('Other Publisher') + item('Motorsport') + '</channel></rss>').length, 1);
  assert.deepEqual(originalsOfYahooArticle('<link rel="canonical" href="https://www.motorsport.com/f1/news/practice-news/10880001/">'),
    ['www.motorsport.com/f1/news/practice-news/10880001'].map(url => 'https://' + url));
  assert.deepEqual(originalsOfYahooArticle('<link rel="alternate" href="https://www.motorsport.com/f1/news/practice-news/10880001/">'), []);
});

test('two independent reports and the corresponding timing sheet must identify the same incident', async () => {
  const title = 'Qatar FP2 report';
  const sky = { title, date, url: skyUrl + 'spin', publisher: 'Sky Sports', body: 'Alpha spun at Turn 3.' };
  const f1 = { title, date, url: f1Url + 'spin', publisher: 'F1', body: 'Alpha spun off at the third corner.' };
  const id = 'report-qatar-fp2';
  async function run(extra = {}, driver = 'Alpha') {
    const sources = [sky, { ...f1, ...extra }];
    const archive = { articles: {} };
    const results = {
      items: [[id, new Date(now - 3600000).toISOString(), '', '', '', '', {}, { round: 'qatar' }]],
      notes: { [id]: { classification: { en: { rows: [['4','17',driver,'Ferrari','1:25.333','28']] } } } },
    };
    const options = { archive, results, people, rounds, now, seeds: [], media: sources.map(headline),
      evidence: row => sources.find(ref => ref.url === row[7].url) };
    const { published } = await fillEdition(options);
    assert.equal((await fillEdition(options)).published, published);
    return Object.values(archive.articles);
  }
  const [entry] = await run();
  assert.match(entry.item[7].topicKey, /fp2-incident-spin:alpha/);
  assert.match(entry.note.fullTextZh.join(''), /28 圈/);
  assert.deepEqual(await run({ body: 'Bravo spun off at Turn 3.' }), []);
  assert.deepEqual(await run({ title: 'Qatar FP1 report' }), []);
  assert.deepEqual(await run({ body: 'Alpha almost spun off at Turn 3.' }), []);
  assert.deepEqual(await run({}, 'Bravo'), []);
  assert.deepEqual(await run({ publisher: 'Sky Sports' }), []);
});


// The writer is replaced with a test double. Feed five *new* independent
// pairs in every window. Nothing is staged and no future feed is visible.
test('rolling 48-hour input produces 120 unique releases, survives restarts and stops on empty feeds', async () => {
  const archive = {articles:{}};
  const issued=new Set();
  const writer=createWriter();
  let calls=0;
  writer.start=async()=>({
    async generate(messages,schema) {
      if (schema.properties.verdict) return {verdict:'supported'};
      if (schema.properties.titleEn) return {};
      calls++;
      const {A}=JSON.parse(messages[1].content);
      const terms=A.body.split(' ').slice(0,34).reverse();
      return {
        titleEn:terms.slice(0,5).join(' '),titleZh:'车队测试计划公布 · '+terms[0],
        leadEn:terms.slice(0,13).join(' ')+' after the announcement by the team at the factory on Monday.',
        detailEn:terms.slice(13,24).join(' ')+' presents a separate engineering challenge for this season.',
        contextEn:terms.slice(24).join(' ')+' as part of a new development programme at the track.',
        leadZh:'车队在星期一向工厂的全体员工公布本次测试的准备安排，并介绍了即将采用的技术路线。',
        detailZh:'技术部门公布了另一项工程进展，参与测试的工程师还会在接下来的比赛中继续验证结果。',
        contextZh:'本轮测试属于车队在赛道上推进的新研发项目，测试结束后还需要将结果送回工厂交由团队评估。',
      };
    },
    close(){},
  });
  const offset=7200000;
  for(let tick=0; tick<24; tick++) {
    const at=now+tick*offset;
    const refs=[];
    for(let index=0;index<5;index++) {
      const tag=String.fromCharCode(97+tick)+String.fromCharCode(97+index);
      const words=Array.from({length:48},(_,i)=>tag+'test'+String.fromCharCode(65+i%26)+String.fromCharCode(65+Math.floor(i/26)));
      const body=words.slice(0,24).join(' ')+'. '+words.slice(24).join(' ')+'. '+words.slice(12,32).join(' ')+'.';
      const common={body,date:new Date(at-15000).toISOString(),title:words.slice(0,5).join(' ')};
      refs.push({...common,publisher:'Sky Sports',url:skyUrl+tag},
        {...common,body:'Independent source with its own technical coverage. '+body,publisher:'Motorsport.com',url:'https://www.motorsport.com/f1/news/'+tag+'/'});
    }
    const options={archive,writer,people,rounds,seeds:[],now:at,media:refs.map(headline),evidence:r=>refs.find(x=>x.url===r[7].url)};
    const edition=await fillEdition(options);
    assert.equal(edition.published,5);
    assert.equal(edition.preparedNext,0);
    assert.equal((await fillEdition(options)).published,5);
    const rows=Object.values(archive.articles).map(x=>x.item).filter(row=>row[7].availableAt===at);
    assert.equal(rows.length,5);
    for(const row of rows) {assert(!issued.has(row[0]));issued.add(row[0]);}
    archive.articles=JSON.parse(JSON.stringify(archive.articles));
  }
  assert.equal(calls,120);
  assert.equal(issued.size,120);
  const missing=await fillEdition({archive,writer,people,rounds,seeds:[],media:[],now:now+24*offset});
  assert.equal(missing.published,0);
});

test('a disjoint pair, missing body or duplicated publisher cannot seed the automatic writer',()=>{
  const a={publisher:'Sky Sports',date,title:'Alpha develops a new steering system',url:skyUrl+'wheel',body:'Alpha discussed the design of the steering column with mechanics in the factory. '.repeat(10)};
  const b={...a,publisher:'Motorsport.com',url:'https://www.motorsport.com/f1/news/test/'};
  assert.equal(assignments([a,{...b,body:'An entirely different report covering a separate story about racing tyres. '.repeat(10)}], people,[]).length,0);
  assert.equal(assignments([a,{...b,body:''}],people,[]).length,0);
  assert.equal(assignments([a,{...b,publisher:a.publisher}],people,[]).length,0);
  assert.equal(validateDraft({}, {A:a,B:b}, people,[]),'shape');
});

test('confirmed leadership departures require matching employer, office holder and interim appointee',()=>{
  const cast={RIV:{surname:'river',en:'Alex River',zh:'里弗',role:'team-principal'}};
  const title='River resigns as Williams team principal';
  const body='Alex River has resigned as Williams team principal with immediate effect. CEO Jo Winter will take charge on an interim basis before the 2028 season.';
  const a={publisher:'Sky Sports',title,body,url:skyUrl+'departure'};
  const b={publisher:'Motorsport.com',title,body,url:'https://www.motorsport.com/f1/news/appointment/'};
  const check=ref=>corroboratedArticle([a,ref],rounds,cast);
  assert.match(check(b).titleZh,/威廉姆斯接受里弗辞呈/);
  assert.equal(check({...b,title:'Could River resign as Williams team principal?'}),null);
  assert.equal(check({...b,body:body.replace('Jo Winter','Jo Summer')}),null);
  assert.equal(check({...b,body:body.replace('Williams','Ferrari')}),null);
});

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { request, xmlText } from './feeds.mjs';

const cdn = 'https://media.formula1.com/image/upload/';
const aliases = {
  'great-britain': ['british', 'silverstone'], 'barcelona-catalunya': ['barcelona', 'catalunya'],
  'united-states': ['austin', 'united states'], 'abu-dhabi': ['yas marina', 'abu dhabi'],
  'las-vegas': ['vegas'], spain: ['madrid', 'spanish'], belgium: ['belgian', 'spa francorchamps'],
  azerbaijan: ['baku'], brazil: ['brazilian', 'sao paulo', 'interlagos'], italy: ['italian', 'monza'],
  netherlands: ['dutch', 'zandvoort'], hungary: ['hungarian', 'hungaroring'], japan: ['japanese', 'suzuka'],
  china: ['chinese', 'shanghai'], mexico: ['mexican', 'mexico city'], canada: ['canadian', 'montreal'],
  australia: ['australian', 'melbourne'], austria: ['austrian', 'spielberg'],
};
const unwanted = /\b(?:betting|odds|tickets|f1 tv|lego|f1 academy|esports|power rankings|winners and losers)\b/;
const normal = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();
const words = (haystack, phrase) => ` ${haystack} `.includes(` ${phrase} `);

// Use the roster for names only. Portrait and studio assets are excluded from covers.
export async function newsPhotoCatalog(site) {
  const source = await readFile(join(site, 'content.js'), 'utf8');
  const block = name => source.match(new RegExp(String.raw`^  ${name}: \{([\s\S]*?)^  \},`, 'm'))?.[1] || '';
  const chinese = new Map([...block('drivers').matchAll(/([A-Z]{3}):"([^"]+)"/g)].map(([, code, zh]) => [code, zh]));
  const people = {
    FVE: { en: 'Frederik Vesti', zh: '弗雷德里克·维斯蒂', surname: 'vesti', team: 'mercedes' },
    FVA: { en: 'Frederic Vasseur', zh: '瓦塞尔', surname: 'vasseur', role: 'team-principal' },
    TWO: { en: 'Toto Wolff', zh: '沃尔夫', surname: 'wolff', role: 'team-principal' },
    JVO: { en: 'James Vowles', zh: '詹姆斯·沃尔斯', surname: 'vowles', role: 'team-principal' },
    MKR: { en: 'Mike Krack', zh: '迈克·克拉克', surname: 'krack', team: 'aston martin', role: 'team-principal' },
    JWH: { en: 'Jonathan Wheatley', zh: '乔纳森·惠特利', surname: 'wheatley', team: 'aston martin', role: 'team-principal' },
    ZBR: { en: 'Zak Brown', zh: '扎克·布朗', surname: 'brown', team: 'mclaren', role: 'chief executive' },
    GLA: { en: 'Gianpiero Lambiase', zh: '兰比亚塞', surname: 'lambiase' },
    CHR: { en: 'Colton Herta', zh: '赫塔', surname: 'herta' },
    JCR: { en: 'Jak Crawford', zh: '克劳福德', surname: 'crawford' },
    SVA: { en: 'Stoffel Vandoorne', zh: '范多恩', surname: 'vandoorne' },
  };
  const rosters = block('rosters');
  const rosterTeams = new Map([...rosters.matchAll(/^\s*"([a-z-]+)":\s*(.+)$/gm)]
    .flatMap(([, team, row]) => [...row.matchAll(/\["([A-Z]{3})",/g)].map(([, code]) => [code, team.replaceAll('-', ' ')])));
  for (const [, code, slug] of rosters.matchAll(/\["([A-Z]{3})","([a-z-]+)","[a-z0-9]+",/g)) {
    const en = slug.split('-').map(part => part[0].toUpperCase() + part.slice(1)).join(' ');
    people[code] = { en, zh: chinese.get(code) || en, surname: slug.split('-').at(-1), team: rosterTeams.get(code) };
  }
  const circuits = Object.fromEntries([...block('circuit').matchAll(/^    "([a-z-]+)":\s*\["[^"]+","[^"]+","[^"]+","([a-z0-9]+)"/gm)]
    .map(([, key, asset]) => [key, `${cdn}c_fit,w_1600/q_auto/v1740000001/common/f1/2026/track/2026track${asset}detailed.webp`]));
  if (!Object.keys(people).length || !Object.keys(circuits).length) throw new Error('Official news photo catalog is empty.');
  const teamPhotos = [...(source.match(/^  teams: \[([\s\S]*?)^  \],/m)?.[1] || '')
    .matchAll(/^    (\[[^\r\n]+\]),?$/gm)].flatMap(([, row]) => {
      const [team, , asset, frame, name, , , source] = JSON.parse(row);
      const driver = Object.entries(people).find(([, person]) => person.zh === name);
      return driver ? [{ asset: asset + '.webp', frame, source, team, people: [driver[0]], scene: 'driving on track' }] : [];
    });
  return { people, circuits, teamPhotos };
}

export function centralPeople(title, catalog) {
  const headline = normal(title);
  return Object.entries(catalog).map(([code, { surname }]) => [code, ` ${headline} `.indexOf(` ${surname} `)])
    .filter(([, index]) => index >= 0).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([code]) => code);
}

function photo(url, text = '') {
  if (typeof url !== 'string') return null;
  if (!url.startsWith(cdn)) {
    const raw = xmlText(url);
    const match = raw.match(/^https:\/\/(?:cdn-\d+\.motorsport\.com\/images\/(?:mgl|amp)\/([a-z0-9]+)\/s\d+\/[a-z0-9_.-]+\.(?:jpe?g|webp)|e\d+\.365dm\.com\/\d{2}\/\d{2}\/\d+x\d+\/([a-z0-9_.-]+)\.(?:jpe?g|webp))(?:\?[^#]*)?$/i);
    return match ? { key: (match[1] ? 'moto:' + match[1] : 'sky:' + match[2]).toLowerCase(),
      url: raw.split('?')[0], assetText: normal(raw), text: normal(text),
      credit: match[1] ? 'Motorsport.com' : 'Sky Sports' } : null;
  }
  const matched = xmlText(url).match(/\/v(\d+)\/([^?#]+\.(?:jpe?g|png|webp))(?:[?#]|$)/i);
  if (!matched) return null;
  const [, version, asset] = matched;
  let decoded;
  try { decoded = decodeURIComponent(asset); } catch { return null; }
  if (/common\/f1|portrait|headshot|driver[-_ ]?profile|teamlogos|fallback|badge|favicon|template|\blogo\b/i.test(decoded)) return null;
  const crop = url.match(/\/(t_16by9(?:North|Centre|South))\//)?.[1];
  return {
    key: decoded.replace(/\.[^.]+$/, '').toLowerCase(),
    url: cdn + (crop ? crop + '/' : '') + 'c_fit,w_1600/q_auto/v' + version + '/' + asset,
    assetText: normal(decoded), text: normal(decoded + ' ' + text), year: Number(decoded.match(/(?:^|\/)(20\d\d)\//)?.[1]),
  };
}

const photoArticle = /^https:\/\/(?:www|au)\.motorsport\.com\/(?:f1|imsa)\/(?:news|galleries)\//i;
const skyArticle = /^https:\/\/www\.skysports\.com\/f1\/news\//i;
const sceneCaption = /\b(?:driving|speaks|talks|interview|press conference|executive director|team principal|on the podium|looks on|prepares|walks|arrives|aerial|general view|wide view|grandstands)\b/i;
const wideCaption = /\b(?:aerial|general view|wide view|overview)\b/i;
const articleUrl = /^https:\/\/www\.formula1\.com\/en\/latest\/article\/[a-z0-9.-]+$/i;
const attribute = (tag, name) => xmlText(tag.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`, 'i'))?.[1] || '');
const photoSource = url => articleUrl.test(url) || photoArticle.test(url) || skyArticle.test(url);

export function imageCaptions(html, url, people) {
  const start = html.search(/<h1\b/i);
  if (start < 0) return [];
  if (skyArticle.test(url)) {
    const main = html.slice(start).split(/<footer\b/i)[0];
    return [...main.matchAll(/<img\b[^>]+>/gi)].flatMap(([tag]) => {
      if (!attribute(tag, 'class').split(/\s+/).includes('sdc-article-image__item')) return [];
      const src = attribute(tag, 'src');
      const caption = attribute(tag, 'alt');
      const candidate = photo(src, caption);
      if (candidate?.credit !== 'Sky Sports') return [];
      const names = Object.entries(people).filter(([, person]) =>
        words(candidate.assetText, normal(person.en)));
      if (names.length !== 1 || !words(normal(caption), normal(names[0][1].en))) return [];
      return [{ src, people: [names[0][0]], scene: caption, source: url }];
    });
  }
  if (photoArticle.test(url)) {
    const main = html.slice(start).split(/<section[^>]+(?:related-news|recommended|latest-news)|<footer\b/i)[0];
    return [...main.matchAll(/<img\b[^>]+>/gi)].flatMap(([tag]) => {
      const raw = attribute(tag, 'data-src') || attribute(tag, 'src');
      const src = raw.startsWith('//') ? 'https:' + raw : raw;
      const caption = attribute(tag, 'alt');
      if (!caption || !photo(src)?.credit || !/\/s(?:[789]\d\d|1\d{3})\//.test(src)) return [];
      const description = normal(caption);
      const subjects = Object.entries(people).filter(([, person]) => words(description, normal(person.en))).map(([code]) => code);
      if (!subjects.length) return [];
      // Check a caption with a larger list for unattributed people before using it as a stock photo.
      const rosterOnly = caption.split(/,| and | with /i).filter(part => part.trim())
        .every(part => subjects.some(code => words(normal(part), normal(people[code].en))) ||
          /^(race engineer|red bull|racing bulls|mercedes|ferrari|aston martin|cadillac|mclaren|verstappen racing|alpine|williams|haas|audi|in |at |during )/i.test(part.trim()));
      return rosterOnly ? [{ src, people: subjects, scene: caption, source: url }] : [];
    });
  }
  const section = html.slice(start).split(/>Next Up<|>Related Articles</i)[0];
  return [...section.matchAll(/<img\b[^>]*>/gi)].flatMap(([tag]) => {
    const src = attribute(tag, 'src');
    const caption = attribute(tag, 'alt');
    if (!sceneCaption.test(caption) || /w_352\//.test(src) || !photo(src)) return [];
    if (!/^(?:[A-Z .,'’-]+) - [A-Z]+ \d{1,2}:/u.test(caption)) return [];
    const description = caption.replace(/^.*? - [A-Z]+ \d{1,2}:\s*/u, '');
    const visualClause = normal(description.split(sceneCaption)[0]);
    const subjects = Object.entries(people).filter(([,person]) => words(visualClause, normal(person.en))).map(([code])=>code);
    const neutral = !subjects.length && wideCaption.test(caption);
    const driver = subjects.length === 1 ? people[subjects[0]] : undefined;
    const car = driver?.team && /\bdriving\b/i.test(description) &&
      words(normal(description.split(/\bdriving\b/i)[1]), driver.team);
    return subjects.length || neutral ? [{ src, people: subjects, neutral, scene: caption, source: url,
      ...(car ? { car: true, team: driver.team } : {}) }] : [];
  });
}

export async function editorialPhotos(root, cacheDir, external, catalog, storyUrls = []) {
  const path = join(cacheDir, 'news-photo-evidence.json');
  const [manual, saved] = await Promise.all([
    readFile(join(root, 'content', 'news-editorial-photos.json'), 'utf8').then(JSON.parse),
    readFile(path, 'utf8').then(JSON.parse).catch(() => ({})),
  ]);
  const unique = new Set(external.map(row => row[7]?.url).filter(url => articleUrl.test(url) && !unwanted.test(normal(url))));
  for (const url of storyUrls) if (photoSource(url)) unique.add(url);
  const prioritized = [...new Set([...storyUrls.filter(url => unique.has(url)), ...unique])];
  const now = Date.now();
  const next = prioritized.filter(url => {
    const entry = saved[url];
    if (entry?.version !== 2) return true;
    if (entry.failed) return now - entry.checked > 3600_000;
    return !entry.photos.length && now - entry.checked > 86400_000;
  }).slice(0, 18);
  for (let i = 0; i < next.length; i += 5) {
    await Promise.all(next.slice(i, i + 5).map(async url => {
      try {
        const html = await request(url, { signal: AbortSignal.timeout(4500) }).then(response => response.text());
        const photos = imageCaptions(html, url, catalog.people);
        saved[url] = { version: 2, checked: Date.now(), photos: photos.length ? photos : saved[url]?.photos ?? [] };
      } catch {
        saved[url] = { version: 2, checked: now, failed: true, photos: saved[url]?.photos ?? [] };
      }
    }));
  }
  if (next.length) await writeFile(path, JSON.stringify(saved) + '\n');
  // The publisher RSS asset can remain accessible while an article server
  // is down. Use it only when the filename and headline name the same person.
  const fromFeed = external.flatMap(row => {
    const url = row[5], source = row[7]?.url;
    if (!photoArticle.test(source) || !url) return [];
    const candidate = photo(url);
    if (candidate?.credit !== 'Motorsport.com') return [];
    const names = centralPeople(candidate.assetText, catalog.people);
    if (names.length!==1 || !centralPeople(row[2], catalog.people).includes(names[0])) return [];
    return [{src:url.replace(/\/s\d+\//, '/s1000/'),source,people:names,scene:row[2],archive:true}];
  });
  return [...catalog.teamPhotos, ...fromFeed, ...Object.values(saved).flatMap(entry => entry.photos ?? entry), ...manual].flatMap(entry => {
    const prefix = /^(?:North|Centre|South)$/.test(entry.frame) ? 't_16by9' + entry.frame + '/' : '';
    const url = entry.src || cdn + prefix + 'v1740000001/' + entry.asset;
    const candidate = photo(url, entry.scene);
    return candidate ? [{ ...candidate, ...entry }] : [];
  });
}

const roundTerms = round => [normal(round), ...(aliases[round] || [])];

function topic(id, kind, title) {
  if (/tyre|tire|technical/.test(title) || id.includes('tyre')) return /tyres?|tires?|pirelli|pit lane/;
  if (id.includes('press-conference')) return /press conference|paddock|media day|preview/;
  if (id.startsWith('q3-cut-') || kind.includes('排位')) return /qualifying|pole position|q3|\bsq[123]\b/;
  if (kind.includes('练习')) return /practice|\bfp[123]\b/;
  if (kind.includes('冲刺')) return /sprint/;
  if (kind.includes('前瞻')) return /preview|racehub|schedule|timetable/;
  if (id.startsWith('fia-')) return /clash|collision|penalty|stewards|pit lane|incident/;
  return /race report|lowdown|podium|victory|grand prix|trackside images/;
}

function storySubjects(row, note, catalog) {
  const [id, , title] = row;
  const declared = row[7].subjects;
  if (Array.isArray(declared)) return [...new Set(declared.filter(code => catalog[code]))];
  const text = id.startsWith('fia-') ? note?.fullTextEn?.[0]?.match(/\binvolving (.+?) in car \d+/)?.[1] :
    id.startsWith('q3-cut-') ? note?.fullTextEn?.[0] : title;
  return centralPeople(text || '', catalog);
}

export function newsImages(rows, notes, media, catalog, editorials) {
  const { people, circuits } = catalog;
  const byRound = new Map(Object.keys(media).map(round => [round, roundTerms(round)]));
  const pool = [...new Map(editorials.filter(item => item?.key).map(item => [item.key, item])).values()].map(item => ({
    ...item,
    round: item.round || [...byRound].find(([, terms]) => terms.some(term => words(item.assetText, term)))?.[0],
  }));
  const usage = new Map();
  return rows.map(row => {
    const [id, stamp, title, , kind, , , info] = row;
    if (!info?.onSite) return row;
    const subjects = storySubjects(row, notes[id], people);
    const references = new Set(notes[id]?.references?.map(ref => ref.url));
    const team = info.topicKey?.split(':')[2]?.match(/^(?:friday-correlation|prototype-rear-wing)-(.+)$/)?.[1];
    const relevant = pool.filter(candidate => candidate.people?.length &&
      candidate.people.every(code => subjects.includes(code)) &&
      (candidate.stories?.includes(id) || !candidate.credit || references.has(candidate.source)));
    const matching = relevant.filter(candidate => candidate.people.length === subjects.length);
    const partial = relevant.filter(candidate => candidate.people.length === 1);
    const curated = pool.filter(candidate => candidate.stories?.includes(id) &&
      (!candidate.people?.length || (candidate.car && team && candidate.team === team)));
    const vehicles = team ? pool.filter(candidate => candidate.car && candidate.team === team &&
      candidate.round === info.round && references.has(candidate.source)) : [];
    const neutral = pool.filter(candidate => candidate.neutral && !candidate.people?.length && candidate.round === info.round);
    const candidates = [matching, partial, ...(!subjects.length ? [curated, vehicles] : []), neutral]
      .find(candidates => candidates.length) ?? [];
    const map = /circuit guide|track layout|circuit map/i.test(title) ? circuits[info.round] : '';
    if (!candidates.length) return [...row.slice(0, 5), map || '', row[6],
      { ...info, photoReference: true, photoKind: map ? 'circuit' : 'none', photoPeople: [], photoSubjects: subjects }];
    const scene = topic(id, kind, normal(title));
    const year = new Date(stamp).getUTCFullYear();
    const score = photo => (photo.stories?.includes(id) ? 150 : 0) + (photo.round === info.round ? 35 : 0) +
      (references.has(photo.source) ? 60 : 0) + (scene.test(photo.text) ? 15 : 0) + (photo.year === year ? 8 : 0) +
      (photo.people?.includes(subjects[0]) ? 5 : 0) - 15 * (usage.get(photo.key) || 0);
    const best = candidates.reduce((first, next) => score(next) > score(first) ? next : first);
    usage.set(best.key, (usage.get(best.key) || 0) + 1);
    const shown = !subjects.length && best.car ? [] : best.people ?? [];
    const driver = best.car && best.people?.length === 1 ? people[best.people[0]] : undefined;
    const caption = shown.length || best.captionEn || best.captionZh || driver ? {
      zh: best.captionZh || shown.map(code => people[code].zh).join('、') ||
        (driver ? `${driver.zh}驾驶赛车参加本站练习。` : ''),
      en: best.captionEn || shown.map(code => people[code].en).join(', ') ||
        (driver ? `${driver.en} driving in practice at this Grand Prix.` : ''),
    } : undefined;
    return [...row.slice(0, 5), best.url, row[6], { ...info, photoReference: true,
      photoKind: shown.length && shown.length < subjects.length ? 'illustration' : 'editorial',
      photoArchived: best.archive ?? (best.year < year || Boolean(info.round && best.round !== info.round)), photoCaption: caption,
      photoCredit: best.credit || 'Formula 1', photoPeople: shown, photoSubjects: subjects, photoTeam: best.team,
      photoDriver: best.car ? best.people?.[0] : undefined }];
  });
}

import { installMotion } from '../src/motion/build.mjs';
import { patchTransition } from './page-transition.mjs';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { archiveDelay, archiveDetails, circuitLayout, circuitLayoutKey, dashboardArchiveVersion, calendarSessions, mirrorCalendar, openCalendar } from './live-data.mjs';
import { calendar, calendarTranslations, patchCalendar, mergeSchedule } from './calendar.mjs';
import { fiaBulletins, liveNews } from './feeds.mjs';
import { installPdfReader } from './pdf-runtime.mjs';
import { regulations } from './edition.mjs';
import { installContent, translateLiveHeadlines } from './build-content.mjs';
import { mergeArchiveAudio, radioCatalog, sameRadioSession } from './radio-archive.mjs';
import { championshipTranslations, patchChampionships } from './championships.mjs';
import { buildStartingGrids, patchStartingGrid } from './starting-grid.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const site = join(root, 'public');
const sources = join(root, 'live');
const cacheDir = join(root, '.live-cache');
const snapshots = join(site, 'api', 'live');
const now = Date.now();
const order = (a, b) => b.startsAt - a.startsAt;
const readText = async path => (await readFile(path, 'utf8')).replaceAll('\r\n', '\n');
const writeJson = (path, data) => writeFile(path, `${JSON.stringify(data)}\n`);

function replaceOnce(text, original, replacement, asset) {
  const first = text.indexOf(original);
  if (first === -1 || first !== text.lastIndexOf(original)) {
    throw new Error(`The mirror's ${asset} integration point changed: ${original}`);
  }
  return text.slice(0, first) + replacement + text.slice(first + original.length);
}

async function installDashboard() {
  const [index, app, locale, dashboard, translations] = await Promise.all([
    ...['index.html', 'app.js', 'locale.js'].map(file => readText(join(site, file))),
    ...['dashboard.html', 'translations.txt'].map(file => readText(join(sources, file))),
  ]);
  if (index.includes('id="live"') || app.includes('window.F1_LIVE')) {
    throw new Error('The mirror already contains a live page. Rebuild the mirror before applying the dashboard.');
  }

  let html = index;
  const addBefore = (anchor, insertion) => { html = replaceOnce(html, anchor, insertion + anchor, 'index.html'); };
  const addAfter = (anchor, insertion) => { html = replaceOnce(html, anchor, anchor + insertion, 'index.html'); };
  addAfter('  <link rel="stylesheet" href="./style.css">', '\n  <link rel="stylesheet" href="./live.css">');
  addAfter('  <link rel="stylesheet" href="./live.css">', '\n  <link rel="stylesheet" href="./circuit-sectors.css">');
  addAfter('  <link rel="stylesheet" href="./circuit-sectors.css">', '\n  <link rel="stylesheet" href="./home.css">');
  addBefore('  <script defer src="./app.js"></script>', '  <script defer src="./helmet.js"></script>\n');
  addBefore('  <script defer src="./app.js"></script>',
    '  <script defer src="./circuit-sectors.js"></script>\n  <script defer src="./breaking-news.js"></script>\n  <script defer src="./positions.js"></script>\n  <script defer src="./translation.js"></script>\n  <script defer src="./live.js"></script>\n  <script defer src="./regulations.js"></script>\n');
  addBefore('      <a href="#/weekend" data-nav="weekend" class="nav-weekend">',
    '      <a href="#/live" data-nav="live" class="nav-live">比赛实况</a>\n');
  addAfter('        <a class="menu-group-title" href="#/trackside" data-nav="trackside">赛道上</a>',
    '\n        <a href="#/live" data-nav="live">比赛实况</a>');
  addBefore('          <a class="action hero-secondary" href="#/trackside">',
    '          <a class="action hero-secondary" href="#/live">比赛实况</a>\n');
  addAfter('<button class="action follow-button" id="weekendFollow" type="button"></button>',
    '<a class="action outline" href="#/live">比赛实况</a>');
  addBefore('  <section class="frame section page" id="weekend" data-page="weekend" hidden>', dashboard);

  html = html.replaceAll('规则速查', '规则查询')
    .replace('竞赛程序、积分和处罚条款', '检索 FIA 全套规则和附录')
    .replace(/<a id="fiaLink"[^>]*>[^<]*<\/a>/, '')
    .replace('placeholder="搜索安全车、轮胎、积分……"', 'placeholder="英文关键词、编号或常用中文术语"');
  html = replaceOnce(html, '<input id="newsBodyOnly" type="checkbox">只看有正文的报道',
    '<input id="newsAllComparisons" type="checkbox">显示全部对比稿', 'index.html');
  let routes = replaceOnce(app, 'weekend:"比赛周末",form:', 'weekend:"比赛周末",live:"比赛实况",form:', 'app.js');
  routes = replaceOnce(routes, 'weekend:"race",form:', 'weekend:"race",live:"trackside",form:', 'app.js');
  const routeSetup = '    selectedFromCalendar=undefined;\n';
  routes = replaceOnce(routes, routeSetup, `${routeSetup}    if (previous==="live" && changed) window.F1_LIVE.hide();\n`, 'app.js');
  routes = replaceOnce(routes, '      case "form":', '      case "live":\n        window.F1_LIVE.show();\n        break;\n      case "form":', 'app.js');
  routes = replaceOnce(routes,
    'return photoBase+"c_fit,h_704/q_auto/v1740000001/common/f1/2026/track/2026track"+content.circuit[k][3]+"detailed.webp";',
    'return window.F1_CIRCUIT_SECTORS.officialMap(k,upcomingRaces[k]?2027:2026);', 'app.js');
  const trackLink = '">查看本站场次</a></div></div>\'';
  routes = replaceOnce(routes, trackLink + ';',
    trackLink + ' + window.F1_CIRCUIT_SECTORS.render(k,{diagram:true});', 'app.js');
  routes = routes.replaceAll('规则速查', '规则查询');
  const ruleStart = routes.indexOf('  function drawRules(');
  const ruleEnd = routes.indexOf('\n  const newsReports=', ruleStart);
  if (ruleStart < 0 || ruleEnd < 0) throw new Error('Rules integration point unavailable');
  routes = routes.slice(0, ruleStart) + '  function drawRules() { window.F1_REGULATIONS.open(); }\n' + routes.slice(ruleEnd);
  routes = routes.replace('  qs("#ruleFilter").addEventListener("input",()=>drawRules());', '')
    .replace('  qs("#fiaLink").href=content.fia;', '');
  routes = patchStartingGrid(patchChampionships(routes, replaceOnce), replaceOnce);
  ({ app: routes, html } = patchCalendar(routes, html, replaceOnce));
  ({ app: routes, html } = patchTransition(routes, html, replaceOnce));
  const localeAnchor = '比赛周末|Race Weekend\n';
  const homeLabels = '\n向下滚动|Scroll down\n划过画面，揭开头盔|Swipe to reveal\n维斯塔潘的阿布扎比站头盔|Verstappen’s Abu Dhabi helmet\n划过画面揭开冠军头盔，按空格切换，方向键转动|Swipe to reveal the helmet. Press Space to toggle or arrow keys to turn.\n';
  const labels = replaceOnce(locale, localeAnchor, localeAnchor + translations + championshipTranslations + calendarTranslations + homeLabels, 'locale.js')
    .replaceAll('规则速查|', '规则查询|');

  await Promise.all([
    ...[['index.html', html], ['app.js', routes], ['locale.js', labels]].map(([file, content]) => writeFile(join(site, file), content)),
    ...['breaking-news.js', 'positions.js', 'translation.js', 'radio-transcriber.js', 'live.js', 'regulations.js', 'live.css', 'circuit-sectors.js', 'circuit-sectors.css'].map(file => copyFile(join(sources, file), join(site, file))),
    copyFile(join(root, 'home', 'hero.css'), join(site, 'home.css')),
    ...['helmet.js','ver-abu-dhabi.webp','driver.webp','portrait.webp'].map(file => copyFile(join(root, 'home', file), join(site, file))),
  ]);
}

async function previousSnapshot() {
  try {
    return JSON.parse(await readFile(join(cacheDir, 'snapshots.json'), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn(`Live snapshot cache unavailable: ${error.message}`);
    return {};
  }
}

async function versionAssets() {
  const index = join(site, 'index.html');
  let page = await installMotion(site, await readText(index), replaceOnce);
  for (const file of ['live.css', 'circuit-sectors.css', 'home.css', 'helmet.js', 'ver-abu-dhabi.webp', 'driver.webp','portrait.webp', 'content-data.js', 'circuit-sectors.js', 'breaking-news.js', 'positions.js', 'translation.js', 'live.js', 'regulations.js', 'locale.js', 'video.js', 'app.js']) {
    const content = await readFile(join(site, file));
    if (file.endsWith('.js')) new Script(content.toString('utf8'), { filename: file });
    const hash = createHash('sha256').update(content).digest('hex').slice(0, 12);
    page = replaceOnce(page, `"./${file}"`, `"./${file}?v=${hash}"`, 'index.html');
  }
  await writeFile(index, page);
}

async function buildSnapshots(newsFeed) {
  const previous = await previousSnapshot();
  const bundled = mirrorCalendar(await readText(join(site, 'data.js')));
  const year = new Date(now).getUTCFullYear();
  const years = new Date(now).getUTCMonth() < 2 ? [year, year - 1] : [year];
  const online = (await Promise.all(years.map(async value => {
    try { return await openCalendar(value); }
    catch (error) { console.warn(`OpenF1 calendar ${value}: ${error.message}`); return []; }
  }))).flat();
  const schedule = mergeSchedule(online, bundled, calendarSessions(calendar.rounds)).sort(order);
  const radioSources = radioCatalog(schedule, previous.radioSources, now);

  const stored = new Map(Object.entries(previous.archives ?? {}));
  const knownSessions = new Map([...stored].map(([key, details]) => [key, details.session]));
  for (const session of online) knownSessions.set(session.key, session);
  const candidates = [...knownSessions.values()]
    .filter(session => /^\d{1,8}$/.test(session.key) && session.endsAt + archiveDelay <= now).sort(order).slice(0, 10);
  const onlineKeys = new Set(online.map(session => session.key));
  const toFetch = candidates.filter(session => {
    const saved = stored.get(session.key);
    return onlineKeys.has(session.key) && (!saved?.complete || saved.version !== dashboardArchiveVersion);
  }).slice(0, 4);
  for (const session of toFetch) {
    try {
      const details = await archiveDetails(session);
      const older = stored.get(session.key);
      if (details.complete || (!older && (details.rows.length || details.events.length || details.radio.length))) {
        stored.set(session.key, details);
      }
    } catch (error) {
      console.warn(`Archive ${session.key} unavailable: ${error.message}`);
    }
  }
  const timingArchives = candidates.filter(session => stored.has(session.key)).map(session =>
    ({ ...session, hasReplay: Boolean(stored.get(session.key).replay?.laps?.length) }));

  const radio = await radioSources;
  const radioOnly = radio.filter(record => record.session.endsAt <= now &&
    !timingArchives.some(session => sameRadioSession(session, record.session)));
  const radioArchives = radioOnly.map(record => ({ ...record.session, key: record.id, radioOnly: true }));
  const archives = [...timingArchives, ...radioArchives].sort(order);
  const activeRadio = radio.find(record => record.session.startsAt <= now && now < record.session.endsAt);
  const context = schedule.find(session => session.startsAt <= now) ?? archives[0];
  const next = schedule.findLast(session => session.startsAt > now);
  const layoutCache = new Map(Object.entries(previous.layouts ?? {}));
  const layoutSessions = new Map([context, next, ...timingArchives].filter(circuitLayoutKey).map(session => [circuitLayoutKey(session), session]));
  const layouts = Object.fromEntries((await Promise.all([...layoutSessions].map(async ([key, session]) => {
    let layout = layoutCache.get(key);
    if (!layout) {
      layout = await circuitLayout(session).catch(error => {
        console.warn(`Circuit layout ${key}: ${error.message}`);
        return null;
      });
      if (layout) layoutCache.set(key, layout);
    }
    return [key, layout];
  }))).filter(([, layout]) => layout));
  const [news, bulletins] = await Promise.all([
    liveNews(context, now, newsFeed).then(feed => translateLiveHeadlines(feed, cacheDir)),
    fiaBulletins(context, schedule),
  ]);
  const sameContext = context?.startsAt === previous.contextStartsAt;
  const index = {
    generatedAt: now, schedule, archives, layouts, contextStartsAt: context?.startsAt,
    liveRadio: activeRadio && { session: activeRadio.session, clips: activeRadio.clips },
    news: sameContext && news.scope === 'unavailable' ? previous.news ?? news : news,
    bulletins: sameContext && bulletins.unavailable ? previous.bulletins ?? bulletins : bulletins,
  };
  await Promise.all([mkdir(snapshots, { recursive: true }), mkdir(cacheDir, { recursive: true })]);
  await Promise.all(timingArchives.map(async session => {
    const details = stored.get(session.key);
    const [news, bulletins] = await Promise.all([liveNews(session, now, newsFeed), fiaBulletins(session, schedule)]);
    const archivedRadio = radio.find(record => sameRadioSession(record.session, session))?.clips ?? [];
    const clips = mergeArchiveAudio(details.radio ?? [], archivedRadio);
    const updated = { ...details, radio: clips, radioAvailable: Boolean(details.radioAvailable || clips.length) };
    stored.set(session.key, updated);
    await writeJson(join(snapshots, `${session.key}.json`), { details: updated, news, bulletins });
  }));
  await Promise.all(radioOnly.map(({ id, session, clips }) => writeJson(join(snapshots, `${id}.json`), {
    details: { session: { ...session, key: id, radioOnly: true }, rows: [], events: [], radio: clips,
      radioAvailable: true, controlAvailable: false, updatedAt: clips[0].date },
  })));
  await writeJson(join(snapshots, 'index.json'), index);
  const latest = Object.fromEntries(timingArchives.map(session => [session.key, stored.get(session.key)]));
  await writeJson(join(cacheDir, 'snapshots.json'), { ...index, archives: latest, layouts: Object.fromEntries([...layoutCache].slice(-32)),
    radioSources: Object.fromEntries(radio.map(record => [record.id, record])) });
  console.log(`Live centre ready: ${schedule.length} calendar entries, ${archives.length} archives, ${index.news.items.length} news items.`);
}

await installDashboard();
const [newsFeed] = await Promise.all([
  installContent({ root, site, cacheDir, replaceOnce }),
  buildStartingGrids(site, cacheDir, now, calendar.rounds),
  regulations(site, cacheDir, new Date(now).getUTCFullYear()),
  installPdfReader(site, cacheDir),
]);
await versionAssets();
await buildSnapshots(newsFeed);

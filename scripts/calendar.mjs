import { readFileSync } from 'node:fs';

export const calendar = JSON.parse(readFileSync(new URL('../content/calendar-2027.json', import.meta.url), 'utf8'));
export const calendarTranslations = '\n2027 赛季|2027 Season\n个冲刺周末| Sprint Weekends\n' +
  Object.values(calendar.rounds).flatMap(r => r.zh?.map((text, i) => text + '|' + r.en[i]) ?? []).join('\n') + '\n';

// OpenF1 sometimes publishes only the first few rounds. Keep its session IDs
// where available without dropping later rounds from the official calendar.
export function mergeSchedule(online, archive, published) {
  const year = s => new Date(s.startsAt).getUTCFullYear();
  const covered = new Set(online.map(year));
  const missing = published.filter(event => !online.some(session =>
    session.name === event.name && Math.abs(session.startsAt - event.startsAt) < 8 * 3600_000));
  return [...online, ...archive.filter(s => !covered.has(year(s))), ...missing];
}

// The mirror uses bare circuit slugs as 2026 result, report and deep-link keys.
// Keep those stable and namespace the new rounds, including returning venues.
function registerRounds(rounds, data, content, editorial) {
  for (const [key, race] of Object.entries(rounds)) {
    const venue = key.slice(5);
    const names = race.zh ?? content.circuit[venue];
    const mapCode = race.map.match(/2027track(.+)detailed/)[1];
    data.races[key] = { ...race, laps: '—', distance: '—' };
    content.circuit[key] = [...names.slice(0, 3), mapCode, ''];
    editorial.circuits[key] = race.geo ?? editorial.circuits[venue];
    const newsNames = window.F1_CONTENT_EXTRAS.raceNewsNames;
    if (newsNames) newsNames[key] = race.zh
      ? [race.zh[0].replace('大奖赛', ''), race.en[0].replace(' Grand Prix', '')] : newsNames[venue];
  }
}

// Injected into the mirror's app closure, alongside its other route helpers.
function selectCalendar(page, key, listRoute) {
  const archive = key === '2026' || keys.includes(key);
  const year = archive ? 2026 : 2027;
  const season = archive ? keys : newKeys;
  const selected = season.includes(key) ? key : listRoute && season.includes(state.race)
    ? state.race : archive ? latest || keys[0] : initialRace;
  const picker = qs('#' + page + ' .section-head .eyebrow');
  const select = qs('#' + (page === 'tracks' ? 'track' : page) + 'Select');
  if (picker.dataset.season !== String(year)) {
    picker.dataset.season = year;
    picker.innerHTML = '<div class="switcher">' + [2027, 2026].map(y =>
      viewLink(route(page, y), y + ' 赛季', 'tab', y === year, 'calendar-' + page + y)).join('') + '</div>';
    select.innerHTML = season.map((k, i) => '<option value="' + k + '">' + pad(i + 1) + ' · ' +
      safe(content.circuit[k][page === 'tracks' ? 1 : 0]) + '</option>').join('');
    if (page === 'race') {
      state.raceFilter = 'all';
      qs('#raceFilter').value = '';
      qs('#raceWeekend').value = 'all';
      qs('#calendarListTitle').textContent = year + ' 完整赛历';
      qs('#fullCalendarLink').href = route('race', year, 'list');
      qs('#race .calendar-jumps a.text-link').href = official + '/en/racing/' + year;
    }
    if (page === 'weekend') qs('#weekendCalendarLink').href = route('race', year, 'list');
  }
  return selected;
}

export function patchCalendar(app, html, replace) {
  const edit = (from, to) => { app = replace(app, from, to, 'app.js'); };
  const anchor = 'const keys = Object.keys(content.circuit);';
  edit(anchor, `${anchor}
  const upcomingRaces = ${JSON.stringify(calendar.rounds)};
  const newKeys = Object.keys(upcomingRaces);
  const allRounds = [...newKeys, ...keys];
  const seasonKeys = k => upcomingRaces[k] ? newKeys : keys;
  const venueKey = k => k.replace(/^2027-/, "");
  (${registerRounds})(upcomingRaces, data, content, editorial);
  ${selectCalendar}`);
  edit('const next = keys.find', 'const next = newKeys.find');
  edit('const raceOptions=keys.map', 'const raceOptions=newKeys.map');
  edit('qs("#trackSelect").innerHTML=keys.map', 'qs("#trackSelect").innerHTML=newKeys.map');
  edit('const initialRace = next || latest || keys[0];', 'const initialRace = next || newKeys.at(-1);');
  edit('const k = next || latest;', 'const k = initialRace;');
  edit('const current = next || rounds[0];', 'const current = initialRace;');
  edit('qs("#homeTrackSelect").innerHTML=keys.map', 'qs("#homeTrackSelect").innerHTML=newKeys.map');
  edit('qs("#followRoundSelect").innerHTML=keys.map', 'qs("#followRoundSelect").innerHTML=newKeys.map');
  for (const part of ['saved.filter(key=>keys.includes(key))', 'const rounds=keys.filter(key=>followedRounds.has(key))',
    'if (!keys.includes(key)) return;', 'if (d.followRound && keys.includes(d.followRound))']) {
    edit(part, part.replace('keys.', 'allRounds.'));
  }

  edit('qs("#seasonSummary").innerHTML=heading;', `const summary = '<span><b>'+newKeys.length+'</b>站大奖赛</span><span><b>'+
      newKeys.filter(k=>data.races[k].sessions.sprint).length+'</b>个冲刺周末</span>';
    qs("#seasonSummary").innerHTML=summary;`);
  edit('qs("#calendarSummary").innerHTML=heading;', 'qs("#calendarSummary").innerHTML=upcomingRaces[state.race]?summary:heading;');
  edit('    state.race=k;', '    state.race=k;\n    if (changed) renderSummaries();');
  edit('const listRoute=page==="race" && key==="list";', `const explicitRound=allRounds.includes(key);
    const listRoute=page==="race" && (key==="list" || session==="list");
    if (["race","weekend","tracks"].includes(page)) key=selectCalendar(page,key,listRoute);`);
  edit('showRace(keys.includes(key)?key:listRoute?state.race:initialRace,listRoute?state.session:session,',
    'showRace(key,listRoute&&state.race===key?state.session:session,');
  edit('drawWeekend(keys.includes(key)?key:initialRace);', 'drawWeekend(key);');
  edit('state.track=keys.includes(key)?key:initialRace;', 'state.track=key;');
  edit('page==="race" && changed && keys.includes(key)', 'page==="race" && changed && explicitRound');
  edit('location.hash===route("race","list")', 'location.hash===target.hash');
  for (const [fn, round] of Object.entries({
    'drawRaceList()': 'state.race', 'drawRaceOverview(k)': 'k', 'drawWeekend(key)': 'key',
    'drawTrack()': 'state.track', 'drawTrackComparison()': 'state.track',
  })) {
    const start = `function ${fn} {`;
    edit(start, start + `\n    const keys=seasonKeys(${round});`);
  }
  edit('trackAliases[k]', 'k==="2027-bahrain"?"sakhir 萨基尔":trackAliases[venueKey(k)]');
  edit('earlier:k==="great-britain"?"belgium":"great-britain"', 'earlier:keys.find(other=>venueKey(other)===(venueKey(k)==="great-britain"?"belgium":"great-britain"))');
  edit('const history=window.F1_TRACK_HISTORY[key];', `const event=upcomingRaces[key];
    const history=event?.zh ? [[event.first,"首次 F1 办赛",event.zh[1]+"首次举办 F1 大奖赛。",
      event.en[1]+" hosted its first Formula 1 Grand Prix."]] : window.F1_TRACK_HISTORY[venueKey(key)];`);
  for (const label of ['正赛圈数', '官方计划圈数']) {
    edit(`safe(d.laps)+'</b>${label}</span>`,
      `safe(upcomingRaces[k]?date(d.sessions.race):d.laps)+'</b>'+(upcomingRaces[k]?"正赛日期":"${label}")+'</span>`);
  }
  edit('function raceSite(k) {', 'function raceSite(k) {\n    if(upcomingRaces[k]) return official+"/en/racing/2027/"+upcomingRaces[k].slug;');
  edit('function resultPage(k, s) {', `function resultPage(k, s) {
    if (upcomingRaces[k]) return official+"/en/results/2027/races/"+data.races[k].id+"/"+venueKey(k)+"/"+sessionPaths[s];`);
  edit('const detailSource=report?', 'const detailSource=upcomingRaces[k]&&!started&&!grid?sourceLink(raceSite(k),"F1 官方赛历"):report?');
  edit('let openF1Sessions;', 'const sessionsByYear=new Map();');
  const begin = app.indexOf('    if(!openF1Sessions) {');
  const end = app.indexOf('    if(!Array.isArray(list))', begin);
  if (begin < 0 || end < begin) throw new Error('Calendar session lookup changed');
  edit(app.slice(begin, end), `    const year=new Date(data.races[k].sessions.race).getUTCFullYear();
    if (!sessionsByYear.has(year)) sessionsByYear.set(year,externalJson("https://api.openf1.org/v1/sessions?year="+year));
    const list=await sessionsByYear.get(year);
    if(!Array.isArray(list)) sessionsByYear.delete(year);
`);
  edit('const officialResults = await api("results/" + k + "/" + s);',
    'const officialResults = upcomingRaces[k]&&!grid ? null : await api("results/" + k + "/" + s);');
  // The season tabs are also links in the weekend header. Only retarget the list shortcut.
  const shortcut = '<a class="text-link" href="#/race/list">完整赛历</a>';
  html = replace(html, shortcut, shortcut.replace('<a ', '<a id="weekendCalendarLink" '), 'index.html');
  html = html.replaceAll('<i class="red-stripe" aria-hidden="true"></i> 2026 赛季', '<i class="red-stripe" aria-hidden="true"></i> 2027 赛季')
    .replace('查询 2026 赛历', '查询 2027 赛历').replace('aria-label="2026 赛季概况"', 'aria-label="2027 赛季概况"')
    .replace('id="nextName">拉斯维加斯大奖赛', 'id="nextName">巴林大奖赛').replace('11月22日 12:00', '3月14日 23:00')
    .replace('href="https://www.formula1.com/en/racing/2026"', 'href="https://www.formula1.com/en/racing/2027"');
  return { app, html };
}

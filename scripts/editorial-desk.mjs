import { generateReports } from './news-writer.mjs';
import { sessionDevelopments } from './news-session-developments.mjs';
import { createHash } from 'node:crypto';
import { sourceFollowup } from './news-followups.mjs';
import { weekendCoverage } from './news-weekend-coverage.mjs';
import { raceFollowup } from './news-race-followups.mjs';
import { announcement, announcementHeadline } from './news-announcements.mjs';
import { confirmedDevelopment, developmentHeadline } from './news-confirmed-developments.mjs';
import { analyses, comparisonGap, isComparison, tableHeadline } from './news-analysis.mjs';

export const editorialPublishers = ['Sky Sports', 'Motorsport.com'];

export const sourcePublishers = [...editorialPublishers, 'F1'];
export const publisherPaths = {
  'Sky Sports': [['www.skysports.com'], /^\/f1\/news\//],
  'Motorsport.com': [['www.motorsport.com', 'au.motorsport.com'], /^\/(?:f1|imsa)\/news\//],
  'Autosport': [['www.autosport.com'], /^\/(?:f1|imsa)\/news\//],
  'F1': [['www.formula1.com'], /^\/en\/latest\/article\//],
};

export function editorialUrl(name, value) {
  const rule = publisherPaths[name];
  if (!rule) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && rule[0].includes(url.hostname) && rule[1].test(url.pathname);
  } catch { return false; }
}

export function hasEditorialSources(references) {
  const names = new Set(references?.filter(ref => ref.name !== 'Autosport' && editorialUrl(ref.name, ref.url)).map(ref => ref.name));
  return names.size >= 2 && editorialPublishers.some(name => names.has(name));
}

const hours = 3600_000;
const excluded = /betting|how to watch|tv schedule|power rankings|driver ratings|gossip column|f1 academy|standings after|points picture|winners and losers/i;
const plain = text => text.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const word = text => new RegExp('\\b' + escape(text) + '\\b', 'i');
const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 20);
const teamNames = {
  ferrari: ['法拉利', 'Ferrari'], mercedes: ['梅赛德斯', 'Mercedes'], mclaren: ['迈凯伦', 'McLaren'],
  'racing bulls': ['红牛二队', 'Racing Bulls'], 'red bull': ['红牛', 'Red Bull'],
  alpine: ['阿尔派', 'Alpine'], williams: ['威廉姆斯', 'Williams'], haas: ['哈斯', 'Haas'],
  audi: ['奥迪', 'Audi'], cadillac: ['凯迪拉克', 'Cadillac'], 'aston martin': ['阿斯顿·马丁', 'Aston Martin'],
};
const sentences = value => plain(value.replace(/([.!?])(?=[A-Z][a-z])/g, '$1 '))
  .split(/(?<=[.!?])\s+(?=[a-z"'“‘])/);
const namesIn = (text, catalog) => Object.entries(catalog)
  .filter(([,person]) => word(person.surname).test(text))
  .sort(([,a], [,b]) => text.search(word(a.surname)) - text.search(word(b.surname)));
const mentions = (text, person) => word(person.surname).test(text);
const circuitAliases = { qatar: ['Lusail', 'Losail'] };
const racePlaces = ([code, [, name]]) => [code.replaceAll('-', ' '), name, ...(circuitAliases[code] ?? [])];
const raceName = (headline, context, rounds) => Object.entries(rounds).find(entry =>
  racePlaces(entry).some(place => word(plain(place)).test(headline)))?.[0] ??
  Object.entries(rounds).find(([code, [, name]]) => word(plain(name + ' grand prix')).test(context) ||
    circuitAliases[code]?.some(place => word(plain(place)).test(context)))?.[0];
const body = (code, zh, en) => ({
  code, titleZh: zh[0], titleEn: en[0], fullTextZh: zh.slice(1), fullTextEn: en.slice(1),
});
const clutch = /\bclutch (?:issues?|problems?|failures?|malfunctions?)\b/;
const contact = /\b(?:contact|clash|collision|touched(?: wheels)?)\b/;
const opening = /\b(?:(?:first|opening)[- ]lap|lap[- ](?:one|1))\b/;
const floor = /\b(?:damaged floor|floor damage|damage to (?:the|his|her) floor|floor (?:was |had been )?damaged)\b/;
const hold = /\b(?:hold[- ]position|hold station)\b/;
const cease = /\b(?:ceasefire|enough of the racing|stop racing each other)\b/;
const late = /\b(?:closing|final|penultimate) (?:laps?|tour|stages?)\b|\blate hold[- ]position\b/;
const early = /\b(?:opening|early|first) (?:stint|stages?|laps?)\b/;

const contract = /\b(?:has signed|has re-signed|has extended|signed|re-signed|extended|will remain|will continue)\b/;
const futureYear = /\b(20\d{2})\b/g;

function rosterAnnouncement(title, lines, catalog, round) {
  if (!/\b(?:signs?|re-signs?|extends?|renews?|retains?|contract extension|will remain)\b/.test(title) ||
      /\b(?:could|may|considering|reportedly|rumours?|set to|says he wants)\b/.test(title)) return null;
  const names = namesIn(title, catalog);
  if (names.length !== 1) return null;
  const [[id, person]] = names;
  const teams = Object.entries(teamNames).filter(([team]) => word(team).test(title));
  if (teams.length !== 1) return null;
  const [[team, [teamZh, teamEn]]] = teams;
  const confirmations = lines.map(entries => entries.slice(0, 8).filter(sentence =>
    mentions(sentence, person) && word(team).test(sentence) && contract.test(sentence) &&
    /\b(?:contract|deal|race seat|race driver)\b/.test(sentence) &&
    !/\b(?:could|might|considering|denied|reserve|test driver|is expected to|has not|did not)\b/.test(sentence)));
  if (!confirmations.every(entries => entries.length)) return null;
  const years = confirmations.map(entries => new Set(entries.flatMap(sentence =>
    [...sentence.matchAll(futureYear)].map(([, year]) => year))));
  const sharedYears = [...years[0]].filter(year => years[1].has(year));
  const year = sharedYears.length === 1 ? sharedYears[0] : '';
  return { ...body('driver-contract', [
    `${teamZh}确认与${person.zh}签订车手合同`,
    `${teamZh}与${person.zh}的正式车手合同已确认。${year ? `两家媒体的报道均明确提到 ${year} 赛季。` : ''}`,
  ], [
    `${teamEn} confirms race-driver deal with ${person.en}`,
    `${person.en} has a confirmed race-driver deal with ${teamEn}.${year ? ` Both reports identify the ${year} season in connection with the agreement.` : ''}`,
  ]), round: round || 'driver-market', subjects: [id] };
}

export function corroboratedArticle(refs, rounds, catalog) {
  if (refs.length !== 2 || !editorialPublishers.includes(refs[0].publisher) ||
      !hasEditorialSources(refs.map(ref => ({ name: ref.publisher, url: ref.url })))) return null;
  const race = announcement(refs, rounds, catalog) ?? confirmedDevelopment(refs, rounds, catalog, teamNames) ??
    raceFollowup(refs, rounds, catalog);
  if (race) return race;
  if (refs.some(ref => ref.limitedEvidence)) return weekendCoverage(refs, rounds, catalog, teamNames, { limited: true });
  const followup = sourceFollowup(refs, catalog);
  if (followup) return followup;
  const weekend = weekendCoverage(refs, rounds, catalog, teamNames);
  if (weekend) return weekend;
    const [title] = refs.map(ref => plain(ref.title));
  const contexts = refs.map(ref => plain(ref.title + '. ' + ref.body));
  const lines = refs.map(ref => sentences(ref.body));
  const both = pattern => contexts.every(item => pattern.test(item));
  const round = raceName(title, contexts[0], rounds);
  const appointment = rosterAnnouncement(title, lines, catalog, round);
  if (appointment) return appointment;
  if (!refs.every(ref => editorialPublishers.includes(ref.publisher)) || !round ||
      !racePlaces([round, rounds[round]]).some(name => word(plain(name)).test(contexts[1]))) return null;

  const [venueZh, venueEn] = rounds[round];
  const eventZh = venueZh + '大奖赛', eventEn = venueEn + ' Grand Prix';
  const names = namesIn(title, catalog);
  if (names.length > 2 || names.some(([, person]) => !contexts.every(text => mentions(text, person)))) return null;
  const [lead, rival] = names.map(([, person]) => person);
  const teams = Object.entries(teamNames).filter(([key]) => word(key).test(title))
    .filter(([key]) => key !== 'red bull' || !word('racing bulls').test(title));
  const team = teams.length === 1 && both(word(teams[0][0])) ? teams[0][1] : null;
  const finish = (article, participants = names) => ({ ...article, round, subjects: participants.map(([id]) => id) });
  const sameSentence = (person, pattern, entries) => entries.some(sentence => mentions(sentence, person) && pattern.test(sentence));
  const inPair = (pair, pattern, line) => pair.every(([, person]) => mentions(line, person)) && pattern.test(line);

  if (lead && !rival && team && /\bapolog(?:i[sz]es?|ised|ized)\b/.test(title) &&
      /\b(?:start|getaway|launch|clutch)\b/.test(title) && both(clutch) &&
      lines.every((entries, source) => entries.some((sentence, index) =>
        clutch.test(sentence) && (mentions(sentence, lead) || (source === 0 && index < 6 &&
          /\b(?:his|her)\b/.test(sentence) && mentions(entries[index - 1] || '', lead)))))) {
    const [teamZh, teamEn] = team;
    const lostGround = both(/\b(?:poor start|dropping him behind|dropping her behind|lost (?:places|positions))\b/);
    return finish(body('clutch', [
      `${teamZh}就${lead.zh}的${venueZh}起步问题致歉`,
      `${eventZh}正赛发车时，${lead.zh}的赛车遇到离合器问题。${lostGround ? '这让他在起步阶段丢掉位置。' : ''}`,
      `${refs[0].publisher}报道，${teamZh}就起步问题向${lead.zh}致歉。${refs[1].publisher}的赛后报道也将发车表现和离合器问题联系起来。`,
    ], [
      `${teamEn} apologises to ${lead.en} over the ${venueEn} start`,
      `${lead.en} encountered a clutch problem off the line in the ${eventEn}.${lostGround ? ' The launch cost him positions.' : ''}`,
      `${refs[0].publisher} reported the apology from ${teamEn}. ${refs[1].publisher} also linked the launch to the clutch problem in its race coverage.`,
    ]));
  }

  if (lead && rival && new RegExp(escape(lead.surname.toLowerCase()) + '\\s+apolog(?:i[sz]es?|ised|ized)\\b').test(title) &&
      lines.every(entries => entries.some(sentence => inPair(names, contact, sentence)))) {
    const firstLap = lines.every(entries => entries.some(sentence => inPair(names, contact, sentence) && opening.test(sentence)));
    const turnTwo = lines.every(entries => entries.some(sentence =>
      inPair(names, contact, sentence) && /\bturn (?:2|two)\b/.test(sentence)));
    return finish(body('contact', [
      `${lead.zh}为${venueZh}${firstLap ? '首圈' : '正赛'}接触向${rival.zh}道歉`,
      `${lead.zh}与${rival.zh}在${eventZh}正赛${firstLap ? '首圈' : '中'}发生接触。${turnTwo ? '两家报道都把接触地点指向二号弯。' : ''}`,
      `${refs[0].publisher}报道，${lead.zh}赛后就这起事件向${rival.zh}致歉。`,
    ], [
      `${lead.en} apologises to ${rival.en} after ${venueEn} contact`,
      `${lead.en} and ${rival.en} made contact ${firstLap ? 'on the opening lap of' : 'during'} the ${eventEn}.${turnTwo ? ' Both accounts place the contact at Turn 2.' : ''}`,
      `${refs[0].publisher} reported that ${lead.surname} apologised to ${rival.surname} for the incident after the race.`,
    ]));
  }

  if (lead && !rival && /\b(?:damage|debris|floor|fragment)\b/.test(title) &&
      both(floor) && both(/\b(?:debris|fragment|piece)\b/) &&
      lines.every(entries => entries.some((sentence, index) =>
        floor.test(sentence) && mentions(entries.slice(Math.max(0, index - 1), index + 2).join(' '), lead)))) {
    const carried = both(/\b(?:throughout|for most of|the rest of) the race\b/);
    const lapTwo = lines.every(entries => entries.some(sentence =>
      /\blap (?:two|2)\b|\bsecond lap\b/.test(sentence) && /\b(?:damage|debris|floor|wing)\b/.test(sentence)));
    return finish(body('debris', [
      `${lead.zh}在${venueZh}正赛中遭遇底板受损`,
      `${eventZh}正赛中，${lead.zh}的赛车在遇到赛道碎片后底板受损。${lapTwo ? '两家报道都将受损时间指向第二圈。' : ''}`,
      `${refs[0].publisher}与${refs[1].publisher}的赛后报道均提到底板区域的损伤。${carried ? '受损后，赛车继续在赛道上行驶。' : ''}`,
    ], [
      `${lead.en} suffers floor damage during the ${eventEn}`,
      `${lead.en} suffered floor damage after encountering debris during the ${eventEn}.${lapTwo ? ' Both outlets trace the damage to Lap 2.' : ''}`,
      `${refs[0].publisher} and ${refs[1].publisher} reported damage to the floor after the race.${carried ? ' The car continued running with the damage.' : ''}`,
    ]));
  }

  if (/\b(?:hold position|team orders?|stopp?ing|stopped|fight|fighting|battle)\b/.test(title)) {
    for (const pattern of [hold, cease]) {
      const primaryOrders = lines[0].filter(sentence => pattern.test(sentence));
      const secondaryOrders = lines[1].filter(sentence => pattern.test(sentence));
      const pair = rival ? names : primaryOrders.map(sentence => namesIn(sentence, catalog))
        .find(participants => participants.length === 2 && secondaryOrders.some(sentence => inPair(participants, pattern, sentence)));
      if (!pair || !primaryOrders.length || !secondaryOrders.length) continue;
      const callFits = entries => entries.some((line, index) => pattern.test(line) &&
        inPair(pair, pattern, entries.slice(Math.max(0, index - 2), index + 1).join(' ')));
      if (!lines.every(callFits)) continue;
      const [driver, other] = pair.map(([, person]) => person);
      const namedTeam = Object.entries(teamNames).find(([key]) =>
        lines.every(entries => entries.slice(0, 10).some(sentence => word(key).test(sentence) &&
          pair.some(([, person]) => mentions(sentence, person)))))?.[1];
      const [teamZh, teamEn] = team ?? namedTeam ?? ['', ''];
      const lateCall = lines.every(entries => entries.some((line, index) => pattern.test(line) &&
        late.test(entries.slice(Math.max(0, index - 1), index + 1).join(' '))));
      const earlyCall = lines.every(entries => entries.some((line, index) => pattern.test(line) &&
        early.test(entries.slice(Math.max(0, index - 1), index + 1).join(' '))));
      const phaseZh = lateCall ? '最后几圈' : earlyCall ? '开局阶段' : '正赛期间';
      const phaseEn = lateCall ? 'in the closing laps' : earlyCall ? 'in the opening phase' : 'during the race';
      const instructionZh = pattern === hold ? '保持位置' : '停止队内攻防';
      const instructionEn = pattern === hold ? 'hold position' : 'stop fighting each other';
      return finish(body(pattern === hold ? 'hold-position' : 'cease-battle', [
        `${teamZh || '车队'}在${venueZh}要求${driver.zh}与${other.zh}${instructionZh}`,
        `${eventZh}${phaseZh}，${driver.zh}与${other.zh}接近时收到了${instructionZh}的指令。`,
        `${refs[0].publisher}和${refs[1].publisher}均报道了车队在两位车手争夺位置期间作出的决定。`,
      ], [
        `${teamEn || 'Team'} tells ${driver.surname} and ${other.surname} to ${instructionEn} in ${venueEn}`,
        `${driver.en} and ${other.en} were told to ${instructionEn} ${phaseEn} at the ${eventEn}.`,
        `${refs[0].publisher} and ${refs[1].publisher} reported the intervention as the two drivers contested track position.`,
      ]), pair);
    }
  }

  if (lead && !rival && /\bretir(?:es|ed|ement)\b/.test(title)) {
    const causes = [
      ['液压故障', 'a hydraulic problem', /\b(?:hydraulic|hydraulics) (?:issue|failure|problem)\b/],
      ['电池故障', 'a battery problem', /\bbattery (?:issue|failure|problem)\b/],
      ['变速箱故障', 'a gearbox problem', /\bgearbox (?:issue|failure|problem)\b/],
      ['动力单元故障', 'a power-unit problem', /\bpower[ -]unit (?:issue|failure|problem)\b/],
    ];
    const confirmed = causes.find(([, , pattern]) => lines.every(entries =>
      sameSentence(lead, pattern, entries.filter(sentence => /\bretir(?:ed|ement|e)\b/.test(sentence) &&
        /\b(?:due to|caused|because|forced)\b/.test(sentence) && !/\b(?:possible|suspected|may|might)\b/.test(sentence)))));
    if (confirmed) {
      const [causeZh, causeEn] = confirmed;
      return finish(body('technical-retirement', [
        `${lead.zh}因${causeZh}退出${venueZh}正赛`,
        `${lead.zh}未能完成${eventZh}正赛。Sky Sports 和 Motorsport.com 均确认退赛与${causeZh}有关。`,
      ], [
        `${lead.en} retires from the ${eventEn} with ${causeEn}`,
        `${lead.en} was unable to finish the ${eventEn}. Both publications confirmed that ${causeEn} forced the retirement.`,
      ]));
    }
  }
  return null;
}

export function timelySource(row, now) {
  const age = now - Date.parse(row[1]);
  const weekly = row[7].source === 'F1' || row[7].source === 'Sky Sports';
  return age >= 0 && age <= (weekly ? 168 : 96) * hours;
}

function resultReferences(year, season) {
  const base = `https://www.formula1.com/en/results/${year}/`;
  return [{ name: 'F1 Results', url: base + 'races' },
    ...(season ? [{ name: 'F1 Standings', url: base + 'drivers' }] : [])];
}

export async function fillEdition({ archive, media, evidence, rounds, people, seeds, now, results, standings = [], writer }) {
  const interval = 2 * hours;
  const number = Math.floor(now / interval);
  const nextStartsAt = (number + 1) * interval;
  // Recheck queued drafts produced before driver-specific sourcing. Retain
  // their slots only if the current evidence passes the stronger checks.
  const recheck = new Map();
  for (const [id, entry] of Object.entries(archive.articles)) {
    const info = entry.item[7];
    if (info?.topicKey?.includes(':season-head-to-head:') && !entry.note.references.some(ref => ref.name === 'F1 Results')) {
      entry.note.references.push(...resultReferences(entry.item[1].slice(0, 4), true));
      entry.note.sources = entry.note.references.map(ref => ref.name);
      delete entry.note.revision;
    }
    if (info?.availableAt > now && info.topicKey?.includes(':five-race-form:') && !entry.note.raceEvidenceChecked) {
      recheck.set(info.topicKey, Math.floor(info.availableAt / interval) - number);
      delete archive.articles[id];
    }
  }
  // Check previously scheduled editions too, including those restored from Pages.
  // Never withdraw an already released report.
  const comparisonTimes = seeds.filter(row => isComparison(row[7].topicKey)).map(row => Date.parse(row[1]));
  const tooClose = at => comparisonTimes.some(time => Math.abs(at - time) < comparisonGap);
  const tables = new Set();
  const comparisons = Object.values(archive.articles).filter(entry => isComparison(entry.item[7]?.topicKey))
    .sort((a, b) => Date.parse(a.item[1]) - Date.parse(b.item[1]));
  for (const { item, refs } of comparisons) {
    const at = Date.parse(item[1]);
    const table = item[7].topicKey.includes(':season-head-to-head:') && refs[0]?.url;
    if (at > now && (tooClose(at) || (table && tables.has(table)))) {
      delete archive.articles[item[0]];
      continue;
    }
    comparisonTimes.push(at);
    if (table) tables.add(table);
  }
  const published = Object.values(archive.articles).filter(entry => entry.item[7]?.editorial === 'original' && entry.item[7].topicKey);
  // Ship two upcoming editions when enough stories are ready. Pages can then reveal them
  // at their release times even if the next scheduled GitHub run takes over two hours.
  const releases = [...published.map(entry => entry.item), ...seeds].filter(row => !isComparison(row[7].topicKey));
  const counts = [number, number + 1, number + 2].map(window => new Set(releases
    .filter(row => Math.floor(Date.parse(row[1]) / interval) === window).map(row => row[7].topicKey)).size);
  const result = () => ({ window: number, published: counts[0], target: 5, preparedNext: counts[1],
    preparedLater: counts[2], nextStartsAt });
  const full = () => counts.every(count => count >= 5);
  const used = new Set([
    ...published.map(entry => entry.refs[0]?.url),
    ...seeds.map(row => row[7].references?.[0]?.url),
  ]);
  const recent = media.filter(row => sourcePublishers.includes(row[7].source) && timelySource(row, now) &&
    (!excluded.test(row[2]) || tableHeadline.test(row[2])));
  const pool = Object.fromEntries(sourcePublishers.map(name => {
    const rows = recent.filter(row => row[7].source === name);
    const priority = row => announcementHeadline.test(row[2]) || developmentHeadline.test(row[2]);
    const announcements = rows.filter(priority);
    const regular = rows.filter(row => !priority(row));
    return [name, [...announcements.slice(0, 12), ...regular, ...announcements.slice(12)].slice(0, name === 'F1' ? 56 : 40)];
  }));
  // A reserved edition must not block a new decision or announcement.
  const currentFilled = counts[0] >= 5;
  const newThisWindow = stamp => Date.parse(stamp) >= number * interval;
  if (editorialPublishers.every(name => !pool[name].length) ||
      (full() && !recent.some(row => newThisWindow(row[1])))) return result();

  const sources = {};
  for (const name of sourcePublishers) {
    sources[name] = [];
    for (let start = 0; start < pool[name].length; start += 6) {
      const found = await Promise.all(pool[name].slice(start, start + 6).map(evidence));
      sources[name].push(...found.filter(Boolean));
    }
  }
  const matches = new Set([...published.map(entry => entry.item[7].topicKey), ...seeds.map(row => row[7].topicKey)]);
  const articles = Object.values(sources).flat().sort((a,b) => Date.parse(b.date) - Date.parse(a.date));
  async function* candidates() {
    // Publish live developments first. Keep reported features in reserve for quieter windows.
    if (results) yield* sessionDevelopments(articles, results, rounds, people, now);
    for (const primary of articles) {
      if (!editorialPublishers.includes(primary.publisher) || excluded.test(primary.title) || (full() && !newThisWindow(primary.date)) ||
          now - Date.parse(primary.date) > 72 * hours) continue;
      const matchesForSource = articles.filter(ref => ref.publisher !== primary.publisher && !excluded.test(ref.title))
        .map(secondary => ({ secondary, article: corroboratedArticle([primary, secondary], rounds, people) }))
        .filter(match => match.article)
        .sort((a, b) => b.article.fullTextEn.length - a.article.fullTextEn.length ||
          Number(editorialPublishers.includes(b.secondary.publisher)) - Number(editorialPublishers.includes(a.secondary.publisher)));
      for (const match of matchesForSource) yield { primary, ...match };
    }

    if (results && !full()) {
      for (const match of analyses(articles, results, rounds, teamNames, people, standings)) yield { ...match, analysis: true };
    }
    if (writer && !full()) yield* generateReports({articles, people, archive, now, writer, full});
  }
  for await (const { article, primary, secondary, analysis } of candidates()) {
    const { code, round, subjects, titleZh, titleEn, fullTextZh, fullTextEn, sharedSource } = article;
    if (used.has(primary.url) && !sharedSource) continue;
    const topicKey = [new Date(primary.date).getUTCFullYear(), round, code, ...subjects.slice().sort()].join(':');
    if (isComparison(topicKey)) continue;
    if (matches.has(topicKey) || seeds.some(row => row[7].round === round &&
        row[7].subjects?.length === subjects.length && subjects.every(code => row[7].subjects.includes(code)) &&
        (row[7].references ?? []).some(ref => ref.url === primary.url))) continue;
    const immediate = !article.generated && !analysis && newThisWindow(primary.date) && currentFilled;
    const reserved = recheck.get(topicKey);
    const slot = immediate ? 0 : (counts[reserved] < 5 ? reserved : counts.findIndex(count => count < 5));
    if (slot < 0) continue;
    const availableAt = slot === 0 ? (writer?.clock?.() ?? now) : (number + slot) * interval;

    const id = 'desk-' + hash(topicKey);
    const references = [primary, secondary].flatMap(ref => [
      { name: ref.publisher, url: ref.url },
      ...(ref.syndicatedBody ? [{ name: ref.syndicatedPublisher, url: ref.syndicatedBody }] : []),
    ]);
    if (!hasEditorialSources(references)) continue;
    if (article.officialResult || (analysis && code !== 'post-season-test-pace')) {
      references.push(...resultReferences(primary.date.slice(0, 4), code === 'season-head-to-head'));
    }
    const sources = references.map(ref => ref.name);
    archive.articles[id] = {
      item: [id, new Date(availableAt).toISOString(), titleEn, '', analysis ? '数据分析' : '原创报道', '', { title: titleZh },
        { source: 'F1 发车线', round, subjects, editorial: 'original', topicKey, availableAt }],
      note: { title: titleZh, fullTextZh, fullTextEn, sources, references,
        ...(article.generated ? { method: 'source-grounded', sourceDates: [primary.date, secondary.date] } : {}),
        ...(code === 'five-race-form' ? { raceEvidenceChecked: true } : {}) },
      refs: [primary, secondary].map(ref => ({ publisher: ref.publisher, url: ref.url })),
    };
    matches.add(topicKey);
    used.add(primary.url);
    counts[slot]++;
    if (full() && (!currentFilled || analysis)) break;
  }
  return result();
}

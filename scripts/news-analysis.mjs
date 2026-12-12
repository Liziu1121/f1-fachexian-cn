import { reportVenue } from './news-weekend-coverage.mjs';

const normalize = value => value.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const family = name => normalize(name).split(' ').at(-1);
const score = pair => pair.join('–');
const sum = values => values.reduce((total, n) => total + n, 0);
const result = (rows, name) => rows?.find(row => family(row[2]) === name);
const place = row => row && /^[1-9]\d*$/.test(row[0]) ? Number(row[0]) : null;
const points = row => row && /^\d+$/.test(row[6]) ? Number(row[6]) : null;

// Only the two recurring statistical columns share a publication limit.
// A penalty, race report or technical story may also mention points.
export const comparisonGap = 12 * 3600_000;
export function isComparison(topicKey) {
  return /:(?:season-head-to-head|five-race-form):/.test(topicKey);
}

// Input is newest first. Keep published links intact and let search see every article.
export function compactComparisons(items, gap) {
  let newest = Infinity;
  return items.filter(item => {
    if (!item.scoreComparison) return true;
    const at = Date.parse(item.stamp);
    if (newest - at < gap) return false;
    newest = at;
    return true;
  });
}

function* testPace(sources, rounds, people) {
  const reports = sources.filter(ref => /\btest(?:ing)?\b/i.test(ref.title) && /\bfastest\b/i.test(ref.title));
  for (const primary of reports.filter(ref => ref.publisher === 'Sky Sports')) {
    const leader = normalize(primary.title).match(/\b(\w+) fastest\b/)?.[1];
    const code = Object.keys(people).find(id => people[id].surname === leader);
    if (!code || !leader || !/post.season/i.test(primary.title)) continue;
    for (const secondary of reports.filter(ref => ref.publisher === 'F1')) {
      const round = reportVenue([primary, secondary], rounds);
      if (!round || !normalize(secondary.title).includes(leader + ' fastest') ||
          Math.abs(Date.parse(primary.date) - Date.parse(secondary.date)) > 86400000) continue;
      const lap = ref => normalize(ref.body).match(new RegExp(leader + ' (?:went |was )?quickest.{0,135}?(\\d)(?::|m )(\\d{2}\\.\\d{3})', 's'));
      const first = lap(primary), second = lap(secondary);
      if (!first || !second || first[1] !== second[1] || first[2] !== second[2]) continue;
      const year = Number(primary.date.slice(0, 4));
      if (![primary, secondary].every(ref => ref.body.includes(String(year + 1)) && /young driver|fewer than three|less than three/i.test(ref.body))) continue;
      const [zh, en] = rounds[round], driver = people[code];
      const time = first[1] + ':' + first[2];
      yield { primary, secondary, article: {
        code: 'post-season-test-pace', round, subjects: [code], sharedSource: true,
        titleZh: `${driver.zh}以 ${time} 领跑${zh}季后测试，如何看待这张成绩单？`,
        titleEn: `What ${driver.en}’s ${time} at the ${en} test tells us`,
        fullTextZh: [
          `${driver.zh}在 ${year} 年${zh}季后测试中跑出 ${time}，排在当天计时榜首位。Sky Sports 和 F1 官网公布的最快圈成绩一致。`,
          `各队当天同时进行两项工作。经验丰富的车手测试 ${year + 1} 年轮胎，年轻车手则驾驶使用当季轮胎的另一辆车。计时榜把两项计划的成绩排在了一起。`,
          '因此，榜首圈速可以作为当天单圈速度的参照。要拿它比较车队的竞争力，还需要区分轮胎规格和测试任务。',
        ],
        fullTextEn: [
          `${driver.en} led the ${year} post-season test in ${en}. Sky Sports and Formula 1 both recorded the fastest lap at ${time}.`,
          `The timing sheet combined two programmes. Experienced drivers evaluated ${year + 1} tyres while young drivers ran a second car on the current season’s rubber.`,
          'The fastest lap sets a benchmark for the day. A comparison of car performance would also need to account for the tyre specification and the goals of each run.',
        ],
      } };
    }
  }
}

// The two tables have different populations when a seat changes during the
// season. Pair by name, never by table index or by the current constructor.
export const tableHeadline = /\b(?:driver ratings|qualifying and race head.to.heads)\b/i;
function seasonReviews(sources, teams, people, standings, races, rounds) {
  const sky = sources.find(ref => ref.publisher === 'Sky Sports' && /driver ratings/i.test(ref.title));
  const year = sky?.title.match(/\b20\d{2}\b/)?.[0];
  const f1 = sources.find(ref => ref.publisher === 'F1' && /head.to.heads/i.test(ref.title) &&
    ref.title.includes(year) && /season concludes|season has concluded|season (?:is )?over/i.test(ref.body));
  if (!year || !f1 || ![sky, f1].every(ref => ref.date.startsWith(year))) return [];
  const stats = new Map();
  const line = /(\w+), ([a-z ]+?) (?:- )?[\d.]+\/10 qualifying vs team-mate: (\d+)-(\d+) \/ points vs team-mate: (\d+)-(\d+)/g;
  for (const [, surname, team, q, otherQ, p, otherP] of normalize(sky.body).matchAll(line)) {
    const row = standings.find(row => family(row[1].replace(/ [A-Z]{3}$/, '')) === surname);
    const id = row?.[1].split(' ').at(-1);
    const driver = people[id];
    if (driver?.team !== team || !teams[team] || !normalize(row[3]).startsWith(team) || row[4] !== p) continue;
    stats.set(surname, { ...driver, id, q: +q, otherQ: +otherQ, p: +p, otherP: +otherP });
  }
  const text = normalize(f1.body);
  const articles = [];
  for (const [, left, q1, q2, right] of text.matchAll(/qualifying: (\w+) (\d+)-(\d+) (\w+)/g)) {
    const a = stats.get(left), b = stats.get(right);
    if (!a || !b || a.team !== b.team || a.id === b.id ||
        a.otherP !== b.p || b.otherP !== a.p || a.otherQ !== b.q || b.otherQ !== a.q) continue;
    const race = text.match(new RegExp(`race: ${left} (\\d+)-(\\d+) ${right}\\b`));
    if (!race) continue;
    const quali = [+q1, +q2], gps = race.slice(1).map(Number);
    const together = races.flatMap(({ stamp, round, rows }) => {
      const x = result(rows, left), y = result(rows, right);
      if (!stamp.startsWith(year) || !x || x[3] !== y?.[3] || points(x) == null || points(y) == null) return [];
      return [{ round, delta: Math.abs(points(x) - points(y)), x, y }];
    });
    if (sum(quali) !== together.length || sum(gps) > together.length || !sum(gps)) continue;
    const [teamZh, teamEn] = teams[a.team];
    const [leader, other] = a.p >= b.p ? [a, b] : [b, a];
    const gap = leader.p - other.p;
    const winner = gps[0] > gps[1] ? a : gps[0] < gps[1] ? b : null;
    const reversed = gap && winner && winner !== leader;
    const split = (quali[0] - quali[1]) * (gps[0] - gps[1]) < 0;
    const different = score(quali) !== score([a.q, b.q]);
    const swing = together.sort((l, r) => r.delta - l.delta)[0];
    const [zh, en] = rounds[swing.round];
    const best = together.flatMap(t => [place(t.x), place(t.y)]).filter(Boolean);
    if (!best.length) continue;
    const titleZh = reversed ? `${winner.zh}更多次在正赛领先队友，${leader.zh}却以 ${gap} 分优势收官`
      : split ? `${teamZh}排位与正赛胜负逆转，${leader.zh}全年多拿 ${gap} 分`
      : !gap ? `${teamZh}两人同积 ${a.p} 分，${sum(gps)} 次正赛交手战成 ${score(gps)}`
      : `${teamZh}队内对决，${leader.zh}领先 ${gap} 分，正赛比分 ${score(leader === a ? gps : gps.toReversed())}`;
    const titleEn = reversed ? `${winner.en} wins the race head-to-head but ${leader.en} finishes ${gap} point${gap === 1 ? '' : 's'} ahead`
      : split ? `Qualifying order reversed in races as ${leader.en} leads ${teamEn} by ${gap} points`
      : !gap ? `${teamEn} level on points after a ${score(gps)} race split`
      : `${leader.en} leads ${teamEn} by ${gap} points with a ${score(leader === a ? gps : gps.toReversed())} race split`;
    articles.push({ primary: sky, secondary: f1, article: {
      code: 'season-head-to-head', round: 'season-review', subjects: [a.id, b.id],
      titleZh, titleEn,
      fullTextZh: [
        `${year} 赛季，${a.zh}和${b.zh}在车手积分榜上分别拿到 ${a.p} 分和 ${b.p} 分。两人在${teamZh}搭档的 ${together.length} 站比赛中，F1 官方记录的排位赛交手比分为 ${score(quali)}，正赛为 ${score(gps)}。`,
        different ? `Sky Sports 的排位统计为 ${a.q}–${b.q}，与 F1 公布的数字有出入。这里按 F1 的逐对统计列出排位战绩，两份资料对车手全年积分的记录一致。`
          : `两人的排位成绩与 Sky Sports 的统计相符。正赛对比只计算 F1 判定胜负的 ${sum(gps)} 站，全年积分则包含冲刺赛及车手在其他搭档参赛期间取得的分数。`,
        swing.delta ? `只看搭档期间的大奖赛正赛，${zh}站的分差最大。${a.zh}拿到 ${points(swing.x)} 分，${b.zh}拿到 ${points(swing.y)} 分，单站就相差 ${swing.delta} 分。`
          : `两人搭档期间的正赛最高名次是第 ${Math.min(...best)} 名。每站正赛中两人所得积分相同，所以交手胜场上的差异没有转化为积分差。`,
      ],
      fullTextEn: [
        `${a.en} finished ${year} on ${a.p} points and ${b.en} on ${b.p}. In ${together.length} rounds together at ${teamEn}, Formula 1 lists their qualifying score as ${score(quali)} and their race score as ${score(gps)}, in that order.`,
        different ? `Sky Sports records a different qualifying split of ${a.q}–${b.q}. We use Formula 1’s pairing figures here. Sky’s season points match the official driver standings.`
          : `Sky Sports records the same qualifying split. Only ${sum(gps)} Grands Prix count towards the official race comparison. Championship points include Sprints and any rounds spent with other team mates.`,
        swing.delta ? `The ${en} Grand Prix produced the biggest points gap of their races together. ${a.en} took ${points(swing.x)} points and ${b.en} scored ${points(swing.y)}, a difference of ${swing.delta}.`
          : `The pair’s best Grand Prix finish together was P${Math.min(...best)}. They scored equally in each of those races, so the head-to-head result made no difference to their points gap.`,
      ],
    } });
  }
  return articles;
}

// Match a driver-specific race report and a corresponding F1 account. A
// passing mention in an auction, photo feature or preview is insufficient.
function raceEvidence(primary, official, name, rank, round, rounds) {
  const position = new RegExp(`\\b(?:p${rank}|${rank}(?:st|nd|rd|th))\\b`);
  const ordinal = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'][rank];
  // The venue can also be where a pundit discusses a completely different
  // event. Require racing action in the lead, not just a post-race interview.
  const lead = normalize(primary.body.slice(0, 400));
  if (/\b(?:post.race show|highlight of the|memories of|looking back at)\b/.test(lead) ||
      !/\b(?:triumph|won|victory|strategy|penultimate|pit ?stops?|podium|finished|virtual safety car|vsc)\b/.test(lead)) return;
  for (const ref of official) {
    if (!normalize(ref.title).split(/\W+/).includes(name)) continue;
    const context = normalize(ref.body.slice(0, 1400));
    if (!context.split(/\W+/).includes(name) || reportVenue([
      { ...primary, body: primary.body.slice(0, 400) }, { ...ref, body: context },
    ], rounds) !== round) continue;
    const confirms = position.test(context) || (ordinal && new RegExp(`\\b${ordinal} (?:place|position)\\b`).test(context));
    if (rank === 1 && /\b(?:triumph|won|victory)\b/.test(lead) && /\b(?:win|won|victory)\b/.test(context)) return ref;
    if (confirms && /\b(?:pit|box|strategy|stint|tyres?|pass|overtake|podium|finished|classified|race)\b/.test(context)) return ref;
  }
}

function* raceForm(sources, races, rounds, people, notes) {
  const recent = races.slice(0, 5);
  if (recent.length < 5) return;
  const { stamp, round, rows } = recent[0];
  const [zh, en] = rounds[round] ?? [];
  if (!zh) return;
  const postRace = sources.filter(ref => Date.parse(ref.date) >= Date.parse(stamp) &&
    ref.date.startsWith(stamp.slice(0, 4)) &&
    !/review|petition|test\b|ratings|rankings|prediction|preview|favourite|odds|betting|auction|photograph/i.test(ref.title));
  const official = postRace.filter(ref => ref.publisher === 'F1');
  const atVenue = ref => normalize(ref.title).includes(normalize(en)) || normalize(ref.title).includes(round.replaceAll('-', ' '));
  postRace.sort((a, b) => Number(atVenue(b)) - Number(atVenue(a)));
  for (const primary of postRace) {
    if (primary.publisher === 'F1') continue;
    const headline = normalize(primary.title).split(/\W+/);
    for (const [code, driver] of Object.entries(people)) {
      const name = family(driver.en);
      if (!headline.includes(name) || !normalize(primary.body.slice(0, 600)).split(/\W+/).includes(name)) continue;
      const finish = result(rows, name);
      const qualifying = result(notes['report-' + round + '-q']?.classification?.en?.rows, name);
      const history = recent.map(race => result(race.rows, name));
      if (!place(finish) || !place(qualifying) || history.some(row => points(row) === null)) continue;
      const secondary = raceEvidence(primary, official, name, place(finish), round, rounds);
      if (!secondary) continue;
      const total = sum(history.map(points));
      const topThree = history.filter(row => place(row) && place(row) <= 3).length;
      const scoring = history.filter(row => points(row) > 0).length;
      const teammate = rows.filter(row => row[3] === finish[3] && row[2] !== finish[2]);
      if (teammate.length !== 1 || points(teammate[0]) == null) continue;
      const partner = Object.values(people).find(person => family(person.en) === family(teammate[0][2]));
      if (!partner) continue;
      const combined = points(finish) + points(teammate[0]);
      const raceGap = /^\+\d+\.\d+s$/.test(finish[5]) ? finish[5].slice(1, -1) : '';
      const previous = history.slice(1).map(points);
      const high = Math.max(...previous), low = Math.min(...previous);
      const contextZh = raceGap ? `${driver.zh}最终落后冠军 ${raceGap} 秒。` : '';
      const contextEn = raceGap ? `The gap to the winner was ${raceGap} seconds. ` : '';
      const titleZh = topThree >= 3 ? `${driver.zh}在${zh}${place(finish) === 1 ? '夺冠' : '获得第 ' + place(finish) + ' 名'}，近五站正赛 ${topThree} 次登台`
        : `${driver.zh}近五场正赛拿到 ${total} 分，${zh}站贡献 ${points(finish)} 分`;
      const titleEn = topThree >= 3 ? `P${place(finish)} in ${en} leaves ${driver.en} with ${topThree} podiums in five Grands Prix`
        : `${driver.en} takes ${total} points from five Grands Prix through ${en}`;
      yield { primary, secondary, article: {
        code: 'five-race-form', round, subjects: [code], titleZh, titleEn,
        fullTextZh: [
          `${driver.zh}在${zh}大奖赛排位赛排名第 ${place(qualifying)}，正赛最终列第 ${place(finish)}，拿到 ${points(finish)} 分。队友${partner.zh}贡献 ${points(teammate[0])} 分，两人为车队带回 ${combined} 分。`,
          `从${rounds[recent.at(-1).round][0]}站到${zh}站，${driver.zh}的五场正赛得分依次为 ${history.map(points).reverse().join('、')}。其中 ${scoring} 场进入积分区，合计 ${total} 分，登上领奖台 ${topThree} 次。`,
          `${contextZh}此前四站单场最高 ${high} 分，最低 ${low} 分。上述得分按 F1 正赛最终成绩统计，不含冲刺赛。`,
        ],
        fullTextEn: [
          `${driver.en} qualified P${place(qualifying)} and was classified P${place(finish)} in the ${en} Grand Prix, scoring ${points(finish)} points. Team mate ${partner.en} added ${points(teammate[0])} for a combined ${combined}.`,
          `From the ${rounds[recent.at(-1).round][1]} Grand Prix through ${en}, the points sequence was ${history.map(points).reverse().join(', ')}. That makes ${total} points from ${scoring} scoring finishes and ${topThree} podiums across those five races.`,
          `${contextEn}In the four preceding Grands Prix the points haul ranged from ${low} to ${high}. The comparison uses final classifications and excludes Sprints.`,
        ],
      } };
    }
  }
}

export function* analyses(sources, results, rounds, teams, people, standings) {
  const races = results.items.filter(row => row[0] === 'report-' + row[7]?.round)
    .map(row => ({ stamp: row[1], round: row[7].round, rows: results.notes[row[0]]?.classification?.en?.rows }))
    .filter(race => rounds[race.round] && race.rows?.length).sort((a, b) => b.stamp.localeCompare(a.stamp));
  const form = raceForm(sources, races, rounds, people, results.notes);
  yield* testPace(sources, rounds, people);
  for (const review of seasonReviews(sources, teams, people, standings, races, rounds)) {
    const next = form.next();
    if (!next.done) yield next.value;
    yield review;
  }
  yield* form;
}

// Report developments within a session. Require two independent accounts
// and match the identity, session and venue with the official timing sheet.
import { reportVenue } from './news-weekend-coverage.mjs';

const hour = 3600000;
const text = value => value.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ');
const sessions = [
  ['fp1', /\b(?:fp1|first practice|opening practice|practice (?:one|1))\b/, '第一节练习', 'first practice'],
  ['fp2', /\b(?:fp2|second practice|practice (?:two|2))\b/, '第二节练习', 'second practice'],
  ['fp3', /\b(?:fp3|third practice|final practice|practice (?:three|3))\b/, '第三节练习', 'final practice'],
  ['sq', /\b(?:sprint qualifying|sprint shootout|sprint pole)\b/, '冲刺排位赛', 'Sprint Qualifying'],
  ['sprint', /\bsprint\b/, '冲刺赛', 'Sprint'],
  ['q', /\b(?:qualifying|pole position|pole)\b/, '排位赛', 'qualifying'],
  ['race', /\b(?:grand prix|gp|race)\b/, '正赛', 'race'],
];
const incidents = [
  ['puncture', /\b(?:suffered|picked up|had|sustained) (?:a |an )?(?:slow |front.left |rear.right )?puncture\b/,
    '遭遇轮胎失压', 'suffered a puncture', '车队还需要区分轮胎本身的问题与外物造成的损伤。计时记录可以定位损失发生在哪一圈，无法单独确定轮胎为何失压。', 'Timing can narrow down when the loss occurred. Distinguishing tyre damage from a problem with the tyre itself would require inspection.'],
  ['spin', /\b(?:spun (?:off|at|on|out|his)|lost control and spun)\b/,
    '出现打转', 'spun', '打转本身和重新回到行车线是两个阶段。前者损失的时间落在事发区段，后者还要看重新加速时有没有其他赛车经过。', 'A spin and the recovery cost time in different ways. The first loss comes in the affected sector. Returning to the racing line can also depend on traffic.'],
  ['barrier', /\b(?:hit|struck|crashed into|went into) (?:the )?(?:tyre |tecpro )?(?:barriers?|wall)\b/,
    '撞上护墙', 'hit the barrier', '撞击发生后，赛车能否继续行驶和车队能否继续使用受力部件是两个问题。最终的损伤范围要由车队检查后才能确认。', 'Whether a car can run after impact and whether its loaded components can be reused are separate questions. The extent of the damage depends on the team’s inspection.'],
  ['pit-start', /\b(?:started|began the race) from (?:the )?pit ?lane\b/,
    '从维修区起步', 'started from the pit lane', '维修区起步的车手要等发车队列通过出口才能加入比赛。因此，简单地用排位名次减去完赛名次，会漏掉起步时实际面对的车流。', 'A pit-lane starter must wait for the field to clear the exit. Subtracting the finish from the qualifying position would miss the traffic the driver faced at the start.'],
  ['deleted-time', /\b(?:had (?:his |a )?(?:fastest |best |final )?(?:lap|time) deleted|lost (?:his |a )?(?:fastest |best )?(?:lap|time) (?:for|to) track limits)\b/,
    '有单圈成绩被删除', 'had a lap deleted', '被取消的计时圈无法用于排名。要判断这次决定实际影响了多少位置，需要把被删除的圈速和车手保留下来的最快有效圈放在一起看。', 'The removed time cannot set the order. Measuring the effect on position requires comparing that lap with the quickest valid lap retained by the driver.'],
];

function sessionOf(ref) {
  const headline = text(ref.title);
  if (/preview|looking back|last year|post.season|test day|throwback|ratings|could|predictions/.test(headline)) return;
  return sessions.find(([,pattern]) => pattern.test(headline));
}

export function* sessionDevelopments(sources, results, rounds, people, now) {
  const recent = sources.filter(ref => ref.body && now - Date.parse(ref.date) <= 48*hour && Date.parse(ref.date) <= now);
  const prepared = recent.flatMap(ref => {
    const session = sessionOf(ref);
    if (!session) return [];
    const lines = text(ref.body.slice(0, 5500)).split(/(?<=[.!?]) +/);
    const facts = [];
    for (const line of lines) {
      if (/\b(?:not|never|almost|could|avoided|previous|earlier this|last (?:season|year|week)|practice ahead)\b/.test(line)) continue;
      for (const [code, pattern, ...details] of incidents) {
        const at = line.search(pattern);
        if (at < 0) continue;
        const actor = line.slice(0,at).trim().split(' ').at(-1);
        const matches = Object.entries(people).filter(([,p]) => !p.role && actor === text(p.surname));
        if (matches.length === 1) facts.push({code,details,driver:matches[0]});
      }
    }
    return facts.length ? [{ref,session,facts}] : [];
  });
  for (const {ref: primary,session:[session,,zh,en],facts} of prepared) {
    if (!['Sky Sports','Motorsport.com'].includes(primary.publisher)) continue;
    for (const {ref:secondary,session:other,facts:also} of prepared) {
      if (secondary.publisher === primary.publisher || session !== other[0] || (primary.limitedEvidence && secondary.limitedEvidence)) continue;
      const round = reportVenue([primary,secondary], rounds);
      if (!round) continue;
      const id = 'report-' + round + (session === 'race' ? '' : '-' + session);
      const result = results.items.find(row => row[0] === id);
      if (!result || ![primary,secondary].every(ref => {
        const elapsed = Date.parse(ref.date)-Date.parse(result[1]);
        return elapsed >= 0 && elapsed < 12*hour;
      })) continue;
      const rows = results.notes[id]?.classification?.en?.rows;
      if (!rows) continue;
      for (const {code,details:[event,action,detail,context],driver:[key,person]} of facts) {
        if (!also.some(fact => fact.code===code && fact.driver[0]===key)) continue;
        const row = rows.find(r => text(r[2]) === text(person.en));
        if (!row || !/^\d+$/.test(row[0])) continue;
        const teamZh = results.notes[id].classification.zh?.rows?.find(r => r[1] === row[1])?.[3] ?? row[3];
        const [place, venue] = rounds[round];
        const qual = ['q','sq'].includes(session);
        const time = qual ? row.slice(4,7).filter(t=>/^\d+:\d\d\.\d{3}$/.test(t)).at(-1) : row[4];
        const laps = session.startsWith('fp') ? row[5] : row[4];
        if (qual ? !time : !/^\d+$/.test(laps)) continue;
        yield { primary, secondary, article: {
          code: session + '-incident-' + code, sharedSource: true, round, subjects:[key], officialResult: true,
          titleZh: person.zh + '在' + place + zh + event + '，最终列第' + row[0] + '位',
          titleEn: person.en + ' finishes P' + row[0] + ' after ' + (code==='pit-start'?'a pit-lane start':code==='spin'?'a spin':code==='puncture'?'a puncture':code==='barrier'?'barrier contact':'a deleted lap') + ' in ' + venue,
          fullTextZh: [
            `${place}站${zh}中，${person.zh}${event}。${primary.publisher} 和 ${secondary.publisher} 在各自的场次报道中都记录了这次事件。`,
            `F1 官方成绩表显示，${person.zh}驾驶${teamZh}赛车${qual?'在最后参加的排位阶段留下 '+time+' 的有效成绩':'完成 '+laps+' 圈'}，本场名次为第 ${row[0]}。`, detail],
          fullTextEn: [
            `${person.en} ${action} during ${en} in ${venue}. Both ${primary.publisher} and ${secondary.publisher} recorded the incident in their coverage of the session.`,
            `The official classification lists the ${row[3]} driver in P${row[0]} with ${qual?'a time of '+time+' in the last segment contested':laps+' laps completed'}.`, context],
        }};
      }
    }
  }
}

import { reportVenue } from './news-weekend-coverage.mjs';

const clean = value => value.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
const term = value => new RegExp('\\b' + value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
const announced = /\b(?:appoint(?:s|ed|ment)?|announc(?:e|es|ed)|nam(?:e|ed|es)|sign(?:s|ed)|confirmed|is joining|will take over)\b/i;
const managementRole = /\bteam (?:principal|boss)\b/i;
const fullName = '[A-Z][a-z]+(?:[- ][A-Z][a-z]+){1,2}';

function staffAppointment(primary, secondary, teams, people) {
  const team = Object.keys(teams).find(key => term(key).test(primary.title) && term(key).test(secondary.title));
  if (!team || !announced.test(primary.title) || !managementRole.test(primary.title) || !managementRole.test(secondary.title)) return null;
  if ([primary.title, secondary.title].some(title => /\b(?:rumou?rs?|could|considering|denies|set to|linked with)\b/i.test(title))) return null;
  const pattern = new RegExp('\\b(?:announc(?:e|es|ed)|appoint(?:s|ed)?|nam(?:e|ed|es)|signed)\\s+(' +
    fullName + ')\\s+(?:as|to be)\\s+(?:its |their |the )?(?:new )?(?:F1 )?team (?:principal|boss)', 'g');
  const explicit = [primary, secondary].flatMap(ref => [...(ref.title + '. ' + ref.body).matchAll(pattern)].map(match => match[1]));
  const person = explicit.find(name => [primary, secondary].every(ref => {
    const surname = name.split(' ').at(-1);
    return term(surname).test(ref.title) && term(name).test(ref.body) && managementRole.test(ref.body);
  }));
  if (!person) return null;
  const catalogEntry = Object.entries(people).find(([, record]) => clean(record.en) === clean(person));
  const nameZh = catalogEntry?.[1].zh ?? person;
  const [zh, en] = teams[team];
  const reports = [primary.body, secondary.body].map(clean);
  const january = reports.every(text => /\b(?:from|in|on) january\b|\b1 january\b/.test(text));
  return {
    code: 'team-principal-appointment-' + team + '-' + clean(person).replace(/[^a-z]+/g, '-'),
    round: 'driver-market',
    subjects: catalogEntry ? [catalogEntry[0]] : [],
    titleZh: `${zh}任命${nameZh}为车队领队`,
    titleEn: `${en} appoints ${person} as team principal`,
    fullTextZh: [
      `${zh}确认任命${nameZh}为车队领队。${january ? '根据已经公布的安排，他将于一月到任。' : ''}`,
      reports.every(text => /\bnewey\b/.test(text) && /\btechnical\b/.test(text)) && team === 'aston martin' ?
        '这次调整让阿德里安·纽维把工作重心放回技术部门。新领队将负责车队运营，纽维继续承担技术领导职责。' :
        `两家媒体均报道了这项任命。此次公告明确了${zh}的领队人选。`,
    ],
    fullTextEn: [
      `${en} confirmed the appointment of ${person} as its team principal.${january ? ' The announced timetable puts the start in January.' : ''}`,
      reports.every(text => /\bnewey\b/.test(text) && /\btechnical\b/.test(text)) && team === 'aston martin' ?
        'The change allows Adrian Newey to refocus on leading the technical operation while the incoming principal takes charge of the team.' :
        `Both reports confirmed the appointment. The announcement settles who will lead ${en}.`,
    ],
  };
}

// Parse the office holder and interim arrangement independently in both
// accounts. Do not convert a proposed successor or a denial into an appointment.
function resignation(refs, teams, people) {
  const direct = /\b(?:resigns?|resignation|steps down|stands down)\b/i;
  const uncertain = /\b(?:could|might|will|not|denies|denied|rumou?rs?|if|why|candidates|reportedly)\b|\?/i;
  if (!refs.every(r => direct.test(r.title) && !uncertain.test(r.title))) return;
  const found = Object.keys(teams).filter(t => refs.every(r=>term(t).test(r.title)));
  if (found.length!==1) return;
  const team=found[0];
  const leads=refs.map(r=>r.body.replace(/&nbsp;/g,' ').split(/[.!?]\s/)[0]);
  const names=Object.entries(people).filter(([,p])=>p.role==='team-principal' &&
    refs.every(r=>term(p.surname).test(r.title)) && leads.every(text=>term(p.surname).test(text)));
  if (names.length!==1 || !leads.every(line=>term(team).test(line) && managementRole.test(line) &&
    /\b(?:has resigned|accepted.{1,50}resignation)\b/i.test(line) && /immediate effect/i.test(line) && !uncertain.test(line))) return;
  const [id,person]=names[0];
  const [zh,en]=teams[team];
  const interim=refs.map(r=>r.body.match(/\b(?:CEO|[Cc]hief [Ee]xecutive(?: [Oo]fficer)?) ([A-Z][a-z]+ [A-Z][a-z]+) [^.?!]{0,95}\binterim\b/)?.[1]);
  if (!interim[0] || interim[0]!==interim[1]) return;
  const years=refs.map(r=>r.body.match(/(?:before|ahead of|prior to) (?:the )?(20\d\d) (?:F1 )?season/i)?.[1]);
  const year=years[0]===years[1] && years[0];
  const name=leads[0].match(new RegExp('([A-Z][a-z]+ '+person.surname+')','i'))?.[1] || person.en;
  return {code:'principal-resignation-'+team,round:'driver-market',subjects:[id],
    titleZh:zh+'接受'+person.zh+'辞呈，首席执行官暂管车队',
    titleEn:interim[0]+' takes interim charge after '+person.surname+' resigns at '+en,
    fullTextZh:[zh+'确认'+person.zh+'不再担任车队领队。辞职即刻生效，车队的日常决策也从这一刻起转交给临时负责人。',
      '接手的是'+zh+'首席执行官 '+interim[0]+'。这项过渡安排解决了谁来主持眼前的工作，正式领队的人选仍待确定。',
      year?'按照车队公布的时间表，继任人选的遴选将在 '+year+' 赛季开始前完成。':'下一步要等车队公布长期接班安排，临时负责人和最终人选仍须区分。'],
    fullTextEn:[en+' has accepted the resignation of '+name+' as team principal. The departure takes effect immediately.',
      'Chief executive '+interim[0]+' assumes responsibility during the transition. The interim handover leaves the question of permanent leadership open.',
      year?'The team expects to complete the selection process before the '+year+' season starts.':'The next decision concerns the permanent appointment. The temporary assignment does not settle that choice.']};
}

export const developmentHeadline = /\b(?:team principal|team boss|marathon|all in|apology|pit.stops?|stopped.+winning|would have won|contract)\b/i;

export function confirmedDevelopment([primary, secondary], rounds, people, teams) {
  if (primary.limitedEvidence && secondary.limitedEvidence) return null;
  const appointment = resignation([primary,secondary],teams,people) ?? staffAppointment(primary, secondary, teams, people);
  if (appointment) return appointment;
  const title = clean(primary.title);
  const reports = [primary, secondary].map(ref => clean(ref.title + '\n' + ref.body));
  const [lead, support] = reports;
  const same = (...signals) => reports.every(text => signals.every(signal => signal.test(text)));
  const story = (code, subjects, chinese, english, round = 'driver-market') => ({
    code, round, subjects, titleZh: chinese[0], titleEn: english[0],
    fullTextZh: chinese.slice(1), fullTextEn: english.slice(1),
  });

  if (/\blondon marathon\b/.test(title) &&
      same(/\blondon marathon\b/, /\b11 (?:formula 1 |f1 )?teams\b/, /\bcharit/)) {
    const year = title.match(/\b20\d{2}\b/)?.[0] || support.match(/\b20\d{2}(?= london marathon)/)?.[0] || lead.match(/\b20\d{2}(?= london marathon)/)?.[0];
    if (year && same(term(year)) && reports.some(text => /grand prix trust/.test(text) && /brain & spine foundation/.test(text))) return story('joint-charity-marathon-' + year, [], [
      `F1 十一支车队将参加 ${year} 年伦敦马拉松公益活动`,
      'F1 的十一支车队将共同派出代表参加伦敦马拉松，为公益项目筹款。赛事商业运营方和国际汽联也有代表参与。',
      '筹款分别支持 Grand Prix Trust 和 The Brain & Spine Foundation。两家机构分别关注赛车行业人员的援助和脑部及脊柱疾病患者的支持。',
    ], [
      `All eleven F1 teams to enter the ${year} London Marathon charity initiative`,
      'Representatives of all eleven Formula 1 teams will take part in the London Marathon to raise money for charity. The commercial rights holder and the FIA are also participating.',
      'The fundraisers are supporting the Grand Prix Trust and The Brain & Spine Foundation, which help people from the sport and people affected by neurological conditions respectively.',
    ]);
  }

  if (people.GLA && /\blambiase\b/.test(title) && /\bapology\b/.test(title) &&
      same(/\blambiase\b/, /\bverstappen\b/, /\babu dhabi\b/, /\bapolog\w*\b/) &&
      /\bover.engineer\w*[^.!?]{0,30}\bset.up\b/.test(support)) {
    return story('race-engineering-setup-account', ['GLA', 'VER'], [
      '兰比亚塞回顾阿布扎比设定，称赛前曾向维斯塔潘道歉',
      '在 F1 官方播客中，兰比亚塞回顾了自己与维斯塔潘合作的最后一站。他说，车队在赛前把设定做得过于复杂，自己曾就赛车表现向车手道歉。',
      '这是兰比亚塞对工程决策的复盘。他公开谈到了设定如何影响他们对正赛的判断。',
    ], [
      'Lambiase explains his pre-race apology to Verstappen over the Abu Dhabi set-up',
      'On Formula 1’s official podcast, Gianpiero Lambiase recalled apologising to Max Verstappen before their final race together. He said the team had over-engineered the set-up.',
      'His account sheds light on a specific engineering decision before the race and the concerns it left the team with heading to the grid.',
    ], 'abu-dhabi');
  }

  if (people.HAM && /\bhamilton\b/.test(title) && /\bferrari\b/.test(title) &&
      /\bwould have won\b/.test(title) &&
      same(/\bhamilton\b/, /\bferrari\b/) && /\b(?:40 brake horsepower|40 bhp|deficit on the straights)\b/.test(support) &&
      /\b(?:a power unit like mercedes|mercedes power unit)\b/.test(lead)) {
    return story('driver-on-power-unit-counterfactual', ['HAM'], [
      '汉密尔顿谈法拉利争冠差距，将动力单元表现放在首位',
      '汉密尔顿认为，如果 2026 年法拉利拥有与梅赛德斯相当的动力单元，车队就有机会争夺冠军。这个判断来自他复盘车队的表现。',
      '在较早的赛后采访中，他已经把直道速度列为法拉利需要改进的地方。两次表态都指向同一技术问题。',
    ], [
      'Hamilton singles out power-unit performance as Ferrari assesses its gap',
      'Lewis Hamilton said he believed Ferrari could have challenged for the 2026 championship with power-unit performance comparable to Mercedes. He was giving his own assessment of the team’s season.',
      'He had previously identified straight-line speed as a development priority. The latest interview puts that concern in the context of Ferrari’s ability to contend.',
    ]);
  }

  if (people.ZBR && /\bmclaren\b/.test(title) && /\bmercedes\b/.test(title) && /\bv8\b/.test(title) &&
      /\bzak brown\b/.test(lead) && /\b(?:confidence|confident|all in)\b/.test(lead) &&
      same(/\b2030\b/, /\bv8s?\b/) && /\b(?:approved|ratified|confirmed)\b/.test(support)) {
    return story('customer-engine-intention-2030', ['ZBR'], [
      '布朗谈 2030 动力单元，迈凯伦希望延续与梅赛德斯合作',
      '迈凯伦首席执行官扎克·布朗表示，对车队在 2030 年继续使用梅赛德斯动力抱有信心。Motorsport.com 报道了他对下一代动力单元合作的态度。',
      `${secondary.publisher === 'F1' ? 'F1 官网' : secondary.publisher} 的报道确认，国际汽联已经批准 2030 年 V8 动力单元框架。布朗的表态反映的是车队在准备新规则时的供应意向。`,
    ], [
      'Brown says McLaren wants to continue with Mercedes power into the V8 era',
      'McLaren chief executive Zak Brown expressed confidence that the team could continue with Mercedes power in 2030, according to Motorsport.com.',
      `${secondary.publisher === 'F1' ? 'Formula 1' : secondary.publisher} reported that the FIA approved the 2030 V8 power-unit framework. Brown’s comments describe McLaren’s preference as teams prepare for that change.`,
    ]);
  }
  if (people.ANT && /\bantonelli\b/.test(title) && /\b(?:factors|pit.stop)\b/.test(title) &&
      same(/\bantonelli\b/, /\babu dhabi\b/, /\b(?:first pit stop|first tyre change)\b/, /\b(?:traffic|dirty air)\b/)) {
    const round = reportVenue([primary, secondary], rounds);
    if (round) return story('race-strategy-lost-track-position', ['ANT'], [
      '梅赛德斯复盘安东内利在阿布扎比失去赛道位置',
      '梅赛德斯的赛后分析指向首轮进站和之后的赛道位置。安东内利在首轮进站后的对抗中掉了位置，随后跟车影响了他发挥轮胎性能。',
      '梅赛德斯认为，车手在干净气流中能更好发挥软胎。本站的车流使他在比赛后段难以重现首段的良好速度。',
    ], [
      'Mercedes explains how lost track position affected Antonelli’s Abu Dhabi strategy',
      'Mercedes identified the first pit stop and the resulting track position as key moments in Kimi Antonelli’s race. He lost ground around the first stop and traffic then limited his ability to use the tyres.',
      'The team saw a stronger soft-tyre stint in clean air. Running in traffic later in the race made it harder to repeat that pace.',
    ], round);
  }
  return null;
}

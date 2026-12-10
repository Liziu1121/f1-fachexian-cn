import { reportVenue } from './news-weekend-coverage.mjs';

const plain = text => text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

export const announcementHeadline = /\b(?:season launch|start times|v8s?|right of review|penalty challenge|norris penalty|post.season.{0,35}test|tyre test)\b/i;

export function announcement([primary, secondary], rounds, people) {
  if (primary.limitedEvidence && secondary.limitedEvidence) return null;
  const title = plain(primary.title);
  const reports = [primary, secondary].map(ref => plain(ref.title + '. ' + ref.body));
  const both = (...signals) => reports.every(report => signals.every(signal => signal.test(report)));
  const round = reportVenue([primary, secondary], rounds);
  const [zh, en] = rounds[round] ?? [];
  const article = (code, subjects, chinese, english, venue = 'driver-market') => ({
    code, subjects, round: venue, titleZh: chinese[0], titleEn: english[0],
    fullTextZh: chinese.slice(1), fullTextEn: english.slice(1),
  });

  const approved = /\b(?:ratif\w*|rubber.stamp\w*|formally confirm\w*|approv\w*)\b/;
  const council = /\bworld motor sport council\b/;
  const years = [...new Set([...reports[0].matchAll(/\b(?:from|in|for)(?: the)? (20\d{2})(?: season)?\b/g)].map(match => match[1]))];
  const engineYear = years.find(year => both(new RegExp('\\b(?:from|in|for)(?: the)? ' + year + '(?: season)?\\b')));
  if (/\bv8s?\b/.test(title) && engineYear && both(/\bv8s?\b/, council, approved)) {
    const capacity = both(/\b2[.,]1[ -]litr(?:e|er)\b/, /\bturbocharg\w*\b/);
    return article('approved-v8-framework-' + engineYear, [], [
      `世界汽车运动理事会批准 F1 从 ${engineYear} 年起采用 V8 动力单元框架`,
      `国际汽联世界汽车运动理事会正式批准了 ${engineYear} 年起采用的 F1 动力单元框架，确认 V8 将重回 F1。`,
      capacity ? '披露的技术方向包括 2.1 升涡轮增压 V8。此次表决确定了新一代动力单元的基本架构。' :
        '这次表决把此前由各方协商的方向转成了正式获批的技术框架，确定了新一代动力单元的基本架构。',
    ], [
      `World Motor Sport Council approves F1’s V8 power-unit framework for ${engineYear}`,
      `The FIA World Motor Sport Council formally adopted the F1 power-unit framework for ${engineYear}, confirming the return of V8 engines.`,
      capacity ? 'The reported specification includes a 2.1-litre turbocharged V8. The vote establishes the architecture for the next power-unit generation.' :
        'The vote formally adopted the direction previously agreed among stakeholders and establishes the architecture for the next power-unit generation.',
    ]);
  }

  const year = title.match(/\b20\d{2}\b/)?.[0];
  if (year && /\bstart times\b/.test(title) &&
      both(new RegExp('\\b' + year + '\\b'), /\bstart times\b/, /\b(?:announced|confirmed|unveiled|finalised|published)\b/)) {
    const sprint = both(/\b(?:10|ten) sprint\b|\b(?:sprint|sprint format)[^.!?]{0,65}\b(?:to 10|ten)\b/);
    return article('official-season-start-times-' + year, [], [
      `F1 公布 ${year} 赛季各站开赛时间`,
      `F1 和国际汽联公布了 ${year} 赛季的发车时间安排。车迷可以按各赛道当地时间确认正赛、排位赛和冲刺赛的开场时间。`,
      sprint ? '该赛季有 10 个冲刺赛周末。查赛程时需分别查看各站的冲刺赛和正赛时刻。' :
        '这次公布的时间表细化到了各场次。此前的赛历列出了各站比赛周末，最新安排进一步明确了开赛时刻。',
    ], [
      `F1 publishes Grand Prix start times for ${year}`,
      `Formula 1 and the FIA published the ${year} session timetable, with local start times for races, qualifying and Sprints.`,
      sprint ? 'Ten weekends will use the Sprint format. The timetable lists Sprint and Grand Prix start times separately.' :
        'The timetable builds on the previously announced race dates by giving start times for the individual sessions.',
    ]);
  }

  const review = /\bright of review\b/;
  const filed = /\b(?:submitted|lodged|has received|formally requested)\b/;
  const hearing = days.find(day => both(new RegExp('\\bhearing\\b[^.!?]{0,160}\\b' + day.toLowerCase() + '\\b')));
  if (round && people.NOR && hearing && /\b(?:norris|mclaren)\b/.test(title) &&
      both(review, filed, /\bnorris\b/, /\bmclaren\b/, /\b(?:five|5)[- ]second\b/)) {
    const day = weekdays[days.indexOf(hearing)];
    return article('penalty-review-hearing-scheduled', ['NOR'], [
      `诺里斯${zh}站罚时复核听证定于${day}举行`,
      `迈凯伦已递交复核申请，请求重新审查诺里斯在${zh}站受到的五秒罚时。干事安排在${day}举行听证。`,
      '听证的第一步是审查是否有符合受理条件的新证据。通过这一步后，干事才会重新审理原裁决。',
    ], [
      `Hearing set for ${hearing} on McLaren’s review of Norris’s ${en} penalty`,
      `McLaren has filed a right-of-review petition over the five-second penalty handed to Lando Norris at the ${en} Grand Prix. The stewards scheduled a hearing for ${hearing}.`,
      'The stewards first assess whether the petition provides qualifying new evidence. They reconsider the underlying decision only if that stage is passed.',
    ], round);
  }

  if (/\bseason launch\b/.test(title) && /\bmilan\b/.test(title) && year &&
      both(/\bmilan\b/, /\b18 february\b|\bfebruary 18\b/, new RegExp('\\b' + year + '\\b'))) {
    const allTeams = /\ball 11 teams\b/.test(reports[1]);
    return article('season-launch-milan-' + year, [], [
      `F1 将于 2 月 18 日在米兰举办 ${year} 赛季发布会`,
      `F1 确定于 2 月 18 日在米兰举行 ${year} 赛季发布活动。官方把这场活动命名为 F1 The Show。`,
      allTeams ? '根据官方安排，11 支车队都将参加，车手和领队也将一同亮相。' :
        '这场集中发布活动为各支车队的新赛季发布提供了一个共同场合。',
    ], [
      `F1 sets Milan season launch for 18 February ${year}`,
      `Formula 1 will launch its ${year} season in Milan on 18 February at an event called F1 The Show.`,
      allTeams ? 'The official announcement says all 11 teams will take part, with drivers and team principals appearing at the event.' :
        'The central event gives the teams a shared occasion to introduce the new season.',
    ]);
  }

  if (round && people.HAM && people.LEC && /\bferrari\b/.test(title) &&
      /\b(?:post.season|tyre test)\b/.test(title) &&
      both(/\b(?:test|testing)\b/, /\bferrari\b/, /\bhamilton\b/, /\bleclerc\b/, /\b(?:issues?|problems?|stoppages?)\b/) &&
      /\bpower unit issues?\b|\bpower unit problems?\b/.test(reports[0])) {
    return article('post-season-test-running-interrupted', ['HAM', 'LEC'], [
      `法拉利两位车手在${zh}季后测试中先后停驶`,
      `汉密尔顿和勒克莱尔在${zh}的季后测试中先后停驶。报道将这两次中断与法拉利动力单元问题联系起来，两人的测试进程因此受到影响。`,
      '这次测试有一项工作是收集下一季轮胎的数据，法拉利的故障发生在这次测试日。',
    ], [
      `Stoppages limit Ferrari’s running at the ${en} post-season test`,
      `Lewis Hamilton and Charles Leclerc both stopped during the ${en} post-season test. Reporting linked the interruptions to power-unit issues that limited their running.`,
      'Part of the day’s programme was dedicated to collecting data on tyres for the following season. The Ferrari stoppages interrupted that testing work.',
    ], round);
  }
  return null;
}

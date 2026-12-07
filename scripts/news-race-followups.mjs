import { reportVenue } from './news-weekend-coverage.mjs';

const plain = text => text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
const name = person => new RegExp('\\b' + person.surname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
const includes = (text, ...signals) => signals.every(signal => signal.test(text));
const review = /\bright of review\b/;
const penalty = /\b(?:five|5)[- ]second\b/;
const contract = /\b(?:extension|extend\w*|renew\w*|remain\w*|continue\w*)\b/;
const departure = /\b(?:depart\w*|leav\w*|left|step(?:s|ped)? (?:away|down))\b/;
const hardNews = /\b(?:announced|confirmed|agreed|has left|has departed)\b/;

export function raceFollowup([primary, secondary], rounds, people) {
  if (primary.limitedEvidence && secondary.limitedEvidence) return null;
  const title = plain(primary.title);
  const citations = [primary, secondary].map(ref => plain(ref.title + '. ' + ref.body));
  const [lead, support] = citations;
  const both = (...signals) => citations.every(text => includes(text, ...signals));
  const round = reportVenue([primary, secondary], rounds);
  const [zh, en] = rounds[round] ?? [];
  const story = (code, subjects, chinese, english, context = round ?? 'driver-market') => ({
    code, round: context, subjects, titleZh: chinese[0], titleEn: english[0],
    fullTextZh: chinese.slice(1), fullTextEn: english.slice(1),
  });

  const trackside = /\bchief trackside officer\b/;
  for (const [id, person] of Object.entries(people)) {
    if (!person.team || person.role !== 'team-principal' || !name(person).test(title)) continue;
    const team = new RegExp('\\b' + person.team + '\\b');
    if (includes(title, departure, team) && both(name(person), departure, team, hardNews) &&
        includes(support, trackside, /\b(?:former|previously|2022)\b/) &&
        person.team === 'aston martin') {
      return story('trackside-leadership-departure', [id], [
        `${person.zh}离开阿斯顿·马丁，卸任赛道运营主管`,
        `${person.zh}已从阿斯顿·马丁离任。他离队前担任赛道运营主管，负责车队的赛道事务。`,
        '他此前曾任车队领队。车队改组后，他转任赛道运营主管，这次公告确认他已经离开车队。',
      ], [
        `${person.en} leaves Aston Martin’s trackside leadership`,
        `${person.en} has left Aston Martin, where he most recently served as Chief Trackside Officer.`,
        'He previously served as team principal before moving to trackside operations in a management reshuffle. The announcement confirms his departure from the team.',
      ], 'driver-market');
    }
  }

  if (people.GLA && /\blambiase\b/.test(title) && /\b(?:switch|future f1 role|fit into team)\b/.test(title) &&
      both(/\blambiase\b/, /\bmclaren\b/, /\bred bull\b/, /\bchief racing officer\b/) &&
      /\btom hart\b/.test(support)) {
    return story('engineer-transfer-role', ['GLA'], [
      '迈凯伦明确兰比亚塞的岗位，哈特接手维斯塔潘的比赛工程',
      '迈凯伦确认，詹皮耶罗·兰比亚塞到队后将任首席竞赛官，负责车队的竞赛事务。阿布扎比站结束了他与维斯塔潘的车手和比赛工程师搭档关系。',
      'F1 官网报道，汤姆·哈特将全职接手维斯塔潘的比赛工程。迈凯伦此次说明的是兰比亚塞到队后的职责。',
    ], [
      'McLaren outlines Lambiase’s new role as Hart takes over Verstappen’s race engineering',
      'McLaren confirmed that Gianpiero Lambiase will lead its racing activities as Chief Racing Officer when he joins. Abu Dhabi was his final event as Max Verstappen’s race engineer.',
      'Formula 1 reported that Tom Hart will take over Verstappen’s race engineering full-time. McLaren’s announcement clarifies what Lambiase will oversee once he arrives.',
    ], 'driver-market');
  }

  const term = title.match(/\b(?:until|through|to) (20\d{2})\b/)?.[1];
  if (round && term && /\b(?:grand prix|gp)\b/.test(title) && contract.test(title) &&
      both(contract, new RegExp('\\b(?:until|through|to)(?: at least)? ' + term + '\\b'), /\bformula 1\b/) &&
      hardNews.test(support)) {
    return story('promoter-contract-extension-' + term, [], [
      `${zh}大奖赛续约，合同延至 ${term} 年`,
      `F1 与${zh}大奖赛主办方已经确认续约。根据新协议，该比赛至少办至 ${term} 年。`,
      '这次公布的是赛事举办协议，明确了本站继续留在 F1 赛历的期限。各赛季的具体比赛日期由当年的赛历确认。',
    ], [
      `${en} Grand Prix secures contract extension through ${term}`,
      `Formula 1 and the ${en} Grand Prix promoter have confirmed an extension that keeps the race on the calendar through at least ${term}.`,
      'The agreement secures the venue’s place on the calendar. The seasonal calendars set the specific dates for each running.',
    ]);
  }
  if (!round) return null;

  const switched = /\b(?:swapp\w* positions?|position swaps?|trad\w* places)\b/;
  if (people.HAM && people.LEC && /\bleclerc\b/.test(title) && /\bhamilton\b/.test(title) &&
      both(/\bleclerc\b/, /\bhamilton\b/, /\bferrari\b/, switched) &&
      includes(support, /\b(?:slipstream|tow|whoever was behind)\b/, /\b(?:behind|chase)\b/)) {
    return story('race-teammates-position-swap', ['LEC', 'HAM'], [
      `勒克莱尔解释法拉利为何在${zh}站交换车位`,
      '法拉利在比赛末段交换勒克莱尔与汉密尔顿的位置，希望让汉密尔顿追赶前车。勒克莱尔赛后说，当时处在后方的车手能利用尾流缩小差距，两辆赛车因此一直靠得很近。',
      '车位调整发生在当站追车过程中。勒克莱尔赛后说明的是两人在这段比赛中的速度和车队安排。',
    ], [
      `Leclerc explains Ferrari’s late position swap in ${en}`,
      'Ferrari swapped Charles Leclerc and Lewis Hamilton late in the race to let Hamilton chase the cars ahead. Leclerc said the tow helped whichever team-mate was behind, keeping the two Ferraris close together.',
      'The change was part of Ferrari’s attempt to gain ground in the closing stint. Leclerc described how the two cars behaved while following each other.',
    ]);
  }
  if (people.NOR && /\b(?:consider\w*|weigh\w*)\b/.test(title) && /\b(?:penalty|challenge|review)\b/.test(title) &&
      both(review, penalty, /\bnorris\b/, /\bmclaren\b/, /\b(?:consider\w*|look\w* into|weigh\w*)\b/) &&
      includes(lead, /\b(?:new|fresh) evidence\b/, /\bstewards\b/)) {
    return story('penalty-review-considered', ['NOR'], [
      `迈凯伦考虑申请复核诺里斯在${zh}站的五秒罚时`,
      `迈凯伦表示，正在评估是否申请复核兰多·诺里斯在${zh}站受到的赛后五秒罚时。车队的表态处于评估阶段。`,
      '复核申请首先要通过干事对新证据的审查。达到受理标准后，干事才会重新审理原裁决。',
    ], [
      `McLaren considers seeking a review of Norris’s ${en} penalty`,
      `McLaren said it was considering a right of review over Lando Norris’s five-second post-race penalty at the ${en} Grand Prix.`,
      'The stewards would first assess whether the team has submitted qualifying new evidence. The decision itself would only be reconsidered after that threshold is met.',
    ]);
  }
  if (people.HAM && /\bhamilton\b/.test(title) && /\bferrari\b/.test(title) &&
      both(/\bferrari\b/, /\bhamilton\b/, /\bstraight.line|on the straights\b/) &&
      includes(lead, /\bfocal point\b/, /\b(?:winter|next year)\b/)) {
    const factory = /\bi will be at the factory\b/.test(lead);
    return story('driver-straight-line-development', ['HAM'], [
      `汉密尔顿将直道表现列为法拉利休赛期改进重点`,
      `汉密尔顿在${zh}大奖赛后指出，法拉利需要缩小直道速度差距。这是他在收官后给出的明确改进方向。`,
      (factory ? `${primary.publisher} 报道，汉密尔顿计划到车队工厂与团队继续排查。` : '') +
        `${secondary.publisher} 的赛后报道也指出，直道速度是法拉利面临的问题。`,
    ], [
      'Hamilton identifies straight-line speed as a Ferrari development priority',
      `After the ${en} Grand Prix, Lewis Hamilton identified the straight-line deficit as a priority for Ferrari’s off-season work.`,
      (factory ? `${primary.publisher} reported that Hamilton planned to visit the factory to work with the team. ` : '') +
        `${secondary.publisher} also identified straight-line speed as a weakness in its race coverage.`,
    ]);
  }
  if (people.VER && /\bverstappen\b/.test(title) && /\b(?:dedicat\w*|uncle)\b/.test(title) &&
      both(/\bverstappen\b/, /\buncle\b/, /\b(?:win|victory)\b/, /\b(?:promis\w*|dedicat\w*)\b/)) {
    const helmet = /\b(?:tribute|uncle)\b[^.!?]{0,100}\bhelmet\b/.test(lead);
    return story('race-win-family-tribute', ['VER'], [
      `维斯塔潘把${zh}站胜利献给已故叔叔`,
      `维斯塔潘赛后谈到${zh}站胜利对家人的意义。他将这场胜利献给刚刚去世的叔叔，并说自己赛前曾答应家人要赢下比赛。`,
      helmet ? '这个周末他戴着带有纪念元素的头盔参赛。这份纪念贯穿整个比赛周末。' :
        '维斯塔潘是在赛后谈及这份承诺的。他在分享夺冠感受时，把这场比赛与家人的经历联系在一起。',
    ], [
      `Verstappen dedicates ${en} victory to his late uncle`,
      `Max Verstappen dedicated his ${en} Grand Prix win to his late uncle. He said he had promised his family he would win the race for them.`,
      helmet ? 'He wore a tribute on his helmet during the weekend, carrying the dedication into the race.' :
        'Verstappen spoke about the promise after the race, describing the victory in the context of what his family had been through.',
    ]);
  }
  if (people.PIA && /\bpiastri\b/.test(title) && /\b(?:pit timing|strategy)\b/.test(title) &&
      includes(lead, /\bstella\b/, /\bone.stop\b/) &&
      includes(support, /\bpiastri\b/, /\bsofts?\b/, /\bmedium\b/, /\b(?:opening|first) stint\b/)) {
    return story('race-pit-window-explained', ['PIA'], [
      `迈凯伦解释为何推迟皮亚斯特里在${zh}站的进站`,
      '迈凯伦领队安德烈亚·斯特拉肯定了皮亚斯特里的进站策略。车队用软胎跑了较长的首段，并采用一停策略。',
      '延后换胎可以缩短皮亚斯特里用中性胎跑到终点的距离。皮亚斯特里赛后说，最后几圈中性胎已很难支撑他继续防守。',
    ], [
      `McLaren explains why it delayed Piastri’s ${en} pit stop`,
      'Andrea Stella backed Oscar Piastri’s pit timing. McLaren ran a long opening stint on the soft tyres and committed to a one-stop race.',
      'A later stop shortened the distance he had to cover on the mediums. Piastri said the medium tyres were struggling to support his defence in the closing laps.',
    ]);
  }
  if (people.HAD && /\bhadjar\b/.test(title) && /\b(?:issue|failure|problem)\b/.test(title) &&
      both(/\bhadjar\b/, /\bpole\b|\blosing the lead\b/, /\bred bull\b/) &&
      includes(support, /\bcar (?:issue|problem)|car picked up an issue\b/, /\bmiddle of that stint|midway through the race\b/)) {
    const load = /\brear load (?:loss|is going away)\b/.test(lead);
    return story('race-car-performance-loss', ['HAD'], [
      `哈贾尔在${zh}正赛中段遭遇赛车性能下滑`,
      '哈贾尔赛后表示，中性胎阶段前半段仍能维持速度，赛车随后出现问题，圈速迅速下滑。红牛车队也确认他在比赛中段失去了部分性能。',
      load ? '据 Motorsport.com 报道，哈贾尔察觉到车尾下压力减弱。车队观察到了负载变化，报道中的描述是车手感受和当时的数据反馈。' :
        '哈贾尔在更换中性胎后仍能跟上前方赛车，问题出现在这一段行驶过程中。车队公开说明确认了性能下滑发生的阶段。',
    ], [
      `Hadjar reports a mid-race loss of performance in ${en}`,
      'Isack Hadjar said he initially maintained pace on the medium tyres before a car issue caused his performance to drop. Red Bull also reported that his car lost performance midway through the race.',
      load ? 'Motorsport.com reported that Hadjar felt the rear losing aerodynamic load and that the team had observed a change in rear load in its data.' :
        'Hadjar’s account put the issue after the switch to mediums. The team’s account also placed the loss of performance in the middle of the race.',
    ]);
  }
  return null;
}

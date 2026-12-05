const text = value => value.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  .replace(/[’']/g, "'").replace(/\s+/g, ' ');
const word = value => new RegExp('\\b' + value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b');
const mentions = (line, person) => word(text(person.surname)).test(line);
const secondPractice = /\b(?:fp2|second(?: free)? practice|free practice 2|practice two)\b/;
const firstPractice = /\b(?:fp1|first(?: free)? practice|free practice 1|practice one)\b/;
const deleted = /\b(?:deleted|deletion)\b/;
const closeCall = /\b(?:evasive action|avoiding action|near.miss|narrowly|hairy moment|impeding)\b/;
const limiter = /\b(?:pit.lane speed limiter|pit limiter|pit-limiter)\b/;
const versions = /\b(?:different (?:aerodynamic configurations|specifications|specs)|two different specifications|split.spec|hybrid spec)\b/;
const aero = /\b(?:aerodynamic|bodywork|sidepods?|floor|rear wing)\b/;
const template = (code, round, subjects, zh, en) => ({
  code, round, subjects, titleZh: zh[0], titleEn: en[0],
  fullTextZh: zh.slice(1).filter(Boolean), fullTextEn: en.slice(1).filter(Boolean),
});

const venueAliases = { 'abu-dhabi': ['yas marina'], qatar: ['lusail', 'losail'], 'great-britain': ['silverstone'] };

function reportVenue(refs, rounds) {
  const locales = Object.entries(rounds).map(([key, labels]) => {
    const place = key.replaceAll('-', ' ');
    const name = text(labels[1]);
    const aliases = venueAliases[key] ?? [];
    const spellings = [place, ...aliases, ...(name !== place ? [name + ' grand prix', name + ' gp'] : [])];
    return [key, spellings.map(word)];
  });
  function recognized(value) {
    const normalized = text(value);
    return locales.map(([key, patterns]) => [key,
      Math.min(...patterns.map(pattern => normalized.search(pattern)).filter(index => index >= 0))])
      .filter(([, index]) => Number.isFinite(index)).sort((a,b) => a[1] - b[1]).map(([key]) => key);
  }
  const headings = refs.map(ref => recognized(ref.title)[0] ??
    recognized(new URL(ref.url).pathname.replaceAll('-', ' '))[0]);
  if (headings[0] && headings[1] && headings[0] !== headings[1]) return null;
  const coverage = refs.map(ref => recognized(ref.title + ' ' + ref.url.replaceAll('-', ' ') + ' ' + ref.body));
  const heading = headings[0] ?? headings[1];
  if (heading) return coverage.every(keys => keys.includes(heading)) ? heading : null;
  const common = coverage[0].filter(key => coverage[1].includes(key));
  return common.length === 1 ? common[0] : null;
}

export function weekendCoverage(refs, rounds, people, teams) {
  const [primary] = refs;
  const title = text(primary.title);
  const dispatches = refs.map(ref => text(ref.title + '. ' + ref.body));
  const shared = (...patterns) => dispatches.every(item => patterns.every(pattern => pattern.test(item)));
  const headlinePeople = Object.entries(people).filter(([, person]) => mentions(title, person));
  const key = reportVenue(refs, rounds);
  const [placeZh, placeEn] = rounds[key] ?? [];
  const hasPracticeContext = Boolean(key) && refs.every(ref => !firstPractice.test(text(ref.title)) || secondPractice.test(text(ref.title)));
  const passages = dispatches.map(report => report.split(/(?<=[.!?])\s+(?=[a-z"'])/));
  const linked = (subjects, ...signals) => passages.every(sentences => sentences.some((sentence, index) => {
    const context = sentence + ' ' + (sentences[index + 1] ?? '');
    return subjects.every(person => mentions(context, person)) && signals.every(pattern => pattern.test(context));
  }));

  if (hasPracticeContext && headlinePeople.length === 2 && closeCall.test(title) && shared(secondPractice) &&
      linked(headlinePeople.map(([, person]) => person), closeCall)) {
    const instigator = headlinePeople.find(([, person]) => dispatches.every(report =>
      new RegExp(word(text(person.surname)).source + '[^.!?]{0,102}\\b(?:impeded|was (?:also )?reprimanded for impeding|provided quite a scare)\\b').test(report)));
    const participants = instigator ? [instigator, headlinePeople.find(([id]) => id !== instigator[0])] : headlinePeople;
    const [[firstId, first], [otherId, other]] = participants;
    const confirmedLimiter = shared(limiter) && limiter.test(title);
    const turn = shared(/\bturn (?:2|two)\b/) ? ['2 号弯附近', ' near Turn 2'] : ['', ''];
    const ruling = shared(/\breprimanded for impeding|\breceived a reprimand|\bwas handed a reprimand/) && Boolean(instigator);
    return template('practice-near-miss', key, [firstId, otherId], [
      `${first.zh}与${other.zh}在${placeZh}二练险些相撞`,
      `${placeZh}第二次练习中，${first.zh}与${other.zh}在${turn[0] || '赛道上'}险些相撞。`,
      confirmedLimiter && `${primary.publisher}报道，事件涉及维修区限速器意外启动。这解释了为什么前车当时突然以很低的速度行驶。`,
      ruling && `干事以阻挡为由对${first.zh}作出训诫。裁决针对的是这起二练事件。`,
    ], [
      `${first.surname[0].toUpperCase() + first.surname.slice(1)} and ${other.surname[0].toUpperCase() + other.surname.slice(1)} have a near miss in ${placeEn} FP2`,
      `${first.en} and ${other.en} narrowly avoided contact${turn[1]} during second practice at ${placeEn}.`,
      confirmedLimiter && `${primary.publisher} linked the incident to accidental activation of the pit-lane speed limiter, explaining the low speed of the car ahead.`,
      ruling && `The stewards issued a reprimand to ${first.en} for impeding during the session.`,
    ]);
  }

  const team = Object.entries(teams).filter(([name]) => word(name).test(title))
    .sort(([a], [b]) => title.search(word(a)) - title.search(word(b)))[0];
  if (key && team && /spec|compares? upgrades|upgrades experiment|upgrade comparison|lack of pace/.test(title) &&
      shared(versions, aero)) {
    const [name, [teamZh, teamEn]] = team;
    const drivers = Object.entries(people).filter(([, person]) => !person.role && linked([person], versions));
    const subjects = drivers.length === 2 && shared(word(name)) ? drivers.map(([id]) => id) : [];
    const related = dispatches.every(report => /\bpost.season test\b/.test(report));
    const split = shared(/\b(?:older|old|previous|pre.sepang)\b/, /\bhybrid (?:spec|aero|version)\b/);
    return template('aero-test-' + name, key, subjects, [
      `${teamZh}在${placeZh}用两种赛车配置比对升级效果`,
      `${teamZh}在${placeZh}让两辆赛车采用不同的空气动力学配置。车队用同一条赛道的练习数据分辨各项升级的影响。`,
      split && '其中一台赛车混用了更新和较早版本的部件，车队可以借此观察两套配置各自的表现。',
      related && '两家报道同时提到季后测试。这项比较会为车队接下来的分析提供一组同场数据。',
    ], [
      `${teamEn} compares two upgrade configurations at ${placeEn}`,
      `${teamEn} is using two aerodynamic specifications at ${placeEn}. Running both cars at the same circuit gives the engineers data to separate the effects of the updates.`,
      split && 'One car mixes updated components with older parts, giving the team a comparison of how the two configurations behave.',
      related && 'Both reports also point to post-season testing, where the team will have another opportunity to assess the specifications.',
    ]);
  }

  if (team && /propos|suggestion|implement|copy.and.paste|engagement.*plan/.test(title) &&
      shared(/\bcopy[ -]and[ -]paste\b/, /\b(?:team orders|rules of engagement|suggestions)\b/)) {
    const [name, [teamZh, teamEn]] = team;
    const driver = headlinePeople.find(([id, person]) => !people[id].role && linked([person], /\b(?:plan|suggestions|proposal)\b/));
    if (driver && shared(word(name))) {
      const [id, person] = driver;
      const earlier = shared(/\bmonza\b|\bitalian grand prix\b/);
      return template('proposal-response-' + name, key || 'driver-market', [id], [
        `${teamZh}回应${person.zh}的提议，将逐项评估队内规则`,
        `${teamZh}回应了${person.zh}关于队内比赛规则的建议。车队领队表示会听取车手意见，但方案不会被原样采用。`,
        earlier && '这份建议是在意大利大奖赛后提出的。现在的讨论涉及未来如何管理队友之间的竞争，车队尚未公布一套新规则。',
      ], [
        `${teamEn} responds to ${person.en}’s proposal on racing rules`,
        `${teamEn} has responded to ${person.en}’s proposal on how its drivers race each other. Its team principal said driver input would be considered without adopting the proposal wholesale.`,
        earlier && 'The proposal followed the Italian Grand Prix. The discussion is about how the team manages its drivers in future, and the reports do not establish that new rules have been adopted.',
      ]);
    }
  }

  if (hasPracticeContext && /\b(?:fp2|practice|qualifying)\b/.test(title) && shared(secondPractice)) {
    const scopedLap = person => passages.every(sentences => sentences.some(sentence =>
      mentions(sentence, person) && deleted.test(sentence) && /\btrack limits\b/.test(sentence)));
    const named = Object.entries(people).filter(([, person]) => !person.role &&
      refs.some(ref => mentions(text(ref.title), person)) && scopedLap(person));
    if (named.length === 1) {
      const [[id, person]] = named;
      const anotherLap = passages.every(sentences => sentences.some(sentence => mentions(sentence, person) &&
        deleted.test(sentence) && /\b(?:third|p3)\b/.test(sentence) && /\b(?:seventh|p7)\b/.test(sentence)));
      return template('practice-deleted-lap', key, [id], [
        `${person.zh}在${placeZh}二练遇到赛道限制，快圈被取消`,
        `${person.zh}在${placeZh}二练的一次快圈因超出赛道限制被取消。练习成绩单因而采用这名车手剩余有效圈中的最快一圈。`,
        anotherLap && '被取消的圈速原本能排到第三，有效成绩最终排在第七。',
      ], [
        `${person.en} loses a quick lap to track limits in ${placeEn} FP2`,
        `${person.en} had a quick lap deleted for exceeding track limits in second practice at ${placeEn}. The timing sheet instead used the driver’s fastest remaining valid lap.`,
        anotherLap && 'The deleted time would have been third fastest. The seventh place on the practice timing sheet came from the next valid lap.',
      ]);
    }
  }

  if (hasPracticeContext && team && /\bsurprised by\b/.test(title) && shared(secondPractice) && refs[1].publisher === 'F1') {
    const [own, [ownZh, ownEn]] = team;
    const opponent = Object.entries(teams).find(([name]) => name !== own &&
      word(name).test(title.split('surprised by')[1] ?? '') && shared(word(name)));
    const candidates = Object.entries(people).filter(([, person]) =>
      !person.role && person.team === own && mentions(text(refs[1].title), person) &&
      linked([person], /\bsurpris(?:ed|e)\b/));
    if (opponent && candidates.length === 1 && shared(word(own))) {
      const [, [otherZh, otherEn]] = opponent;
      const [[id, person]] = candidates;
      return template('practice-pace-reaction-' + own, key, [id], [
        `${person.zh}谈${placeZh}二练，${otherZh}速度超出${ownZh}预期`,
        `${person.zh}在${placeZh}二练后表示，${otherZh}展现出的速度让他感到意外。这是${ownZh}车手对周五练习的判断。`,
        `${ownZh}接下来要看赛车在排位赛条件下的表现。练习赛只提供两支车队在当天测试条件下的参照。`,
      ], [
        `${person.en} says ${otherEn}’s FP2 pace surprised ${ownEn} at ${placeEn}`,
        `${person.en} said after second practice at ${placeEn} that ${otherEn}’s speed had surprised him. It was a ${ownEn} driver’s assessment of Friday’s running.`,
        'The comparison came from practice, with the teams still to see how their cars respond under qualifying conditions.',
      ]);
    }
  }

  if (headlinePeople.length && /\b(?:managing|manage)\b/.test(title) &&
      shared(/\bcompetitive drivers|team.?mates|two drivers\b/, /\bego\b/, /\b(?:rosberg|rivalry)\b/)) {
    const manager = headlinePeople.find(([, person]) => person.role === 'team-principal' && linked([person], /\b(?:ego|manage|managing)\b/));
    if (manager) {
      const [id, person] = manager;
      return template('managing-team-rivalry', key || 'driver-market', [id], [
        `${person.zh}谈队友竞争，车队如何处理两名强势车手的关系`,
        `${person.zh}谈到了管理两名争胜车手时面临的问题。他认为车手的好胜心有价值，车队需要在它开始危及比赛结果时及时介入。`,
        '两份报道都提到过往队友竞争的经历。发言谈的是车队如何处理这种关系，现有报道没有宣布新的场上指令。',
      ], [
        `${person.en} discusses how to manage rivalry between teammates`,
        `${person.en} discussed the challenge of overseeing two competitive drivers. He argued that ambition can be useful, while intervention becomes necessary when a team’s race is at risk.`,
        'Both reports look back at past teammate rivalries. The comments describe an approach to managing drivers rather than announcing a new instruction for the race.',
      ]);
    }
  }
  return null;
}

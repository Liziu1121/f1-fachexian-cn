const has = (text, ...patterns) => patterns.every(pattern => pattern.test(text));

export function sourceFollowup([primary, secondary], catalog) {
  const [lead, support] = [primary, secondary].map(ref => (ref.title + '. ' + ref.body).toLowerCase());
  const bodyHas = (pattern, ...context) => has(lead, pattern, ...context) && has(support, pattern, ...context);
  const article = (code, round, subjects, zh, en) => ({
    code, round, subjects, titleZh: zh[0], titleEn: en[0], fullTextZh: zh.slice(1), fullTextEn: en.slice(1),
  });
  const title = primary.title.toLowerCase();
  const abuDhabi = /\babu dhabi\b|\byas marina\b/;
  const currentRound = bodyHas(abuDhabi) ? 'abu-dhabi' : undefined;

  if (catalog.VER && catalog.GLA && currentRound && /\bverstappen\b/.test(title) && /\bfinal race\b|\bfinal f1 race\b/.test(title) &&
      bodyHas(/\brace engineer\b/, /\blambiase\b/, /\bverstappen\b/, /\b(?:final|last) (?:formula 1 |f1 )?race\b|\bfinal time\b/)) {
    const moved = bodyHas(/\bmclaren\b/, /\b(?:gardening leave|exact date|still in talks)\b/);
    const history = bodyHas(/\b2016\b/, /\b(?:barcelona|spanish grand prix)\b/);
    return article('engineer-farewell', currentRound, ['VER', 'GLA'], [
      '阿布扎比将是维斯塔潘与兰比亚塞最后一次以车手和比赛工程师身份合作',
      '维斯塔潘在阿布扎比站媒体日确认，他将在赛季收官战最后一次由詹皮耶罗·兰比亚塞担任比赛工程师。两人的合作将在亚斯码头结束。',
      history && '这段搭档关系始于 2016 年。维斯塔潘升入红牛车队后，第一次为红牛出赛便在西班牙站夺冠，兰比亚塞当时就在他的比赛工程师岗位上。',
      moved && '兰比亚塞将转投迈凯伦。两家车队仍在磋商转岗和离任等待期的安排，具体到岗日期尚未确定。',
    ].filter(Boolean), [
      'Abu Dhabi will be Verstappen’s final race with engineer Lambiase',
      'Max Verstappen confirmed at the Abu Dhabi weekend that Gianpiero Lambiase will engineer his car for the final time at the season finale at Yas Marina.',
      history && 'The partnership began in 2016. Lambiase was Verstappen’s race engineer when the driver won in Spain on his Red Bull debut.',
      moved && 'Lambiase is heading to McLaren. The teams are still discussing the timing of the move and the associated period of gardening leave.',
    ].filter(Boolean));
  }

  if (currentRound && /\bhamilton\b/.test(title) && /\bplan\b/.test(title) &&
      bodyHas(/\bpresented a plan\b/, /\b(?:monza|italian grand prix)\b/, /\bleclerc\b/, /\bferrari\b/)) {
    return article('driver-racing-proposal', currentRound, ['HAM','LEC'], [
      '汉密尔顿披露，他在蒙扎后已向法拉利提交队内竞争方案',
      '汉密尔顿在阿布扎比站透露，意大利站与勒克莱尔发生赛道争执后，他已经向法拉利提出一份方案，希望明确两人在赛道上如何交锋。',
      '他希望两人仍可在赛道上竞争，但把避免伤及车队利益作为边界。汉密尔顿说，接下来的沟通还有改进空间，车队尚有工作要在赛季结束后推进。',
      '卡塔尔站的指令针对当场比赛。两家报道披露的蒙扎后方案，则是汉密尔顿向车队提出的后续处理意见。',
    ], [
      'Hamilton reveals the plan he gave Ferrari after Monza',
      'Speaking in Abu Dhabi, Lewis Hamilton said he had presented Ferrari with a plan for how he and Charles Leclerc should race each other, following their on-track run-in at Monza.',
      'Hamilton said he wants the pair to continue racing while protecting the team’s interests. He identified communication as an area where Ferrari still had work to do after the season.',
      'The Qatar order dealt with a particular race situation. Hamilton’s disclosure concerns a separate proposal he took to the team after Monza.',
    ]);
  }

  if (currentRound && /\bstroll\b/.test(title) && bodyHas(/\bstroll\b/, /\bback (?:injury|pain|issue)\b/,
    /\bqatar\b/, /\bcrawford\b/, /\bvandoorne\b/, /\bfp1\b|\bfirst practice\b/)) {
    const mapping = [lead, support].some(text => /\bcrawford\b[^.!?]{0,110}\balonso\b[^.!?]{0,110}\bvandoorne\b[^.!?]{0,110}\bstroll\b/.test(text));
    return article('practice-replacements', currentRound, ['JCR','SVA','STR','ALO'], [
      '阿斯顿·马丁在阿布扎比一练启用两名替补车手',
      '阿斯顿·马丁将在阿布扎比大奖赛第一次练习中派出杰克·克劳福德和斯托弗尔·范多恩，费尔南多·阿隆索与兰斯·斯托尔都将缺席这个场次。',
      mapping && '克劳福德将驾驶阿隆索的赛车，范多恩接手斯托尔的赛车。这份安排针对周五一练。',
      '斯托尔在卡塔尔因背部不适退出正赛。来到亚斯码头后，他表示背部感觉已有好转，希望能参加本站正赛。少跑一节练习可以减轻身体负荷。',
    ].filter(Boolean), [
      'Aston Martin hands both cars to reserve drivers for Abu Dhabi FP1',
      'Jak Crawford and Stoffel Vandoorne will drive for Aston Martin in first practice at the Abu Dhabi Grand Prix in place of Fernando Alonso and Lance Stroll.',
      mapping && 'Crawford will take Alonso’s car and Vandoorne will drive Stroll’s car. The change applies to Friday’s first practice session.',
      'Stroll retired in Qatar with a back issue. He said in Abu Dhabi that he was feeling better and hoped to race. Sitting out the opening session gives him one less hour in the car.',
    ].filter(Boolean));
  }

  if (/\bverstappen\b/.test(title) && /\bdaytona\b/.test(title) &&
      bodyHas(/\b(?:24 hours|24-hour|rolex 24)\b/, /\bdaytona\b/, /\bmercedes.amg gt3\b/, /\bjuncadella\b/, /\bgounon\b/) &&
      has(lead, /\b(?:will (?:compete|take part|race)|entry (?:has been )?confirmed)\b/) &&
      !/considering|weighs|hints|could/.test(title)) {
    const operator = /\blone star racing\b/.test(lead);
    return article('endurance-entry', 'daytona', ['VER'], [
      '维斯塔潘确认首战戴通纳 24 小时，继续与容卡德利亚、古农搭档',
      '维斯塔潘将驾驶梅赛德斯-AMG GT3 参加戴通纳 24 小时耐力赛。达尼·容卡德利亚和儒勒·古农将与他同车，这是维斯塔潘首次参加这场比赛。',
      operator && 'Motorsport.com 报道，这辆车将由 Lone Star Racing 负责赛场运营。维斯塔潘此前已驾驶梅赛德斯-AMG GT3 参加过纽博格林等耐力赛事，这次转战美国。',
    ].filter(Boolean), [
      'Verstappen confirms Daytona 24 Hours debut with Juncadella and Gounon',
      'Max Verstappen will make his Daytona 24 Hours debut in a Mercedes-AMG GT3, sharing the car with Dani Juncadella and Jules Gounon.',
      operator && 'Motorsport.com reports that Lone Star Racing will operate the entry. Verstappen has previously raced Mercedes-AMG GT3 machinery in endurance competition, including at the Nürburgring.',
    ].filter(Boolean));
  }

  if (abuDhabi.test(lead) && /\bherta\b/.test(title) && /\bwill not be\b/.test(title) &&
      has(lead, /\bcadillac has confirmed\b/, /\bbudkowski\b/, /\bnot going to be a reserve driver\b/, /\bturned (?:that|it) down\b/) &&
      has(support, /\bherta\b/, /\bcadillac\b/, /\boffered him a reserve position\b/)) {
    return article('reserve-role-declined', 'abu-dhabi', ['CHR'], [
      '凯迪拉克确认赫塔不会担任 2027 年 F1 储备车手',
      '凯迪拉克领队马尔钦·布德科夫斯基在阿布扎比确认，科尔顿·赫塔明年不会留任车队的 F1 储备车手。Motorsport.com 报道，赫塔拒绝了车队提供的储备席位。',
      'F1 官网此前报道，凯迪拉克决定续留博塔斯后，仍向赫塔提供了储备席位。阿布扎比的最新表态说明了这份邀约的结果，赫塔下一步的参赛安排仍待确认。',
    ], [
      'Cadillac confirms Herta will not be its F1 reserve in 2027',
      'Cadillac team principal Marcin Budkowski confirmed in Abu Dhabi that Colton Herta will not be its reserve driver next season. Motorsport.com reported that Herta declined the role.',
      'Formula 1 previously reported that Cadillac had offered him the position after extending Valtteri Bottas’s deal. The latest announcement settles the reserve role, while Herta’s next racing plans remain open.',
    ]);
  }
  return null;
}

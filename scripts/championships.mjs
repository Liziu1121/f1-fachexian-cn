const historicalChampions = {
  2023: {
    drivers: {
      name: '马克斯·维斯塔潘',
      description: '在卡塔尔大奖赛冲刺赛获得第二名，锁定个人第三个世界冠军。',
      descriptionEn: 'Finished second in the Qatar Sprint to clinch his third World Drivers’ Championship.',
      result: '1221/qatar/sprint-results',
      article: 'verstappen-secures-third-f1-world-title-as-piastri-takes-sprint-victory-in.4d0SLopnXU9W8uzefnJmu3',
    },
    team: {
      name: '红牛车队',
      description: '凭借维斯塔潘在日本大奖赛的胜利，锁定车队第六个世界冠军。',
      descriptionEn: 'Clinched a sixth World Constructors’ Championship with Verstappen’s win at the Japanese Grand Prix.',
      result: '1220/japan/race-result',
      article: 'verstappen-dominates-for-japanese-gp-victory-as-red-bull-secure-back-to-back.6nJ1rDkiGByJw6nypqVPO6',
    },
  },
  2024: {
    drivers: {
      name: '马克斯·维斯塔潘',
      description: '在拉斯维加斯大奖赛获得第五名，锁定连续第四个世界冠军。',
      descriptionEn: 'Finished fifth at the Las Vegas Grand Prix to clinch his fourth consecutive World Drivers’ Championship.',
      result: '1250/las-vegas/race-result',
      article: 'verstappen-crowned-champion-as-russell-heads-mercedes-1-2-in-las-vegas.3TZdhZEthj8sADUPU8p6Ni',
    },
    team: {
      name: '迈凯伦',
      description: '凭借诺里斯在阿布扎比大奖赛的胜利，赢得自 1998 年以来首个车队世界冠军。',
      descriptionEn: 'Won its first World Constructors’ Championship since 1998 with Norris’s victory at the Abu Dhabi Grand Prix.',
      result: '1252/abu-dhabi/race-result',
      article: 'norris-sails-to-victory-ahead-of-sainz-and-leclerc-in-abu-dhabi-as-mclaren.52fogZq77Kgmdt75WN8kGM',
    },
  },
  2025: {
    drivers: {
      name: '兰多·诺里斯',
      description: '在阿布扎比大奖赛获得第三名，以两分优势赢得个人首个世界冠军。',
      descriptionEn: 'Finished third at the Abu Dhabi Grand Prix to win his first World Drivers’ Championship by two points.',
      result: '1276/abu-dhabi/race-result',
      article: 'norris-secures-maiden-f1-title-in-abu-dhabi-with-podium-finish-behind.EMJtmvRA0uzmzUC4MZgmw',
    },
    team: {
      name: '迈凯伦',
      description: '在新加坡大奖赛锁定车队世界冠军，连续第二年夺冠。',
      descriptionEn: 'Clinched a second consecutive World Constructors’ Championship at the Singapore Grand Prix.',
      result: '1270/singapore/race-result',
      article: 'russell-storms-to-victory-in-singapore-as-mclaren-seal-teams-championship.7cMITGtnc9fdxEaukmGVvI',
    },
  },
};

export const championshipTranslations = [
  '锁冠冲刺赛|Title-Clinching Sprint',
  'FIA 车手世界冠军奖杯|FIA Drivers’ Championship Trophy',
  'FIA 车队世界冠军奖杯|FIA Constructors’ Championship Trophy',
  ...Object.values(historicalChampions).flatMap(season =>
    Object.values(season).map(({ description, descriptionEn }) => description + '|' + descriptionEn)),
].join('\n') + '\n';

export function patchChampionships(app, replaceOnce) {
  const start = app.indexOf('  function drawChampionship(year,type) {');
  const end = app.indexOf('  function drawTrackside() {', start);
  if (start < 0 || end <= start) throw new Error('The mirror’s championship integration point changed.');
  const archive = Object.fromEntries(Object.entries(historicalChampions).map(([year, season]) => [
    year, Object.fromEntries(Object.entries(season).map(([type, { name, description, result, article }]) =>
      [type, { name, description, result, article }])),
  ]));

  return replaceOnce(app, app.slice(start, end), `  const historicalChampions = ${JSON.stringify(archive)};

  function drawChampionship(year,type) {
    const banner=qs("#championBanner");
    const current=year===2026;
    const entry=current?champions[type]:historicalChampions[year]?.[type];
    banner.hidden=!entry;
    if (!entry || (banner.dataset.year===String(year) && banner.dataset.kind===type)) return;

    const {name,race,description,result,article}=entry;
    const title=champions[type].title;
    const teamCar=current&&type==="team"?'<div class="champion-image"><img src="'+photoUrl("mercedes",960)+'" alt="2026 梅赛德斯 W17 赛车比赛实拍"></div>':"";
    const trophyCaption=type==="drivers"?"FIA 车手世界冠军奖杯":"FIA 车队世界冠军奖杯";
    const resultLink=current
      ?'<a class="text-link" href="'+route("race",race,"race")+'">锁冠场次</a>'
      :sourceLink(official+"/en/results/"+year+"/races/"+result,result.endsWith("/sprint-results")?"锁冠冲刺赛":"锁冠场次");
    banner.dataset.year=year;
    banner.dataset.kind=type;
    banner.innerHTML='<div class="champion-copy"><div class="eyebrow">'+year+' '+title+'</div><h2>'+safe(name)+'</h2><p>'+safe(description)+'</p><div class="switcher">'+resultLink+sourceLink(official+"/en/latest/article/"+article,"F1 官方报道")+'</div></div>'+
      teamCar+'<figure class="trophy-mark"><div class="trophy-crop"><img src="'+window.F1_TROPHY_PHOTOS[type]+'" alt="'+trophyCaption+'"></div><figcaption>'+trophyCaption+'</figcaption></figure>';
  }

`, 'app.js');
}

(() => {
  'use strict';

  const endpoint = 'https://f1-fachexian.briskrhubarb8.chatgpt.site/api/live-race';
  const rules = [
    [/\bRED FLAG\b|^SESSION SUSPENDED\b|^RACE SUSPENDED\b/i, 'red-flag', '出示红旗，正赛暂停', 'Red flag suspends the race',
      '赛会已暂停正赛，车手须遵守赛事控制指令，何时复赛待赛会公布。', 'Race control has suspended the Grand Prix. The timing of any restart is subject to further instructions.'],
    [/^VIRTUAL SAFETY CAR DEPLOYED\b|^VSC DEPLOYED\b/i, 'vsc', '部署虚拟安全车', 'Virtual safety car deployed',
      '车手进入虚拟安全车程序，须按计时系统要求控制速度。赛会将另行通知何时解除。', 'Drivers must slow to the timing delta under the virtual safety car. Race control will announce when the procedure ends.'],
    [/^SAFETY CAR DEPLOYED\b|^SAFETY CAR ON TRACK\b/i, 'safety-car', '安全车出动', 'Safety car deployed',
      '赛会已进入安全车程序。车手须减速并遵守安全车条件下的超车限制。', 'Race control has put the race under safety-car conditions. Drivers must slow and observe the overtaking restrictions.'],
    [/\b(?:STOP[ -]AND[ -]GO|DRIVE[ -]THROUGH|DISQUALIFIED|DISQUALIFICATION)\b|\b(?:10|15|20|30)[ -]SECOND TIME PENALTY\b/i,
      'penalty', '赛会公布重大处罚', 'Stewards announce a major penalty',
      '公告所列是比赛控制通报的处罚。最终名次和详细裁决以赛后正式文件为准。', 'The penalty is the one announced by race control. The official decision and final classification will confirm its application.'],
    [/^(?:HEAVY CRASH|MULTI[ -]CAR COLLISION|ACCIDENT INVOLVING)\b/i, 'incident', '赛会通报重大碰撞', 'Race control reports a major collision',
      '此次通报确认发生事故。责任及其对比赛结果的进一步影响，以赛会后续公告为准。', 'The notice confirms the incident. Any finding of responsibility or effect on the result will be set out in later official communications.'],
  ];

  function scheduledRace(races, packet) {
    if (packet?.name !== 'Race' || !Number.isFinite(packet.startsAt)) return null;
    const race = Object.entries(races ?? {}).find(([, meeting]) =>
      Math.abs(Date.parse(meeting.sessions?.race) - packet.startsAt) <= 45 * 60_000);
    return race ? { round: race[0], startsAt: packet.startsAt } : null;
  }

  function news(races, names, packet, now = Date.now()) {
    const race = scheduledRace(races, packet);
    if (!race || !Array.isArray(packet.events) || Math.abs(now - race.startsAt) > 3 * 86400_000) return [];
    const [zh, en] = names[race.round] ?? [race.round, race.round];
    const seen = new Set();
    let activeFlag;
    return packet.events.slice().sort((a, b) => a.date - b.date).flatMap(event => {
      if (!Number.isFinite(event.date) || event.date < race.startsAt - 60_000 || event.date > now + 15_000 ||
          event.date > race.startsAt + 5 * 3600_000 || typeof event.message !== 'string') return [];
      const message = event.message.trim().replace(/\s+/g, ' ');
      if (/^GREEN FLAG\b|^TRACK CLEAR\b|^SAFETY CAR IN THIS LAP\b|^VSC ENDING\b|^SESSION RESUMED\b/i.test(message)) activeFlag = undefined;
      if (/\b(?:INVESTIGATION|NOTED|UNDER REVIEW|POSSIBLE|NO FURTHER ACTION|RED FLAG PROCEDURE|FAILURE TO RESPECT)\b/i.test(message)) return [];
      const rule = rules.find(([pattern, code]) => pattern.test(message) || (code === 'red-flag' && message === 'RED'));
      if (!rule) return [];
      const [, code, headingZh, headingEn, contextZh, contextEn] = rule;
      const flag = ['red-flag', 'vsc', 'safety-car'].includes(code);
      if (flag && activeFlag === code) return [];
      if (flag) activeFlag = code;
      const stamp = new Date(event.date).toISOString();
      const cars = [...new Set([...message.matchAll(/\bCARS?\s+(\d{1,3})\b/gi)].map(([, number]) => Number(number)))];
      const lap = Number.isInteger(event.lap) && event.lap > 0 ? event.lap : null;
      const penalty = message.match(/\b((?:10|15|20|30))[ -]SECOND TIME PENALTY\b/i)?.[1];
      const reason = message.match(/\b(?:AT|IN) TURN (\d{1,2})\b/i)?.[1];
      const id = ['race-alert', race.round, event.date.toString(36), code, ...cars].join('-');
      if (seen.has(id)) return [];
      seen.add(id);
      const labelZh = penalty ? `赛会判罚 ${penalty} 秒` : headingZh;
      const labelEn = penalty ? `Stewards issue a ${penalty}-second penalty` : headingEn;
      const titleZh = `${zh}大奖赛｜${labelZh}${cars.length ? '（' + cars.join('、') + ' 号车）' : ''}`;
      const titleEn = `${en} Grand Prix: ${labelEn}${cars.length ? ' (car ' + cars.join(', ') + ')' : ''}`;
      const clock = new Intl.DateTimeFormat('en-GB', {hour:'2-digit', minute:'2-digit', timeZone:'Asia/Shanghai'}).format(event.date);
      const whereZh = [lap && `第 ${lap} 圈`, reason && `${reason} 号弯`].filter(Boolean).join('、');
      const whereEn = [lap && `lap ${lap}`, reason && `Turn ${reason}`].filter(Boolean).join(', ');
      const revision = id;
      return [{
        item: [id, stamp, titleEn, '', '正赛快讯', '', { title: titleZh },
          { source: 'FIA 赛会快讯', round: race.round, subjects: [], onSite: true, breaking: true, bodyRevision: revision, photoReference: true, photoKind: 'none' }],
        note: { title: titleZh, revision,
          fullTextZh: [`北京时间 ${clock}，${zh}大奖赛正赛${labelZh}${whereZh ? '，通报位置为' + whereZh : ''}${cars.length ? '，涉及 ' + cars.join('、') + ' 号车' : ''}。`, contextZh],
          fullTextEn: [`At ${clock} Beijing time, ${labelEn[0].toLowerCase() + labelEn.slice(1)} at the ${en} Grand Prix${whereEn ? ' (' + whereEn + ')' : ''}.`, contextEn],
          sources: ['FIA / Race Control (TELOS)'] },
      }];
    });
  }

  globalThis.F1_BREAKING_NEWS = { endpoint, scheduledRace, news };
})();

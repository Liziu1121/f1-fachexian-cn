(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const page = byId('live');
  const screen = byId('liveScreen');
  const raceData = byId('liveRaceData');
  const idle = byId('liveIdle');
  const fullscreen = byId('liveFullscreen');
  const audio = byId('liveAudio');
  const commentarySelect = byId('liveCommentarySource');
  const refreshButton = byId('liveRefresh');
  const liveGrid = raceData.querySelector('.live-grid');
  const { painter, follow, isFresh } = window.F1_LIVE_POSITIONS;
  const circuitMap = painter(byId('liveCircuit'), selectDriver);
  const followFeed = follow((packet, layout, unavailable, failed) => {
    if (packet && packet !== livePacket) {
      livePacket = packet;
    if (packet) window.dispatchEvent(new CustomEvent("f1:race-packet", { detail: packet }));
      updateQualifyingProgress(liveSession, packet);
      rememberSectorBests(packet.rows);
      if (packetFinished(liveSession, packet) && !sameSession(liveSession, finishedSession?.session)) {
        const at = Math.max(liveSession.startsAt, Math.min(packet.at, Date.now()));
        finishedSession = { session: liveSession, at };
      }
    }
    liveLayout = layout ?? liveLayout;
    liveUnavailable = unavailable;
    liveFailed = failed;
    draw();
  });
  const content = window.F1_CONTENT;
  const html = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const officialHosts = new Set(['livetiming.formula1.com', 'www.formula1.com', 'www.skysports.com', 'www.motorsport.com', 'www.autosport.com', 'www.fia.com', 'f1archive.org']);
  const cachedMarkup = new WeakMap();
  const sessionNames = new Map([
    ['Practice 1', '一练'], ['Practice 2', '二练'], ['Practice 3', '三练'], ['Qualifying', '排位赛'],
    ['Sprint Qualifying', '冲刺排位赛'], ['Sprint Shootout', '冲刺排位赛'], ['Sprint', '冲刺赛'], ['Race', '正赛'],
  ]);
  const finishedStates = new Set(['Finished', 'Finalised', 'Ends']);
  const circuitTimeZones = {
    'saudi-arabia': 'Asia/Riyadh', portugal: 'Europe/Lisbon', turkey: 'Europe/Istanbul',
    australia: 'Australia/Melbourne', china: 'Asia/Shanghai', japan: 'Asia/Tokyo',
    miami: 'America/New_York', canada: 'America/Toronto', monaco: 'Europe/Monaco',
    'barcelona-catalunya': 'Europe/Madrid', austria: 'Europe/Vienna', 'great-britain': 'Europe/London',
    belgium: 'Europe/Brussels', hungary: 'Europe/Budapest', netherlands: 'Europe/Amsterdam',
    italy: 'Europe/Rome', spain: 'Europe/Madrid', azerbaijan: 'Asia/Baku', bahrain: 'Asia/Bahrain',
    singapore: 'Asia/Singapore', 'united-states': 'America/Chicago', mexico: 'America/Mexico_City',
    brazil: 'America/Sao_Paulo', 'las-vegas': 'America/Los_Angeles', qatar: 'Asia/Qatar', 'abu-dhabi': 'Asia/Dubai',
  };
  // FIA Sporting Regulations, B2.2 and B2.4.
  const qualifyingMinutes = [18, 15, 13];
  const sprintQualifyingMinutes = [12, 10, 8];
  const qualifyingEvents = new Map();
  const sectorBests = new Map();
  const controlTranslations = new Map();
  const messageLanguage = new Map();
  const pendingTranslations = new Set();
  const failedTranslations = new Set();
  const radioTranslations = new Map();
  let translating = false;
  let translationPausedUntil = 0;
  const isQualifying = session => /qualifying|shootout/i.test(session?.name ?? '');
  const isRaceSession = session => session?.type === 'Race' || session?.name === 'Sprint' || session?.name === 'Race';
  const ongoingTiming = new Set(['Started', 'Aborted', 'Suspended', 'Paused']);
  const reviewDuration = 15 * 60_000;
  const english = () => window.F1_LOCALE.english();
  let visible = false;
  let timer;
  let request;
  let snapshot;
  let recording;
  let recordingSources = [];
  let recordingAttempt;
  const failedRecordings = new Set();
  let driverFocus;
  let liveSession, livePacket, liveLayout, liveUnavailable, liveFailed;
  let qualifyingProgress;
  let paintedLayout, paintedPacket;
  let officialMapSelected = false;
  let failedMapUrl;
  let currentDetails;
  let timelineFilter = 'all';
  let timelineKeys = new Set();
  let hasNewMessages = false;
  let viewTimer, finishedSession;
  let timingChoice;
  let nextSessionAt;
  let historyKey;
  let replayOffset = 0;
  let replayPlaying = false;
  const language = (zh, en) => english() ? en : zh;
  const compounds = { SOFT: ['S', '软胎'], MEDIUM: ['M', '中性胎'], HARD: ['H', '硬胎'], INTERMEDIATE: ['I', '半雨胎'], WET: ['W', '全雨胎'] };

  function setMarkup(id, value) {
    const node = byId(id);
    if (cachedMarkup.get(node) === value) return;
    node.innerHTML = value;
    cachedMarkup.set(node, value);
  }

  function setText(id, value) {
    const node = byId(id);
    if (cachedMarkup.get(node) === value) return;
    node.textContent = value;
    cachedMarkup.set(node, value);
  }

  const empty = text => `<p class="live-empty sub">${html(text)}</p>`;
  const formatDate = (date, options) => new Intl.DateTimeFormat(english() ? 'en-GB' : 'zh-CN', {
    timeZone: 'Asia/Shanghai', hourCycle: 'h23', ...options,
  }).format(date);
  const dateTime = date => formatDate(date, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const clock = date => formatDate(date, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const timingLabel = (number, i) => number == null ? '—' : `+${number.toFixed(i)}s`;

  function link(value) {
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && officialHosts.has(url.hostname)) return url.href;
    } catch { /* invalid source link */ }
    return '';
  }

  function sessionCircuit(session) {
    return session && Object.entries(window.F1_DATA.races).find(([, race]) => Object.values(race.sessions).some(
      stamp => Math.abs(Date.parse(stamp) - session.startsAt) <= 15 * 60_000));
  }

  function sessionLabel(session) {
    const known = sessionCircuit(session);
    const race = known && content.circuit[known[0]];
    const translate = english() && window.F1_LOCALE.translate ? window.F1_LOCALE.translate : text => text;
    const name = race ? translate(race[0]) : session.country || session.location;
    const circuit = race ? translate(race[1]) : session.circuit || session.location;
    return [...new Set([name, english() ? session.name : sessionNames.get(session.name) || session.name, circuit].filter(Boolean))].join(' · ');
  }

  function circuitClock(session, now) {
    const circuit = sessionCircuit(session)?.[0]?.replace(/^2027-/, '');
    const timeZone = circuit === 'bahrain' && new Date(session.startsAt).getUTCFullYear() === 2026
      ? 'Asia/Kuala_Lumpur' : circuitTimeZones[circuit];
    const time = { hour: '2-digit', minute: '2-digit' };
    if (timeZone) return formatDate(now, { ...time, timeZone });
    const offset = /^([+-]?)(\d{2}):([0-5]\d):[0-5]\d$/.exec(session.gmtOffset ?? '');
    if (!offset || Number(offset[2]) > 14) return '—';
    const minutes = (Number(offset[2]) * 60 + Number(offset[3])) * (offset[1] === '-' ? -1 : 1);
    return formatDate(now + minutes * 60_000, { ...time, timeZone: 'UTC' });
  }

  function qualifyingEvent(message) {
    if (/^(GREEN LIGHT - )?PIT EXIT OPEN$|^SESSION (STARTED|RESTARTED)$/.test(message)) return 'start';
    if (/^RED FLAG$|^SESSION (ABORTED|SUSPENDED)$/.test(message)) return 'pause';
    if (message === 'CHEQUERED FLAG' || message === 'SESSION FINISHED') return 'end';
  }

  function providerPart(packet) {
    const part = /^(?:SQ|Q)?([123])$/i.exec(String(packet?.qualifyingPart ?? packet?.sessionPart ?? '').trim());
    return part ? Number(part[1]) - 1 : undefined;
  }

  function providerClock(packet) {
    const clock = packet.clock;
    if (clock == null) return;
    const state = typeof clock === 'object' ? clock : {};
    const value = state.remaining ?? state.Remaining ?? state.time ?? clock;
    const parts = typeof value === 'string' && /^(?:(\d{1,2}):)?([0-5]?\d):([0-5]\d(?:\.\d+)?)$/.exec(value.trim());
    const seconds = parts ? Number(parts[1] ?? 0) * 3600 + Number(parts[2]) * 60 + Number(parts[3])
      : typeof value === 'number' ? value : NaN;
    const remaining = state.remainingMs ?? (typeof value === 'number' && value > 3600 ? value : seconds * 1000);
    if (!Number.isFinite(remaining) || remaining < 0 || remaining > 60 * 60_000) return;
    const stamp = state.at ?? state.utc ?? state.Utc;
    const at = Number.isFinite(stamp) ? stamp : Date.parse(stamp);
    return { remaining, startedAt: Number.isFinite(at) ? Math.min(packet.at, at) : packet.at,
      running: state.running ?? state.extrapolating ?? state.Extrapolating };
  }

  const clockRemaining = (progress, at) => Math.max(0,
    progress.remaining - (progress.state === 'running' ? Math.max(0, at - progress.startedAt) : 0));

  function updateQualifyingProgress(session, packet) {
    if (!isQualifying(session)) return;
    for (const { date, message } of packet.events ?? []) {
      const event = typeof message === 'string' && qualifyingEvent(message.trim().toUpperCase());
      if (!event || !Number.isFinite(date) || date < session.startsAt - 30_000) continue;
      const key = `${date}:${event}`;
      if (!qualifyingEvents.has(key)) {
        qualifyingEvents.set(key, { date, event });
      }
    }
    const inferred = readQualifyingProgress(session, qualifyingEvents.values());
    const part = providerPart(packet) ?? inferred?.part ?? qualifyingProgress?.part;
    if (part == null) return;
    const previous = qualifyingProgress?.part === part ? qualifyingProgress : undefined;
    const phase = inferred?.part === part ? inferred : previous;
    const clock = providerClock(packet);
    const stopped = String(packet.flag) === '5' || /^(Aborted|Suspended|Paused)$/i.test(packet.status ?? '');
    if (clock) {
      const state = stopped ? 'paused' : clock.remaining === 0 && finishedStates.has(packet.status) ? 'ended'
        : clock.running === false ? 'paused' : 'running';
      qualifyingProgress = { part, phaseStartsAt: phase?.phaseStartsAt, ...clock, state };
    } else if (stopped && phase && Number.isFinite(phase.remaining)) {
      const frozen = previous?.state === 'paused' ? previous : phase;
      qualifyingProgress = { ...frozen, remaining: clockRemaining(frozen, packet.at), startedAt: packet.at, state: 'paused' };
    } else {
      qualifyingProgress = phase ?? { part, startedAt: packet.at, remaining: null };
    }
  }

  function readQualifyingProgress(session, events) {
    const durations = session.name.startsWith('Sprint') ? sprintQualifyingMinutes : qualifyingMinutes;
    let part = -1, state, phaseStartsAt, startedAt, remaining;
    for (const { date, event } of [...events].sort((a, b) => a.date - b.date)) {
      if (event === 'start') {
        if (state === 'running' || (state === 'ended' && part === 2)) continue;
        if (state !== 'paused') {
          remaining = durations[++part] * 60_000;
          phaseStartsAt = date;
        }
        startedAt = date;
        state = 'running';
      } else if (event === 'pause' && state === 'running') {
        remaining = Math.max(0, remaining - (date - startedAt));
        state = 'paused';
      } else if (event === 'end' && (state === 'running' || state === 'paused')) {
        remaining = 0;
        state = 'ended';
      }
    }
    if (part >= 0) return { part, state, phaseStartsAt, startedAt, remaining };
  }

  const qualifyingStage = (session, part) => `${session.name.startsWith('Sprint') ? 'SQ' : 'Q'}${part + 1}`;

  function qualifyingFirstCut(rows) {
    const field = new Set(rows.map(row => row.driver.number)).size;
    if (field > 10) return field > 20 ? 16 : 15;
  }

  function eliminatedRound(position, part, firstCut) {
    if (part >= 1 && position > firstCut) return 0;
    if (part >= 2 && position > 10) return 1;
  }

  function currentQualifyingRows(details) {
    const rows = details?.rows ?? [];
    const part = details?.qualifying?.part;
    const firstCut = part > 0 && qualifyingFirstCut(rows);
    return firstCut ? rows.filter(row => eliminatedRound(row.position, part, firstCut) == null) : rows;
  }

  function driverName(driver) {
    const local = !english() && content.drivers[driver.code];
    return local || driver.name || driver.code || `#${driver.number}`;
  }

  function teamName(name) {
    if (!name) return '';
    return english() ? name : content.teamAliases.find(([key]) => name.startsWith(key))?.[1] || name;
  }

  function lapTime(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return '—';
    const ms = Math.round(seconds * 1000);
    return `${Math.floor(ms / 60000)}:${(ms % 60000 / 1000).toFixed(3).padStart(6, '0')}`;
  }

  function gap(value) {
    if (typeof value === 'number') return timingLabel(value, 3);
    if (typeof value === 'string' && value) return english() ? value : value.replace(/\bLAPS?\b/i, '圈');
    return '—';
  }

  function tyre(stint) {
    const compound = stint?.compound;
    if (!Object.hasOwn(compounds, compound)) return '—';
    const [symbol, chinese] = compounds[compound];
    const label = english() ? compound : chinese;
    return `<span class="live-tyre" data-tyre="${compound}" aria-label="${label}" title="${label}">${symbol}</span>`;
  }

  function tyreAge(stint) {
    if (Number.isInteger(stint?.age) && stint.age >= 0) return stint.age;
    if (![stint?.ageAtStart, stint?.start, stint?.end].every(Number.isInteger) || stint.end < stint.start) return '—';
    return stint.ageAtStart + stint.end - stint.start + 1;
  }

  const measurement = (value, unit, digits = 0) => Number.isFinite(value) ? `${value.toFixed(digits)} ${unit}` : '—';

  function drawIdle(index, unavailable) {
    const now = Date.now();
    const schedule = (index?.schedule ?? []).filter(session =>
      sessionNames.has(session.name) && Number.isFinite(session.startsAt)).sort((a, b) => a.startsAt - b.startsAt);
    const next = schedule.find(session => session.startsAt > now);
    drawHistoryList(index, now, unavailable);

    const status = byId('liveIdleStatus');
    status.hidden = Boolean(next);
    byId('liveUpcoming').hidden = !next;
    nextSessionAt = next?.startsAt;
    if (!next) {
      setText(status.id, index && !unavailable ? language('下一场赛程待公布', 'Next session to be announced')
        : unavailable ? language('赛程暂不可用', 'Schedule unavailable') : language('正在读取赛程…', 'Loading schedule…'));
      return;
    }

    setText('liveUpcomingName', sessionLabel(next));
    byId('liveUpcomingTime').dateTime = new Date(next.startsAt).toISOString();
    setText('liveUpcomingTime', formatDate(next.startsAt, { weekday: 'long', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }));
    const circuit = sessionCircuit(next)?.[0];
    const trackLink = byId('liveUpcomingMap');
    trackLink.hidden = !circuit;
    if (circuit) {
      trackLink.href = `#/tracks/${circuit}`;
      setText(trackLink.id, language('查看赛道图', 'View circuit map'));
    }
    const weekend = schedule.filter(session => session === next || (next.meeting != null && session.meeting === next.meeting)
      || (circuit && Math.abs(session.startsAt - next.startsAt) < 5 * 86400_000 && sessionCircuit(session)?.[0] === circuit));
    const days = new Map();
    for (const session of weekend) {
      const day = formatDate(session.startsAt, { weekday: 'short', month: 'short', day: 'numeric' });
      if (!days.has(day)) days.set(day, []);
      days.get(day).push(session);
    }
    setMarkup('liveWeekendDays', [...days].map(([day, sessions]) =>
      `<section class="live-weekend-day"><h2>${html(day)}</h2><ul>${sessions.map(session => {
        const name = english() ? session.name : sessionNames.get(session.name);
        const time = formatDate(session.startsAt, { hour: '2-digit', minute: '2-digit' });
        const state = session === next ? ' data-next' : session.startsAt <= now ? ' data-past' : '';
        return `<li${state}><span>${html(name)}</span><time datetime="${new Date(session.startsAt).toISOString()}">${html(time)}</time></li>`;
      }).join('')}</ul></section>`).join(''));
    drawCountdown(now);
  }

  function drawHistoryList(index, now, unavailable) {
    const sessions = (index?.archives ?? [])
      .filter(session => /^(?:\d{1,8}|radio-\d{4}-[a-z\d-]+)$/.test(session.key) && Number.isFinite(session.startsAt) && session.endsAt <= now)
      .sort((a, b) => b.startsAt - a.startsAt);
    const cards = sessions.map(session => {
      const format = session.radioOnly ? language('电台档案', 'Radio archive')
        : session.hasReplay ? language('计时回放', 'Timing replay') : language('赛后快照', 'Post-session snapshot');
      return `<button type="button" class="live-history-card" data-history-key="${session.key}"><strong>${html(sessionLabel(session))}</strong>` +
        `<time datetime="${new Date(session.startsAt).toISOString()}">${html(dateTime(session.startsAt))}</time>` +
        `<small>${format}</small></button>`;
    }).join('');
    const status = index ? language('暂无历史赛况', 'No archived sessions')
      : unavailable ? language('历史场次暂不可用', 'History unavailable') : language('正在读取历史场次…', 'Loading archived sessions…');
    setMarkup('liveHistoryList', cards || empty(status));
  }

  function drawCountdown(now = Date.now()) {
    if (!Number.isFinite(nextSessionAt)) return;
    const total = Math.max(0, Math.ceil((nextSessionAt - now) / 1000));
    const days = Math.floor(total / 86400);
    const hours = Math.floor(total / 3600) % 24;
    const minutes = Math.floor(total / 60) % 60;
    const seconds = total % 60;
    const parts = [];
    if (days) parts.push([days, '天', 'd']);
    if (days || hours) parts.push([hours, '小时', 'h']);
    parts.push([minutes, '分', 'm']);
    if (!days) parts.push([seconds, '秒', 's']);
    setMarkup('liveCountdown', parts.map(([value, zh, en]) =>
      `<span><strong>${value}</strong> <small>${language(zh, en)}</small></span>`).join(' '));
  }

  function playbackTimeline(details) {
    const replay = details?.replay;
    if (replay && Number.isFinite(replay.start) && replay.end > replay.start && replay.laps?.length) return replay;
  }

  function replayFrame(details) {
    const timeline = playbackTimeline(details);
    if (!timeline) return details;
    const cursor = timeline.start + replayOffset;
    const events = details.events.filter(item => item.date <= cursor);
    const isQual = isQualifying(details.session);
    const progress = isQual ? readQualifyingProgress(details.session, events
      .filter(item => item.date >= details.session.startsAt - 30_000)
      .map(item => ({ date: item.date, event: qualifyingEvent(item.message.trim().toUpperCase()) }))) : undefined;
    const firstCut = isQual ? qualifyingFirstCut(details.rows) : undefined;
    const eliminated = new Set();
    const byDriver = new Map(details.rows.map(({ driver, position }) => {
      const out = progress && firstCut && eliminatedRound(position, progress.part, firstCut);
      if (Number.isInteger(out)) eliminated.add(driver.number);
      return [driver.number, { driver, bestSectors: [null, null, null], position: eliminated.has(driver.number) ? position : null }];
    }));
    for (const [date, number, duration, measuredLap, valid] of timeline.laps) {
      if (date > cursor) break;
      const row = byDriver.get(number);
      if (!row) continue;
      row.laps = measuredLap.number;
      row.last = duration;
      row.measuredLap = measuredLap;
      if (!valid) continue;
      if (!progress || eliminated.has(number) || date >= progress.phaseStartsAt) {
        if (duration < (row.best ?? Infinity)) Object.assign(row, { best: duration, bestAt: date });
      }
      for (const [i, { time }] of measuredLap.sectors.entries()) {
        if (Number.isFinite(time) && time > 0) row.bestSectors[i] = Math.min(row.bestSectors[i] ?? Infinity, time);
      }
    }
    for (const [date, number, position] of timeline.positions) {
      if (date > cursor) break;
      const row = byDriver.get(number);
      if (row && !isQual) row.position = position;
    }
    for (const [date, number, gap, interval] of timeline.intervals) {
      if (date > cursor) break;
      const row = byDriver.get(number);
      if (row) Object.assign(row, { gap, interval });
    }

    const rows = [...byDriver.values()];
    if (!isRaceSession(details.session)) {
      const contenders = rows.filter(row => !eliminated.has(row.driver.number) && row.position == null && Number.isFinite(row.best))
        .sort((a, b) => a.best - b.best || a.bestAt - b.bestAt);
      contenders.forEach((row, i) => {
        row.position = i + 1;
        row.gap = row.best - contenders[0].best;
      });
    }
    rows.sort((a, b) => Number(eliminated.has(a.driver.number)) - Number(eliminated.has(b.driver.number)) ||
      (a.position ?? Infinity) - (b.position ?? Infinity) || (isQual ? a.driver.number - b.driver.number : 0));
    return { ...details, rows, cursor, weather: null, qualifying: progress,
      events, radio: details.radio.filter(item => item.date <= cursor) };
  }

  function drawReplayControls(timeline) {
    byId('liveReplayControls').hidden = !timeline;
    if (!timeline) return;
    const seek = byId('liveReplaySeek');
    seek.max = Math.ceil((timeline.end - timeline.start) / 1000);
    seek.value = replayOffset / 1000;
    const stamp = clock(timeline.start + replayOffset);
    const play = byId('liveReplayPlay');
    play.setAttribute('aria-pressed', String(replayPlaying));
    setText(play.id, replayPlaying ? language('暂停回放', 'Pause replay') : language('播放回放', 'Play replay'));
    byId('liveReplayCursor').dateTime = new Date(timeline.start + replayOffset).toISOString();
    setText('liveReplayCursor', stamp);
    seek.setAttribute('aria-valuetext', stamp);
  }

  function bestRow(rows) {
    return rows.filter(row => Number.isFinite(row.best) && row.best > 0)
      .reduce((fastest, row) => !fastest || row.best < fastest.best ? row : fastest, null);
  }

  function metric(label, value, note = '', className = '') {
    return `<div${className ? ` class="${className}"` : ''}><dt>${html(label)}</dt><dd>${html(value)}${note ? `<small>${html(note)}</small>` : ''}</dd></div>`;
  }

  function qualifyingClock(session, details, now, timingLive) {
    if (!details?.qualifying) return '—';
    const { part, startedAt, remaining } = details.qualifying;
    const stage = qualifyingStage(session, part);
    if (!Number.isFinite(remaining)) return stage;
    const sampleAt = details.cursor ?? (timingLive ? now : details.at ?? startedAt);
    const seconds = Math.ceil(clockRemaining(details.qualifying, sampleAt) / 1000);
    return `${stage} · ${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  }

  function drawMetrics(session, details, timingLive) {
    const now = details?.cursor ?? (snapshot?.phase === 'history' ? details?.updatedAt ?? session.endsAt : Date.now());
    const rows = details?.rows ?? [];
    const weather = details?.weather;
    const leader = rows.find(row => row.position === 1 && !row.finish);
    const fastest = bestRow(currentQualifyingRows(details));
    const items = [];
    if (isQualifying(session)) items.push(metric('计时段', qualifyingClock(session, details, now, timingLive), '', 'live-progress-metric'));
    if (isRaceSession(session)) {
      const lap = livePacket?.lap ?? (details && !livePacket ? leader?.laps : undefined);
      const total = livePacket?.totalLaps;
      const progress = Number.isInteger(lap) && lap > 0 ? (Number.isInteger(total) && total >= lap ? `${lap} / ${total}` : String(lap)) : '—';
      items.push(metric('圈数', progress, '', 'live-progress-metric'));
    }
    items.push(metric('赛道当地时间', circuitClock(session, now)));
    if (leader) items.push(metric('排名第一', leader.driver.code ?? driverName(leader.driver)));
    if (fastest) items.push(metric('最快圈', lapTime(fastest.best), fastest.driver.code));
    if (weather) {
      const conditions = weather.rain === 1 ? '有降雨' : weather.rain === 0 ? '无降雨' : '';
      items.push(metric('赛道温度', measurement(weather.track, '°C', 1), conditions));
      items.push(metric('气温', measurement(weather.air, '°C', 1)));
      items.push(metric('湿度', measurement(weather.humidity, '%', 1)));
      items.push(metric('风速', measurement(weather.wind, 'm/s', 1)));
    }
    const metrics = byId('liveMetrics');
    items.forEach((markup, index) => {
      const present = metrics.children[index];
      if (present && cachedMarkup.get(present) === markup) return;
      const template = document.createElement('template');
      template.innerHTML = markup;
      const next = template.content.firstElementChild;
      cachedMarkup.set(next, markup);
      if (present) present.replaceWith(next);
      else metrics.append(next);
    });
    while (metrics.children.length > items.length) metrics.lastElementChild.remove();
    metrics.hidden = false;
  }

  function controlText(value) {
    if (typeof value !== 'string') return value;
    const message = value.trim().toUpperCase();
    if (controlTranslations.has(message)) return controlTranslations.get(message);
    const sector = /^(DOUBLE YELLOW|YELLOW|RED|GREEN) IN TRACK SECTOR (\d+)$/.exec(message);
    const flags = { 'DOUBLE YELLOW': '双黄旗', YELLOW: '赛道黄旗', RED: '赛道红旗', GREEN: '赛道绿旗' };
    if (sector) return `${flags[sector[1]]} · 第 ${sector[2]} 区段`;
    const limits = /^CAR (\d+)(?: \((\w+)\))? (?:TIME (\d+:\d+\.\d+) DELETED|LAP DELETED) - TRACK LIMITS(?: AT TURN (\d+))?(?: LAP (\d+))?/.exec(message);
    if (limits) return `${limits[1]} 号车${limits[2] ? `（${limits[2]}）` : ''}${limits[5] ? `第 ${limits[5]} 圈` : ''}${limits[4] ? `在第 ${limits[4]} 弯` : ''}超出赛道边界，${limits[3] ? `圈速 ${limits[3]}` : '该圈成绩'}被删除。`;
    const investigation = /^FIA STEWARDS: ((?:S?Q[123] )?)INCIDENT INVOLVING CARS? (.+?) (NOTED|UNDER INVESTIGATION|WILL BE INVESTIGATED AFTER THE SESSION|NO FURTHER ACTION)(?: - (.+))?$/.exec(message);
    if (investigation) {
      const statuses = { NOTED: '已记录', 'UNDER INVESTIGATION': '正在调查', 'WILL BE INVESTIGATED AFTER THE SESSION': '将在本场结束后调查', 'NO FURTHER ACTION': '决定不采取进一步行动' };
      const reasons = {
        'FAILING TO FOLLOW RACE DIRECTORS INSTRUCTIONS - MAXIMUM DELTA TIME': '未遵守赛事总监关于最大时间差的指示',
        'CAUSING A COLLISION': '涉嫌造成碰撞', 'IMPEDING': '涉嫌阻挡其他车手',
      };
      const reason = investigation[4];
      if (!reason || reasons[reason]) return `FIA ${statuses[investigation[3]]} · ${investigation[1]}涉及 ${investigation[2].replace(' AND ', ' 和 ')} 号车的事件${reason ? ' · ' + reasons[reason] : ''}。`;
    }
    const penalty = /^(?:FIA STEWARDS: )?(?:(\d+(?:\.\d+)?)[ -]+SECOND(?:S)? (?:TIME )?PENALTY (?:FOR )?[-– ]*(CAR .+)|(?:CAR (\d+(?: \(\w+\))?))\s*[-–:]\s*(\d+(?:\.\d+)?)[ -]+SECOND(?:S)? (?:TIME )?PENALTY)(?:\b|$)/.exec(message);
    if (penalty) {
      const car = penalty[2]?.match(/^CAR (\d+(?: \(\w+\))?)/)?.[1] ?? penalty[3];
      const reason = message.split(' - ').at(-1);
      const reasons = { 'TRACK LIMITS': '超出赛道边界', 'CAUSING A COLLISION': '造成碰撞', 'IMPEDING': '阻挡其他车手',
        'LEAVING THE TRACK AND GAINING AN ADVANTAGE': '离开赛道并获利' };
      return `${car} 号车被罚 ${penalty[1] ?? penalty[4]} 秒${reasons[reason] ? ` · ${reasons[reason]}` : ''}。`;
    }
    const flagCar = /^(BLACK AND WHITE FLAG|FIRST CAR TO TAKE THE FLAG)(?: FOR| -)? CAR (\d+)(?: \((\w+)\))?(?: - (.*))?$/.exec(message);
    if (flagCar) return `${flagCar[2]} 号车${flagCar[3] ? `（${flagCar[3]}）` : ''}${flagCar[1] === 'BLACK AND WHITE FLAG'
      ? `收到黑白旗警告${flagCar[4] === 'TRACK LIMITS' ? ' · 超出赛道边界' : ''}` : '首个冲过终点线'}。`;
    const noAction = /^(?:FIA STEWARDS: )?(?:NO FURTHER ACTION\b(.*)|(.+?)[ -]+NO FURTHER ACTION)$/.exec(message);
    if (noAction) {
      const cars = /CARS?\s+([\dA-Z() ,]+?)(?=\s+FOR\b|\s+-|$)/.exec(noAction[1] ?? noAction[2]);
      return `赛会决定不采取进一步行动${cars ? ` · 涉及 ${cars[1].trim()} 号车` : ''}。`;
    }
    const rain = /^(?:RISK OF RAIN|RAIN PROBABILITY)\D*(\d{1,3})\s*%/.exec(message);
    if (rain) return `降雨概率 ${rain[1]}%。`;
    const restart = /(?:SESSION|RACE|S?Q[123]) (?:WILL (?:BE )?(?:RESTART(?:ED)?|RESUM(?:E|ED))|RESTART|RESUMPTION)(?: AT| TIME:?)?\s+(\d{1,2}:\d{2}(?::\d{2})?)/.exec(message);
    if (restart) return `赛会预计于 ${restart[1]} 恢复比赛。`;
    return {
      'SESSION STARTED': '场次进行中', 'SESSION FINISHED': '场次结束', 'SESSION ABORTED': '场次暂停',
      'SESSION RESTARTED': '比赛已恢复', 'RACE RESUMED': '比赛已恢复', 'SESSION SUSPENDED': '场次暂停',
      'SAFETY CAR DEPLOYED': '安全车出动', 'VIRTUAL SAFETY CAR DEPLOYED': '虚拟安全车出动',
      'SAFETY CAR IN THIS LAP': '安全车本圈进站', 'VIRTUAL SAFETY CAR ENDING': '虚拟安全车即将结束',
      'MEDICAL CAR DEPLOYED': '医疗车出动', 'MEDICAL CAR ON TRACK': '医疗车已上赛道',
      'LAPPED CARS MAY NOW OVERTAKE': '套圈车现在可以解套', 'LAPPED CARS WILL NOT BE ALLOWED TO OVERTAKE': '套圈车暂不允许解套',
      'LAPPED CARS MAY NOT OVERTAKE': '套圈车暂不允许解套', 'LAPPED CARS NOT ALLOWED TO OVERTAKE': '套圈车暂不允许解套',
      'PIT EXIT OPEN': '维修区出口开放', 'PIT EXIT CLOSED': '维修区出口关闭', 'DRS ENABLED': 'DRS 已启用', 'DRS DISABLED': 'DRS 已关闭',
      'GREEN LIGHT - PIT EXIT OPEN': '绿灯 · 维修区出口开放', 'RED LIGHT - PIT EXIT CLOSED': '红灯 · 维修区出口关闭',
      'GREEN FLAG': '赛道绿旗', 'RED FLAG': '赛道红旗', 'CHEQUERED FLAG': '方格旗', 'TRACK CLEAR': '赛道恢复通行',
      'GREEN': '赛道绿旗', 'YELLOW': '赛道黄旗', 'RED': '赛道红旗', 'CHEQUERED': '方格旗',
    }[message] ?? value;
  }

  function redrawTimeline() {
    if (visible) drawTimeline(currentDetails, snapshot?.mode === 'live');
  }

  async function translateControl(message) {
    const key = message.trim().toUpperCase();
    if (!key || pendingTranslations.has(key) || controlText(message) !== message) return;
    failedTranslations.delete(key);
    pendingTranslations.add(key);
    try {
      controlTranslations.set(key, await window.F1_TRANSLATION.translate(message.trim()));
    } catch {
      failedTranslations.add(key);
    } finally {
      pendingTranslations.delete(key);
    }
    return !failedTranslations.has(key);
  }

  async function translateControlMessages(events) {
    if (english() || translating || Date.now() < translationPausedUntil) return;
    const candidates = [...new Map(events.slice(0, 12).flatMap(({ message }) => {
      if (typeof message !== 'string') return [];
      const key = message.trim().toUpperCase();
      return key && !pendingTranslations.has(key) && !failedTranslations.has(key) && controlText(message) === message
        ? [[key, message]] : [];
    })).values()].slice(0, 4);
    if (!candidates.length) return;
    translating = true;
    try {
      for (const message of candidates) {
        if (await translateControl(message) === false) {
          translationPausedUntil = Date.now() + 10 * 60_000;
          break;
        }
        redrawTimeline();
      }
    } finally {
      translating = false;
      redrawTimeline();
    }
  }

  const radioKey = clip => clip.originalUrl || clip.url;

  function radioText(clip) {
    const saved = radioTranslations.get(radioKey(clip));
    return {
      ...saved,
      original: saved?.original || (typeof clip.transcript === 'string' ? clip.transcript.trim() : ''),
      translated: saved?.translated || (typeof clip.transcriptZh === 'string' ? clip.transcriptZh.trim() : ''),
    };
  }

  function recordingUrls(clip, preferMirror = false) {
    const original = radioKey(clip);
    const archived = snapshot?.details?.radio?.find(item => radioKey(item) === original);
    const sources = [archived?.url, clip.url, clip.originalUrl].map(link);
    const mirror = window.F1_TRANSLATION.mirroredAudio(original, clip.driver?.code);
    if (preferMirror) sources.unshift(mirror);
    else sources.push(mirror);
    return [...new Set(sources.filter(Boolean))];
  }

  async function translateRadio(clip) {
    const key = radioKey(clip);
    const state = radioText(clip);
    if (state.working) return;
    radioTranslations.set(key, state);
    if (state.translated) {
      state.display = state.display === 'translated' ? state.original ? 'original' : '' : 'translated';
      return redrawTimeline();
    }
    state.error = undefined;
    state.working = state.original ? 'translation' : 'transcription';
    redrawTimeline();
    try {
      if (!state.original) {
        state.original = await window.F1_TRANSLATION.transcribe(recordingUrls(clip, true), loading => {
          state.working = loading ? 'model' : 'transcription';
          redrawTimeline();
        });
        state.working = 'translation';
        redrawTimeline();
      }
      const text = state.original.replace(/\bbox(?:[,.! ]+box)+\b/gi, 'pit now')
        .replace(/\bbox(?=\s+(?:this|next)\s+lap\b)/gi, 'pit');
      state.translated = await window.F1_TRANSLATION.translate(text);
      state.display = 'translated';
    } catch (error) {
      state.error = error.message;
      state.display = state.original ? 'original' : '';
    } finally {
      state.working = undefined;
      redrawTimeline();
    }
  }

  function radioTranslationMarkup(clip) {
    const state = radioText(clip);
    const label = state.working === 'model' ? language('加载语音模型…', 'Loading speech model…')
      : state.working === 'transcription' ? language('正在转写…', 'Transcribing…')
      : state.working ? language('翻译中…', 'Translating…')
        : state.display === 'translated' ? state.original ? language('显示原文', 'Show original') : language('收起译文', 'Hide translation')
          : state.translated ? language('显示译文', 'Show translation') : language('翻译', 'Translate');
    const button = `<button type="button" class="live-message-language" data-radio-translation="${html(radioKey(clip))}"${state.working ? ' aria-busy="true"' : ''}>${label}</button>`;
    const text = state.display && state[state.display];
    const languages = {
      audio: ['暂时读不到公开音源，可稍后重试。', 'Public audio could not be read. Try again later.'],
      speech: ['没有识别到清晰的语音。', 'No clear speech was recognized.'],
      unsupported: ['当前浏览器无法转写录音。', 'This browser cannot transcribe recordings.'],
      transcription: ['转写失败，可重试。', 'Transcription failed. You can retry.'],
      translation: ['翻译失败，可重试。', 'Translation failed. You can retry.'],
    };
    const detail = state.error ? languages[state.error] ?? languages.translation : undefined;
    const feedback = detail ? `<small class="live-translation-error" role="status">${language(...detail)}</small>` : '';
    return { button, content: (text ? `<p class="live-radio-transcript" lang="${state.display === 'translated' ? 'zh-CN' : 'en'}">${html(text)}</p>` : '') + feedback };
  }

  function rememberSectorBests(rows) {
    for (const row of rows) {
      const previous = sectorBests.get(row.driver.number) ?? [];
      const best = [0, 1, 2].map(index => {
        const official = row.bestSectors?.[index];
        if (Number.isFinite(official) && official > 0) return official;
        const sample = row.measuredLap?.sectors?.[index]?.time;
        return Number.isFinite(sample) && sample > 0 && !row.inPit ? Math.min(previous[index] ?? Infinity, sample) : previous[index];
      });
      sectorBests.set(row.driver.number, best);
    }
  }

  const validSector = value => Number.isFinite(value) && value > 0;
  const sameSector = (sample, reference) => validSector(sample) && validSector(reference) &&
    Math.round(sample * 1000) === Math.round(reference * 1000);

  function split(sector, best, fastest) {
    const time = Number.isFinite(sector?.time) && sector.time > 0 ? sector.time.toFixed(3) : '—';
    const segments = (sector?.segments ?? []).map(value =>
      `<i data-segment="${Number.isInteger(value) ? value : 0}"></i>`).join('');
    const bestTime = Number.isFinite(best) && best > 0 ? best.toFixed(3) : '';
    const bestSplit = bestTime ? `<span class="live-split-best${sameSector(best, fastest) ? ' live-fastest' : ''}" title="${language('个人最佳分段', 'Personal best sector')}">${bestTime}</span>` : '';
    const style = sameSector(sector?.time, fastest) ? ' class="live-fastest"' : sameSector(sector?.time, best) ? ' class="live-personal-sector"' : '';
    return `<td class="live-split"><strong${style}>${time}</strong>${bestSplit}${segments ? `<span class="live-mini" aria-hidden="true">${segments}</span>` : ''}</td>`;
  }

  function drawQualifyingKey(details, fromPacket) {
    const key = byId('liveQualifyingKey');
    key.hidden = true;
    if (!isQualifying(details?.session)) return;
    const { rows, qualifying } = details;
    const firstCut = qualifyingFirstCut(rows);
    const finalSnapshot = !fromPacket && details.cursor == null;
    const part = finalSnapshot ? 2 : qualifying?.part;
    if (!firstCut || part == null) return;
    const confirmed = finalSnapshot || (fromPacket && qualifying?.state === 'ended' && ['Finalised', 'Ends'].includes(details.status));
    const cutoff = part === 0 ? firstCut : part === 1 ? 10 : null;
    const danger = !confirmed && cutoff != null;
    const cutoffRow = danger ? rows.find(row => row.position === cutoff) : undefined;
    // The live feed's best lap can still be from Q1 when Q2 starts.
    const cutoffBest = part === 0 || details.cursor != null ? cutoffRow?.best : cutoffRow?.qualifyingTimes?.[part];
    const cutoffTime = Number.isFinite(cutoffBest) && cutoffBest > 0 ? ` · ${lapTime(cutoffBest)}` : '';
    const cutLabel = language('预计晋级线', 'Provisional cut');
    const dangerLabel = language('危险区', 'Drop zone');
    const eliminatedLabel = language('已淘汰', 'Eliminated');
    const markers = new Map();
    let firstOut;
    let atRisk = false;
    for (const row of rows) {
      if (!Number.isInteger(row.position) || row.position < 1) continue;
      const out = eliminatedRound(row.position, part + Number(confirmed), firstCut);
      if (out != null) {
        markers.set(row, { status: 'out', label: eliminatedLabel });
        firstOut ??= row;
      } else if (danger && row.position > cutoff) {
        markers.set(row, { status: 'risk', label: dangerLabel });
        atRisk = true;
      }
    }
    setMarkup(key.id,
      (cutoffRow ? `<span><i data-qual-key="cut" aria-hidden="true"></i>${cutLabel} P${cutoff}${cutoffTime}</span>` : '') +
      (atRisk ? `<span><i data-qual-key="risk" aria-hidden="true"></i>${dangerLabel}</span>` : '') +
      (firstOut ? `<span><i data-qual-key="out" aria-hidden="true"></i>${eliminatedLabel}</span>` : ''));
    key.hidden = !(cutoffRow || atRisk || firstOut);
    return { markers, cutoffRow, firstOut };
  }

  function drawTiming(details, timingLive, fromPacket) {
    const qualifying = drawQualifyingKey(details, fromPacket);
    byId('liveSectorKey').hidden = !details?.rows.some(row => row.bestSectors?.some(validSector) ||
      sectorBests.get(row.driver.number)?.some(validSector) || row.measuredLap?.sectors?.some(sector => sector?.segments?.some(Boolean)));
    const caption = fromPacket ? timingLive ? '当前分段 / 车手最佳' : '本场最后一次计时'
      : details?.cursor != null ? '按逐圈记录回放' : '赛后快照 · 最快圈分段';
    setText('liveTimingCaption', details?.rows.length ? caption : '');
    if (!details?.rows.length) {
      const message = snapshot?.phase === 'history'
        ? details || snapshot.archiveUnavailable ? '暂无归档排名' : '正在读取历史赛况'
        : liveUnavailable ? '计时源暂不可用' : '等待本场计时数据';
      return setMarkup('liveTiming', empty(message));
    }
    const race = isRaceSession(details.session);
    const fastest = bestRow(currentQualifyingRows(details));
    const personal = new Map(details.rows.map(row => [row.driver.number, [0, 1, 2].map(index =>
      (fromPacket ? sectorBests.get(row.driver.number) : row.bestSectors)?.[index])]));
    const fastestSectors = [Infinity, Infinity, Infinity];
    for (const times of personal.values()) {
      times.forEach((time, i) => {
        if (validSector(time)) fastestSectors[i] = Math.min(time, fastestSectors[i]);
      });
    }
    const ordered = qualifying?.firstOut
      ? [...details.rows.filter(row => qualifying.markers.get(row)?.status !== 'out'),
        ...details.rows.filter(row => qualifying.markers.get(row)?.status === 'out')]
      : details.rows;
    const rows = ordered.map(row => {
      const driver = row.driver;
      const color = /^#[\da-f]{6}$/i.test(driver.color) ? ` style="--team-color:${driver.color}"` : '';
      const label = driverName(driver);
      const marker = qualifying?.markers.get(row);
      const accessibleLabel = marker ? `${label} · ${marker.label}` : label;
      const button = `<button class="live-driver-button" type="button"${color} data-live-driver="${html(driver.number)}" aria-pressed="false" aria-label="${html(accessibleLabel)}" title="${html(label)}">${html(driver.code || label)}</button>`;
      const state = marker ? ` data-qual-row="${marker.status}"` : '';
      const boundary = qualifying?.cutoffRow === row ? ' data-qual-cut' : '';
      const eliminatedStart = qualifying?.firstOut === row ? ' data-qual-out-start' : '';
      const best = personal.get(driver.number);
      const sectors = [0, 1, 2].map(i => split(row.measuredLap?.sectors?.[i], best[i], fastestSectors[i])).join('');
      const stint = row.tyreStints?.at(-1);
      const age = tyreAge(stint);
      return [String(driver.number), `<tr data-car="${html(driver.number)}"${state}${boundary}${eliminatedStart}><td>${html(row.finish ?? row.position ?? '—')}</td><th scope="row">${button}</th>` +
        `<td>${html(gap(row.gap))}</td>${race ? `<td>${html(gap(row.interval))}</td>` : ''}<td>${lapTime(row.last)}</td>` +
        `<td${row === fastest ? ' class="live-fastest"' : ''}>${lapTime(row.best)}</td>${sectors}` +
        `<td>${tyre(stint)}${stint && age !== '—' ? ` ${age}` : ''}</td><td>${row.inPit ? '<span class="live-in-pit">IN PIT</span>' : html(row.pitCount ?? '—')}</td><td>${html(row.laps ?? '—')}</td></tr>`];
    });
    const timing = byId('liveTiming');
    const focused = timing.contains(document.activeElement) ? document.activeElement.dataset.liveDriver : null;
    setMarkup('liveTiming', `<table class="live-table"><thead><tr><th scope="col">排名</th><th scope="col">车手</th>` +
      `<th scope="col">领先差</th>${race ? '<th scope="col">距前车</th>' : ''}<th scope="col">上一圈</th><th scope="col">最快圈</th>` +
      '<th scope="col">S1</th><th scope="col">S2</th><th scope="col">S3</th><th scope="col">轮胎</th><th scope="col">进站</th><th scope="col">圈数</th></tr></thead><tbody></tbody></table>');
    updateTimingRows(timing.querySelector('tbody'), rows);
    if (/^\d+$/.test(focused ?? '') && document.activeElement === document.body) {
      byId('liveTiming').querySelector(`[data-live-driver="${focused}"]`)?.focus({ preventScroll: true });
    }
  }

  function updateTimingRows(body, rows) {
    const existing = new Map([...body.rows].map(row => [row.dataset.car, row]));
    let next = body.firstElementChild;
    for (const [number, markup] of rows) {
      let row = existing.get(number);
      existing.delete(number);
      if (!row || cachedMarkup.get(row) !== markup) {
        const template = document.createElement('tbody');
        template.innerHTML = markup;
        const incoming = template.firstElementChild;
        if (!row) {
          row = incoming;
          [...row.cells].forEach(cell => cachedMarkup.set(cell, cell.innerHTML));
        } else {
          if (row.dataset.qualRow !== incoming.dataset.qualRow) {
            if (incoming.dataset.qualRow) row.dataset.qualRow = incoming.dataset.qualRow;
            else delete row.dataset.qualRow;
          }
          row.toggleAttribute('data-qual-cut', incoming.hasAttribute('data-qual-cut'));
          row.toggleAttribute('data-qual-out-start', incoming.hasAttribute('data-qual-out-start'));
          [...incoming.cells].forEach((cell, index) => {
            const previous = row.cells[index];
            if (previous.className !== cell.className) previous.className = cell.className;
            const value = cell.innerHTML;
            if (cachedMarkup.get(previous) !== value) {
              previous.innerHTML = value;
              cachedMarkup.set(previous, value);
            }
          });
        }
        cachedMarkup.set(row, markup);
      }
      if (row !== next) body.insertBefore(row, next);
      next = row.nextElementSibling;
    }
    for (const row of existing.values()) row.remove();
  }

  function drawGapStrip(details, timingLive) {
    const strip = byId('liveGapStrip');
    const axis = byId('liveGapAxis');
    const rows = currentQualifyingRows(details).filter(row => Number.isInteger(row.position) && row.position > 0).sort((a, b) => a.position - b.position);
    strip.hidden = !rows.length;
    strip.dataset.live = String(timingLive);
    if (!rows.length) {
      axis.replaceChildren();
      setMarkup('liveGapList', '');
      return;
    }
    const race = isRaceSession(details.session);
    const leader = rows.find(row => row.position === 1);
    const values = rows.map(row => {
      let seconds;
      if (row === leader) seconds = 0;
      else if (typeof row.gap === 'number') seconds = row.gap;
      else if (/^\+?\d+(?:\.\d+)?\s*s?$/.test(row.gap ?? '')) seconds = parseFloat(row.gap);
      else if (!race && Number.isFinite(row.best) && Number.isFinite(leader?.best)) seconds = row.best - leader.best;
      if (!Number.isFinite(seconds) || seconds < 0) seconds = null;
      const color = /^#[\da-f]{6}$/i.test(row.driver.color) ? row.driver.color : '#9cb6c8';
      const label = seconds === null ? gap(row.gap) : seconds === 0 ? '0.000s' : timingLabel(seconds, 3);
      return { row, seconds, color, label };
    });
    const step = race ? 10 : 1;
    const max = Math.ceil(Math.max(step, ...values.map(({ seconds }) => seconds ?? 0)) / step) * step;
    const remaining = new Map([...axis.children].map(dot => [dot.dataset.driver, dot]));
    for (const { seconds, color, label, row } of values) {
      if (seconds === null) continue;
      const driver = String(row.driver.number);
      const dot = remaining.get(driver) ?? document.createElement('i');
      dot.dataset.driver = driver;
      const position = `${(100 * seconds / max).toFixed(2)}%`;
      if (dot.style.getPropertyValue('--gap') !== position) dot.style.setProperty('--gap', position);
      if (dot.style.getPropertyValue('--team-color') !== color) dot.style.setProperty('--team-color', color);
      const title = `${row.driver.code || driver} ${label}`;
      if (dot.title !== title) dot.title = title;
      if (!dot.parentElement) axis.append(dot);
      remaining.delete(driver);
    }
    for (const dot of remaining.values()) dot.remove();
    const entries = values.map(({ row, color, label }) =>
      `<li><button type="button" data-live-driver="${html(row.driver.number)}" aria-pressed="false" style="--team-color:${color}"><b>${row.position} ${html(row.driver.code || row.driver.number)}</b> ${html(label)}</button></li>`).join('');
    const focused = byId('liveGapList').contains(document.activeElement) ? document.activeElement.dataset.liveDriver : null;
    setMarkup('liveGapList', entries);
    if (/^\d+$/.test(focused ?? '') && document.activeElement === document.body) {
      byId('liveGapList').querySelector(`[data-live-driver="${focused}"]`)?.focus({ preventScroll: true });
    }
  }

  function highlightDriver() {
    circuitMap.focus(driverFocus);
    for (const button of page.querySelectorAll('[data-live-driver]')) {
      const active = Number(button.dataset.liveDriver) === driverFocus;
      if (button.getAttribute('aria-pressed') !== String(active)) button.setAttribute('aria-pressed', String(active));
      button.closest('tr')?.toggleAttribute('data-focus-driver', active);
    }
    for (const dot of byId('liveGapAxis').children) {
      dot.toggleAttribute('data-focus-driver', Number(dot.dataset.driver) === driverFocus);
    }
  }

  function selectDriver(number) {
    if (driverFocus === number || !currentDetails?.rows?.some(row => row.driver.number === number)) return;
    driverFocus = number;
    highlightDriver();
    drawDriver(currentDetails);
  }

  function drawDriver(details) {
    const row = details?.rows.find(entry => entry.driver.number === driverFocus);
    setText('liveDriverCode', row?.driver.code ?? '');
    if (!row) return setMarkup('liveDriverDetail', empty('暂无车手分段和策略数据'));
    const { driver } = row;
    const stints = (row.tyreStints ?? []).filter(stint => Number.isInteger(stint.start) && Number.isInteger(stint.end));
    const lap = row.measuredLap;
    const measured = Number.isInteger(lap?.number) ? `L${lap.number}` : '';
    const fromPacket = details?.at != null && snapshot?.mode === 'live';
    const speedLabel = fromPacket || details.cursor != null ? '当前或最近圈测速点' : '最快圈测速点';
    const currentTyre = row.tyreStints?.at(-1);
    const sectorBest = fromPacket ? sectorBests.get(driver.number) : row.bestSectors;
    const best = [0, 1, 2].map(index => sectorBest?.[index]);
    const ideal = best.every(validSector) ? best.reduce((total, sector) => total + sector, 0) : null;
    const compound = compounds[currentTyre?.compound];
    const tyreLabel = compound ? language(compound[1], currentTyre.compound) : '—';
    let stats = metric('当前排名', String(row.finish ?? row.position ?? '—')) + metric('领先差', gap(row.gap)) +
      (isRaceSession(details.session) ? metric('距前车', gap(row.interval)) : '') +
      metric('轮胎', tyreLabel) + metric('轮胎使用圈数', String(tyreAge(currentTyre))) +
      metric('最快圈', lapTime(row.best)) + metric(speedLabel, measurement(lap?.speed, 'km/h'), measured) +
      metric('个人最佳分段', best.map(value => validSector(value) ? value.toFixed(3) : '—').join(' / ')) +
      metric('理论最快圈', lapTime(ideal)) + metric('进站次数', String(row.pitCount ?? '—'));
    if (Number.isInteger(row.lastPit?.lap)) stats += metric('最近进站', `L${row.lastPit.lap}`);
    if (Number.isFinite(row.lastPit?.stop)) stats += metric('停站用时', measurement(row.lastPit.stop, 's', 2));
    const strategy = stints.map(stint => `<li>${tyre(stint)}<span>L${stint.start}–${stint.end}</span></li>`).join('');
    setMarkup('liveDriverDetail', `<div class="live-driver-name"><strong>${html(driverName(driver))}</strong><small>${html(teamName(driver.team))}</small></div>` +
      `<dl class="live-driver-stats">${stats}</dl>${strategy ? `<p class="live-strategy-label">轮胎策略</p><ul class="live-strategy">${strategy}</ul>` : ''}`);
  }

  const controlKey = item => `${item.date}:${item.message}`;

  function controlCategory(item) {
    const message = String(item.message ?? '').trim().toUpperCase();
    const category = String(item.category ?? '').toUpperCase();
    const flag = ['RED', 'GREEN', 'YELLOW', 'DOUBLE YELLOW', 'CHEQUERED'].includes(item.flag) ? item.flag : '';
    if (/\bVIRTUAL SAFETY CAR\b|\bVSC\b/.test(message)) return ['vsc', '虚拟安全车'];
    if (/\bSAFETY CAR\b/.test(message) || category === 'SAFETYCAR') return ['sc', '安全车'];
    if (/DELETED.*TRACK LIMITS|TRACK LIMITS.*DELETED/.test(message)) return ['limits', '赛道边界删圈'];
    if (/FIA STEWARDS|\bINVESTIGAT|\bPENALTY\b|NO FURTHER ACTION/.test(message)) return ['stewards', '赛事干事'];
    return [flag, flag ? '旗况' : '赛会消息'];
  }

  function updateNewMessages() {
    byId('liveNewMessages').hidden = !hasNewMessages;
  }

  function mergeLiveRadio(details, clips, session) {
    if (!clips?.length) return details;
    const merged = new Map((details?.radio ?? []).filter(clip => link(clip.url))
      .map(clip => [link(clip.originalUrl || clip.url), clip]));
    for (const backup of clips) {
      const key = link(backup.originalUrl);
      if (!key || !link(backup.url)) continue;
      const current = merged.get(key);
      merged.set(key, current ? { ...current, url: backup.url, originalUrl: backup.originalUrl, source: backup.source } : backup);
    }
    return { session, rows: [], events: [], ...details, radio: [...merged.values()], radioAvailable: true };
  }

  function drawTimeline(details, isLive) {
    const events = (details?.events ?? []).map(item => ({ ...item, kind: 'control' }));
    if (timelineFilter !== 'radio') translateControlMessages(events);
    const clips = (details?.radio ?? []).filter(clip => link(clip.url)).map(item => ({ ...item, kind: 'radio' }));
    const shown = [...events, ...clips].filter(item => Number.isFinite(item.date) && (timelineFilter === 'all' || item.kind === timelineFilter))
      .sort((a, b) => b.date - a.date);
    setText('liveTimelineCount', shown.length ? language(`${shown.length} 条`, `${shown.length} ${shown.length === 1 ? 'item' : 'items'}`) : '');
    const timeline = byId('liveTimeline');
    const nextKeys = new Set();
    if (!shown.length) {
      timelineKeys = nextKeys;
      hasNewMessages = false;
      updateNewMessages();
      const radioNotice = details && !details.radioAvailable ? '电台数据暂不可用' : '暂无已发布的电台录音';
      const controlNotice = (details && !details.controlAvailable) || (isLive && liveUnavailable)
        ? '赛会消息暂不可用' : '暂无赛会消息';
      return setMarkup('liveTimeline', empty(timelineFilter === 'radio' ? radioNotice : controlNotice));
    }
    const list = shown.map(item => {
      const id = item.kind === 'radio' ? `radio:${item.originalUrl || item.url}` : `control:${controlKey(item)}`;
      nextKeys.add(id);
      const row = `<li data-feed-key="${html(id)}">`;
      const time = `<time datetime="${new Date(item.date).toISOString()}">${clock(item.date)}</time>`;
      if (item.kind === 'radio') {
        const driver = html(driverName(item.driver));
        const team = html(teamName(item.driver.team) || language('未知车队', 'Unknown team'));
        const title = language('车队电台', 'Team radio');
        const { button, content } = radioTranslationMarkup(item);
        return `${row}<div class="live-feed-meta">${time}${button}</div><article><button type="button" class="live-radio-bar" data-recording="${html(item.url)}" aria-label="${title} · ${driver} · ${team}" aria-pressed="false">` +
          '<span class="live-radio-icon" aria-hidden="true"></span>' +
          `<span><strong>${driver}</strong><small>${team}</small></span><span class="live-radio-wave" aria-hidden="true"></span></button>${content}</article></li>`;
      }
      const [category, heading] = controlCategory(item);
      const key = controlKey(item);
      const translated = controlText(item.message);
      const hasTranslation = translated !== item.message;
      const original = (messageLanguage.get(key) ?? english()) || !hasTranslation;
      const label = !hasTranslation ? language('翻译', 'Translate') : original ? language('显示译文', 'Show translation') : language('显示原文', 'Show original');
      const normalized = String(item.message ?? '').trim().toUpperCase();
      const pending = !hasTranslation && pendingTranslations.has(normalized);
      const failed = !hasTranslation && failedTranslations.has(normalized);
      const button = `<button type="button" class="live-message-language" data-control-language="${html(key)}" data-original="${original}"${pending ? ' aria-busy="true"' : ''}>${pending ? language('翻译中…', 'Translating…') : label}</button>`;
      const feedback = failed ? `<small class="live-translation-error" role="status">${language('翻译失败，可重试。', 'Translation failed. You can retry.')}</small>` : '';
      return `${row}<div class="live-feed-meta">${time}${button}</div><article><span class="live-feed-tag"${category ? ` data-flag="${category}"` : ''}>${heading}</span>` +
        `<p lang="${original ? 'en' : 'zh-CN'}">${html(original ? item.message : translated)}</p>${feedback}${item.lap ? `<small>L${html(item.lap)}</small>` : ''}</article></li>`;
    }).join('');
    const markup = `<ul class="live-feed">${list}</ul>`;
    const focused = timeline.contains(document.activeElement) ? document.activeElement.dataset : null;
    if (cachedMarkup.get(timeline) !== markup) {
      const top = timeline.getBoundingClientRect().top;
      const scrolled = timeline.scrollTop > 12;
      const anchor = scrolled && [...timeline.querySelectorAll('[data-feed-key]')].find(row => row.getBoundingClientRect().bottom > top);
      const offset = anchor ? anchor.getBoundingClientRect().top - top : 0;
      if (scrolled && isLive && timelineKeys.size && [...nextKeys].some(key => !timelineKeys.has(key))) hasNewMessages = true;
      setMarkup('liveTimeline', markup);
      if (anchor) {
        const same = [...timeline.querySelectorAll('[data-feed-key]')].find(row => row.dataset.feedKey === anchor.dataset.feedKey);
        if (same) timeline.scrollTo({ top: timeline.scrollTop + same.getBoundingClientRect().top - top - offset, behavior: 'instant' });
      }
    }
    timelineKeys = nextKeys;
    updateNewMessages();
    if (focused?.controlLanguage && document.activeElement === document.body) {
      [...timeline.querySelectorAll('[data-control-language]')].find(button => button.dataset.controlLanguage === focused.controlLanguage)?.focus({ preventScroll: true });
    } else if (focused?.radioTranslation && document.activeElement === document.body) {
      [...timeline.querySelectorAll('[data-radio-translation]')].find(button => button.dataset.radioTranslation === focused.radioTranslation)?.focus({ preventScroll: true });
    }
    updateRadioBars(document.activeElement === document.body ? focused?.recording : null);
  }

  function drawBulletins(news, bulletins) {
    const breaking = window.F1_BREAKING_NEWS.news(window.F1_DATA.races, window.F1_CONTENT_EXTRAS.raceNewsNames, livePacket)
      .reverse().map(({item}) => ({id:item[0], date:Date.parse(item[1]), title:item[2], titleZh:item[6].title, source:item[7].source, onSite:true}));
    const regular = news?.items?.filter(item => item.onSite && item.id || link(item.url)) ?? [];
    const items = [...new Map([...breaking, ...regular].map(item => [item.id ?? item.url, item])).values()];
    setMarkup('liveHeadlines', items.length ? `<ul class="live-feed live-articles">${items.map(item => {
      const translated = !english() && item.titleZh;
      const lang = translated ? 'zh-CN' : 'en';
      const title = html(translated || item.title);
      const entry = item.onSite && item.id ? `<button type="button" class="live-news-button" data-news-entry="${html(item.id)}" lang="${lang}">${title}</button>`
        : `<a href="${html(link(item.url))}" target="_blank" rel="noopener noreferrer" lang="${lang}">${title}</a>`;
      return `<li><div>${entry}<small>${html(item.source)} · <time datetime="${new Date(item.date).toISOString()}">${dateTime(item.date)}</time></small></div></li>`;
    }).join('')}</ul>` : empty(news?.scope === 'unavailable' ? '新闻来源暂不可用' : '暂无最新报道'));
    const scope = items.length ? news.scope === 'session' ? '本场相关报道' : '近期 F1 报道' : '';
    setText('liveNewsScope', scope);
    byId('liveNewsScope').hidden = !scope;

    const coverage = link(news?.coverage);
    const officialCoverage = byId('liveOfficialCoverage');
    const localArticle = coverage && items.find(item => item.onSite && item.id && link(item.url) === coverage);
    officialCoverage.href = localArticle ? `#/news/${encodeURIComponent(localArticle.id)}`
      : coverage || 'https://www.formula1.com/en/latest';
    officialCoverage.target = localArticle ? '_self' : '_blank';
    setText('liveOfficialCoverage', coverage ? 'F1 官方赛况报道' : 'F1 官方新闻');

    const fia = (bulletins?.items ?? []).filter(item => link(item.url));
    const names = [...new Set([...(fia.length ? ['FIA'] : []), ...items.map(item => item.source).filter(Boolean)])];
    setText('liveInfoSources', names.length ? `${language('资讯来源', 'News sources')} · ${names.join('、')}` : '');
    byId('liveInfoSources').hidden = !names.length;
    byId('liveFiaSource').href = link(bulletins?.source) || 'https://www.fia.com/documents/formula-1';
    setMarkup('liveBulletins', fia.length ? `<ul class="live-feed live-articles">${fia.map(item =>
      `<li><div><a href="${html(item.url)}" target="_blank" rel="noopener" lang="en">${html(item.title)}</a><small><time datetime="${new Date(item.date).toISOString()}">${dateTime(item.date)}</time></small></div></li>`).join('')}</ul>`
      : empty(bulletins?.unavailable ? 'FIA 公告暂不可用' : '暂无本站公告'));
  }

  function activeFeed(session) {
    if (!(session || liveSession) || sameSession(session, liveSession)) return;
    liveSession = session;
    livePacket = liveLayout = undefined;
    liveUnavailable = liveFailed = false;
    sectorBests.clear();
    qualifyingEvents.clear();
    qualifyingProgress = undefined;
    followFeed.pause();
    followFeed(session);
    if (session && !document.hidden && !timingHasFinished(session)) followFeed.resume();
  }

  function drawMap(session, layout, isLive, timingLive) {
    const hasOutline = Boolean(layout?.x?.length);
    const map = byId('liveTrackLayout');
    const course = sessionCircuit(session)?.[0];
    const season = new Date(session.startsAt).getUTCFullYear();
    const url = window.F1_CIRCUIT_SECTORS.officialMap(course, season);
    const official = byId('liveOfficialMap');
    const toggle = byId('liveMapMode');
    const hasOfficial = Boolean(url && url !== failedMapUrl);
    const showOfficial = hasOfficial && (!hasOutline || officialMapSelected);
    const showPositions = hasOutline && !showOfficial;
    byId('liveCircuitFrame').hidden = !showPositions;
    byId('liveMapControls').hidden = !showPositions;
    toggle.hidden = !(hasOutline && hasOfficial);
    toggle.setAttribute('aria-pressed', String(showOfficial));
    setText(toggle.id, language('F1 官方图', 'Official F1 map'));
    official.hidden = !showOfficial;
    if (url && map.getAttribute('src') !== url) {
      official.href = url;
      const label = language('在新标签页打开 F1 官方高清赛道图', 'Open the full-size official F1 map in a new tab');
      official.setAttribute('aria-label', label);
      map.alt = language('F1 官方赛道布局', 'Official F1 circuit layout');
      map.src = url;
    }
    const packet = hasOutline ? livePacket : undefined;
    if (paintedLayout !== layout || paintedPacket !== packet) {
      paintedLayout = layout;
      paintedPacket = packet;
      const sectorLengths = window.F1_CONTENT_EXTRAS.sectors?.[course]?.lengths;
      circuitMap.layout(layout, sectorLengths);
      circuitMap.drawPositions(packet);
    }
    byId('liveMapSectorKey').hidden = !(showPositions && window.F1_CONTENT_EXTRAS.sectors?.[course]?.lengths?.length === 3);
    const status = byId('liveMapStatus');
    const waitingForPosition = liveUnavailable || (livePacket && !timingLive) ? '位置数据暂未更新' : '等待本场车手位置';
    const message = !showPositions && !showOfficial ? language('等待赛道地图', 'Waiting for circuit map')
      : showPositions && isLive && !timingLive ? waitingForPosition : '';
    status.hidden = !message;
    setText(status.id, message);
  }

  const flags = {
    1: '赛道绿旗', 2: '赛道黄旗', 4: '安全车', 5: '赛道红旗', 6: '虚拟安全车', 7: '虚拟安全车即将结束',
  };

  function drawTrackState(packet) {
    const flag = byId('liveTrackState');
    const state = flags[packet?.flag] ?? '';
    flag.dataset.flag = packet?.flag ?? '';
    flag.hidden = !state;
    setText(flag.id, state);
  }

  function isTimingLive(mode) {
    return mode === 'live' && !liveFailed && isFresh(livePacket) && ongoingTiming.has(livePacket.status);
  }

  function packetFinished(session, packet) {
    if (!session || !finishedStates.has(packet?.status)) return false;
    if (!isQualifying(session)) return true;
    const part = providerPart(packet);
    if (part === 2 || (part == null && qualifyingProgress?.part === 2 && qualifyingProgress.state === 'ended')) return true;
    return part == null && (packet.status === 'Finalised' || packet.status === 'Ends');
  }

  function timingHasFinished(session, now = Date.now()) {
    if (!session) return false;
    if (sameSession(session, finishedSession?.session)) return true;
    if (now < session.endsAt) return false;
    const ongoing = sameSession(session, liveSession) && isFresh(livePacket) && ongoingTiming.has(livePacket.status);
    return !ongoing || now >= session.endsAt + reviewDuration;
  }

  function drawBackup(show) {
    const backup = byId('liveBackup');
    const frame = backup.querySelector('iframe');
    backup.hidden = !show;
    byId('liveTiming').hidden = show;
    if (!show) {
      frame?.remove();
      return;
    }
    byId('liveQualifyingKey').hidden = true;
    byId('liveSectorKey').hidden = true;
    if (frame) return;
    const embed = document.createElement('iframe');
    embed.title = language('F1 Live Data 备用计时', 'F1 Live Data fallback timing');
    embed.referrerPolicy = 'no-referrer';
    embed.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    embed.src = 'https://www.f1livedata.com/';
    backup.prepend(embed);
  }

  function drawSourceStatus(backup, archive, timingLive, isHistory) {
    if (backup) {
      setText('liveSourceStatus', livePacket
        ? language('计时榜：F1 Live Data 备用看板；本地面板：TELOS 最后收到的数据。', 'Timing board: F1 Live Data fallback. Local panels: last received TELOS data.')
        : language('计时榜：F1 Live Data 备用看板。', 'Timing board: F1 Live Data fallback.'));
      return;
    }
    const source = snapshot?.session?.radioOnly ? language('当前来源：F1Archive 电台档案', 'Source: F1Archive team radio')
      : isHistory ? archive ? language('当前来源：OpenF1 历史归档', 'Source: OpenF1 historical archive') : ''
      : archive ? language('当前来源：OpenF1 同场归档', 'Source: OpenF1 session archive')
      : timingLive ? language('当前来源：TELOS 实时计时', 'Source: TELOS live timing')
        : livePacket ? language('当前来源：TELOS 最后快照', 'Source: last TELOS snapshot')
          : language('当前来源：等待本场计时', 'Source: waiting for this session');
    setText('liveSourceStatus', source);
  }

  function draw() {
    const { index, session, phase, mode, news, bulletins, layout, generatedAt, scheduleUnavailable, archiveUnavailable } = snapshot ?? {};
    const isLive = phase === 'live';
    const isHistory = phase === 'history';
    const hasArchiveTiming = Boolean(snapshot?.details?.rows?.length);
    activeFeed(isLive ? session : undefined);
    const timingFinished = isLive && timingHasFinished(session);
    if (timingFinished) followFeed.pause();
    const timingLive = !timingFinished && isTimingLive(mode);
    const usingArchive = hasArchiveTiming && !timingLive;
    const useBackup = isLive && !timingFinished && (timingChoice === 'backup' ||
      (timingChoice !== 'native' && liveFailed && !usingArchive));
    const backupButton = byId('liveChooseTiming');
    backupButton.hidden = !isLive || timingFinished;
    backupButton.dataset.backup = String(useBackup);
    setText(backupButton.id, useBackup ? '返回本站计时' : '切换备用计时');
    const timeline = isHistory ? playbackTimeline(snapshot?.details) : undefined;
    if (timeline) replayOffset = Math.min(replayOffset, timeline.end - timeline.start);
    else replayPlaying = false;
    const details = isHistory ? replayFrame(snapshot?.details)
      : livePacket && !usingArchive ? { ...livePacket, session, qualifying: qualifyingProgress, controlAvailable: true, radioAvailable: true }
        : snapshot?.details;
    const radio = sameSession(index?.liveRadio?.session, session) ? index.liveRadio.clips : undefined;
    currentDetails = isLive ? mergeLiveRadio(details, radio, session) : details;
    const focus = document.activeElement;
    const focusMoves = session ? idle.contains(focus) : raceData.contains(focus);
    const returningToIdle = !session && idle.hidden;
    idle.hidden = Boolean(session);
    raceData.hidden = !session;
    byId('liveSourceNotes').hidden = !session;
    byId('liveRadioAlternatives').hidden = !isLive;

    if (!session) {
      drawBackup(false);
      if (returningToIdle) leaveScreenFocus();
      circuitMap.drawPositions(null);
      paintedPacket = undefined;
      if (recording) stopAudio();
      drawIdle(index, scheduleUnavailable);
      if (focusMoves) byId('liveIdleTitle').focus({ preventScroll: true });
      return;
    }

    setText('liveHeading', isHistory ? '历史赛况' : '比赛实况');
    const back = byId('liveBackHistory');
    back.hidden = !isHistory;
    if (isHistory) setText(back.id, sessionWindow(index.schedule, Date.now()) ? '返回实况' : '返回历史结果');
    drawReplayControls(timeline);
    liveGrid.dataset.feed = details?.rows.length ? 'ready' : 'waiting';
    drawMap(session, liveLayout ?? layout, isLive && !timingFinished, timingLive);
    drawTrackState(timingLive ? livePacket : null);
    byId('liveQualifyingDetails').hidden = !isLive || !isQualifying(session);
    const timingState = timingFinished ? '计时已结束' : useBackup ? '已切换备用计时' : usingArchive ? '同场归档' : livePacket ? '计时暂未更新'
      : liveUnavailable ? '计时源暂不可用' : '等待本场计时数据';
    const historicalState = timeline ? '计时回放' : details ? session.radioOnly ? '电台档案' : '赛后快照'
      : archiveUnavailable ? '归档暂不可用' : '正在读取历史赛况';
    setText('liveState', isHistory ? historicalState : timingLive ? '赛中实况' : timingState);
    const timingStyle = timingFinished ? 'post' : 'waiting';
    byId('liveState').dataset.state = timingLive ? 'live' : phase === 'live' ? timingStyle : phase;
    if (focusMoves) raceData.querySelector('h1').focus({ preventScroll: true });
    setText('liveRound', session ? sessionLabel(session) : '计时与赛况');
    setText('liveSchedule', session ? `计划开赛 · ${dateTime(session.startsAt)} · 北京时区` : '');
    const stamp = details?.cursor ?? (isHistory || usingArchive ? details?.updatedAt : livePacket?.at);
    const updated = stamp ? details?.cursor != null || !(isHistory || usingArchive) ? clock(stamp) : dateTime(stamp) : '';
    const meta = byId('liveMeta');
    byId('liveUpdatedLine').hidden = !stamp;
    if (stamp) meta.dateTime = new Date(stamp).toISOString();
    const updateLabel = timeline ? language('回放时间', 'Replay time') : isHistory || usingArchive
      ? language('归档时间', 'Archive time') : language('数据更新', 'Data updated');
    setText('liveUpdateLabel', updateLabel);
    meta.title = `${updateLabel} · ${language('北京时间', 'Beijing time')}`;
    setText('liveMeta', updated);
    const stale = !timingFinished && !usingArchive && (liveFailed || Boolean(livePacket && !isFresh(livePacket)));
    refreshButton.dataset.stale = String(stale);
    byId('liveOldData').hidden = !stale;
    setText('liveOldData', livePacket ? '数据较旧' : '数据暂不可用');
    const notice = scheduleUnavailable && session ? '赛程更新暂不可用，按上次加载的赛程显示。'
      : archiveUnavailable ? details ? '快照更新暂不可用，已保留本场上次加载的赛况。' : '本场归档暂不可用，可以点击刷新重试。' : '';
    setText('liveNotice', notice);
    byId('liveNotice').hidden = !notice;

    if (!details?.rows.some(row => row.driver.number === driverFocus)) driverFocus = details?.rows[0]?.driver.number;
    drawMetrics(session, details, timingLive);
    drawTiming(details, timingLive, Boolean(livePacket && !usingArchive));
    drawBackup(useBackup);
    if (useBackup) setText('liveTimingCaption', language('F1 Live Data 备用计时', 'F1 Live Data fallback timing'));
    drawSourceStatus(useBackup, isHistory ? Boolean(details) : usingArchive, timingLive, isHistory);
    drawGapStrip(details, timingLive || (isHistory && replayPlaying));
    highlightDriver();
    drawDriver(details);
    drawTimeline(currentDetails, isLive);
    drawBulletins(news, bulletins);
    const timestamp = byId('liveSnapshotAt');
    timestamp.hidden = isHistory || !(news?.items?.length || bulletins?.items?.length) || !Number.isFinite(generatedAt);
    if (!timestamp.hidden) setText('liveSnapshotAt', `资讯快照发布于 · ${dateTime(generatedAt)} · 北京时区`);
  }

  function updateRadioBars(focused) {
    const progress = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.currentTime / audio.duration : 0;
    for (const bar of byId('liveTimeline').querySelectorAll('[data-recording]')) {
      const selected = bar.dataset.recording === recording?.url;
      bar.toggleAttribute('data-unavailable', failedRecordings.has(bar.dataset.recording));
      bar.setAttribute('aria-pressed', String(selected && !audio.paused && !audio.ended));
      bar.style.setProperty('--radio-progress', selected ? `${progress * 100}%` : '0%');
      if (bar.dataset.recording === focused) bar.focus({ preventScroll: true });
    }
  }

  function stopAudio() {
    cancelRecordingAttempt();
    if (recording) {
      recording = null;
      recordingSources = [];
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    byId('liveAudioFailure').hidden = true;
    updateRadioBars();
  }

  function cancelRecordingAttempt() {
    clearTimeout(recordingAttempt?.timeout);
    recordingAttempt = undefined;
  }

  function playRecording() {
    const source = recordingSources[0];
    if (!recording || !source) return;
    cancelRecordingAttempt();
    if (audio.src !== source || audio.error) audio.src = source;
    if (audio.ended) audio.currentTime = 0;
    const attempt = { timeout: setTimeout(() => tryNextRecordingSource(attempt), 8000), started: false };
    recordingAttempt = attempt;
    byId('liveAudioFailure').hidden = true;
    audio.play().then(() => {
      if (recordingAttempt !== attempt) return;
      clearTimeout(attempt.timeout);
      attempt.started = true;
    }, error => {
      if (recordingAttempt !== attempt) return;
      if (error.name === 'NotAllowedError') {
        cancelRecordingAttempt();
        showAudioFailure(true);
      } else if (error.name === 'AbortError') {
        cancelRecordingAttempt();
      } else {
        tryNextRecordingSource(attempt);
      }
    });
  }

  function tryNextRecordingSource(attempt) {
    if (!attempt || recordingAttempt !== attempt) return;
    cancelRecordingAttempt();
    recordingSources.shift();
    if (recordingSources.length) playRecording();
    else {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      showAudioFailure();
    }
  }

  function showAudioFailure(blocked = false) {
    if (!blocked) failedRecordings.add(recording.url);
    const original = byId('liveRecordingLink');
    original.href = link(recording.originalUrl) || recording.url;
    original.hidden = blocked;
    byId('liveAudioFailure').toggleAttribute('data-unavailable', !blocked);
    setText('liveAudioFailureText', blocked
      ? language('浏览器阻止了播放，请再次点击录音。', 'The browser blocked playback. Click the recording again.')
      : language('这条电台的音源暂不可用。', 'Audio for this radio message is temporarily unavailable.'));
    byId('liveAudioFailure').hidden = false;
    updateRadioBars();
  }

  function schedule(ms) {
    clearTimeout(timer);
    if (visible && !document.hidden) timer = setTimeout(refresh, ms);
  }

  async function readSnapshot(path, signal) {
    const response = await fetch(`./api/live/${path}.json`, { signal, cache: 'no-cache' });
    if (!response.ok) throw new Error('Timing data unavailable');
    return response.json();
  }

  function sameSession(first, second) {
    if (!first || !second) return false;
    if (first.key && second.key) return first.key === second.key;
    return first.name === second.name && Math.abs(first.startsAt - second.startsAt) <= 15 * 60_000;
  }

  function sessionWindow(schedule, now) {
    let review;
    for (const session of schedule) {
      if (!sessionNames.has(session.name) || now < session.startsAt) continue;
      if (!timingHasFinished(session, now)) return session;
      const end = sameSession(session, finishedSession?.session) ? finishedSession.at : session.endsAt;
      if (now < end + reviewDuration && (!review || session.startsAt > review.startsAt)) review = session;
    }
    return review;
  }

  function scheduledView(index, scheduleUnavailable, downloaded) {
    if (!index) return { scheduleUnavailable };
    const history = index.archives.find(session => session.key === historyKey)
      ?? (historyKey && snapshot?.archive?.key === historyKey && snapshot.saved ? snapshot.archive : undefined);
    const session = history ?? sessionWindow(index.schedule, Date.now());
    if (!session) return { index, scheduleUnavailable };

    const archive = history ?? index.archives.find(candidate => sameSession(candidate, session));
    const validArchive = sameSession(downloaded?.details?.session, session);
    const lastGood = sameSession(snapshot?.saved?.details?.session, session) ? snapshot.saved : null;
    const saved = archive ? validArchive ? downloaded : lastGood : null;

    const context = [...index.schedule, ...index.archives].find(candidate => candidate.startsAt === index.contextStartsAt);
    const sameContext = sameSession(context, session);
    const sameWeekend = !history && (sameContext || (session.meeting != null && session.meeting === context?.meeting));
    const circuitKey = session.circuitKey ?? saved?.details.session.circuitKey;
    const layout = circuitKey && index.layouts?.[`${new Date(session.startsAt).getUTCFullYear()}-${circuitKey}`];
    const mode = history ? 'history' : 'live';
    return {
      index, session, phase: mode, mode, archive, saved, details: saved?.details, layout, scheduleUnavailable,
      generatedAt: index.generatedAt,
      archiveUnavailable: Boolean(archive && downloaded !== undefined && !validArchive),
      news: sameWeekend ? { ...index.news, coverage: sameContext ? index.news?.coverage : undefined } : saved?.news,
      bulletins: sameWeekend ? index.bulletins : saved?.bulletins,
    };
  }

  function applyView(view) {
    if (view.phase !== snapshot?.phase || (view.session && !sameSession(snapshot?.session, view.session))) {
      if (recording) stopAudio();
      driverFocus = undefined;
      timingChoice = undefined;
      officialMapSelected = false;
      replayOffset = 0;
      replayPlaying = false;
      failedRecordings.clear();
      messageLanguage.clear();
      byId('liveGapAxis').replaceChildren();
      byId('liveGapList').scrollLeft = 0;
      setTimelineFilter('all');
    }
    snapshot = view;
    draw();
  }

  function syncSessionWindow() {
    if (!visible || document.hidden || !snapshot?.index) return;
    const current = snapshot.phase === 'live' ? snapshot.session : undefined;
    const ended = current && !sameSession(current, finishedSession?.session) && timingHasFinished(current);
    if (ended) finishedSession = { session: current, at: livePacket ? Date.now() : current.endsAt };
    const view = scheduledView(snapshot.index, snapshot.scheduleUnavailable, snapshot.saved);
    if (view.phase !== snapshot.phase || (view.session && !sameSession(view.session, snapshot.session))) {
      applyView(view);
      refresh();
    } else if (ended) {
      draw();
      refresh();
    }
  }

  async function refresh() {
    if (!visible || request || document.hidden) return;
    clearTimeout(timer);
    const pending = new AbortController();
    request = pending;
    refreshButton.setAttribute('aria-busy', 'true');
    let loaded;
    try {
      const signal = AbortSignal.any([pending.signal, AbortSignal.timeout(15_000)]);
      loaded = await readSnapshot('index', signal).catch(() => null);
      if (request !== pending) return;
      const index = loaded ?? snapshot?.index;
      const view = scheduledView(index, !loaded, snapshot?.saved ?? undefined);
      applyView(view);
      if (view.archive) {
        const downloaded = await readSnapshot(view.archive.key, signal).catch(() => null);
        if (request !== pending) return;
        applyView(scheduledView(index, !loaded, downloaded));
      }
    } finally {
      if (request === pending) {
        request = null;
        refreshButton.removeAttribute('aria-busy');
        schedule(loaded || (snapshot?.phase === 'live' && timingHasFinished(snapshot.session)) ? 60_000 : 15_000);
      }
    }
  }

  function leaveScreenFocus() {
    if (document.fullscreenElement === screen) document.exitFullscreen().catch(() => {});
    if (screen.hasAttribute('data-focus')) {
      screen.removeAttribute('data-focus');
      updateFullscreen();
    }
  }

  const commentarySources = {
    bilibili: {
      url: 'https://live.bilibili.com/23954427',
      embed: 'https://www.bilibili.com/blackboard/live/live-activity-player.html?cid=23954427&danmaku=0&recommend=0&mute=1',
      label: ['打开 B 站直播间', 'Open the Bilibili live room'],
      note: ['主播开播时可听解说，关播时直播间可能轮播。点击播放器的扬声器图标开启声音。',
        'Live commentary is available when the host is on air. The room may play recordings off air. Use the speaker control to turn on sound.'],
    },
    bbc: {
      url: 'https://www.bbc.co.uk/sounds/play/live:bbc_radio_five_live_sports_extra',
      label: ['在 BBC Sounds 收听', 'Listen on BBC Sounds'],
      note: ['英文广播。英国地区可收听，场次以 BBC 节目单为准。',
        'English radio for UK listeners. Check the BBC schedule for the session.'],
    },
    tencent: {
      url: 'https://sports.qq.com/',
      label: ['打开腾讯体育', 'Open Tencent Sports'],
      note: ['在腾讯体育的赛车栏目看中文转播。部分场次需腾讯 SVIP。',
        'Find the Chinese broadcast under Motorsports. Some sessions require Tencent SVIP.'],
    },
    greatsports: {
      url: 'https://www.sina.cn/media/1797246290',
      label: ['查看五星体育节目预告', 'See Great Sports broadcast announcements'],
      note: ['通过五星体育官方账号查看本场中文转播时间。', 'Check Great Sports for the Chinese TV broadcast schedule.'],
    },
  };

  function drawCommentary() {
    const source = commentarySources[commentarySelect.value];
    const player = byId('liveCommentaryPlayer');
    player.hidden = !source?.embed;
    if (source?.embed) {
      if (player.getAttribute('src') !== source.embed) player.src = source.embed;
    } else {
      player.removeAttribute('src');
    }
    byId('liveCommentaryInfo').hidden = !source;
    if (source) {
      byId('liveCommentaryLink').href = source.url;
      setText('liveCommentaryLink', language(...source.label));
      setText('liveCommentaryNote', language(...source.note));
    }
  }

  function hide() {
    visible = false;
    drawBackup(false);
    clearInterval(viewTimer);
    clearTimeout(timer);
    request?.abort();
    request = null;
    refreshButton.removeAttribute('aria-busy');
    activeFeed(undefined);
    paintedPacket = undefined;
    circuitMap.drawPositions(null);
    leaveScreenFocus();
    stopAudio();
    commentarySelect.value = '';
    byId('liveCommentary').open = false;
    drawCommentary();
  }

  function startViewTimer() {
    clearInterval(viewTimer);
    if (document.hidden) return;
    viewTimer = setInterval(() => {
      syncSessionWindow();
      if (document.hidden) return;
      if (snapshot?.phase === 'live') {
        drawMetrics(snapshot.session, currentDetails, !timingHasFinished(snapshot.session) && isTimingLive(snapshot.mode));
      }
      else if (snapshot?.phase === 'history') {
        const timeline = playbackTimeline(snapshot.details);
        if (replayPlaying && timeline) {
          const duration = timeline.end - timeline.start;
          replayOffset = Math.min(duration, replayOffset + Number(byId('liveReplaySpeed').value) * 1000);
          if (replayOffset === duration) replayPlaying = false;
          draw();
        } else {
          setText('liveBackHistory', sessionWindow(snapshot.index.schedule, Date.now()) ? '返回实况' : '返回历史结果');
        }
      } else drawCountdown();
    }, 1000);
  }

  function show() {
    if (visible) return;
    snapshot = null;
    historyKey = undefined;
    byId('liveHistory').open = false;
    visible = true;
    startViewTimer();
    draw();
    refresh();
  }

  refreshButton.addEventListener('click', () => {
    followFeed.refresh();
    refresh();
  });
  commentarySelect.addEventListener('change', drawCommentary);
  byId('liveChooseTiming').addEventListener('click', event => {
    timingChoice = event.currentTarget.dataset.backup === 'true' ? 'native' : 'backup';
    draw();
    if (timingChoice === 'native') followFeed.refresh();
  });

  function chooseHistory(key) {
    const previous = historyKey;
    historyKey = key;
    request?.abort();
    request = null;
    refreshButton.removeAttribute('aria-busy');
    applyView(scheduledView(snapshot?.index, snapshot?.scheduleUnavailable, snapshot?.saved ?? undefined));
    if (key) screen.scrollIntoView({ block: 'start' });
    else if (!snapshot?.session) {
      const card = byId('liveHistoryList').querySelector(`[data-history-key="${previous}"]`);
      (card ?? byId('liveHistoryToggle')).focus();
    }
    refresh();
  }

  byId('liveBackHistory').addEventListener('click', () => chooseHistory(undefined));
  byId('liveReplayPlay').addEventListener('click', () => {
    const timeline = playbackTimeline(snapshot?.details);
    if (!timeline) return;
    replayPlaying = !replayPlaying;
    if (replayPlaying && replayOffset >= timeline.end - timeline.start) replayOffset = 0;
    draw();
  });
  byId('liveReplaySeek').addEventListener('input', event => {
    const timeline = playbackTimeline(snapshot?.details);
    if (!timeline) return;
    if (recording) stopAudio();
    replayOffset = Math.min(timeline.end - timeline.start, Number(event.target.value) * 1000);
    draw();
  });
  function updateFullscreen() {
    const active = document.fullscreenElement === screen || screen.hasAttribute('data-focus');
    fullscreen.setAttribute('aria-pressed', String(active));
    const label = active ? language('退出全屏', 'Exit full screen') : language('全屏显示', 'Full screen');
    fullscreen.setAttribute('aria-label', label);
    fullscreen.title = label;
  }
  fullscreen.hidden = false;
  fullscreen.addEventListener('click', async () => {
    if (document.fullscreenElement === screen) {
      await document.exitFullscreen().catch(() => {});
      return;
    }
    if (!screen.hasAttribute('data-focus') && document.fullscreenEnabled) {
      try {
        await screen.requestFullscreen();
        return;
      } catch { /* Fullscreen can be blocked when the site is embedded. */ }
    }
    screen.toggleAttribute('data-focus');
    updateFullscreen();
  });
  document.addEventListener('fullscreenchange', updateFullscreen);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !screen.hasAttribute('data-focus')) return;
    screen.removeAttribute('data-focus');
    updateFullscreen();
    fullscreen.focus({ preventScroll: true });
  });
  byId('liveMapMode').addEventListener('click', () => {
    officialMapSelected = !officialMapSelected;
    draw();
  });
  byId('liveTrackLayout').addEventListener('error', event => {
    failedMapUrl = event.target.getAttribute('src');
    draw();
  });
  function setTimelineFilter(filter) {
    timelineFilter = filter;
    timelineKeys.clear();
    hasNewMessages = false;
    updateNewMessages();
    page.querySelectorAll('[data-live-filter]').forEach(button =>
      button.setAttribute('aria-pressed', String(button.dataset.liveFilter === filter)));
  }
  page.addEventListener('click', event => {
    const history = event.target.closest('[data-history-key]');
    if (history) {
      chooseHistory(history.dataset.historyKey);
      return;
    }
    const zoom = event.target.closest('[data-live-zoom]');
    if (zoom) {
      circuitMap.zoom(zoom.dataset.liveZoom);
      return;
    }
    const filter = event.target.closest('[data-live-filter]');
    if (filter) {
      setTimelineFilter(filter.dataset.liveFilter);
      drawTimeline(currentDetails, snapshot?.mode === 'live');
      byId('liveTimeline').scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    const languageButton = event.target.closest('[data-control-language]');
    if (languageButton) {
      const key = languageButton.dataset.controlLanguage;
      const original = languageButton.dataset.original === 'true';
      messageLanguage.set(key, !original);
      if (original) {
        const item = currentDetails?.events?.find(item => controlKey(item) === key);
        if (item) translateControl(item.message).then(redrawTimeline);
      }
      drawTimeline(currentDetails, snapshot?.mode === 'live');
      return;
    }
    const radioTranslation = event.target.closest('[data-radio-translation]');
    if (radioTranslation) {
      const clip = currentDetails?.radio?.find(item => radioKey(item) === radioTranslation.dataset.radioTranslation);
      if (clip) translateRadio(clip);
      return;
    }
    const driver = event.target.closest('[data-live-driver]');
    if (driver) {
      selectDriver(Number(driver.dataset.liveDriver));
      return;
    }
    const bar = event.target.closest('[data-recording]');
    if (!bar || !link(bar.dataset.recording)) return;
    const selectedRecording = currentDetails?.radio?.find(clip => clip.url === bar.dataset.recording);
    if (!selectedRecording) return;
    if (recording?.url === selectedRecording.url && !audio.paused && !audio.ended) {
      cancelRecordingAttempt();
      audio.pause();
      return;
    }
    if (recording?.url === selectedRecording.url && recordingSources.length && !audio.error) {
      playRecording();
      return;
    }
    recording = selectedRecording;
    recordingSources = recordingUrls(recording);
    failedRecordings.delete(recording.url);
    byId('liveAudioFailure').hidden = true;
    updateRadioBars();
    playRecording();
  });
  byId('liveNewMessages').addEventListener('click', () => {
    const timeline = byId('liveTimeline');
    timeline.scrollTo({ top: 0, behavior: 'instant' });
    timeline.focus({ preventScroll: true });
    hasNewMessages = false;
    updateNewMessages();
  });
  byId('liveTimeline').addEventListener('scroll', event => {
    if (event.currentTarget.scrollTop <= 12 && hasNewMessages) {
      hasNewMessages = false;
      updateNewMessages();
    }
  }, { passive: true });
  audio.addEventListener('error', () => {
    // Before playback starts, the play promise already handles the same media error.
    if (audio.error && recordingAttempt?.started) tryNextRecordingSource(recordingAttempt);
  });
  for (const event of ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata']) {
    audio.addEventListener(event, () => updateRadioBars());
  }
  document.addEventListener('visibilitychange', () => {
    if (!visible) return;
    if (document.hidden) {
      clearTimeout(timer);
      clearInterval(viewTimer);
      request?.abort();
      request = null;
      refreshButton.removeAttribute('aria-busy');
      followFeed.pause();
    } else {
      if (liveSession && !timingHasFinished(liveSession)) followFeed.resume();
      startViewTimer();
      syncSessionWindow();
      draw();
      refresh();
    }
  });
  window.addEventListener('f1:language', () => {
    if (visible) {
      updateFullscreen();
      drawCommentary();
      draw();
    }
  });

  window.F1_LIVE = { show, hide };
})();

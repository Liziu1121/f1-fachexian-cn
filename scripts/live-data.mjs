import { request } from './feeds.mjs';

export const archiveDelay = 30 * 60_000;
export const dashboardArchiveVersion = 8;
const api = 'https://api.openf1.org/v1';
let nextRequest = Promise.resolve();

async function openF1(path, params) {
  const turn = nextRequest;
  nextRequest = turn.then(() => new Promise(resolve => setTimeout(resolve, 400)));
  await turn;
  let response;
  try {
    response = await request(`${api}/${path}?${new URLSearchParams(params)}`);
  } catch (error) {
    if (path !== 'sessions' && error.message === 'Source returned HTTP 404') return [];
    throw error;
  }
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error(`Unexpected OpenF1 response for ${path}`);
  return rows;
}

export async function openCalendar(year) {
  return (await openF1('sessions', { year })).flatMap(row => {
    const startsAt = Date.parse(row.date_start);
    const endsAt = Date.parse(row.date_end);
    const key = String(row.session_key);
    if (row.is_cancelled || /testing/i.test(row.session_name) || !/^\d{1,8}$/.test(key) || !(endsAt > startsAt)) return [];
    return [{ key, startsAt, endsAt, meeting: row.meeting_key, circuitKey: row.circuit_key, name: row.session_name, type: row.session_type,
      location: row.location, country: row.country_name, circuit: row.circuit_short_name, gmtOffset: row.gmt_offset }];
  });
}

const scheduleTypes = {
  fp1: ['Practice 1', 'Practice', 60], fp2: ['Practice 2', 'Practice', 60], fp3: ['Practice 3', 'Practice', 60],
  sq: ['Sprint Qualifying', 'Qualifying', 45], sprint: ['Sprint', 'Race', 60],
  q: ['Qualifying', 'Qualifying', 60], race: ['Race', 'Race', 120],
};

export function mirrorCalendar(data) {
  const [, json] = data.match(/^window\.F1_DATA\s*=\s*(\{[^\r\n]+\});/m) ?? [];
  if (!json) throw new Error('Could not read the calendar from the mirrored data.js');
  return calendarSessions(JSON.parse(json).races);
}

export function calendarSessions(races) {
  return Object.entries(races).flatMap(([slug, race]) => {
    const location = slug.replace(/^2027-/, '').replace(/(^|-)([a-z])/g, (_, separator, letter) => `${separator ? ' ' : ''}${letter.toUpperCase()}`);
    return Object.entries(race.sessions).flatMap(([code, start]) => {
      const startsAt = Date.parse(start);
      if (!Object.hasOwn(scheduleTypes, code) || !Number.isFinite(startsAt)) return [];
      const [name, type, minutes] = scheduleTypes[code];
      return [{ meeting: race.id, name, type, location, startsAt, endsAt: startsAt + minutes * 60_000 }];
    });
  });
}

export function circuitLayoutKey(session) {
  if (!Number.isInteger(session?.circuitKey) || session.circuitKey <= 0) return '';
  return `${new Date(session.startsAt).getUTCFullYear()}-${session.circuitKey}`;
}

export async function circuitLayout(session) {
  const year = new Date(session.startsAt).getUTCFullYear();
  const url = new URL(`https://api.t1f1.com/api/static/circuits/${session.circuitKey}/data`);
  url.searchParams.set('year', year);
  const { data } = await request(url).then(response => response.json());
  const { x, y } = data?.track_outline ?? {};
  if (Number(data?.year) !== year || Number(data.circuit_id) !== session.circuitKey ||
      !Array.isArray(x) || !Array.isArray(y) || x.length !== y.length || x.length < 3 || x.length > 12_000 ||
      !x.every(Number.isFinite) || !y.every(Number.isFinite)) return null;
  const corners = (data.corners ?? []).flatMap(({ number, position, letter }) => {
    if (!Number.isInteger(number) || !Number.isFinite(position?.x) || !Number.isFinite(position.y)) return [];
    return [{ x: position.x, y: position.y, label: `${number}${letter ?? ''}` }];
  });
  return { x: x.map(Math.round), y: y.map(Math.round), corners, rotation: Number(data.rotation) || 0 };
}

function lapSummary(laps) {
  const summary = new Map();
  for (const lap of laps) {
    if (!Number.isFinite(lap.lap_duration) || lap.lap_duration <= 0 || !lap.lap_number) continue;
    const value = summary.get(lap.driver_number) ?? { bestSectors: [null, null, null] };
    if (!lap.is_pit_out_lap && !lap.is_deleted) {
      if (!value.best || lap.lap_duration < value.best.lap_duration) value.best = lap;
      for (const index of [1, 2, 3]) {
        const time = lap[`duration_sector_${index}`];
        const previous = value.bestSectors[index - 1];
        if (Number.isFinite(time) && time > 0 && (previous === null || time < previous)) value.bestSectors[index - 1] = time;
      }
    }
    if (!value.last || value.last.lap_number <= lap.lap_number) value.last = lap;
    summary.set(lap.driver_number, value);
  }
  return summary;
}

function dated(items) {
  return items.map(item => ({ ...item, date: Date.parse(item.date) }))
    .filter(item => Number.isFinite(item.date)).sort((a, b) => b.date - a.date);
}

function radioUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.hostname === 'livetiming.formula1.com'
      && /^\/static\/.+\/TeamRadio\/.+\.mp3$/i.test(url.pathname)) return url.href;
  } catch { /* unusable recording */ }
  return null;
}

function byDriver(items) {
  const values = new Map();
  for (const item of items) {
    if (!values.has(item.driver_number)) values.set(item.driver_number, []);
    values.get(item.driver_number).push(item);
  }
  return values;
}

function timedLap(lap) {
  if (!lap) return null;
  return {
    number: lap.lap_number, speed: lap.st_speed,
    sectors: [1, 2, 3].map(i => ({
      time: lap[`duration_sector_${i}`],
      segments: lap[`segments_sector_${i}`] ?? [],
    })),
  };
}

function replayTimeline(session, feeds, controls) {
  const start = session.startsAt;
  const limit = session.endsAt + 2 * 60 * 60_000;
  const withinSession = date => Number.isFinite(date) && date >= start && date <= limit;
  const laps = (feeds.laps ?? []).flatMap(lap => {
    if (!Number.isFinite(lap.lap_duration) || lap.lap_duration <= 0 || !Number.isInteger(lap.lap_number)) return [];
    const date = Math.round(Date.parse(lap.date_start) + lap.lap_duration * 1000);
    return withinSession(date)
      ? [[date, lap.driver_number, lap.lap_duration, timedLap(lap), !lap.is_pit_out_lap && !lap.is_deleted]]
      : [];
  }).sort((a, b) => a[0] - b[0]);
  if (!laps.length) return null;

  const end = Math.max(laps.at(-1)[0], controls.find(event => withinSession(event.date))?.date ?? start);
  const positions = dated(feeds.position ?? []).reverse().filter(row => withinSession(row.date) && row.date <= end && row.position > 0)
    .map(row => [row.date, row.driver_number, row.position]);
  const lastInterval = new Map();
  const intervals = dated(feeds.intervals ?? []).reverse().flatMap(row => {
    if (!withinSession(row.date) || row.date > end || row.date - (lastInterval.get(row.driver_number) ?? -Infinity) < 5000) return [];
    lastInterval.set(row.driver_number, row.date);
    return [[row.date, row.driver_number, row.gap_to_leader, row.interval]];
  });
  return end > start ? { start, end, laps, positions, intervals } : null;
}

export async function archiveDetails(session) {
  const names = ['session_result', 'laps', 'race_control', 'team_radio', 'drivers', 'stints', 'pit', 'weather'];
  if (session.type === 'Race') names.push('intervals', 'position');
  const results = await Promise.allSettled(names.map(name => openF1(name, { session_key: session.key })));
  const feeds = Object.fromEntries(names.map((name, index) => [name, results[index].value]));
  const identity = new Map((feeds.drivers ?? []).map(row => [row.driver_number, {
    number: row.driver_number, name: row.full_name || row.broadcast_name || row.name_acronym,
    code: row.name_acronym, team: row.team_name, color: /^[\da-f]{6}$/i.test(row.team_colour) ? `#${row.team_colour}` : null,
  }]));
  const driver = number => identity.get(number) ?? { number };
  const laps = lapSummary(feeds.laps ?? []);
  const stints = byDriver(feeds.stints ?? []);
  const stops = byDriver(dated(feeds.pit ?? []));
  const intervals = byDriver(dated(feeds.intervals ?? []));
  const rows = (feeds.session_result ?? []).map(row => {
    const number = row.driver_number;
    const lap = laps.get(number);
    const gap = Array.isArray(row.gap_to_leader) ? row.gap_to_leader.findLast(value => value != null) : row.gap_to_leader;
    const times = [row.duration].flat().filter(value => Number.isFinite(value) && value > 0);
    const best = session.type !== 'Race' && times.length ? Math.min(...times) : lap?.best?.lap_duration;
    const tyreStints = (stints.get(number) ?? []).sort((a, b) => a.stint_number - b.stint_number).map(stint => ({
      compound: stint.compound, start: stint.lap_start, end: stint.lap_end, ageAtStart: stint.tyre_age_at_start,
    }));
    const pit = stops.get(number);
    return { driver: driver(number), position: row.position ?? null,
      finish: row.dsq ? 'DSQ' : row.dns ? 'DNS' : row.dnf ? 'DNF' : null,
      gap: gap ?? null, interval: intervals.get(number)?.[0]?.interval ?? null,
      best: Number.isFinite(best) ? best : null, last: lap?.last?.lap_duration ?? null, laps: row.number_of_laps ?? null,
      measuredLap: timedLap(lap?.best), bestSectors: lap?.bestSectors, tyreStints,
      pitCount: feeds.pit ? pit?.length ?? 0 : null,
      lastPit: pit?.length ? { lap: pit[0].lap_number, stop: pit[0].stop_duration } : null,
    };
  }).sort((a, b) => (a.position ?? 99) - (b.position ?? 99));
  const controls = dated(feeds.race_control ?? []);
  const replay = rows.length ? replayTimeline(session, feeds, controls) : null;
  const events = controls.filter(row => row.message && !(row.scope === 'Sector' && row.flag === 'CLEAR')).slice(0, replay ? 240 : 32)
    .map(row => ({ date: row.date, lap: row.lap_number, message: row.message, flag: row.flag }));
  const clips = dated(feeds.team_radio ?? []).flatMap(row => {
    const url = radioUrl(row.recording_url);
    return url ? [{ date: row.date, driver: driver(row.driver_number), url }] : [];
  });
  const weather = dated(feeds.weather ?? [])[0];
  return { session, rows, events, replay, radio: clips,
    controlAvailable: Boolean(feeds.race_control), radioAvailable: Boolean(feeds.team_radio),
    weather: weather ? { date: weather.date, air: weather.air_temperature, track: weather.track_temperature,
      humidity: weather.humidity, wind: weather.wind_speed, rain: weather.rainfall } : null,
    version: dashboardArchiveVersion,
    updatedAt: controls[0]?.date ?? session.endsAt,
    complete: rows.length > 0 && identity.size > 0 && results.slice(0, 5).every(result => result.status === 'fulfilled') };
}

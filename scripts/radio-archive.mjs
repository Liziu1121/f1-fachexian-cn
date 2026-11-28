import { request } from './feeds.mjs';

const origin = 'https://f1archive.org';
const api = `${origin}/api/v1`;
const slug = /^[a-z\d]+(?:-[a-z\d]+)*$/;
const day = 24 * 60 * 60_000;
const read = url => request(url, { signal: AbortSignal.timeout(7500) }).then(response => response.json());
const sessionName = name => name?.replace('Sprint Shootout', 'Sprint Qualifying');
const officialUrl = value => {
  try {
    const url = new URL(value);
    if (url.origin === 'https://livetiming.formula1.com' && !url.username && !url.password && !url.search && !url.hash
      && /^\/static\/.+\/TeamRadio\/.+\.mp3$/i.test(url.pathname)) return url.href;
  } catch { /* malformed source */ }
};

export function sameRadioSession(first, second) {
  return Boolean(first && second && sessionName(first.name) === sessionName(second.name)
    && Math.abs(first.startsAt - second.startsAt) <= 15 * 60_000);
}

function normalizeRadio(path, rows) {
  const prefix = `/media/radio/${path}/`;
  const clips = new Map();
  for (const row of rows) {
    const date = Date.parse(row.utc);
    const number = Number(row.driver);
    const originalUrl = officialUrl(row.source_url);
    const media = row.audio_url;
    if (!Number.isFinite(date) || !Number.isInteger(number) || number <= 0 || !originalUrl
      || typeof media !== 'string' || !media.startsWith(prefix) || !/^\d+\.mp3$/.test(media.slice(prefix.length))) continue;
    clips.set(originalUrl, {
      date, originalUrl, url: `${origin}${media}`, source: 'F1Archive',
      driver: { number, code: row.abbreviation, name: row.full_name, team: row.team_name,
        color: /^[\da-f]{6}$/i.test(row.team_colour) ? `#${row.team_colour}` : null },
    });
  }
  return [...clips.values()];
}

export function mergeArchiveAudio(clips, backups) {
  const byOriginal = new Map(backups.map(clip => [clip.originalUrl, clip]));
  const matched = clips.map(clip => {
    const key = officialUrl(clip.originalUrl || clip.url);
    const alternate = byOriginal.get(key);
    if (!alternate) return clip;
    byOriginal.delete(key);
    return { ...clip, originalUrl: alternate.originalUrl, url: alternate.url, source: alternate.source };
  });
  return [...matched, ...byOriginal.values()].sort((a, b) => b.date - a.date);
}

export async function radioCatalog(schedule, saved, now) {
  const previous = Object.values(saved ?? {});
  const records = new Map(previous.map(({ id, ...record }) => [id, { id, ...record }]));
  const started = schedule.filter(session => session.startsAt <= now);
  const years = [...new Set(started.map(session => new Date(session.startsAt).getUTCFullYear()))];
  const feeds = await Promise.allSettled(years.map(year => read(`${api}/sessions?year=${year}&limit=250`)));
  const published = feeds.flatMap(feed => Array.isArray(feed.value) ? feed.value : []);
  const pending = published.flatMap(source => {
    if (source.has_radio !== true || !years.includes(source.year) || !slug.test(source.event) || !slug.test(source.slug)) return [];
    const path = `${source.year}/${source.event}/${source.slug}`;
    const id = `radio-${path.replaceAll('/', '-')}`;
    const session = started.find(item => sameRadioSession(item, { name: source.name, startsAt: Date.parse(source.start_utc) }));
    const older = records.get(id);
    const interval = session?.endsAt < now - 7 * day && older?.clips.length ? 7 * day : 0;
    if (!session || (older && now - older.checkedAt < interval)) return [];
    return [{ id, session, path, older }];
  });
  // Fetch the small session indexes first, then stream recording URLs from their public host.
  for (let offset = 0; offset < pending.length; offset += 8) {
    await Promise.all(pending.slice(offset, offset + 8).map(async ({ id, session, path, older }) => {
      try {
        const rows = await read(`${api}/sessions/${path}/radio`);
        if (!Array.isArray(rows)) return;
        const fresh = normalizeRadio(path, rows);
        const clips = mergeArchiveAudio(older?.clips ?? [], fresh);
        if (clips.length) records.set(id, { id, session, clips, checkedAt: now });
      } catch {
        // Keep last verified recordings on a transient source failure.
      }
    }));
  }
  return [...records.values()];
}

import assert from 'node:assert/strict';
import test from 'node:test';
import { calendar, mergeSchedule } from './calendar.mjs';
import { calendarSessions } from './live-data.mjs';

const races = Object.values(calendar.rounds);
const sessions = calendarSessions(calendar.rounds);

test('2027 has 24 distinct weekends and 120 ordered sessions with 10 sprints', () => {
  assert.equal(races.length, 24);
  assert.equal(new Set(races.map(r => r.id)).size, 24);
  assert.equal(sessions.length, 120);
  assert.deepEqual(races.filter(r => r.sessions.sprint).map(r => r.slug), [
    'bahrain', 'australia', 'japan', 'canada', 'monaco', 'great-britain', 'italy', 'brazil', 'qatar', 'united-arab-emirates',
  ]);
  let last = 0;
  for (const [key, race] of Object.entries(calendar.rounds)) {
    assert.match(key, /^2027-/);
    assert.match(race.map, /\/2027\/track\//);
    assert.deepEqual(Object.keys(race.sessions), race.sessions.sprint
      ? ['fp1', 'sq', 'sprint', 'q', 'race'] : ['fp1', 'fp2', 'fp3', 'q', 'race']);
    for (const start of Object.values(race.sessions)) {
      assert.match(start, /^2027-.*Z$/);
      assert.ok(Date.parse(start) > last, key);
      last = Date.parse(start);
    }
  }
});

test('Beijing dates include the overnight North American races and Sakhir opener', () => {
  const beijing = start => new Date(Date.parse(start) + 8 * 3600_000).toISOString().slice(0, 16);
  assert.equal(races[0].geo[2], 'Asia/Bahrain');
  assert.equal(beijing(races[0].sessions.fp1), '2027-03-12T19:30');
  assert.equal(beijing(races[0].sessions.race), '2027-03-14T23:00');
  assert.equal(beijing(races[4].sessions.race), '2027-04-18T15:00');
  assert.equal(beijing(races[5].sessions.race), '2027-05-03T04:00');
  assert.equal(beijing(races.at(-1).sessions.race), '2027-12-12T21:00');
});

test('partial timing feed replaces the matching session, retaining the archive and later races', () => {
  const archive = [{ startsAt: Date.parse('2026-12-06T13:00:00Z'), name: 'Race' }];
  const revised = { ...sessions[0], key: '123', startsAt: sessions[0].startsAt + 10 * 60_000 };
  const merged = mergeSchedule([revised], archive, sessions);
  assert.equal(merged.length, 121);
  assert.ok(merged.includes(revised) && merged.includes(archive[0]) && merged.includes(sessions.at(-1)));
  assert.ok(!merged.includes(sessions[0]));
  assert.equal(mergeSchedule([], archive, sessions).length, 121);
});

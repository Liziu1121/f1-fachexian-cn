(() => {
  'use strict';

  function readPositions(track) {
    const samples = new Map(track.drivers.map(([number, encoded]) => {
      const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
      return [number, new DataView(bytes.buffer)];
    }));
    return (number, date) => {
      const frames = samples.get(number);
      if (!frames) return;
      const cursor = (date - track.start) / track.step;
      const index = Math.floor(cursor) * 4;
      if (index < 0 || index + 4 > frames.byteLength) return;
      const x = frames.getInt16(index, true);
      const y = frames.getInt16(index + 2, true);
      if (x === -32768) return;
      const next = index + 4;
      const ratio = cursor - Math.floor(cursor);
      const nextX = next + 4 <= frames.byteLength ? frames.getInt16(next, true) : -32768;
      if (nextX === -32768 || !ratio) return [x * track.scale, y * track.scale];
      const nextY = frames.getInt16(next + 2, true);
      return [(x + (nextX - x) * ratio) * track.scale, (y + (nextY - y) * ratio) * track.scale];
    };
  }

  function testMode({ details, track, weather, pit }) {
    const stints = new Map(details.rows.map(row => [row.driver.number, row.tyreStints ?? []]));
    const stops = Map.groupBy(pit, stop => stop.number);
    const laps = Map.groupBy(details.replay.laps.filter(([at]) => at >= details.replay.start), lap => lap[1]);
    const pointAt = readPositions(track);
    const q1Count = details.rows.length > 20 ? 16 : 15;
    const q2Drivers = new Set(details.rows.filter(row => row.position <= q1Count).map(row => row.driver.number));

    function inProgressLap(number, cursor) {
      const next = laps.get(number)?.find(([at]) => at > cursor);
      if (!next) return;
      const [finish, , duration, lap] = next;
      const [s1, s2, s3] = lap.sectors.map(sector => sector?.time);
      if (![s1, s2, s3].every(time => Number.isFinite(time) && time > 0)) return;
      if (!Number.isFinite(duration) || Math.abs(s1 + s2 + s3 - duration) > 2) return;
      const ends = [finish - (s2 + s3) * 1000, finish - s3 * 1000, finish];
      const completed = lap.sectors.filter((sector, index) => cursor >= ends[index]);
      if (completed.length) return { number: lap.number, sectors: completed };
    }

    return {
      pointAt,
      enhance(frame) {
        const best = Math.min(...frame.rows.filter(row => q2Drivers.has(row.driver.number) && Number.isFinite(row.best)).map(row => row.best));
        const rows = frame.rows.map(row => {
          const number = row.driver.number;
          const active = q2Drivers.has(number);
          const entries = (stops.get(number) ?? []).filter(stop => stop.entered <= frame.cursor);
          const last = entries.at(-1);
          const lap = active && inProgressLap(number, frame.cursor);
          const currentLap = lap?.number ?? (row.laps ?? 0) + 1;
          const currentStints = stints.get(number)
            .filter(stint => stint.start <= currentLap)
            .map(stint => ({ ...stint, end: Math.min(stint.end, currentLap) }));
          return {
            ...row,
            gap: active && Number.isFinite(row.best) && Number.isFinite(best) ? row.best - best : row.gap,
            measuredLap: lap || row.measuredLap,
            tyreStints: currentStints,
            pitCount: entries.length,
            inPit: active && Boolean(last && frame.cursor < last.exited),
            lastPit: last?.exited <= frame.cursor ? { lap: last.lap, stop: last.stop } : undefined,
          };
        });
        const flag = frame.events.find(event => event.flag === 'GREEN' || event.flag === 'CHEQUERED')?.flag;
        return { ...frame, rows, replayTest: true,
          flag: flag === 'CHEQUERED' ? 'chequered' : 1,
          weather: weather.findLast(item => item.date <= frame.cursor) };
      },
    };
  }

  const status = document.getElementById('q2TestStatus');
  window.F1_LOCALE.mount();
  fetch('./recording.json', { cache: 'no-cache' })
    .then(response => {
      if (!response.ok) throw new Error('Missing Qatar recording');
      return response.json();
    })
    .then(fixture => {
      window.F1_LIVE.showTest({ ...fixture, test: testMode(fixture) });
      status.hidden = true;
    })
    .catch(error => {
      console.error(error);
      status.textContent = '卡塔尔 Q2 记录加载失败，请刷新重试。';
    });
})();

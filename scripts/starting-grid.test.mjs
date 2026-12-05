import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseStartingGrid } from './starting-grid.mjs';

const qatar = { id: '1301', year: 2026, url: 'https://www.formula1.com/en/results/2026/races/1301/qatar/starting-grid' };
const frame = (id, rows) => '<h1>2026 Grand Prix - Starting Grid</h1><script>{"contentId":"' + id + '"}</script>' +
  '<table><thead><tr><th>Pos.</th><th>No.</th><th>Driver</th><th>Team</th><th>Time</th></tr></thead><tbody>' + rows + '</tbody></table>';

test('reads the requested FIA race ID and the official F1 starting-grid columns', () => {
  const body = Array.from({ length: 10 }, (_, i) => {
    return '<tr><td>' + (i + 1) + '</td><td>' + (i + 10) + '</td><td>Driver ' + (i + 1) +
      '</td><td>Team</td><td>1:23.456</td></tr>';
  }).join('');
  assert.deepEqual(parseStartingGrid(frame('1301', body), qatar)?.[0], ['1', '10', 'Driver 1', 'Team', '1:23.456']);
  assert.equal(parseStartingGrid(frame('1302', body), qatar), null);
  assert.equal(parseStartingGrid(frame('1301', body).replace('Starting Grid', 'Qualifying'), qatar), null);
});

test('distinguishes a pending official table from a malformed response', () => {
  assert.deepEqual(parseStartingGrid(frame('1301', '<tr><td colspan="4">No results available</td></tr>'), qatar), []);
  assert.equal(parseStartingGrid(frame('1301', '<tr><td colspan="4">Service unavailable</td></tr>'), qatar), null);
});

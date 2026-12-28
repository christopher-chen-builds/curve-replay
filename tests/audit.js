// Independent cross-check of the artifact against every named source cell.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compare} from '../src/model.js';

const page = readFileSync('dist/index.html', 'utf8');
const data = JSON.parse(page.match(/const records=(.*);\n/)[1]);
const expected = new Map();
for (const yr of [2023, 2024, 2025]) {
  const [header, ...lines] = readFileSync('data/raw/Treasury-' + yr + '.csv', 'utf8')
    .trim().replaceAll('"', '').split(/\r?\n/);
  const keys = header.split(',');
  for (const line of lines) {
    const fields = line.split(',');
    const [m, d, y] = fields[0].split('/');
    const values = ['3 Mo','6 Mo','1 Yr','2 Yr','3 Yr','5 Yr','7 Yr','10 Yr','20 Yr','30 Yr']
      .map(key => fields[keys.indexOf(key)]).map(s => s === '' ? null : Number(s.replace('.', '')));
    expected.set([y,m,d].join('-'), values);
  }
}
assert.equal(expected.size, 749);
assert.deepEqual(data, [...expected.keys()].sort().map(k => [k, ...expected.get(k)]));
for (const row of data) {
  assert(row.slice(1).every(n => n === null || n >= 300 && n <= 600), 'Explorer yield bounds');
  assert(row[8] - row[4] >= -120 && row[8] - row[4] <= 80, 'Spread bounds');
}
for (let i = 1; i < data.length; i++) {
  const a = expected.get(data[i-1][0]), b = expected.get(data[i][0]);
  assert.equal(compare(data[i-1], data[i]).change, b[7] - a[7] - (b[3] - a[3]));
}
console.log('Verified 7,490 artifact rates and 748 adjacent spread changes against source strings.');

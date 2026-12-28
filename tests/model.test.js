import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compare, advance, label, selection, rate, points} from '../src/model.js';

const row = (two, ten) => ['',0,0,0,two,0,0,0,ten];
const dates = ['2024-01-11', '2024-01-12', '2024-01-16'];
test('signed changes and inversion crossing', () => {
  const m = compare(row(426,398), row(414,396));
  assert.deepEqual([m.before,m.after,m.change,m.direction], [-28,-18,10,'Both yields fell']);
  const crossing = compare(row(410,400), row(400,410));
  assert.deepEqual([crossing.direction,crossing.move,crossing.change],
    ['Opposite directions','Steepened',20]);
  assert.equal(compare(row(400,410), row(410,400)).move, 'Flattened');
  assert.equal(compare(row(400,410), row(410,420)).move, 'Unchanged');
  assert.equal(points(0), '0 bp');
  assert.equal(rate(403), '4.03%');
});
test('missing values propagate', () => {
  assert.equal(compare(row(null,400),row(420,400)).change, null);
  assert.equal(compare(row(410,400),row(410,null)).move, 'Incomplete');
  assert.equal(rate(null), '—');
});
test('strict calendar links reject holidays, weekends, reversed dates and junk', () => {
  const parse = s => selection('#compare=' + s, dates);
  assert.deepEqual(parse(dates[0] + ',' + dates[2]), [0,2]);
  assert.deepEqual(parse(dates[2] + ',' + dates[2]), [2,2]);
  for (const d of ['2024-01-11','2024-01-13','2024-01-15','2024-01-16#','%00','<img>']) {
    assert.equal(parse(dates[1] + ',' + d), null);
  }
  assert.equal(label(dates[1]), 'Jan 12, 2024');
});
test('rolling, fixed and bounded scrubbing', () => {
  assert.deepEqual(advance(0,2,false,3), [1,2]);
  assert.deepEqual(advance(0,3,true,3), [0,2]);
  assert.deepEqual(advance(1,0,true,3), [1,1]);
  assert.deepEqual(advance(0,-1,false,3), [0,0]);
});

import {segments} from '../src/charts.js';
test('missing yields break paths instead of interpolating', () => {
  assert.equal(segments([1,null,3,4], i => i, v => v), 'M0.00 1.00M2.00 3.00L3.00 4.00');
});

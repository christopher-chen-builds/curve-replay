export const terms = ['3M', '6M', '1Y', '2Y', '3Y', '5Y', '7Y', '10Y', '20Y', '30Y'];
export const years = [0.25, 0.5, 1, 2, 3, 5, 7, 10, 20, 30];
export const examples = [
  ['2024-01-11', '2024-01-12'],
  ['2023-08-02', '2023-08-03'],
  ['2023-03-10', '2023-03-13']
];
export const diff = (b, a) => b == null || a == null ? null : b - a;
export const spread = row => diff(row[8], row[4]);
export const rate = n => n == null ? '—' : (n / 100).toFixed(2) + '%';
export const signed = n => n == null ? '—' : (n < 0 ? '−' : n > 0 ? '+' : '') + Math.abs(n);
export const points = n => n == null ? 'Unavailable' : signed(n) + ' bp';
export function label(date) {
  const [year, month, day] = date.split('-');
  const names = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  return names[Number(month) - 1] + ' ' + Number(day) + ', ' + year;
}

export function compare(a, b) {
  const short = diff(b[4], a[4]), long = diff(b[8], a[8]);
  const before = spread(a), after = spread(b), change = diff(after, before);
  const move = change == null ? 'Incomplete' : change > 0 ? 'Steepened'
    : change < 0 ? 'Flattened' : 'Unchanged';
  const direction = change == null ? 'Missing observation' : short * long < 0
    ? 'Opposite directions' : short === 0 && long === 0 ? 'Both steady'
    : short === 0 ? '2Y steady' : long === 0 ? '10Y steady'
    : long > 0 ? 'Both yields rose' : 'Both yields fell';
  return {short, long, before, after, change, move, direction};
}

export function selection(hash, dates) {
  const match = /^#compare=(\d{4}-\d\d-\d\d),(\d{4}-\d\d-\d\d)$/.exec(hash);
  if (!match) return null;
  const a = dates.indexOf(match[1]), b = dates.indexOf(match[2]);
  return a < 0 || b < a ? null : [a, b];
}

// A rolling baseline follows the cursor by one published observation.
export function advance(base, next, locked, count) {
  const end = Math.max(locked ? base : 0, Math.min(count - 1, next));
  return [locked ? base : Math.max(0, end - 1), end];
}

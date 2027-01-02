const $ = id => document.getElementById(id);
const dates = records.map(row => row[0]);
const last = dates.length - 1;
const pairs = examples.map(pair => pair.map(date => dates.indexOf(date)));
let [base,cursor] = pairs[0];
let revealed = false, timer = null;
const from = $('from'), to = $('to'), lock = $('lock'), scrub = $('scrub');
const story = $('story'), explorer = $('explorer');
const articles = [$('jan'), $('aug')];
for (const id of ['23','24','25']) {
  $('y'+id).href = document.querySelector('footer a').href.replace('2024', '20'+id);
}

function legend(node, a, b) {
  node.replaceChildren();
  for (const [name,cls] of b ? [[label(a[0]),'dashed'],[label(b[0]),'solid']] :
    [['Starting curve','solid'],['Next day hidden','unknown']]) {
    const span = document.createElement('span');
    span.textContent = name;
    span.className = cls;
    node.append(span);
  }
}

function plotStory() {
  articles.forEach((article,i) => {
    const [a,b] = pairs[i].map(index => records[index]);
    drawCurve(article.querySelector('svg.chart'), a, revealed ? b : null);
  });
}

function paintStory() {
  $('lead').textContent = revealed
    ? 'Each was its month’s biggest steepening. The 10-year still yielded less than the 2-year.'
    : 'The spread rose 10 basis points twice. Did the 2-year fall faster or the 10-year rise faster?';
  $('reveal').firstChild.textContent = revealed ? 'Start over ' : 'Reveal both days ';
  $('reveal').classList.toggle('primary', !revealed);
  $('reveal').querySelector('use').setAttribute('href', revealed ? '#again' : '#arrow');
  story.classList.toggle('revealed',revealed);
  articles.forEach((article,i) => {
    const [a,b] = pairs[i].map(index => records[index]);
    const m = compare(a,b);
    article.querySelector('h2').textContent = revealed ?
      ['The 2-year fell faster','The 10-year rose faster'][i] : ['First trading day','Second trading day'][i];
    legend(article.querySelector('.legend'),a,revealed ? b : null);
    article.querySelector('.outcome p').textContent = revealed ?
      ['2Y fell 12 bp and 10Y fell 2 bp.',
       '2Y rose 2 bp and 10Y rose 12 bp.'][i] :
      'Starting spread: ' + points(m.before);
    article.querySelector('.outcome span').textContent = revealed ?
      'Spread  ' + points(m.before) + ' → ' + points(m.after) : 'Next spread: ' + points(m.after);
    article.querySelector('.outcome button').hidden = !revealed;
  });
  plotStory();
}

function stop() {
  clearInterval(timer);
  timer = null;
  $('play').textContent = 'Play';
}
let feedbackRevision = 0;
function clearFeedback() {
  feedbackRevision++;
  $('error').hidden = $('invalid').hidden = $('fallback').hidden = true;
  $('notice').textContent = '';
}
function setHash(hash) {
  if (location.hash !== hash) history.replaceState(null, '', location.pathname + location.search + hash);
}
function render() {
  clearFeedback();
  const a = records[base], b = records[cursor], m = compare(a,b);
  from.value = a[0];
  to.value = b[0];
  scrub.value = cursor;
  $('lockNote').textContent = lock.checked
    ? 'Each step compares with ' + label(a[0]) + '.'
    : 'Each step compares with the previous trading day.';
  scrub.setAttribute('aria-valuetext', label(b[0]) + ', ' + points(m.after));
  const active = document.activeElement;
  $('prev').disabled = cursor <= (lock.checked ? base : 0);
  $('next').disabled = cursor === last;
  if (cursor === last) stop();
  $('play').disabled = cursor === last;
  // Keep keyboard navigation in the transport when an endpoint disables a button.
  if (active?.disabled && active.closest('.transport')) {
    const target = !$('prev').disabled ? $('prev') : !$('next').disabled ? $('next') : to;
    target.focus({preventScroll:true});
  }
  $('move').textContent = base === cursor ? 'Same observation' : m.move + ' · ' + m.direction;
  $('delta').textContent = points(m.change);
  $('current').textContent = label(b[0]) + '  ·  ' + points(m.after);
  $('reading').textContent = 'Spread ' + points(m.before) + ' → ' + points(m.after) + '. ' +
    (m.after == null ? 'Missing yield.' : m.after === 0 ? 'The two yields are equal.' :
      'The 10-year ended ' + Math.abs(m.after) + ' bp ' + (m.after < 0 ? 'below the 2-year (inverted).' : 'above the 2-year.'));
  if (cursor - base > 1) {
    $('reading').textContent += ' The total change spans ' + (cursor - base) + ' trading days.';
  }
  if (base === pairs[2][0] && cursor === pairs[2][1]) {
    $('reading').textContent += ' From Friday to Monday, the 2-year fell 57 bp and the 10-year fell 15 bp. This was the largest steepening in 748 consecutive comparisons.';
  }
  legend($('legend'), a,b);
  const tbody = document.querySelector('tbody');
  tbody.replaceChildren();
  terms.forEach((term,i) => {
    const tr = tbody.insertRow();
    const cell = document.createElement('th');
    cell.scope = 'row';
    cell.textContent = term;
    tr.append(cell);
    for (const value of [rate(a[i+1]), rate(b[i+1]), signed(diff(b[i+1],a[i+1]))]) {
      tr.insertCell().textContent = value;
    }
  });
  drawCurve($('curve'),a,b);
  drawHistory($('history'),base,cursor);
  setHash('#compare=' + a[0] + ',' + b[0]);
}
function view(pair, focus = false, fixed = true) {
  stop();
  clearFeedback();
  const comparing = Boolean(pair);
  story.hidden = comparing;
  explorer.hidden = !comparing;
  $('storyNav').setAttribute('aria-current',comparing ? 'false' : 'page');
  $('expNav').setAttribute('aria-current',comparing ? 'page' : 'false');
  if (comparing) {
    [base,cursor] = pair;
    lock.checked = fixed;
    render();
  } else {
    setHash('');
    paintStory();
  }
  if (focus) {
    const heading = $(comparing ? 'expTitle' : 'headline');
    heading.tabIndex = -1;
    heading.focus({preventScroll:true});
    scrollTo(0,0);
  }
}
function route() {
  const pair = selection(location.hash,dates);
  const invalid = location.hash && !pair;
  view(invalid ? pairs[0] : pair);
  $('invalid').hidden = !invalid;
}
function moveTo(index) {
  const beforeStart = lock.checked && index < base;
  [base,cursor] = advance(base,index,lock.checked,records.length);
  render();
  if (beforeStart) $('notice').textContent = 'Start locked. Unlock it to explore earlier dates.';
}
function start() {
  if (cursor >= last) return;
  timer = setInterval(() => moveTo(cursor+1),Number($('speed').value));
  $('play').textContent = 'Pause';
}
$('reveal').onclick = () => { revealed = !revealed; paintStory(); };
$('storyNav').onclick = () => view(null,true);
$('expNav').onclick = () => view([base,cursor],true,lock.checked);
document.querySelectorAll('[data-pair]').forEach(btn => {
  btn.onclick = () => view(pairs[Number(btn.dataset.pair)],true);
});
$('method').onclick = () => { stop(); document.querySelector('dialog').showModal(); };
$('close').onclick = () => document.querySelector('dialog').close();
$('reset').onclick = () => { $('speed').value = '1000'; view(pairs[0]); };
$('prev').onclick = () => { stop(); moveTo(cursor-1); };
$('next').onclick = () => { stop(); moveTo(cursor+1); };
$('play').onclick = () => timer ? stop() : start();
$('speed').onchange = () => { if (timer) { stop(); start(); } };
lock.onchange = () => { stop(); moveTo(cursor); };
scrub.max = last;
scrub.oninput = () => { stop(); moveTo(Number(scrub.value)); };
for (const field of [from,to]) {
  field.min = dates[0];
  field.max = dates[last];
  field.onfocus = stop;
  // A native date field emits intermediate changes for digits and arrow keys.
  // Wait for confirmation so a weekend does not trap the editor on Friday.
  let typing = false;
  const saved = () => dates[field === from ? base : cursor];
  field.onpointerdown = () => { typing = false; };
  field.onkeydown = event => {
    if (/^[0-9]$/.test(event.key) || ['Backspace','Delete','ArrowUp','ArrowDown'].includes(event.key)) typing = true;
    if (event.key === 'Escape' && typing) {
      typing = false;
      field.value = saved();
      clearFeedback();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      commitDate();
    }
  };
  field.onchange = () => { if (!typing) commitDate(); };
  field.onblur = () => { if (typing || field.value !== saved()) commitDate(); };
  function commitDate() {
    typing = false;
    stop();
    const index = dates.indexOf(field.value);
    const reversed = field === from ? index > cursor : lock.checked && index < base;
    if (index < 0 || reversed) {
      const attempted = field.value;
      field.value = saved();
      clearFeedback();
      const later = dates.findIndex(day => day > attempted);
      const withinRange = attempted > dates[0] && later > 0;
      $('error').textContent = reversed && index >= 0
        ? 'Start must be on or before the end. Change the other date first.'
        : withinRange
          ? 'No observation for ' + label(attempted) + '. Nearby dates are ' +
            label(dates[later-1]) + ' and ' + label(dates[later]) + '.'
          : 'No observation on that date. Choose a published trading day from Jan 3, 2023 through Dec 31, 2025.';
      $('error').hidden = false;
      return;
    }
    if (field === from) { lock.checked = true; base = index; render(); }
    else moveTo(index);
  }
}
const share = $('share');
share.onclick = async () => {
  if (share.hasAttribute('aria-disabled')) return;
  stop();
  const local = location.protocol === 'file:';
  const url = local ? location.hash : location.href;
  $('fallback').hidden = true;
  const revision = feedbackRevision;
  const focus = document.activeElement;
  share.setAttribute('aria-disabled','true');
  try {
    await navigator.clipboard.writeText(url);
    if (feedbackRevision !== revision) return;
    $('notice').textContent = local ? 'Comparison copied. Append it to the address of any copy of Curve Replay.' : 'Comparison link copied.';
  } catch {
    if (feedbackRevision !== revision) return;
    $('fallback').value = url;
    $('fallback').hidden = false;
    if (document.activeElement === focus) $('fallback').select();
    $('notice').textContent = 'Copy this comparison link.';
  } finally {
    share.removeAttribute('aria-disabled');
  }
};
window.addEventListener('hashchange',route);
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
const resizeCharts = new ResizeObserver(() => {
  if (story.hidden) { drawCurve($('curve'),records[base],records[cursor]); drawHistory($('history'),base,cursor); }
  else plotStory();
});
for (const svg of document.querySelectorAll('.chart, #history')) resizeCharts.observe(svg);
$('tableBox').open = !matchMedia('(max-width: 720px)').matches;
route();

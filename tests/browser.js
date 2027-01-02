import {chromium} from 'playwright-core';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import axe from 'axe-core';

const capture = process.argv.includes('--capture');
const file = resolve('dist/index.html');
const app = readFileSync(file);
const errors = [], requests = [];
const server = createServer((req,res) => {
  if (req.url !== '/curve-replay/') { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'});
  res.end(app);
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const url = origin + '/curve-replay/';
const disk = pathToFileURL(file).href;
const dims = [[1440,900,'desktop'],[390,844,'mobile'],[1200,630,'share'],[768,1024],[320,844],[520,844],[720,450]];
let browser;
async function pageFor(timezoneId, width=1440, height=900, mobile=false) {
  const context = await browser.newContext({timezoneId,isMobile:mobile,hasTouch:mobile,locale:'en-US',viewport:{width,height},reducedMotion:'reduce'});
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (['error','warning'].includes(msg.type())) errors.push(msg.text().slice(0,150)); });
  page.on('requestfailed', req => errors.push(req.failure().errorText));
  page.on('response', res => { if (!res.ok()) errors.push(String(res.status())); });
  await context.route('**/*', route => {
    const address = route.request().url().split('#')[0];
    if (address !== url && address !== disk) {
      errors.push('Unexpected request: ' + new URL(address).origin);
      return route.abort();
    }
    requests.push(address === url ? 'loopback' : 'disk');
    return route.continue();
  });
  return page;
}
async function layout(page, name) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const issues = await page.evaluate(() => {
    const bad = [];
    if (document.documentElement.scrollWidth > innerWidth) bad.push('page overflow');
    for (const el of document.querySelectorAll('button,input,select,svg.chart,svg#history,svg text,th,td')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.x < -1 || r.right > innerWidth + 1) bad.push(el.id || el.textContent);
      if (el.matches('svg.chart, svg#history') && !el.querySelector('path[d^="M"]')) bad.push('empty plot');
    }
    for (const plot of document.querySelectorAll('svg.chart')) {
      if (!plot.clientWidth) continue;
      const ticks = [...plot.querySelectorAll('text[text-anchor="end"]')].map(t => t.getBoundingClientRect());
      if (ticks.some((r,i) => i && r.top < ticks[i-1].bottom)) bad.push('yield labels overlap');
    }
    return bad;
  });
  assert.deepEqual(issues, [],name + ' at ' + page.viewportSize().width + 'px: ' + issues);
}
async function access(page, name) {
  await page.evaluate(axe.source);
  const result = await page.evaluate(async () => (await window.axe.run(document, {
    runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}
  })).violations.map(v => [v.id,v.nodes.map(n => n.target)]));
  assert.deepEqual(result,[],name + ' accessibility: ' + JSON.stringify(result));
  console.log(name, 'axe WCAG A/AA violations: 0');
}
try {
  browser = await chromium.launch(process.env.CHROME_PATH ?
    {executablePath: process.env.CHROME_PATH} : {channel:'chrome'});
  console.log('Chrome',browser.version(), 'axe',axe.version);
  const p = await pageFor('America/New_York');
  const click = selector => p.locator(selector).click();
  const value = id => p.locator('#'+id).inputValue();
  const txt = selector => p.locator(selector).innerText();
  const date = async (id,v) => { await p.fill('#'+id,v); await p.press('#'+id,'Tab'); };
  await p.goto(url);
  assert.doesNotMatch(await txt('#story'),/Jan 11|Aug 2,/);
  assert.equal(await p.locator('article strong').count(),2);
  await access(p,'Concealed');
  await p.focus('#reveal');
  await p.keyboard.press('Enter');
  assert.match(await txt('#story'),/Jan 11, 2024/);
  assert.match(await txt('#story'),/Aug 3, 2023/);
  assert.deepEqual(await p.locator('article .annotation').allTextContents(),['−12 bp','−2 bp','+2 bp','+12 bp']);
  await click('#reveal');
  assert.equal(await p.locator('article .prior').count(),0);
  await click('#reveal');
  await p.mouse.click(2,2);
  for (const [width,height,name] of dims) {
    await p.setViewportSize({width,height});
    await layout(p, 'Reveal');
    if (width === 390) await access(p,'Mobile reveal');
    if (name && capture) {
      await p.screenshot({path:'docs/'+name+'.png'});
      console.log('Captured',name,width,height);
    }
  }
  await click('#method');
  await access(p,'Method dialog');
  assert.equal(await p.locator('dialog a').count(),3);
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => document.activeElement.id),'method');
  await click('#method');
  await click('#close');
  await click('#aug button');
  assert.equal(await value('to'),'2023-08-03');
  await click('#storyNav');
  await click('#jan button');
  assert.equal(await value('from'),'2024-01-11');
  // Type individual digits so the browser emits partial date changes.
  await p.focus('#to');
  await p.keyboard.type('02292024');
  assert(await p.isHidden('#error'));
  assert(p.url().endsWith('2024-01-12'));
  await p.keyboard.press('Enter');
  assert.equal(await value('to'),'2024-02-29');
  assert(p.url().endsWith('2024-02-29'));
  assert.equal(await p.evaluate(() => document.activeElement.id),'to');
  await p.keyboard.press('Backspace');
  await p.keyboard.press('Escape');
  assert.equal(await value('to'),'2024-02-29');
  await click('#reset');
  await p.press('#prev','Space');
  assert.equal(await txt('#move'),'Same observation');
  assert.equal(await p.evaluate(() => document.activeElement.id),'next');
  await p.keyboard.press('Enter');
  assert.equal(await value('to'),'2024-01-12');
  await p.press('#scrub','Home');
  assert.equal(await value('to'),'2024-01-11');
  assert.match(await txt('#notice'),/Unlock/);
  await p.press('#scrub','ArrowRight');
  await click('#next');
  assert.equal(await value('to'),'2024-01-16');
  await click('#prev');
  assert.equal(await value('to'),'2024-01-12');
  await p.press('#scrub','ArrowRight');
  assert.equal(await value('to'),'2024-01-16');
  assert.equal(await value('from'),'2024-01-11');
  await click('#lock');
  assert.equal(await value('from'),'2024-01-12');
  await click('#storyNav');
  await click('#expNav');
  assert.equal(await p.isChecked('#lock'),false);
  await p.press('#scrub','Home');
  assert.equal(await value('to'),'2023-01-03');
  assert.equal(await txt('#delta'),'0 bp');
  for (const [start,end,delta,classification] of [
    ['2023-01-03','2023-01-04','−6 bp','Flattened · Both yields fell'],
    ['2023-02-10','2023-02-13','−4 bp','Flattened · Opposite directions'],
    ['2023-04-04','2023-04-05','0 bp','Unchanged · Both yields fell'],
    ['2023-12-29','2024-01-02','−3 bp','Flattened · Both yields rose'],
    ['2024-02-28','2024-02-29','−2 bp','Flattened · 2Y steady'],
    ['2024-08-26','2024-08-27','+9 bp','Steepened · Opposite directions'],
    ['2024-12-31','2025-01-02','−1 bp','Flattened · 2Y steady']
  ]) {
    await date('to',start);
    await p.press('#scrub','ArrowRight');
    assert.equal(await value('from'),start);
    assert.equal(await value('to'),end);
    assert.equal(await txt('#delta'),delta);
    assert.equal(await txt('#move'),classification);
    if (end === '2024-08-27') assert.match(await txt('#reading'),/two yields are equal/);
  }
  console.log('Typed leap day, focus, lock persistence, signed moves and both year transitions passed');
  await p.press('#scrub','End');
  assert.equal(await value('to'),'2025-12-31');
  assert(await p.isDisabled('#next'));
  await click('#reset');
  for (const outside of ['2023-01-02','2026-01-02']) {
    await date('to',outside);
    assert.equal(await value('to'),'2024-01-12');
    assert.match(await txt('#error'),/No observation/);
  }
  await date('to','2024-07-04');
  assert.match(await txt('#error'),/No observation/);
  assert.equal(await value('to'),'2024-01-12');
  await date('to','2024-01-13');
  assert.equal(await value('to'),'2024-01-12');
  await date('from','2024-01-16');
  assert.match(await txt('#error'),/before/);
  await date('to','2025-12-31');
  await date('from','2023-01-03');
  assert.equal(await txt('#delta'),'+132 bp');
  assert.match(await txt('#reading'),/total change spans 748 trading days/);
  assert.match(await txt('#move'),/Opposite directions/);
  await date('from','2024-09-03');
  await date('to','2024-09-04');
  assert.match(await txt('#reading'),/−4 bp → \+1 bp/);
  assert.equal(await txt('#delta'),'+5 bp');
  await date('to','2025-12-30');
  await p.selectOption('#speed','250');
  await click('#play');
  await p.waitForFunction(() => document.querySelector('#play').disabled);
  assert.equal(await value('to'),'2025-12-31');
  assert.equal(await txt('#play'),'Play');
  await click('#storyNav');
  await click('aside button');
  assert.equal(await txt('#delta'),'+42 bp');
  assert.equal(await txt('tbody tr:nth-child(4) td:last-child'),'−57');
  assert.match(await txt('#reading'),/largest steepening in 748/);
  await p.selectOption('#speed','500');
  await click('#play');
  await p.selectOption('#speed','250');
  await p.waitForFunction(() => document.querySelector('#to').value !== '2023-03-13');
  await click('#play');
  const paused = await value('to');
  await p.waitForTimeout(350);
  assert.equal(await value('to'),paused);
  assert.equal(await value('from'),'2023-03-10');
  await click('.examples [data-pair="1"]');
  await click('.examples [data-pair="0"]');
  await click('.examples [data-pair="2"]');
  await p.context().grantPermissions(['clipboard-write','clipboard-read'],{origin});
  await click('#share');
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()),url+'#compare=2023-03-10,2023-03-13');
  // A delayed clipboard rejection must not place an earlier comparison in the current UI.
  await p.evaluate(() => {
    let calls = 0;
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      writeText(){ calls++; window.clipboardCalls=calls; return new Promise((resolve,reject)=>{ window.failCopy=reject; }); }
    }});
  });
  await click('#share');
  await p.evaluate(() => document.querySelector('#share').click());
  assert.equal(await p.evaluate(() => window.clipboardCalls),1);
  await click('#next');
  await p.evaluate(() => window.failCopy(new Error('denied')));
  await p.waitForFunction(() => !document.querySelector('#share').hasAttribute('aria-disabled'));
  assert(await p.isHidden('#fallback'));
  assert.equal(await p.evaluate(() => document.activeElement.id),'next');
  await click('#prev');
  await p.reload();
  assert.equal(await txt('#delta'),'+42 bp');
  await click('#reset');
  for (const [width,height] of dims) {
    await p.setViewportSize({width,height});
    await layout(p,'Explorer');
    if (width === 1440) await access(p,'Explorer');
  }
  await click('summary');
  await click('summary');
  await click('#storyNav');
  await click('#expNav');
  assert.equal(await txt('#delta'),'+10 bp');
  await p.evaluate(() => { document.documentElement.style.zoom='200%'; });
  await p.setViewportSize({width:1440,height:900});
  await layout(p,'200% zoom');
  for (const id of ['curve','history']) {
    const size = await p.locator('#'+id).evaluate(svg => ({
      width:svg.clientWidth, plot:svg.viewBox.baseVal.width,
      text:svg.querySelector('text').getBoundingClientRect().height
    }));
    assert.equal(size.plot,size.width);
    assert(size.text >= 20, id + ' text must scale with zoom');
  }
  console.log('200% zoom scales maturity labels and spread history ticks');
  await p.evaluate(() => { document.documentElement.style.zoom=''; });
  await p.setViewportSize({width:390,height:844});
  await click('#storyNav');
  assert(await p.isHidden('#jan button'));
  await layout(p,'Phone concealed');
  await click('#reveal');
  await click('#jan button');
  await p.locator('#scrub').click({position:{x:280,y:12}});
  assert((await value('to')) > '2025-01-01');
  for (const bad of ['#compare=2024-01-12,2024-01-11','#compare=2024-01-13,2024-01-16','#wrong']) {
    await p.goto(url+bad);
    await p.waitForSelector('#invalid:visible');
    assert.equal(await value('from'),'2024-01-11');
  }
  console.log('Layouts, controls, trading dates, inversion crossing, share links and invalid input passed');
  await p.context().close();
  for (const zone of ['Pacific/Honolulu','Pacific/Kiritimati']) {
    const q = await pageFor(zone,390,844,true);
    await q.context().setOffline(true);
    await q.goto(disk);
    await q.tap('#reveal');
    const ticks = id => q.locator('#'+id+' .chart text[text-anchor="end"]').allTextContents();
    assert.deepEqual(await ticks('jan'), ['6.00','5.50','5.00','4.50','4.00','3.50']);
    assert.deepEqual(await ticks('jan'), await ticks('aug'));
    assert.match(await q.innerText('aside'),/largest daily steepening/);
    await q.tap('#jan button');
    assert.equal(await q.locator('#legend span').first().textContent(),'Jan 11, 2024');
    assert.equal(await q.locator('#current').innerText(),'Jan 12, 2024 · −18 bp');
    // Calendar arrows may pass through unpublished dates without changing the chart.
    await q.focus('#to');
    await q.keyboard.press('ArrowRight');
    for (const day of ['13','14','15','16']) {
      await q.keyboard.press('ArrowUp');
      assert.equal(await q.inputValue('#to'),'2024-01-'+day);
      assert(await q.isHidden('#error'));
      assert(q.url().endsWith('2024-01-12'));
    }
    await q.keyboard.press('Enter');
    assert.equal(await q.innerText('#delta'),'+13 bp');
    assert.match(await q.innerText('#reading'),/total change spans 2 trading days/);
    await q.fill('#to','2024-01-15');
    assert.match(await q.innerText('#error'),/Jan 15, 2024.*Jan 12, 2024.*Jan 16, 2024/);
    assert.equal(await q.inputValue('#to'),'2024-01-16');
    await q.tap('.examples [data-pair="1"]');
    assert(q.url().endsWith('2023-08-02,2023-08-03'));
    assert.equal(await q.innerText('#delta'),'+10 bp');
    await q.tap('.examples [data-pair="2"]');
    assert.equal(await q.innerText('#delta'),'+42 bp');
    assert.doesNotMatch(await q.innerText('#reading'),/total change spans/);
    await q.tap('#reset');
    await q.tap('#next');
    assert.equal(await q.inputValue('#to'),'2024-01-16');
    const session = await q.context().newCDPSession(q);
    await session.send('Emulation.setPageScaleFactor',{pageScaleFactor:2});
    await q.waitForFunction(() => visualViewport.scale === 2);
    const heights = await q.evaluate(() => ['curve','history'].map(id =>
      document.querySelector('#'+id+' text').getBoundingClientRect().height * visualViewport.scale));
    assert(heights.every(h => h >= 20), 'Magnified chart labels must stay readable');
    await session.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});
    await session.detach();
    console.log('Offline touch presets, shared axes, calendar draft, holiday rejection and 2× pinch passed');
    await layout(q,'Offline phone');
    await q.evaluate(() => Object.defineProperty(navigator, 'clipboard', {value:undefined}));
    await q.click('#share');
    assert.equal(await q.inputValue('#fallback'),'#compare=2024-01-11,2024-01-16');
    await q.context().close();
    console.log('Cold offline file and date labels passed in',zone);
  }
  assert.deepEqual(errors,[]);
  console.log('Only local document requests:',requests,'No warnings, console errors or request failures.');
} finally {
  await browser?.close();
  server.close();
}

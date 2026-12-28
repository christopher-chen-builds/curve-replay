function svgNode(svg, tag, attrs, content) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k,v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (content !== undefined) node.textContent = content;
  svg.append(node);
  return node;
}

function plotArea(svg, height, description) {
  const width = Math.round(svg.getBoundingClientRect().width);
  svg.replaceChildren();
  svg.setAttribute('aria-label', description);
  svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
  const line = (x1,y1,x2,y2,cls) => svgNode(svg, 'line', {x1,y1,x2,y2,class:cls});
  const dot = (cx,cy,r,cls) => svgNode(svg,'circle',{cx,cy,r,class:cls});
  const text = (x,y,value,cls='',anchor='middle') =>
    svgNode(svg,'text',{x,y,class:cls,'text-anchor':anchor},value);
  return {width, line, dot, text};
}

export function segments(values, x, y) {
  let path = '', pen = 'M';
  values.forEach((v,i) => {
    if (v == null) { pen = 'M'; return; }
    path += pen + x(i).toFixed(2) + ' ' + y(v).toFixed(2);
    pen = 'L';
  });
  return path;
}

export function drawCurve(svg, a, b) {
  const old = a.slice(1), now = b?.slice(1);
  const all = old.concat(now || []).filter(v => v != null);
  const description = (b ? label(a[0]) + ' to ' + label(b[0]) : 'Starting yields') + '. ' +
    terms.map((t,i) => t + ' ' + rate(old[i]) + (b ? ' to ' + rate(now[i]) : '')).join(', ');
  const height = Math.round(svg.getBoundingClientRect().height);
  const {width:w, line, dot, text} = plotArea(svg, height, description);
  if (!all.length) { text(w/2,height/2,'No yields available'); return; }
  const narrow = w < 475;
  const left = narrow ? 39 : 49, right = w - 15, bottom = height - 30;
  const x = i => left + (right-left) * Math.log(years[i]/years[0]) / Math.log(120);
  // Fixed explorer bounds keep the same yield at the same height during playback.
  const replay = svg.id === 'curve';
  const step = replay ? 50 : Math.ceil((Math.max(...all)-Math.min(...all)) / 4 / 25) * 25 || 25;
  const max = replay ? 600 : Math.ceil(Math.max(...all)/step)*step;
  const min = replay ? 300 : Math.floor(Math.min(...all)/step)*step;
  const y = v => 14 + (max-v) * (bottom-14-(narrow ? 40 : 52)) / Math.max(step,max-min);
  for (let v = max; v >= min; v -= step) {
    line(left,y(v),right,y(v),'grid');
    text(left-9,y(v)+4,(v/100).toFixed(2),'','end');
  }
  line(left,bottom,right,bottom,'axis');
  terms.forEach((term,i) => {
    const hide = narrow && [4,6,8].includes(i);
    line(x(i),bottom,x(i),bottom+4,'axis');
    if (!hide) text(x(i),bottom+20,term,i===3 || i===7 ? 'key' : '');
  });
  function trace(values,cls) {
    svgNode(svg,'path',{d:segments(values,x,y),class:'series ' + cls});
    values.forEach((v,i) => {
      if (v != null) dot(x(i),y(v), i===3 || i===7 ? 4.7 : 3.2,cls);
    });
  }
  trace(old, b ? 'prior' : 'first');
  if (b) trace(now, 'later');
  for (const i of [3,7]) {
    const v = b ? now[i] : old[i];
    if (v == null) continue;
    const cx = x(i), cy = y(v);
    const top = Math.max(cy, old[i] == null ? cy : y(old[i]));
    const ty = Math.min(bottom-12, top+(narrow ? 30 : 40));
    line(cx, top+7, cx, ty-15,'leader');
    text(cx,ty,b ? points(diff(v,old[i])) : rate(v),'annotation');
    if (b) dot(cx,cy,5.2,'later');
  }
}

function drawHistory(svg, base, cursor) {
  const values = records.map(spread);
  const available = values.filter(v => v != null);
  const h = 105;
  const {width:w,line,dot,text} = plotArea(svg,h,
    '10Y minus 2Y, in basis points across 749 observations. ' + label(dates[cursor]) + ', ' +
    points(values[cursor]) + '. Range ' + points(Math.min(...available)) + ' to ' + points(Math.max(...available)) + '.');
  const x = i => 8 + i * (w-16)/(values.length-1);
  const y = v => 9 + (80-v) * (h-18)/200;
  for (const v of [50,0,-100]) {
    line(8,y(v),w-8,y(v),v ? 'grid' : 'zero');
    text(8,y(v)-4,signed(v),'tick','start');
  }
  svgNode(svg,'path',{d:segments(values,x,y),class:'trend'});
  line(x(base),2,x(base),h,'baseline');
  line(x(cursor),2,x(cursor),h,'cursor');
  if (values[cursor] != null) dot(x(cursor), y(values[cursor]),4,'later');
}

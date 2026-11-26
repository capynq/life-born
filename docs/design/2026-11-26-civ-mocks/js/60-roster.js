/* Section 2: the roster of every civilisation, in three placements, with click-to-fly and announcements. */
function rosterOrder() {
  const trouble = (c) => (PATTERNS[c.pattern].cls === 'bad' ? 1 : 0);
  return CIVS.slice().sort((a, b) => (a.ended - b.ended) || (b.lights - a.lights) || (trouble(b) - trouble(a)));
}

function rosterRow(c, layout, onPick) {
  const b = el('button', 'row' + (c.ended ? ' ended' : '') + (c.id === 'mizishi' ? ' big' : ''));
  b.type = 'button';
  b.style.setProperty('--hue', c.ended ? 'var(--ended)' : c.css);
  b.dataset.civ = c.id;
  b.setAttribute('aria-label', c.name + ', ' + STAGES[c.stage].name + ', ' + c.note);
  const em = emblem(c, layout === 'top' ? 2 : 3);
  em.style.imageRendering = 'pixelated';
  const mid = el('div');
  mid.style.minWidth = '0';
  const nm = el('div', 'name', c.name.replace('The ', ''));
  mid.append(nm);
  if (layout !== 'top') {
    const meta = el('div', 'meta');
    meta.append(icon(STAGES[c.stage].key, 2, c.ended), el('span', '', STAGES[c.stage].name));
    mid.append(meta);
  }
  const right = el('div');
  right.style.display = 'grid';
  right.style.justifyItems = 'end';
  right.style.gap = '3px';
  if (layout === 'top') {
    const meta = el('div', 'meta');
    meta.append(icon(STAGES[c.stage].key, 1, c.ended), el('span', 'num', c.ended ? 'peak ' + c.peak : c.lights + '★'));
    nm.after(meta);
    mid.style.display = 'grid';
    b.style.gridTemplateColumns = 'auto auto';
    b.append(em, mid);
    const bad = PATTERNS[c.pattern].cls;
    if (bad === 'bad' || bad === 'new' || c.pattern === 'golden') {
      const bd = badge(c.pattern);
      mid.append(bd);
    }
  } else {
    const spark = sparkline(c.series, 44, 14, c.ended ? [120, 124, 136] : c.rgb, c.peak);
    spark.style.width = '66px';
    spark.style.height = '21px';
    const cnt = el('span', 'meta num', c.ended ? 'peak ' + c.peak + '★' : c.lights + '★');
    const top = el('div');
    top.style.display = 'flex'; top.style.gap = '6px'; top.style.alignItems = 'center';
    top.append(spark, cnt);
    right.append(top, badge(c.pattern));
    b.append(em, mid, right);
  }
  b.addEventListener('click', () => onPick(c, b));
  return b;
}

function initRoster() {
  const frame = document.getElementById('rosterFrame');
  const bg = document.getElementById('rosterBg');
  const ctx = bg.getContext('2d');
  bg.width = 320; bg.height = 180;
  const host = el('div', 'roster hud-panel');
  frame.append(host);
  const fly = el('div', 'flylabel');
  fly.hidden = true;
  frame.append(fly);
  let target = null;
  const ann = el('div', 'announce');
  ann.hidden = true;
  frame.append(ann);
  let layout = 'left', open = true, selected = null;
  function pick(c, b) {
    selected = c.id;
    host.querySelectorAll('.row').forEach((r) => r.classList.toggle('sel', r.dataset.civ === c.id));
    const p = (FIND.places || {})[c.id] || [160, 100];
    const x = (p[0] / 320) * 100, y = ((p[1] - 10) / 180) * 100;
    target = { x: p[0], y: p[1] - 10, rgb: c.ended ? [141, 155, 180] : c.rgb };
    fly.textContent = (c.ended ? 'To the ruins of ' : 'Flying to ') + c.name.replace('The ', 'the ') + ' →';
    fly.style.left = 'calc(' + x + '% + 28px)'; fly.style.top = 'calc(' + y + '% - 12px)';
    fly.hidden = false;
  }
  function build() {
    host.className = 'roster hud-panel roster-' + layout;
    host.innerHTML = '';
    const order = rosterOrder();
    const head = el('div', 'head');
    const troubled = CIVS.filter((c) => PATTERNS[c.pattern].cls === 'bad').length;
    head.append(el('span', '', 'Civilisations'), el('span', 'count num', CIVS.filter((c) => !c.ended).length + ' alive · ' + troubled + ' in trouble'));
    if (layout === 'top') {
      order.forEach((c) => host.append(rosterRow(c, 'top', pick)));
    } else if (layout === 'left') {
      host.append(head);
      order.forEach((c) => host.append(rosterRow(c, 'left', pick)));
    } else {
      const tgl = el('button', 'btn', open ? 'Hide ▾' : 'Show ▴');
      tgl.type = 'button';
      tgl.id = 'drawerToggle';
      tgl.addEventListener('click', () => { open = !open; build(); });
      head.append(tgl);
      host.append(head);
      if (open) {
        const grid = el('div', 'grid');
        order.forEach((c) => grid.append(rosterRow(c, 'left', pick)));
        host.append(grid);
      }
    }
    if (selected) host.querySelectorAll('.row').forEach((r) => r.classList.toggle('sel', r.dataset.civ === selected));
    placeAnn();
  }
  function placeAnn() {
    ann.style.left = layout === 'left' ? '292px' : '50%';
    ann.style.transform = layout === 'left' ? 'none' : 'translateX(-50%)';
    ann.style.top = layout === 'top' ? '104px' : '12px';
    ann.style.bottom = 'auto';
  }
  let annTimer = 0;
  function announce(c, title, text) {
    ann.innerHTML = '';
    ann.style.setProperty('--hue', c.css);
    const em = emblem(c, 3);
    const t = el('div');
    t.append(el('b', '', title), el('div', '', text));
    ann.append(em, t);
    ann.hidden = false;
    host.querySelectorAll('.row').forEach((r) => { r.classList.remove('flash'); if (r.dataset.civ === c.id) { void r.offsetWidth; r.classList.add('flash'); } });
    clearTimeout(annTimer);
    annTimer = setTimeout(() => (ann.hidden = true), 5200);
  }
  wireOptions(document.getElementById('rosterOpts'), (v) => { layout = v; build(); });
  document.getElementById('annNew').addEventListener('click', () => announce(CIV.nynolan, 'A new civilisation', 'Minds have risen on Zaka c: the Nynolan'));
  document.getElementById('annDyn').addEventListener('click', () => announce(CIV.mizishi, 'A dynasty', 'The Mizishi hold 34 stars, the most in the universe'));
  document.getElementById('annBrink').addEventListener('click', () => announce(CIV.kelaish, 'At the brink', 'The Kelaish face the filter: their power could end them'));
  build();
  animate(frame, (dt, time) => {
    const src = document.getElementById('uniCanvas');
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--space').trim() || 'black';
    ctx.fillRect(0, 0, 320, 180);
    if (src.width) ctx.drawImage(src, 0, 10, 320, 180, 0, 0, 320, 180);
    if (target) {
      const k = 9 + Math.round(Math.sin(time * 4) * 1.5);
      ctx.fillStyle = css(target.rgb);
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const cx = Math.round(target.x + sx * k), cy = Math.round(target.y + sy * k);
        ctx.fillRect(Math.min(cx, cx - sx * 3), cy, 4, 1);
        ctx.fillRect(cx, Math.min(cy, cy - sy * 3), 1, 4);
      }
    }
  });
}

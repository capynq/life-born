/* Section 1: the universe and a galaxy with civilisations made loud. */
const FIND = { mode: 'A', civView: false };

function spaceBase(w, h, seed, galaxies, dimK) {
  const r = rng(seed);
  const px = { w, h, d: new Float32Array(w * h * 3) };
  const add = (x, y, c, a) => {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 3;
    px.d[i] += c[0] * a; px.d[i + 1] += c[1] * a; px.d[i + 2] += c[2] * a;
  };
  for (let i = 0; i < w * h; i++) { px.d[i * 3] = 5; px.d[i * 3 + 1] = 6; px.d[i * 3 + 2] = 11; }
  for (let i = 0; i < (w * h) / 160; i++) {
    const c = r() < 0.5 ? [90, 100, 150] : [150, 110, 70];
    add(r() * w, r() * h, c, 0.6 + r() * 0.4);
  }
  for (const g of galaxies) {
    for (let y = Math.floor(g.y - g.r * 1.3); y < g.y + g.r * 1.3; y++) {
      for (let x = Math.floor(g.x - g.r * 1.3); x < g.x + g.r * 1.3; x++) {
        const dx = (x - g.x) / g.r, dy = (y - g.y) / (g.r * (g.flat || 0.8));
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < 1.3) {
          const a = Math.exp(-d * d * 3) * (g.bright || 1);
          add(x, y, [190, 95, 40], a * 0.55);
          if (a > 0.5) add(x, y, [255, 210, 140], (a - 0.5) * 0.9);
        }
      }
    }
    const n = g.stars || g.r * g.r * 0.9;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const arm = g.spiral ? Math.floor(r() * 2) * Math.PI : 0;
      const rad = Math.pow(r(), 0.75) * g.r * 1.15;
      const ang = g.spiral ? arm + rad * 0.09 + (r() - 0.5) * 0.9 : a;
      const x = g.x + Math.cos(ang) * rad, y = g.y + Math.sin(ang) * rad * (g.flat || 0.8);
      const hot = r();
      const c = hot < 0.15 ? [255, 255, 240] : hot < 0.6 ? [255, 214, 120] : [255, 150, 70];
      add(x, y, c, 0.5 + r() * 0.5);
      if (hot < 0.05) { add(x + 1, y, c, 0.4); add(x, y + 1, c, 0.4); }
    }
  }
  return function blit(target, dim) {
    const d = target.d, k = dim ? dimK : 1;
    for (let i = 0, j = 0; i < w * h * 3; i += 3, j += 4) {
      d[j] = Math.min(255, px.d[i] * k + (dim ? 4 : 0)); d[j + 1] = Math.min(255, px.d[i + 1] * k + (dim ? 5 : 0)); d[j + 2] = Math.min(255, px.d[i + 2] * k + (dim ? 10 : 0)); d[j + 3] = 255;
    }
  };
}

function initUniverse() {
  const W = 320, H = 200;
  const canvas = document.getElementById('uniCanvas');
  const layer = document.getElementById('uniLayer');
  const px = new Px(canvas, W, H);
  const gals = [
    { x: 78, y: 62, r: 30, flat: 0.7, spiral: true },
    { x: 238, y: 52, r: 24, flat: 0.8, spiral: true },
    { x: 150, y: 146, r: 18, flat: 0.9 },
    { x: 268, y: 152, r: 15, flat: 0.8 },
    { x: 44, y: 158, r: 14, flat: 0.9 },
    { x: 186, y: 88, r: 11, flat: 0.9 },
    { x: 130, y: 26, r: 9, flat: 1 },
  ];
  const blit = spaceBase(W, H, 7, gals, 0.32);
  const r = rng(99);
  const place = {
    mizishi: [gals[0].x - 9, gals[0].y - 5, 15],
    ulvari: [gals[0].x + 14, gals[0].y + 9, 8],
    nolithi: [gals[1].x + 2, gals[1].y + 2, 12],
    kelaish: [gals[2].x + 4, gals[2].y - 2, 0],
    orvesi: [gals[3].x - 3, gals[3].y + 1, 0],
    nynolan: [gals[4].x + 2, gals[4].y - 1, 0],
    gamalo: [gals[5].x, gals[5].y, 7],
  };
  const civs = CIVS.map((c) => {
    const [cx, cy, spread] = place[c.id];
    const n = Math.max(1, c.ended ? c.peak : c.lights);
    const points = [{ x: cx, y: cy, s: n === 1 ? 4.8 : 3.4 }];
    for (let i = 1; i < n; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * spread;
      points.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * 0.8, s: 2.6 });
    }
    FIND.places = FIND.places || {};
    FIND.places[c.id] = [cx, cy];
    return { civ: c, rgb: c.rgb, ended: c.ended, points, cx, cy, spread };
  });
  const terr = territory(W, H, civs, 0.55);
  const banners = civs.map((t) => {
    const b = bannerEl(t.civ, { small: true, warn: t.civ.pattern === 'war' || t.civ.pattern === 'brink' });
    placeBanner(b, t.cx, t.cy - Math.max(6, t.spread * 0.8) - 3, W, H);
    layer.append(b);
    return b;
  });
  const ships = [];
  for (let i = 0; i < 6; i++) {
    const t = civs[i % 2 === 0 ? 0 : 2];
    const a = t.points[(i * 3) % t.points.length], b = t.points[(i * 5 + 2) % t.points.length];
    ships.push({ a, b, p: r() });
  }
  animate(canvas, (dt, time) => {
    blit(px, FIND.civView);
    const mode = FIND.mode;
    if (mode !== 'C') paintTerritory(px, terr, civs, mode, time, FIND.civView);
    else {
      civs.forEach((t) => {
        if (t.ended) { px.set(t.cx, t.cy, [150, 150, 164]); return; }
        beacon(px, t.cx, t.cy, 3 + Math.sqrt(t.civ.lights) * 0.9, t.rgb, time + t.civ.index * 0.3);
      });
      paintTerritory(px, { owner: terr.owner.map((o, i) => (terr.contact[i] ? o : -1)), contact: terr.contact }, civs, 'A', time, true);
    }
    civs.forEach((t) => {
      if (t.ended) return;
      drawIconPx(px, ICONS.cap, Math.round(t.cx) - 2, Math.round(t.cy) - 5, null);
      px.set(t.cx, t.cy, [255, 255, 255]); px.set(t.cx + 1, t.cy, [255, 255, 255]); px.set(t.cx, t.cy + 1, [255, 255, 255]);
    });
    if (mode !== 'C') {
      for (const s of ships) {
        s.p += dt * 0.25;
        if (s.p > 1) s.p -= 1;
        const x = s.a.x + (s.b.x - s.a.x) * s.p, y = s.a.y + (s.b.y - s.a.y) * s.p;
        px.set(x, y, [255, 255, 255]);
      }
    }
    px.put();
    banners.forEach((b) => (b.hidden = false));
  });
}

function initGalaxyGrowth() {
  const W = 320, H = 200;
  const canvas = document.getElementById('galCanvas');
  const layer = document.getElementById('galLayer');
  const slider = document.getElementById('growT');
  const out = document.getElementById('growOut');
  const log = document.getElementById('growLog');
  const playBtn = document.getElementById('growPlay');
  const px = new Px(canvas, W, H);
  const gal = { x: 160, y: 100, r: 120, flat: 0.62, spiral: true, stars: 2200, bright: 0.7 };
  const blit = spaceBase(W, H, 21, [gal], 0.3);
  const r = rng(5);
  const stars = [];
  for (let i = 0; i < 250; i++) {
    const arm = Math.floor(r() * 2) * Math.PI;
    const rad = 12 + Math.pow(r(), 0.8) * 120;
    const ang = arm + rad * 0.034 + (r() - 0.5) * 0.7;
    const x = gal.x + Math.cos(ang) * rad, y = gal.y + Math.sin(ang) * rad * 0.62;
    if (x < 3 || y < 3 || x > W - 4 || y > H - 4) continue;
    const hot = r();
    stars.push({ x, y, c: hot < 0.15 ? [255, 255, 240] : hot < 0.6 ? [255, 214, 120] : [255, 150, 70], big: hot < 0.06 });
  }
  const nearest = (x, y) => stars.reduce((b, s, i) => (Math.hypot(s.x - x, s.y - y) < Math.hypot(stars[b].x - x, stars[b].y - y) ? i : b), 0);
  function axis(from, to) {
    const dx = stars[to].x - stars[from].x, dy = stars[to].y - stars[from].y, L = Math.hypot(dx, dy);
    return { ux: dx / L, uy: dy / L, ox: stars[from].x, oy: stars[from].y };
  }
  const projOf = (ax, i) => (stars[i].x - ax.ox) * ax.ux + (stars[i].y - ax.oy) * ax.uy;
  const latOf = (ax, i) => -(stars[i].x - ax.ox) * ax.uy + (stars[i].y - ax.oy) * ax.ux;
  function growOrder(start, count, toward) {
    const ax = axis(start, toward);
    const score = (i) => { const p = projOf(ax, i), l = latOf(ax, i); return Math.hypot(p * (p > 0 ? 0.42 : 0.9), l * 1.6); };
    return stars.map((_, i) => i).sort((a, b) => score(a) - score(b)).slice(0, count);
  }
  const nolCap = nearest(128, 120);
  const mizCap = nearest(196, 88);
  const nolOrder = growOrder(nolCap, 40, mizCap);
  const mizOrder = growOrder(mizCap, 26, nolCap);
  const nolAxis = axis(nolCap, mizCap);
  const nolithi = CIV.nolithi, mizishi = CIV.mizishi;
  const sarethi = { name: 'The Sarethi', hue: 252, seed: 91, stage: 4, lights: 0, rgb: civInk(252), index: 9 };
  sarethi.css = css(sarethi.rgb);
  const T_BREAK = 0.56, T_MIZ = 0.3;
  const nolCount = (t) => 1 + 39 * Math.pow(t, 1.25);
  const mizCount = (t) => (t < T_MIZ ? 0 : 1 + 25 * Math.pow((t - T_MIZ) / (1 - T_MIZ), 1.1));
  const isBreak = (i) => projOf(nolAxis, i) < -6;
  const breakSet = nolOrder.filter(isBreak);
  const pivot = breakSet.length ? breakSet.reduce((b, i) => (projOf(nolAxis, i) < projOf(nolAxis, b) ? i : b), breakSet[0]) : nolCap;
  function stateAt(t) {
    const nN = nolCount(t), nM = mizCount(t);
    const nol = [], sar = [], miz = [];
    const ships = [];
    const share = (k, n) => clamp((n - k) / 6, 0.15, 1);
    nolOrder.slice(0, Math.floor(nN)).forEach((i, k) => {
      const p = { x: stars[i].x, y: stars[i].y, s: 2.8 + 3.2 * share(k, nN), i };
      if (t >= T_BREAK && i !== nolCap && isBreak(i)) sar.push(p); else nol.push(p);
    });
    mizOrder.slice(0, Math.floor(nM)).forEach((i, k) => miz.push({ x: stars[i].x, y: stars[i].y, s: 2.8 + 3.2 * share(k, nM), i }));
    const fly = (order, n, list) => {
      const next = order[Math.floor(n)];
      if (next === undefined || !list.length) return;
      const from = list.reduce((b, p) => (Math.hypot(p.x - stars[next].x, p.y - stars[next].y) < Math.hypot(b.x - stars[next].x, b.y - stars[next].y) ? p : b), list[0]);
      ships.push({ from, to: stars[next], p: n - Math.floor(n) });
    };
    fly(nolOrder, nN, nol.length ? nol : sar);
    if (nM >= 1) fly(mizOrder, nM, miz);
    const civs = [{ civ: nolithi, rgb: nolithi.rgb, points: nol, team: 0 }];
    if (sar.length) civs.push({ civ: sarethi, rgb: sarethi.rgb, points: sar, team: 0 });
    if (miz.length) civs.push({ civ: mizishi, rgb: mizishi.rgb, points: miz });
    return { civs, ships, nN, nM };
  }
  let tContact = 1;
  for (let t = T_MIZ; t <= 1; t += 0.01) {
    const s = stateAt(t);
    const terr = territory(W, H, s.civs, 0.5);
    if (terr.contact.some((v) => v)) { tContact = t; break; }
  }
  const myr = (t) => Math.round(t * 200);
  const events = [
    { t: 0, ic: 'leap', txt: 'The leap: the Nolithi leave their home world' },
    { t: T_MIZ, ic: 'stars', txt: 'The Mizishi settle their first other star' },
    { t: Math.pow(9 / 39, 1 / 1.25), ic: 'golden', txt: 'Ten stars: a golden age begins' },
    { t: T_BREAK, ic: 'uprising', txt: 'Breakaway: the Sarethi split from the Nolithi' },
    { t: tContact, ic: 'contact', txt: 'Contact: the Nolithi meet the Mizishi' },
    { t: 1, ic: 'crown', txt: 'Forty stars settled from the Nolithi home: a dynasty' },
  ];
  log.innerHTML = '';
  const rows = events.map((e) => {
    const d = el('div');
    d.append(el('span', 'yr', myr(e.t) + ' Myr'), icon(e.ic, 2), el('span', '', e.txt));
    log.append(d);
    return d;
  });
  const bNol = bannerEl(nolithi, { small: false });
  const bSar = bannerEl(sarethi, { small: true });
  const bMiz = bannerEl(mizishi, { small: true });
  const contactTag = el('div', 'banner small warn', 'Contact');
  contactTag.style.setProperty('--hue', 'var(--alarm)');
  layer.append(bNol, bSar, bMiz, contactTag);
  let t = Number(slider.value) / 1000;
  let playing = false;
  function render(time) {
    const s = stateAt(t);
    blit(px, FIND.civView);
    for (const st of stars) {
      const c = FIND.civView ? scale(st.c, 0.35) : st.c;
      px.set(st.x, st.y, c);
      if (st.big && !FIND.civView) { px.blend(st.x + 1, st.y, c, 0.5); px.blend(st.x, st.y + 1, c, 0.5); }
    }
    const terr = territory(W, H, s.civs, 0.5);
    if (FIND.mode !== 'C') paintTerritory(px, terr, s.civs, FIND.mode, time, FIND.civView);
    else paintTerritory(px, { owner: terr.owner.map((o, i) => (terr.contact[i] ? o : -1)), contact: terr.contact }, s.civs, 'A', time, true);
    for (const c of s.civs) {
      const line = mix(c.rgb, [255, 255, 255], 0.2);
      if (FIND.mode !== 'C') for (const [a, b] of mst(c.points)) px.line(c.points[a].x, c.points[a].y, c.points[b].x, c.points[b].y, line, 2, 0.75);
      for (const p of c.points) { px.set(p.x, p.y, [255, 255, 255]); }
      if (FIND.mode === 'C') beacon(px, c.points[0].x, c.points[0].y, 3 + Math.sqrt(c.points.length), c.rgb, time);
    }
    for (const sh of s.ships) {
      const x = sh.from.x + (sh.to.x - sh.from.x) * sh.p, y = sh.from.y + (sh.to.y - sh.from.y) * sh.p;
      px.line(sh.from.x, sh.from.y, x, y, [255, 255, 255], 1, 0.35);
      px.set(x, y, [255, 255, 255]);
      px.set(x + 1, y, [255, 210, 140]);
      px.set(sh.to.x, sh.to.y, (Math.floor(time * 4) % 2) ? [255, 255, 255] : [159, 224, 230]);
    }
    const cap = stars[nolCap];
    drawIconPx(px, ICONS.cap, Math.round(cap.x) - 2, Math.round(cap.y) - 5, null);
    const sar = s.civs.find((c) => c.civ === sarethi);
    const miz = s.civs.find((c) => c.civ === mizishi);
    if (sar) {
      const c0 = sar.points.reduce((b, p) => (Math.hypot(p.x - stars[pivot].x, p.y - stars[pivot].y) < Math.hypot(b.x - stars[pivot].x, b.y - stars[pivot].y) ? p : b), sar.points[0]);
      px.line(cap.x, cap.y, c0.x, c0.y, sarethi.rgb, 1, 0.6);
      drawIconPx(px, ICONS.cap, Math.round(c0.x) - 2, Math.round(c0.y) - 5, sarethi.rgb);
      placeBanner(bSar, c0.x, c0.y + 17, W, H);
      bSar.querySelector('.sub').textContent = sar.points.length + '★ · broke away';
    }
    if (miz) {
      const m0 = miz.points[0];
      drawIconPx(px, ICONS.cap, Math.round(m0.x) - 2, Math.round(m0.y) - 5, null);
      placeBanner(bMiz, m0.x, m0.y - 9, W, H);
      bMiz.querySelector('.sub').textContent = miz.points.length + '★';
    }
    bSar.hidden = !sar; bMiz.hidden = !miz;
    let cx = 0, cy = 0, cn = 0;
    for (let i = 0; i < W * H; i++) if (terr.contact[i]) { cx += i % W; cy += (i / W) | 0; cn++; }
    contactTag.hidden = cn === 0;
    if (cn) placeBanner(contactTag, cx / cn, cy / cn - 5, W, H);
    placeBanner(bNol, cap.x, cap.y - 9, W, H);
    bNol.querySelector('.sub').textContent = s.civs[0].points.length + '★';
    px.put();
    out.textContent = myr(t) + ' Myr · ' + s.civs[0].points.length + ' Nolithi' + (s.civs.find((c) => c.civ === sarethi) ? ' + ' + s.civs.find((c) => c.civ === sarethi).points.length + ' Sarethi' : '') + ' stars';
    events.forEach((e, k) => rows[k].classList.toggle('on', t >= e.t - 0.001));
  }
  slider.addEventListener('input', () => { t = Number(slider.value) / 1000; playing = false; playBtn.setAttribute('aria-pressed', 'false'); playBtn.textContent = 'Play'; });
  playBtn.addEventListener('click', () => {
    playing = !playing;
    if (playing && t >= 0.999) t = 0;
    playBtn.setAttribute('aria-pressed', String(playing));
    playBtn.textContent = playing ? 'Pause' : 'Play';
  });
  animate(canvas, (dt, time) => {
    if (playing) {
      t = Math.min(1, t + dt / 14);
      slider.value = String(Math.round(t * 1000));
      if (t >= 1) { playing = false; playBtn.setAttribute('aria-pressed', 'false'); playBtn.textContent = 'Play'; }
    }
    render(time);
  });
}

function initFind() {
  wireOptions(document.getElementById('findOpts'), (v) => {
    FIND.mode = v;
    document.querySelectorAll('[data-find-note]').forEach((n) => (n.hidden = n.dataset.findNote !== v));
  });
  const cv = document.getElementById('civView');
  cv.addEventListener('click', () => {
    FIND.civView = !FIND.civView;
    cv.setAttribute('aria-pressed', String(FIND.civView));
  });
  document.addEventListener('keydown', (e) => { if ((e.key === 'v' || e.key === 'V') && !(e.target instanceof HTMLInputElement)) cv.click(); });
  safe('uniStage', initUniverse);
  safe('galStage', initGalaxyGrowth);
}

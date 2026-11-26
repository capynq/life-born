/* Section 5: graphic cards for a world with minds and for its civilisation. */
function gauge(label, value, lo, hi, rgb) {
  const g = el('div', 'gauge');
  const lab = el('div', 'lab');
  lab.append(el('span', '', label), el('span', 'num', value.toFixed(2)));
  const bar = el('div', 'bar');
  for (let k = 0; k < 10; k++) {
    const i = el('i');
    if (k < Math.round(value * 10)) i.style.background = css(mix(rgb, [255, 255, 255], k / 30));
    bar.append(i);
  }
  const ends = el('div', 'ends');
  ends.append(el('span', '', lo), el('span', '', hi));
  g.append(lab, bar, ends);
  return g;
}

function ladder(reached, steps) {
  const box = el('div', 'ladder');
  box.style.gridTemplateColumns = `repeat(${steps.length}, 1fr)`;
  steps.forEach((s, k) => {
    const r = el('div', 'rung' + (k < reached ? ' on' : '') + (k === reached - 1 ? ' now' : ''));
    const c = iconCanvas(RUNGS[s], 3, k >= reached);
    c.title = RUNG_WORD[s];
    r.append(c);
    box.append(r);
  });
  return box;
}

function worldCard() {
  const card = el('div', 'gcard hud-panel');
  const top = el('div', 'top');
  const gc = el('canvas');
  const px = new Px(gc, 44, 44);
  const w = (WORLD.w = WORLD.w || buildWorld(1207));
  const layers = worldLayers(w, { view: 'natural', stage: 4, K: 0.8, P: 0.86, pattern: 'none', hue: 204 });
  renderGlobe(px, layers, { R: 19, cx: 22, cy: 22, rot: capitalRot(w, 0.4), time: 0 });
  px.put();
  gc.style.width = '66px';
  gc.style.imageRendering = 'pixelated';
  const t = el('div');
  t.append(el('div', 'title', 'Gakowa g'), el('div', 'sub', 'Temperate ocean world · home of the Nolithi'));
  top.append(gc, t);
  card.append(top);
  card.append(el('div', 'say', 'Minds rose here 120 million years ago. Their cities now cover the world.'));
  const lab = el('div', 'lab');
  lab.append(el('span', '', 'Life'), el('span', '', '7 of 7: minds'));
  card.append(lab, ladder(7, [1, 2, 3, 4, 5, 6, 7]));
  const names = el('div', 'lab');
  names.append(el('span', '', 'microbes'), el('span', '', 'land'), el('span', '', 'minds'));
  card.append(names);
  const ice = el('div', 'lab');
  ice.append(el('span', '', 'An ice world shows its 4 steps: Zaka d'), el('span', '', '2 of 4'));
  card.append(ice, ladder(2, [1, 4, 5, 7]));
  const hab = el('div', 'lab');
  hab.append(el('span', '', 'Habitable for'), el('span', 'num', '6 billion more years'));
  card.append(hab);
  const d = el('details', 'fold');
  d.innerHTML = '<summary>Physical details</summary><dl><dt>Mass</dt><dd>1.3 Earth</dd><dt>Radius</dt><dd>1.1 Earth</dd><dt>Orbit</dt><dd>0.98 × Earth’s</dd><dt>Year</dt><dd>0.96 Earth years</dd><dt>Temperature</dt><dd>287 K (14 °C)</dd><dt>Moons</dt><dd>1</dd></dl>';
  card.append(d);
  return card;
}

function civCard() {
  const c = CIV.nolithi;
  const card = el('div', 'gcard hud-panel');
  card.style.setProperty('--hue', c.css);
  const top = el('div', 'top');
  const em = emblem(c, 5);
  em.style.imageRendering = 'pixelated';
  const t = el('div');
  t.append(el('div', 'title', 'The Nolithi'), el('div', 'sub', 'Among the stars · for 120 million years'));
  top.append(em, t);
  card.append(top);
  const say = el('div', 'say');
  say.innerHTML = 'The Nolithi hold <b style="color:' + c.css + '">19 stars</b> and are in a <b style="color:var(--warm)">golden age</b>.';
  card.append(say);
  const track = el('div', 'track');
  ['rising', 'farms', 'cities', 'space', 'stars'].forEach((k, i) => {
    if (i) track.append(el('div', 'ln on'));
    const st = el('div', 'st');
    const ic = icon(k, 3, false);
    st.append(ic);
    st.title = STAGES[i].name;
    if (i === 4) { ic.style.outline = '2px solid ' + c.css; ic.style.outlineOffset = '2px'; }
    track.append(st);
  });
  const tl = el('div', 'lab');
  tl.append(el('span', '', 'Minds'), el('span', '', 'Farms'), el('span', '', 'Cities'), el('span', '', 'Space'), el('span', '', 'Stars'));
  card.append(track, tl);
  const lab = el('div', 'lab');
  lab.append(el('span', '', 'Stars held'), el('span', 'num', '19 now · peak 23'));
  const sp = sparkline(c.series, 120, 30, c.rgb, c.peak);
  sp.style.width = '100%';
  sp.style.height = '60px';
  card.append(lab, sp);
  const g = el('div', 'gauges');
  g.append(gauge('Cohesion', c.K, 'divided', 'united', c.rgb), gauge('Prosperity', c.P, 'poor', 'rich', [255, 210, 122]));
  card.append(g);
  const tps = el('div', 'tps');
  const rows = [
    ['filter', 'The filter: they held back', '8.79 Gyr'],
    ['leap', 'The leap: they went to the stars', '8.80 Gyr'],
    ['contact', 'Contact with the Mizishi: trade', '8.86 Gyr'],
    ['golden', 'Golden age, since', '8.88 Gyr'],
  ];
  card.append(el('div', 'lab', '<span>Turning points</span><span>when</span>'));
  rows.forEach(([ic, txt, when]) => {
    const r = el('div', 'tp');
    r.append(icon(ic, 2), el('span', '', txt), el('span', 'when', when));
    tps.append(r);
  });
  card.append(tps);
  const btns = el('div', 'group');
  btns.innerHTML = '<button class="btn" type="button" id="cardFollow">Follow (F)</button><button class="btn" type="button" id="cardStory">Watch their story</button>';
  card.append(btns);
  return card;
}

function initCards() {
  const host = document.getElementById('cardHost');
  const wc = worldCard(), cc = civCard();
  function layout(v) {
    host.innerHTML = '';
    if (v === 'A') { host.append(wc, cc); wc.hidden = cc.hidden = false; return; }
    const wrap = el('div', 'gcard hud-panel');
    wrap.style.padding = '0';
    wrap.style.gap = '0';
    const tabs = el('div', 'tabs');
    tabs.setAttribute('role', 'tablist');
    const t1 = el('button', '', 'Civilisation'), t2 = el('button', '', 'World');
    [t1, t2].forEach((b) => { b.type = 'button'; b.setAttribute('role', 'tab'); });
    t1.id = 'tabCiv'; t2.id = 'tabWorld';
    const pane = el('div');
    const show = (which) => {
      t1.setAttribute('aria-selected', String(which === 'civ'));
      t2.setAttribute('aria-selected', String(which === 'world'));
      pane.innerHTML = '';
      const card = which === 'civ' ? cc : wc;
      card.hidden = false;
      card.style.border = '0';
      card.style.boxShadow = 'none';
      card.style.width = 'auto';
      pane.append(card);
    };
    t1.addEventListener('click', () => show('civ'));
    t2.addEventListener('click', () => show('world'));
    tabs.append(t1, t2);
    wrap.append(tabs, pane);
    host.append(wrap);
    show('civ');
  }
  wireOptions(document.getElementById('cardOpts'), (v) => {
    [wc, cc].forEach((c) => { c.style.border = ''; c.style.boxShadow = ''; c.style.width = ''; });
    layout(v);
  });
  layout('A');
}

/* Section 6: one card and feed rows set three ways. */
const FONT_B = [
  { id: 'jersey', name: 'Jersey 10', fam: "'Jersey 10', monospace", size: 19 },
  { id: 'vt', name: 'VT323', fam: "'VT323', monospace", size: 20 },
  { id: 'dot', name: 'DotGothic16', fam: "'DotGothic16', monospace", size: 15 },
  { id: 'tiny', name: 'Tiny5', fam: "'Tiny5', monospace", size: 16 },
];
function textSample(kind) {
  const box = el('div', 'sample hud-panel');
  const lines = ['Among the stars · 19 lights, peak 23', 'A civilisation for 120 million years', 'Turning points 2: the filter, the leap', 'Life step 7 of 7 · habitable for 6 Gyr', 'Mass 6.8 Earth · radius 1.7 Earth', 'Temp 257 K (−16 °C) · year 0.84 Earth years'];
  const feed = [['9 Gyr', 'Imaiorix and Penaivex merge', true], ['8.8 Gyr', 'First civilisation lost · the Gamalo · their stars failed them'], ['8.4 Gyr', 'Oraiven · central black holes merge ×8', true], ['7.3 Gyr', 'First starfarers · the Mizishi settle another star']];
  box.append(el('div', 't', 'The Nolithi · Gakowa g'));
  lines.forEach((l) => box.append(el('div', 'ln', l)));
  const f = el('div', 'feed');
  feed.forEach(([y, e, hot]) => { f.append(el('span', 'y', y), el('span', hot ? 'e' : '', e)); });
  box.append(f);
  box.append(el('div', 'digits', '0123456789 · 8.8 Gyr · 0.88 Sun · 287 K · 1 sec = 180 Myr · 1lI 0O 5S 8B'));
  if (kind === 'A') {
    box.style.fontFamily = 'var(--font-pixel)';
    box.style.textTransform = 'uppercase';
    box.style.fontSize = '16px';
    box.querySelectorAll('.feed').forEach((n) => (n.style.textTransform = 'none'));
  }
  if (kind === 'C') {
    box.style.fontFamily = 'var(--font-text)';
    box.style.webkitFontSmoothing = 'auto';
    box.querySelector('.t').style.fontFamily = 'var(--font-pixel)';
    box.querySelector('.t').style.fontSize = '19px';
    box.querySelectorAll('.ln, .feed, .digits').forEach((n) => (n.style.fontSize = '15px'));
  }
  return box;
}
function initText() {
  const host = document.getElementById('fontsets');
  const mk = (letter, title, note, kind) => {
    const col = el('div', 'fontset');
    const h = el('h3', '');
    h.innerHTML = '<span class="tag new" style="color:var(--accent)">' + letter + '</span>' + title;
    col.append(h);
    const s = textSample(kind);
    col.append(s);
    col.append(el('p', 'soft', note));
    host.append(col);
    return { col, s };
  };
  mk('A', 'Today: Pixelify Sans, all caps', 'Caps flatten word shapes, and 5, 6, 8 and B blur at 16 px.', 'A');
  const b = mk('B', 'A crisper pixel face, mixed case', '', 'B');
  const pick = el('div', 'group');
  pick.append(el('span', 'lbl', 'Face'));
  FONT_B.forEach((f, k) => {
    const btn = el('button', 'btn', f.name);
    btn.type = 'button';
    btn.id = 'fontB-' + f.id;
    btn.dataset.v = f.id;
    btn.setAttribute('aria-pressed', String(k === 0));
    pick.append(btn);
  });
  b.col.insertBefore(pick, b.s);
  const noteB = b.col.querySelector('p.soft');
  const applyB = (id) => {
    const f = FONT_B.find((x) => x.id === id);
    b.s.style.fontFamily = f.fam;
    b.s.querySelectorAll('.ln, .feed, .digits').forEach((n) => (n.style.fontSize = f.size + 'px'));
    b.s.querySelector('.t').style.fontSize = f.size + 3 + 'px';
    noteB.textContent = {
      vt: 'VT323: a terminal face. Open, distinct digits, but monospaced, so rows run wide and wrap sooner.',
      dot: 'DotGothic16: even and calm, a little soft at 15 px; 0 and O sit close.',
      tiny: 'Tiny5: the most compact; letters crowd, and 5 and S, 8 and B are close.',
      jersey: 'Jersey 10: condensed and firm. The clearest digits of the four (8.8, 0.88, 287), and rows stay short. The pick for B.',
}[id];
  };
  wireToggle([...pick.querySelectorAll('button')], applyB);
  applyB('jersey');
  mk('C', 'Readable sans body, pixel titles', 'Atkinson Hyperlegible was drawn to keep 1, l and I and 0 and O apart. The names keep the game’s pixel voice.', 'C');
  if (document.fonts && document.fonts.load) {
    const want = ['Pixelify Sans', 'VT323', 'DotGothic16', 'Tiny5', 'Jersey 10', 'Atkinson Hyperlegible'];
    Promise.all(want.map((f) => document.fonts.load('16px "' + f + '"').catch(() => []))).then(() => {
      const loaded = new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, '')));
      const missing = want.filter((f) => !loaded.has(f));
      document.getElementById('fontStatus').textContent = missing.length ? 'Not loaded here, so a fallback shows: ' + missing.join(', ') : 'All six faces are loaded from Google Fonts.';
    });
  }
}

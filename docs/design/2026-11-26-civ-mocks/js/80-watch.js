/* Section 7: watching one civilisation, with a chronicle strip and a "their pace" clock stop. Era lengths are the civ model's own (A1-A4): minds to farms 3-9 Myr, farming about 10,000 years, industry 150-300 years, the leap wait 300-2,300 years. */
const ERAS = [
  { stage: 0, key: 'rising', name: 'Minds are rising', years: 6e6, len: '6 Myr', pace: 694000, paceTxt: '1 sec = 0.69 Myr', say: 'Minds are rising on Gakowa g.' },
  { stage: 1, key: 'farms', name: 'Farms and villages', years: 1e4, len: '10,000 yr', pace: 1000, paceTxt: '1 sec = 1,000 yr', say: 'The Nolithi farm the river valleys.' },
  { stage: 2, key: 'cities', name: 'Cities cover the world', years: 220, len: '220 yr', pace: 10, paceTxt: '1 sec = 10 yr', say: 'Cities spread across Gakowa g.', tp: [{ at: 0.55, ic: 'filter', txt: 'The filter: they held back' }] },
  { stage: 3, key: 'space', name: 'In space', years: 1200, len: '1,200 yr', pace: 100, paceTxt: '1 sec = 100 yr', say: 'The Nolithi fill their sky with ships.', tp: [{ at: 0.96, ic: 'leap', txt: 'The leap: to the stars' }] },
  { stage: 4, key: 'stars', name: 'Among the stars', years: 120e6, len: '120 Myr', pace: 11.1e6, paceTxt: '1 sec = 11 Myr', say: '', tp: [{ at: 0.55, ic: 'contact', txt: 'Contact: the Mizishi' }, { at: 0.72, ic: 'golden', txt: 'A golden age' }] },
];
const DEFAULT_RATE = 2.78e6;

function initWatch() {
  const frame = document.getElementById('watchFrame');
  const canvas = document.getElementById('watchCanvas');
  const px = new Px(canvas, 256, 144);
  const w = (WORLD.w = WORLD.w || buildWorld(1207));
  const segHost = document.getElementById('chronSegs');
  const nowName = document.getElementById('chronNow');
  const nowLen = document.getElementById('chronLen');
  const rateTxt = document.getElementById('watchRate');
  const say = document.getElementById('watchSay');
  const toast = document.getElementById('watchToast');
  const btnDef = document.getElementById('paceDefault');
  const btnPace = document.getElementById('paceTheirs');
  const btnPlay = document.getElementById('watchPlay');
  const MOCK_SPEED = 4;
  const S = { era: 0, f: 0, mode: 'theirs', playing: true, looking: -1 };
  const segs = ERAS.map((e, k) => {
    const s = el('button', 'seg');
    s.type = 'button';
    s.id = 'chron-' + e.key;
    s.style.cssText = 'position:relative;flex:1 1 0;min-width:0;height:44px;border:1px solid var(--border);background:var(--well);cursor:pointer;padding:0;overflow:hidden;text-align:left;color:var(--ink);font:inherit;font-size:11px';
    const fill = el('div');
    fill.style.cssText = 'position:absolute;inset:0 auto 0 0;width:0;background:' + css(scale(CIV.nolithi.rgb, 0.45));
    const lab = el('div');
    lab.style.cssText = 'position:relative;display:flex;gap:4px;align-items:center;padding:2px 4px;white-space:nowrap';
    lab.append(icon(e.key, 2), el('span', '', e.name));
    const len = el('div', 'num', e.len);
    len.style.cssText = 'position:relative;padding:0 4px;color:var(--ink-soft)';
    s.append(fill, lab, len);
    (e.tp || []).forEach((tp) => {
      const m = icon(tp.ic, 2);
      m.title = tp.txt;
      m.style.cssText = 'position:absolute;top:2px;left:calc(' + tp.at * 100 + '% - 9px);opacity:0.25';
      m.dataset.at = tp.at;
      s.append(m);
    });
    s.addEventListener('click', () => { S.looking = k; S.playing = false; syncPlay(); });
    segHost.append(s);
    return { s, fill, marks: [...s.querySelectorAll('canvas[data-at]')] };
  });
  function syncPlay() {
    btnPlay.textContent = S.playing ? 'Pause' : S.looking >= 0 ? 'Back to now' : 'Play';
    btnPlay.setAttribute('aria-pressed', String(S.playing));
  }
  btnPlay.addEventListener('click', () => {
    if (S.looking >= 0) { S.looking = -1; S.playing = true; }
    else { S.playing = !S.playing; if (S.playing && S.era === 4 && S.f >= 1) { S.era = 0; S.f = 0; } }
    syncPlay();
  });
  wireToggle([btnDef, btnPace], (v) => { S.mode = v; });
  document.getElementById('watchRestart').addEventListener('click', () => { S.era = 0; S.f = 0; S.looking = -1; S.playing = true; syncPlay(); });
  const layerCache = new Map();
  const layersFor = (stage, pattern) => {
    const key = stage + pattern;
    if (!layerCache.has(key)) layerCache.set(key, worldLayers(w, { view: 'countries', stage, K: STAGE_TYPICAL.K[stage], P: STAGE_TYPICAL.P[stage], pattern, hue: 204 }));
    return layerCache.get(key);
  };
  const r = rng(31);
  const stars = [];
  for (let k = 0; k < 160; k++) stars.push({ x: 170 + r() * 82, y: 16 + r() * 96, c: r() < 0.6 ? [255, 214, 120] : [255, 160, 80] });
  const home = stars.reduce((b, s) => (Math.hypot(s.x - 200, s.y - 64) < Math.hypot(b.x - 200, b.y - 64) ? s : b), stars[0]);
  const order = stars.slice().sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y));
  let rot = capitalRot(w, 0.5);
  const starsTag = el('div', 'flylabel');
  starsTag.style.cssText += ';left:68%;top:22%';
  const homeTag = el('div', 'flylabel');
  homeTag.style.cssText += ';left:22%;top:22%';
  homeTag.textContent = 'Gakowa g, their home';
  frame.append(starsTag, homeTag);
  let toastTimer = 0;
  function flashToast(text) {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast.hidden = true), 4200);
  }
  syncPlay();
  animate(frame, (dt, time) => {
    if (S.playing && S.looking < 0) {
      let wall = dt * MOCK_SPEED;
      while (wall > 0 && !(S.era === 4 && S.f >= 1)) {
        const e = ERAS[S.era];
        const rate = S.mode === 'theirs' ? e.pace : DEFAULT_RATE;
        const left = ((1 - S.f) * e.years) / rate;
        if (wall >= left) {
          wall -= left;
          if (S.era < 4) {
            if (S.mode === 'default' && S.era === 0) flashToast('Farms, cities and the space age passed in 4 thousandths of a second. Tap the chronicle to look back, or pick their pace.');
            S.era++; S.f = 0;
          } else { S.f = 1; }
        } else { S.f += (wall * rate) / e.years; wall = 0; }
      }
      if (S.era === 4 && S.f >= 1) { S.playing = false; syncPlay(); }
    }
    const era = S.looking >= 0 ? S.looking : S.era;
    const f = S.looking >= 0 ? 1 : S.f;
    const e = ERAS[era];
    rot += dt * 0.1;
    const pattern = era === 4 && f > 0.72 ? 'golden' : 'none';
    const layers = layersFor(e.stage, pattern);
    px.clear([5, 6, 11]);
    const rr = rng(4);
    for (let k = 0; k < 300; k++) px.set(rr() * 256, rr() * 144, rr() < 0.5 ? [60, 70, 110] : [110, 90, 70]);
    const g0 = { cx: 84, cy: 62, R: 48 };
    renderOrbit(px, g0, e.stage, time, false);
    const g = renderGlobe(px, layers, { R: 48, cx: 84, cy: 62, rot, time, keepBg: true });
    renderOrbit(px, g, e.stage, time, true);
    for (const s of stars) px.set(s.x, s.y, era === 4 ? scale(s.c, 0.55) : scale(s.c, 0.35));
    const held = era < 4 ? 1 : Math.max(1, Math.round(1 + 18 * Math.min(1, f / 0.8)));
    const pts = order.slice(0, held).map((s) => ({ x: s.x, y: s.y, s: 3.4 }));
    const civs = [{ civ: CIV.nolithi, rgb: CIV.nolithi.rgb, points: pts }];
    if (era === 4 && f > 0.5) {
      const far = stars.filter((s) => s.x > 230 && s.y > 80).slice(0, 4 + Math.round(f * 6));
      civs.push({ civ: CIV.mizishi, rgb: CIV.mizishi.rgb, points: far.map((s) => ({ x: s.x, y: s.y, s: 3.4 })) });
    }
    const terr = territory(256, 144, civs, 0.5);
    for (let y = 0; y < 144; y++) for (let x = 0; x < 166; x++) { terr.owner[y * 256 + x] = -1; terr.contact[y * 256 + x] = 0; }
    paintTerritory(px, terr, civs, 'A', time, false);
    for (const p of pts) px.set(p.x, p.y, [255, 255, 255]);
    drawIconPx(px, ICONS.cap, Math.round(home.x) - 2, Math.round(home.y) - 5, null);
    px.line(166, 10, 166, 134, [58, 68, 102], 2);
    px.put();
    const sentence = era === 4 ? 'The Nolithi hold ' + held + (held === 1 ? ' star' : ' stars') + (pattern === 'golden' ? ' and are in a golden age.' : f > 0.55 ? ' and have met the Mizishi.' : ' and are spreading.') : e.say;
    say.textContent = (S.looking >= 0 ? 'Looking back: ' : '') + sentence;
    starsTag.textContent = era < 4 ? 'Their stars: home only' : 'Their stars: ' + held;
    nowName.textContent = e.name;
    nowLen.textContent = 'lasted ' + e.len;
    const rate = S.mode === 'theirs' ? e.paceTxt : '1 sec = 2.8 Myr';
    rateTxt.textContent = rate;
    segs.forEach((sg, k) => {
      const ff = k < S.era ? 1 : k === S.era ? S.f : 0;
      sg.fill.style.width = ff * 100 + '%';
      sg.s.style.outline = k === era ? '2px solid var(--accent)' : 'none';
      sg.marks.forEach((m) => (m.style.opacity = ff >= Number(m.dataset.at) ? '1' : '0.25'));
    });
  });
}

function initPaceBars() {
  const host = document.getElementById('paceBars');
  const rows = [
    ['At the default clock, 1 sec = 2.8 Myr', ERAS.map((e) => e.years / DEFAULT_RATE)],
    ['At their pace, the stop changes with the stage', ERAS.map((e) => e.years / e.pace)],
  ];
  rows.forEach(([label, secs]) => {
    const total = secs.reduce((a, b) => a + b, 0);
    const box = el('div', 'pacebar');
    const fmt = (s) => (s < 0.01 ? (s * 1000).toFixed(s < 0.001 ? 2 : 1) + ' ms' : s.toFixed(1) + ' s');
    box.append(el('div', 'soft', label + ': ' + total.toFixed(0) + ' s in all'));
    const seg = el('div', 'seg');
    ERAS.forEach((e, k) => {
      const sp = el('span');
      const share = secs[k] / total;
      sp.style.flex = share + ' 1 0';
      sp.style.background = css(hsl(204 + k * 22, 0.55, 0.42 + k * 0.05));
      sp.style.color = 'var(--space)';
      sp.textContent = share > 0.08 ? e.name + ' · ' + fmt(secs[k]) : '';
      sp.title = e.name + ': ' + fmt(secs[k]);
      seg.append(sp);
    });
    box.append(seg);
    if (secs[1] < 0.01) {
      const n = el('div', 'soft', 'Farms, cities and the space age together: ' + fmt(secs[1] + secs[2] + secs[3]) + '. Less than one frame.');
      n.style.color = 'var(--alarm)';
      box.append(n);
    }
    host.append(box);
  });
}

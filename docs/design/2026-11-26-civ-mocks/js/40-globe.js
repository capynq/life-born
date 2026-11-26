/* Section 3: the interactive home globe, and the stage strips beside today's. */
const WORLD = { w: null };
const STAGE_TYPICAL = {
  K: [0.5, 0.3, 0.45, 0.6, 0.72, 0.85, 0.2],
  P: [0.4, 0.5, 0.62, 0.7, 0.82, 0.74, 0.1],
};

function capitalRot(w, off) {
  return ((w.capital.u + 0.5) / MW) * Math.PI * 2 + off * 0.4;
}

function initGlobe() {
  const w = (WORLD.w = WORLD.w || buildWorld(1207));
  const canvas = document.getElementById('globeCanvas');
  const layer = document.getElementById('globeLayer');
  const px = new Px(canvas, 200, 150);
  const S = { view: 'countries', stage: 4, K: 0.42, P: 0.7, pattern: 'none', hue: 204, spin: true };
  const ids = { stage: 'gStage', K: 'gK', P: 'gP' };
  const outs = { stage: 'gStageOut', K: 'gKOut', P: 'gPOut' };
  let layers = null, rot = capitalRot(w, 0.55);
  const capTag = bannerEl(CIV.nolithi, { small: true, bare: true });
  capTag.querySelector('span').textContent = 'Capital';
  layer.append(capTag);
  const warTag = el('div', 'banner small warn', 'Front');
  warTag.style.setProperty('--hue', 'var(--alarm)');
  layer.append(warTag);
  const readout = document.getElementById('globeReadout');
  function rebuild() {
    layers = worldLayers(w, S);
    const st = STAGES[S.stage];
    const lit = layers.cities.filter((c) => c.lit && S.stage > 0).length;
    const rows = [
      ['Stage', st.name],
      ['Countries', S.stage === 0 ? 'none yet: bands and camps' : layers.nC === 1 ? 'one united world' : layers.nC + ' countries'],
      ['Settlements', S.stage === 6 ? 'ruins, no lights' : layers.cities.length + ' sites, ' + lit + ' lit at night'],
      ['Settled land', 'cover ' + layers.cover.toFixed(2) + ' of 0.55'],
      ['Pattern', S.pattern === 'none' ? 'none' : PATTERNS[S.pattern].name],
    ];
    readout.innerHTML = rows.map(([k, v]) => `<div><span class="k">${k}</span><br>${v}</div>`).join('');
  }
  function sync() {
    document.getElementById(outs.stage).textContent = STAGES[S.stage].name;
    document.getElementById(outs.K).textContent = S.K.toFixed(2);
    document.getElementById(outs.P).textContent = S.P.toFixed(2);
  }
  ['stage', 'K', 'P'].forEach((k) => {
    const inp = document.getElementById(ids[k]);
    inp.addEventListener('input', () => {
      S[k] = k === 'stage' ? Number(inp.value) : Number(inp.value) / 100;
      sync();
      rebuild();
    });
  });
  wireToggle([...document.querySelectorAll('#globeViews button')], (v) => { S.view = v; rebuild(); });
  wireToggle([...document.querySelectorAll('#globePatterns button')], (v) => { S.pattern = v; rebuild(); });
  const spin = document.getElementById('gSpin');
  spin.addEventListener('click', () => { S.spin = !S.spin; spin.setAttribute('aria-pressed', String(!S.spin)); spin.textContent = S.spin ? 'Stop spin' : 'Spin'; });
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (drag !== null) { rot -= (e.clientX - drag) * 0.012; drag = e.clientX; } });
  canvas.addEventListener('pointerup', () => { drag = null; });
  sync();
  rebuild();
  animate(canvas, (dt, time) => {
    if (S.spin && drag === null) rot += dt * 0.12;
    const g0 = { cx: 100, cy: 75, R: 62 };
    px.clear([5, 6, 11]);
    const r = rng(77);
    for (let k = 0; k < 340; k++) px.set(r() * 200, r() * 150, r() < 0.5 ? [70, 80, 120] : [120, 100, 80]);
    renderOrbit(px, g0, S.stage, time, false);
    const g = renderGlobe(px, layers, { R: 62, rot, time, keepBg: true, war: S.pattern === 'war' || S.pattern === 'uprising' });
    renderOrbit(px, g, S.stage, time, true);
    const cap = w.capital;
    const p = g.project(cap.u, cap.v);
    capTag.hidden = !p.front || S.stage === 0;
    if (p.front && S.stage > 0) {
      drawIconPx(px, ICONS.cap, Math.round(p.x) - 2, Math.round(p.y) - 5, S.stage === 6 ? [140, 140, 150] : null);
      placeBanner(capTag, p.x, p.y - 7, 200, 150);
    }
    warTag.hidden = true;
    if ((S.pattern === 'war' || S.pattern === 'uprising') && S.stage > 0 && S.stage < 6) {
      let sx = 0, sy = 0, sn = 0;
      for (let v = 0; v < MH; v += 1) for (let u = 0; u < MW; u += 1) {
        const i = (v * MW + u) * 3;
        if (layers.night[i] === 255 && layers.night[i + 1] === 90) {
          const q = g.project(u, v);
          if (q.front) { sx += q.x; sy += q.y; sn++; }
        }
      }
      if (sn > 3) { warTag.hidden = false; warTag.textContent = S.pattern === 'war' ? 'War front' : 'Breaking away'; placeBanner(warTag, sx / sn, sy / sn - 4, 200, 150); }
    }
    px.put();
  });
}

function initStrips() {
  const w = (WORLD.w = WORLD.w || buildWorld(1207));
  for (const view of ['countries', 'cities']) {
    const host = document.getElementById(view === 'countries' ? 'stripCountries' : 'stripCities');
    STAGES.forEach((st, k) => {
      const fig = el('figure');
      const c = el('canvas');
      const px = new Px(c, 76, 76);
      const layers = worldLayers(w, { view, stage: k, K: STAGE_TYPICAL.K[k], P: STAGE_TYPICAL.P[k], pattern: 'none', hue: 204 });
      const g0 = { cx: 38, cy: 38, R: 31 };
      px.clear([5, 6, 11]);
      renderOrbit(px, g0, k, 1.3, false);
      const g = renderGlobe(px, layers, { R: 31, cx: 38, cy: 38, rot: capitalRot(w, 0.45), time: 0, keepBg: true });
      renderOrbit(px, g, k, 1.3, true);
      px.put();
      fig.append(c, el('figcaption', '', st.name));
      host.append(fig);
    });
  }
}

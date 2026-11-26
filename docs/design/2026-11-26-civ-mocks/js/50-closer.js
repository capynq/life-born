/* Section 4: a close zoom on the capital's coast, with buildings that change by stage and a border running through. */
function initCloser() {
  const W = 240, H = 128;
  const canvas = document.getElementById('closeCanvas');
  const layer = document.getElementById('closeLayer');
  const px = new Px(canvas, W, H);
  const S = { stage: 2, night: false, borders: true };
  const seaAt = new Uint8Array(W * H), riverAt = new Uint8Array(W * H), hill = new Float32Array(W * H);
  const riverX = (y) => 150 - y * 0.55 + Math.sin(y / 8) * 5;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const nz = fbm3(x / 30, y / 30, 0.5, 404, 4);
    const i = y * W + x;
    seaAt[i] = (W - x) * 0.42 + y * 1.05 + (nz - 0.5) * 60 > 168 ? 1 : 0;
    hill[i] = fbm3(x / 22, y / 22, 3.3, 405, 4);
    if (Math.abs(x - riverX(y)) < (y > 60 ? 2.2 : 1.6) && !seaAt[i]) riverAt[i] = 1;
  }
  let mouthY = 0;
  for (let y = 0; y < H; y++) { if (seaAt[y * W + Math.round(riverX(y))]) { mouthY = y; break; } }
  const cap = { x: Math.round(riverX(mouthY - 10)) + 6, y: mouthY - 12 };
  const borderX = (y) => 186 + Math.sin(y / 11) * 6 + Math.sin(y / 4.3) * 2;
  const land = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !seaAt[y * W + x] && !riverAt[y * W + x];
  const cells = [];
  const r = rng(808);
  for (let gy = 2; gy < H - 6; gy += 7) for (let gx = 2; gx < W - 6; gx += 7) {
    let ok = true;
    for (let y = gy; y < gy + 6 && ok; y++) for (let x = gx; x < gx + 6; x++) if (!land(x, y)) { ok = false; break; }
    if (!ok) continue;
    if (Math.abs(gx + 3 - borderX(gy + 3)) < 4) continue;
    const d = Math.hypot(gx + 3 - cap.x, (gy + 3 - cap.y) * 1.3);
    cells.push({ x: gx, y: gy, d, rr: r(), rr2: r(), hill: hill[(gy + 3) * W + gx + 3] });
  }
  cells.sort((a, b) => a.d - b.d);
  const boats = [];
  for (let k = 0; k < 6; k++) boats.push({ p: r(), lane: k, speed: 0.02 + r() * 0.03 });
  const capTag = el('div', 'banner small', '');
  capTag.style.setProperty('--hue', CIV.nolithi.css);
  capTag.append(emblem(CIV.nolithi, 1), el('span', '', 'Capital'));
  const westTag = el('div', 'banner small', 'Nolithi \u00b7 west');
  const eastTag = el('div', 'banner small', 'Nolithi \u00b7 east');
  const pal = countryPalette(204);
  westTag.style.setProperty('--hue', css(pal[0]));
  eastTag.style.setProperty('--hue', css(pal[1]));
  layer.append(capTag, westTag, eastTag);
  placeBanner(capTag, cap.x + 3, cap.y - 7, W, H);
  placeBanner(westTag, 150, 12, W, H);
  placeBanner(eastTag, 216, 12, W, H);

  function kindFor(c, stage) {
    const d = c.d, q = c.rr;
    const farm = c.hill < 0.5 && q < 0.8 ? 'field' : 'wild';
    switch (stage) {
      case 0: return d < 26 && q < 0.35 ? 'hut' : 'wild';
      case 1: return d < 22 ? (q < 0.6 ? 'house' : 'field') : d < 70 ? (q < 0.16 ? 'house' : farm) : d < 110 && q < 0.4 ? farm : 'wild';
      case 2: return d < 46 ? (q < 0.3 ? 'tower' : q < 0.48 ? 'factory' : 'house') : d < 80 ? (q < 0.5 ? 'house' : q < 0.6 ? 'factory' : farm) : farm;
      case 3: if (c === padCell) return 'pad'; return d < 56 ? (q < 0.45 ? 'tower' : q < 0.6 ? 'factory' : 'house') : d < 90 ? (q < 0.55 ? 'house' : farm) : farm;
      case 4: if (c === padCell) return 'pad'; return d < 60 ? (q < 0.4 ? 'tower' : q < 0.62 ? 'dome' : q < 0.8 ? 'park' : 'house') : d < 100 ? (q < 0.4 ? 'house' : q < 0.6 ? 'park' : farm) : q < 0.5 ? 'park' : 'wild';
      case 5: return d < 60 ? (q < 0.3 ? 'tower' : q < 0.55 ? 'dome' : 'park') : d < 110 ? (q < 0.3 ? 'house' : 'park') : 'wild';
      case 6: return d < 70 ? (q < 0.8 ? 'ruin' : 'wild') : d < 100 && q < 0.3 ? 'ruin' : 'wild';
    }
    return 'wild';
  }
  const padCell = cells.filter((c) => c.d > 40 && c.d < 70)[0];

  function ground(x, y, stage) {
    const i = y * W + x;
    if (seaAt[i]) {
      const deep = clamp(((W - x) * 0.42 + y * 1.05 - 168) / 60, 0, 1);
      return mix([52, 118, 172], [20, 44, 96], deep);
    }
    if (riverAt[i]) return [62, 132, 190];
    const hv = hill[i];
    let c = hv > 0.62 ? [96, 110, 70] : hv > 0.5 ? [82, 128, 62] : [102, 150, 72];
    if ((x * 7 + y * 13) % 11 === 0) c = scale(c, 0.85);
    let shore = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [0, 2]]) {
      const j = (y + dy) * W + x + dx;
      if (x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < H && seaAt[j]) shore = true;
    }
    if (shore) c = [212, 196, 140];
    if (stage === 6 && (x * 5 + y * 3) % 7 < 3) c = mix(c, [60, 104, 52], 0.5);
    return c;
  }

  function sprite(c, kind, stage, time) {
    const x = c.x, y = c.y, q = c.rr2;
    const N = S.night;
    const win = N ? [255, 214, 120] : [60, 70, 90];
    const set = (a, b, col) => px.set(x + a, y + b, col);
    const rect = (a, b, w2, h2, col) => { for (let yy = 0; yy < h2; yy++) for (let xx = 0; xx < w2; xx++) set(a + xx, b + yy, col); };
    switch (kind) {
      case 'hut':
        rect(1, 2, 3, 2, [120, 84, 50]); set(2, 1, [150, 104, 60]); set(2, 3, [40, 28, 20]);
        if (q < 0.5) { set(4, 4, (Math.floor(time * 6 + q * 10) % 2) ? [255, 200, 80] : [255, 120, 40]); }
        break;
      case 'field': {
        const cols = stage === 1 ? [[200, 186, 96], [150, 170, 70]] : [[214, 196, 104], [126, 164, 70]];
        for (let yy = 0; yy < 5; yy++) rect(0, yy, 6, 1, cols[(yy + (q < 0.5 ? 0 : 1)) % 2]);
        break;
      }
      case 'house':
        rect(1, 1, 4, 2, q < 0.5 ? [188, 80, 62] : [150, 70, 60]); rect(1, 3, 4, 2, [226, 218, 200]); set(2, 4, win);
        if (q > 0.6) { rect(4, 3, 2, 2, [210, 200, 186]); set(4, 1, [150, 70, 60]); }
        break;
      case 'tower': {
        const h = 5 + Math.floor(q * 5) + (stage >= 3 ? 2 : 0);
        for (let yy = 0; yy < h; yy++) {
          const yb = 6 - yy;
          set(1, yb, [150, 160, 178]); set(2, yb, [118, 128, 146]); set(3, yb, [92, 100, 118]);
          if (yy % 2 === 1) { set(2, yb, win); if (N && q > 0.4) set(1, yb, win); }
        }
        set(0, 6, [40, 44, 56]);
        if (stage >= 3) set(2, 6 - h, [255, 90, 80]);
        break;
      }
      case 'factory': {
        rect(0, 3, 6, 3, [128, 120, 112]); rect(0, 2, 2, 1, [128, 120, 112]); rect(2, 2, 2, 1, [110, 104, 98]);
        set(4, 1, [90, 84, 80]); set(4, 2, [90, 84, 80]);
        set(1, 4, win); set(3, 4, win);
        const s = Math.floor(time * 2 + q * 4) % 3;
        px.blend(x + 4, y - s, [200, 200, 200], 0.7); px.blend(x + 5, y - 1 - s, [180, 180, 180], 0.45);
        break;
      }
      case 'pad': {
        for (let yy = 0; yy < 7; yy++) for (let xx = 0; xx < 7; xx++) if ((xx - 3) ** 2 + (yy - 3) ** 2 <= 10) set(xx - 1, yy - 1, [150, 150, 158]);
        const launch = (time * 0.25) % 1;
        const ry = launch > 0.6 ? -(launch - 0.6) * 140 : 0;
        for (let yy = 0; yy < 4; yy++) set(2, -1 + yy + ry, [240, 244, 255]);
        set(2, -2 + ry, [255, 90, 80]);
        if (launch > 0.55) { set(2, 3 + ry, [255, 210, 120]); set(2, 4 + ry, [255, 140, 60]); px.blend(x + 1, y + 4 + ry, [255, 140, 60], 0.5); px.blend(x + 3, y + 4 + ry, [255, 140, 60], 0.5); }
        break;
      }
      case 'dome':
        for (let yy = 0; yy < 4; yy++) for (let xx = 0; xx < 6; xx++) if ((xx - 2.5) ** 2 / 9 + (yy - 4) ** 2 / 16 <= 1) set(xx, yy + 1, N ? [120, 220, 230] : (xx + yy) % 3 === 0 ? [220, 250, 255] : [130, 200, 220]);
        break;
      case 'park':
        set(1, 1, [52, 110, 56]); set(3, 2, [44, 96, 50]); set(2, 4, [52, 110, 56]); set(4, 4, [60, 120, 60]);
        break;
      case 'ruin': {
        const wall = [168, 162, 150], shade = [112, 106, 98];
        rect(0, 5, 6, 1, shade);
        for (let yy = 1; yy < 5; yy++) set(0, yy, wall);
        rect(0, 1, 3, 1, wall);
        if (q < 0.55) { for (let yy = 2 - Math.floor(q * 4); yy < 5; yy++) { set(4, yy, wall); set(5, yy, shade); } }
        else { set(3, 4, wall); set(4, 4, wall); set(4, 3, wall); }
        set(1, 3, [70, 140, 60]); set(2, 4, [60, 124, 56]); set(1, 1, [84, 150, 66]); set(5, 2, [70, 140, 60]);
        break;
      }
    }
  }

  function render(time) {
    const stage = S.stage;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px.set(x, y, ground(x, y, stage));
    if (stage >= 1 && stage !== 6) {
      const roadC = stage === 1 ? [150, 120, 80] : [70, 72, 82];
      const main = [[cap.x, cap.y], [cap.x + 40, cap.y - 30], [cap.x + 80, cap.y - 60], [W, 20]];
      for (let k = 0; k < main.length - 1; k++) px.line(main[k][0], main[k][1], main[k + 1][0], main[k + 1][1], roadC, stage === 1 ? 2 : 0);
      px.line(cap.x, cap.y, 0, cap.y - 50, roadC, stage === 1 ? 2 : 0);
      if (stage >= 2) {
        for (let gy = 1; gy < H; gy += 7) for (let gx = 0; gx < W; gx++) { const d = Math.hypot(gx - cap.x, (gy - cap.y) * 1.3); if (d < 50 + stage * 8 && land(gx, gy)) px.set(gx, gy, roadC); }
        for (let gx = 1; gx < W; gx += 7) for (let gy = 0; gy < H; gy++) { const d = Math.hypot(gx - cap.x, (gy - cap.y) * 1.3); if (d < 50 + stage * 8 && land(gx, gy)) px.set(gx, gy, roadC); }
        const by = cap.y - 14;
        for (let x = Math.floor(riverX(by)) - 4; x < riverX(by) + 4; x++) px.set(x, by, [120, 110, 100]);
      }
    }
    if (stage === 6) {
      for (let gy = 1; gy < H; gy += 7) for (let gx = 0; gx < W; gx++) { const d = Math.hypot(gx - cap.x, (gy - cap.y) * 1.3); if (d < 66 && land(gx, gy) && (gx * 3 + gy) % 7 < 4) px.set(gx, gy, [118, 116, 106]); }
    }
    for (const c of cells) {
      const k = kindFor(c, stage);
      if (k !== 'wild') sprite(c, k, stage, time);
      else if (c.rr2 < 0.7 || c.hill > 0.55) { const t = [[2, 2], [3, 1], [4, 3], [1, 4], [5, 5], [0, 1]]; t.slice(0, 2 + Math.floor(c.rr2 * 5)).forEach(([a, b2]) => { px.set(c.x + a, c.y + b2, [40, 88, 46]); px.set(c.x + a, c.y + b2 - 1, [62, 120, 58]); }); }
    }
    if (stage >= 1 && stage !== 6) {
      boats.forEach((b) => {
        b.p = (b.p + b.speed * 0.016) % 1;
        const t = (b.p + time * b.speed) % 1;
        const x0 = 4 + t * 110, y0 = H - 6 - b.lane * 6 - t * 18;
        if (!seaAt[Math.min(H - 1, Math.max(0, Math.round(y0))) * W + Math.min(W - 1, Math.round(x0))]) return;
        if (b.lane > (stage === 1 ? 1 : 4)) return;
        if (stage === 1) { px.set(x0, y0, [120, 84, 50]); px.set(x0 + 1, y0, [120, 84, 50]); px.set(x0, y0 - 1, [240, 240, 230]); }
        else { for (let k = 0; k < 4; k++) px.set(x0 + k, y0, [200, 70, 60]); px.set(x0 + 1, y0 - 1, [230, 230, 240]); px.set(x0 + 2, y0 - 1, [90, 160, 200]); }
      });
    }
    if (stage === 4) {
      for (let k = 0; k < 5; k++) {
        const t = (time * 0.12 + k * 0.2) % 1;
        px.set(padCell.x + 2 + t * 40 * (k % 2 ? 1 : -0.6), padCell.y - t * 90, [220, 240, 255]);
      }
    }
    if (S.borders && stage >= 1) {
      for (let y = 0; y < H; y++) {
        const bx = Math.round(borderX(y));
        for (let x = 0; x < W; x++) {
          const i = y * W + x;
          if (seaAt[i]) continue;
          const west = x < bx;
          const col = pal[west ? 0 : 1];
          if (stage !== 6 && 0.13 > bayer(x, y)) px.blend(x, y, col, 0.55);
        }
        if (!seaAt[y * W + bx]) {
          const dash = Math.floor(y / 3) % 2 === 0;
          px.set(bx, y, stage === 6 ? [140, 140, 150] : dash ? [240, 246, 255] : pal[1]);
          px.set(bx - 1, y, scale(pal[0], 1.1));
          px.set(bx + 1, y, scale(pal[1], 1.1));
        }
        if (y % 18 === 9 && !seaAt[y * W + bx] && stage >= 2 && stage !== 6) { px.set(bx, y - 1, [255, 255, 255]); px.set(bx + 1, y - 1, [255, 90, 80]); px.set(bx + 1, y - 2, [255, 90, 80]); }
      }
    }
    if (S.night) {
      for (let i = 0; i < W * H * 4; i += 4) {
        const d = px.d;
        const isLight = d[i] > 230 && d[i + 1] > 180 && d[i + 2] < 150;
        if (isLight) continue;
        d[i] = d[i] * 0.2 + 2; d[i + 1] = d[i + 1] * 0.22 + 4; d[i + 2] = d[i + 2] * 0.32 + 12;
      }
      if (stage >= 2 && stage !== 6) for (let gy = 1; gy < H; gy += 7) for (let gx = 0; gx < W; gx += 3) { const d = Math.hypot(gx - cap.x, (gy - cap.y) * 1.3); if (d < 44 + stage * 8 && land(gx, gy)) px.add(gx, gy, [255, 190, 90], 0.8); }
      if (stage === 1) cells.forEach((c) => { if (kindFor(c, 1) === 'house') px.add(c.x + 2, c.y + 4, [255, 170, 70], 0.9); });
    }
    drawIconPx(px, ICONS.crown.slice(0, 4), cap.x - 1, cap.y - 4, stage === 6 ? [140, 140, 150] : null);
    capTag.hidden = stage === 0;
    westTag.hidden = eastTag.hidden = !S.borders || stage === 0;
    px.put();
  }
  wireToggle([...document.querySelectorAll('#closeStages button')], (v) => { S.stage = Number(v); });
  const nb = document.getElementById('closeNight');
  nb.addEventListener('click', () => { S.night = !S.night; nb.setAttribute('aria-pressed', String(S.night)); });
  const bb = document.getElementById('closeBorders');
  bb.addEventListener('click', () => { S.borders = !S.borders; bb.setAttribute('aria-pressed', String(S.borders)); });
  animate(canvas, (dt, time) => render(time));
}

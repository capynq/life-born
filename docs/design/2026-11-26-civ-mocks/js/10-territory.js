/* Territory: per-civ influence fields from settled stars, an owner per pixel, and the three loudness styles (A bold fills, B borders and banners, C beacons). */
function splat(field, w, h, x, y, sigma, weight) {
  const r = Math.ceil(sigma * 2.6);
  const inv = 1 / (2 * sigma * sigma);
  for (let yy = Math.max(0, Math.floor(y - r)); yy <= Math.min(h - 1, y + r); yy++) {
    for (let xx = Math.max(0, Math.floor(x - r)); xx <= Math.min(w - 1, x + r); xx++) {
      const d2 = (xx - x) * (xx - x) + (yy - y) * (yy - y);
      field[yy * w + xx] += weight * Math.exp(-d2 * inv);
    }
  }
}

/* civs: [{rgb, points:[{x,y,s}], ended}] -> owner per pixel (-1 none) and a contact mask where two fields both pass the threshold. */
function territory(w, h, civs, thr) {
  const fields = civs.map((c) => {
    const f = new Float32Array(w * h);
    for (const p of c.points) splat(f, w, h, p.x, p.y, p.s, p.wt === undefined ? 1 : p.wt);
    return f;
  });
  const owner = new Int8Array(w * h).fill(-1);
  const contact = new Uint8Array(w * h);
  const teams = civs.map((c, k) => (c.team === undefined ? k : c.team));
  for (let i = 0; i < w * h; i++) {
    let best = -1, bv = thr, firstTeam = -1, clash = false;
    for (let k = 0; k < fields.length; k++) {
      const v = fields[k][i];
      if (v > thr) {
        if (firstTeam < 0) firstTeam = teams[k];
        else if (teams[k] !== firstTeam) clash = true;
      }
      if (v > bv) { bv = v; best = k; }
    }
    owner[i] = best;
    if (clash) contact[i] = 1;
  }
  return { owner, contact, fields };
}

function paintTerritory(px, terr, civs, mode, time, civView) {
  const { owner, contact } = terr;
  const w = px.w, h = px.h;
  const flash = Math.floor(time * 3) % 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const o = owner[i];
      if (o < 0) continue;
      const civ = civs[o];
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1 || owner[i - 1] !== o || owner[i + 1] !== o || owner[i - w] !== o || owner[i + w] !== o;
      const base = civ.ended ? [110, 112, 126] : civ.rgb;
      const lineC = civ.ended ? [150, 150, 164] : mix(base, [255, 255, 255], 0.35);
      if (contact[i] && !civ.ended) {
        const hatch = (x + y + flash) % 3 === 0;
        px.set(x, y, hatch ? [255, 236, 220] : flash ? [255, 122, 107] : scale(base, 0.9));
        continue;
      }
      if (mode === 'C') continue;
      if (edge) {
        if (civ.ended && (x + y) % 2) continue;
        px.set(x, y, lineC);
        continue;
      }
      const fill = mode === 'A' ? (civView ? 0.62 : 0.5) : civView ? 0.3 : 0.16;
      if (civ.ended) { if ((x + 2 * y) % 5 === 0) px.set(x, y, scale(base, 0.7)); continue; }
      if (fill > bayer(x, y)) px.blend(x, y, base, 0.85);
      else px.blend(x, y, base, mode === 'A' ? 0.25 : 0.1);
    }
  }
}

function beacon(px, x, y, r, rgb, time) {
  const pulse = (time * 0.8) % 1;
  const rr = r + pulse * 6;
  const steps = Math.ceil(rr * 7);
  for (let k = 0; k < steps; k++) {
    const a = (k / steps) * Math.PI * 2;
    px.blend(x + Math.cos(a) * rr, y + Math.sin(a) * rr, rgb, 1 - pulse);
    px.set(x + Math.cos(a) * r, y + Math.sin(a) * r, rgb);
  }
}

/* Minimum spanning tree over points, for trade routes. */
function mst(points) {
  const n = points.length;
  if (n < 2) return [];
  const inT = new Array(n).fill(false);
  const best = new Array(n).fill(Infinity);
  const from = new Array(n).fill(-1);
  const edges = [];
  best[0] = 0;
  for (let k = 0; k < n; k++) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!inT[i] && (u < 0 || best[i] < best[u])) u = i;
    inT[u] = true;
    if (from[u] >= 0) edges.push([from[u], u]);
    for (let v = 0; v < n; v++) {
      if (inT[v]) continue;
      const d = Math.hypot(points[u].x - points[v].x, points[u].y - points[v].y);
      if (d < best[v]) { best[v] = d; from[v] = u; }
    }
  }
  return edges;
}

function bannerEl(civ, opts) {
  const b = el('div', 'banner' + (opts && opts.small ? ' small' : '') + (opts && opts.warn ? ' warn' : ''));
  b.style.setProperty('--hue', civ.ended ? 'var(--ended)' : civ.css);
  b.append(emblem(civ, opts && opts.small ? 1 : 2));
  const name = el('span', '', civ.name.replace('The ', ''));
  b.append(name);
  if (!(opts && opts.bare)) {
    const st = STAGES[civ.stage];
    b.append(icon(st.key, opts && opts.small ? 1 : 2, civ.ended));
    const sub = el('span', 'sub num', civ.ended ? 'ruins' : (opts && opts.count !== undefined ? opts.count : civ.lights) + '★');
    b.append(sub);
  }
  return b;
}
function placeBanner(b, x, y, w, h) {
  b.style.left = (x / w) * 100 + '%';
  b.style.top = (y / h) * 100 + '%';
}

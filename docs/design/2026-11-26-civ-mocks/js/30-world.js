/* The home world: one fixed land map, provinces that merge in a fixed order as cohesion rises, city sites at coasts and rivers, and a globe renderer with Natural, Countries and Cities views. */
const MW = 256, MH = 128;

function buildWorld(seed) {
  const n = MW * MH;
  const h = new Float32Array(n), moist = new Float32Array(n);
  const vec = new Float32Array(n * 3);
  for (let v = 0; v < MH; v++) {
    const lat = (0.5 - (v + 0.5) / MH) * Math.PI;
    for (let u = 0; u < MW; u++) {
      const lon = (u / MW) * Math.PI * 2;
      const x = Math.cos(lat) * Math.sin(lon), y = Math.sin(lat), z = Math.cos(lat) * Math.cos(lon);
      const i = v * MW + u;
      vec[i * 3] = x; vec[i * 3 + 1] = y; vec[i * 3 + 2] = z;
      const warp = fbm3(x * 1.3 + 5, y * 1.3, z * 1.3, seed + 3, 3) - 0.5;
      h[i] = fbm3(x * 1.55 + warp, y * 1.55 + warp, z * 1.55, seed, 6) - Math.abs(y) * 0.06;
      moist[i] = fbm3(x * 2.2, y * 2.2, z * 2.2, seed + 9, 4);
    }
  }
  const sorted = Array.from(h).sort((a, b) => a - b);
  const sea = sorted[Math.floor(n * 0.6)];
  const top = sorted[n - 1];
  const land = new Uint8Array(n);
  for (let i = 0; i < n; i++) land[i] = h[i] > sea ? 1 : 0;
  const idx = (u, v) => ((v + MH) % MH) * MW + ((u + MW) % MW);
  const coast = new Uint8Array(n);
  for (let v = 0; v < MH; v++) for (let u = 0; u < MW; u++) {
    const i = v * MW + u;
    if (!land[i]) continue;
    if (!land[idx(u + 1, v)] || !land[idx(u - 1, v)] || (v > 0 && !land[idx(u, v - 1)]) || (v < MH - 1 && !land[idx(u, v + 1)])) coast[i] = 1;
  }
  const river = new Uint8Array(n);
  const r = rng(seed + 1);
  let made = 0;
  for (let tries = 0; tries < 4000 && made < 14; tries++) {
    let u = Math.floor(r() * MW), v = 8 + Math.floor(r() * (MH - 16));
    let i = v * MW + u;
    if (!land[i] || h[i] < sea + (top - sea) * 0.35 || Math.abs(vec[i * 3 + 1]) > 0.75) continue;
    const path = [];
    for (let s = 0; s < 110; s++) {
      path.push(i);
      if (!land[i]) break;
      let best = i;
      for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = idx(u + du, v + dv);
        if (h[j] < h[best]) { best = j; }
      }
      if (best === i) { const du = r() < 0.5 ? 1 : -1; best = idx(u + du, v); h[best] = Math.min(h[best], h[i] - 0.0005); }
      i = best; u = i % MW; v = (i / MW) | 0;
    }
    if (!land[path[path.length - 1]] && path.length > 6) { path.forEach((j) => { if (land[j]) river[j] = 1; }); made++; }
  }
  const ice = new Uint8Array(n), biome = new Uint8Array(n);
  const natural = new Uint8ClampedArray(n * 3);
  for (let i = 0; i < n; i++) {
    const y = vec[i * 3 + 1];
    const e = (h[i] - sea) / (top - sea);
    const temp = 1 - Math.pow(Math.abs(y), 1.6) * 1.05 - Math.max(0, e) * 0.45 + (moist[i] - 0.5) * 0.1;
    let c;
    if (!land[i]) {
      const depth = clamp((sea - h[i]) / 0.12, 0, 1);
      c = mix([52, 112, 168], [16, 34, 82], depth);
      if (temp < 0.05) { c = [214, 228, 238]; ice[i] = 1; }
    } else if (temp < 0.12) { c = [228, 234, 240]; ice[i] = 1; biome[i] = 4; }
    else if (e > 0.62) { c = [138, 128, 112]; biome[i] = 3; }
    else if (moist[i] < 0.43 && temp > 0.45) { c = [206, 176, 104]; biome[i] = 2; }
    else if (moist[i] > 0.55) { c = [52, 104, 60]; biome[i] = 1; }
    else { c = [100, 152, 72]; biome[i] = 0; }
    if (land[i]) c = scale(c, 0.9 + (moist[i] - 0.5) * 0.3);
    if (river[i]) c = [60, 130, 190];
    natural[i * 3] = c[0]; natural[i * 3 + 1] = c[1]; natural[i * 3 + 2] = c[2];
  }
  /* Provinces: fixed seeds on land, Voronoi with a noise warp; merged closest-first, so a cohesion value cuts the same tree every time. */
  const P = 14;
  const seeds = [];
  for (let tries = 0; seeds.length < P && tries < 20000; tries++) {
    const i = Math.floor(r() * n);
    if (!land[i] || ice[i]) continue;
    const ok = seeds.every((s) => vec[s * 3] * vec[i * 3] + vec[s * 3 + 1] * vec[i * 3 + 1] + vec[s * 3 + 2] * vec[i * 3 + 2] < 0.93);
    if (ok) seeds.push(i);
  }
  const prov = new Int8Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    if (!land[i]) continue;
    const x = vec[i * 3], y = vec[i * 3 + 1], z = vec[i * 3 + 2];
    const qx = x + (fbm3(x * 3 + 11, y * 3, z * 3, seed + 21, 3) - 0.5) * 0.45;
    const qy = y + (fbm3(x * 3, y * 3 + 23, z * 3, seed + 22, 3) - 0.5) * 0.45;
    const qz = z + (fbm3(x * 3, y * 3, z * 3 + 37, seed + 23, 3) - 0.5) * 0.45;
    let best = 0, bd = -9;
    seeds.forEach((s, k) => {
      const d = vec[s * 3] * qx + vec[s * 3 + 1] * qy + vec[s * 3 + 2] * qz;
      if (d > bd) { bd = d; best = k; }
    });
    prov[i] = best;
  }
  const cent = seeds.map(() => [0, 0, 0, 0]);
  for (let i = 0; i < n; i++) if (prov[i] >= 0) { const c = cent[prov[i]]; c[0] += vec[i * 3]; c[1] += vec[i * 3 + 1]; c[2] += vec[i * 3 + 2]; c[3]++; }
  const groups = seeds.map((_, k) => ({ members: [k], c: cent[k].slice(0, 3), w: cent[k][3] }));
  const merges = [];
  let live = groups.map((_, k) => k);
  while (live.length > 1) {
    let ba = -1, bb = -1, bd = -Infinity;
    for (let a = 0; a < live.length; a++) for (let b = a + 1; b < live.length; b++) {
      const A = groups[live[a]], B = groups[live[b]];
      const la = Math.hypot(...A.c), lb = Math.hypot(...B.c);
      const d = (A.c[0] * B.c[0] + A.c[1] * B.c[1] + A.c[2] * B.c[2]) / (la * lb) - (A.w + B.w) / (n * 2.2);
      if (d > bd) { bd = d; ba = live[a]; bb = live[b]; }
    }
    const A = groups[ba], B = groups[bb];
    const g = { members: A.members.concat(B.members), c: [A.c[0] + B.c[0], A.c[1] + B.c[1], A.c[2] + B.c[2]], w: A.w + B.w };
    groups.push(g);
    merges.push([ba, bb, groups.length - 1]);
    live = live.filter((k) => k !== ba && k !== bb).concat(groups.length - 1);
  }
  /* City sites: coasts and rivers first, then temperate plains; spaced out. */
  const cand = [];
  for (let i = 0; i < n; i++) {
    if (!land[i] || ice[i] || biome[i] === 3) continue;
    const v = (i / MW) | 0;
    if (v < 14 || v > MH - 14) continue;
    const s = coast[i] * 1.4 + river[i] * 1.6 + (biome[i] === 0 ? 0.6 : biome[i] === 1 ? 0.3 : 0) + r() * 0.9;
    cand.push([s, i]);
  }
  cand.sort((a, b) => b[0] - a[0]);
  const sites = [];
  for (const [, i] of cand) {
    if (sites.length >= 90) break;
    const u = i % MW, v = (i / MW) | 0;
    if (sites.every((s) => { const du = Math.min(Math.abs(s.u - u), MW - Math.abs(s.u - u)); return du * du + (s.v - v) * (s.v - v) > 34; })) {
      sites.push({ i, u, v, coast: coast[i], river: river[i], prov: prov[i] });
    }
  }
  const capital = sites.find((st) => st.u > 53 && st.u < 107 && Math.abs(st.v - MH / 2) < 29) || sites[0];
  sites.splice(sites.indexOf(capital), 1);
  sites.unshift(capital);
  return { h, land, coast, river, ice, biome, natural, prov, seeds, merges, groups, sites, capital, vec, idx };
}

function countriesFor(world, nCountries) {
  const parent = world.seeds.map((_, k) => k);
  const find = (k) => (parent[k] === k ? k : (parent[k] = find(parent[k])));
  const steps = Math.max(0, world.seeds.length - nCountries);
  const rep = new Map();
  world.groups.forEach((g, k) => rep.set(k, Math.min(...g.members)));
  for (let s = 0; s < steps; s++) {
    const [a, b] = world.merges[s];
    const ra = find(rep.get(a)), rb = find(rep.get(b));
    if (ra < rb) parent[rb] = ra; else parent[ra] = rb;
  }
  return world.seeds.map((_, k) => find(k));
}

function countryPalette(hue) {
  const offs = [0, 34, -30, 62, -58, 18, -16, 48, -44, 8, 76, -70, 26, -38];
  const lits = [0.5, 0.38, 0.6, 0.44, 0.56, 0.34, 0.64, 0.42, 0.52, 0.36, 0.58, 0.46, 0.4, 0.62];
  return offs.map((o, k) => hsl(clamp(hue + o, 150, 340), 0.62, lits[k] + 0.04));
}

/* The surface for one set of civ numbers: day and night colour maps plus the overlay items the globe draws in screen space. */
function worldLayers(world, s) {
  const n = MW * MH;
  const day = new Uint8ClampedArray(n * 3), night = new Uint8ClampedArray(n * 3);
  const stage = s.stage, K = s.K, P = s.P, view = s.view, pattern = s.pattern;
  const pal = countryPalette(s.hue);
  const settled = stage >= 1 && stage !== 6;
  let nC = Math.round(1 + Math.pow(1 - K, 1.15) * 11);
  if (stage === 1) nC = Math.min(14, nC + 2);
  if (stage === 0) nC = 14;
  let country = countriesFor(world, nC);
  let breakaway = -1;
  if (pattern === 'uprising' && nC < 14) {
    const finer = countriesFor(world, nC + 1);
    const capC = country[world.capital.prov];
    world.seeds.forEach((_, k) => {
      if (finer[k] !== country[k] && breakaway < 0) breakaway = finer[k];
    });
    if (breakaway < 0) breakaway = -1;
    country = finer;
    if (breakaway === capC) breakaway = -1;
  }
  let warPair = null;
  if (pattern === 'war') {
    let cs = country;
    if (nC === 1) cs = countriesFor(world, 2);
    country = cs;
    const counts = new Map();
    for (let i = 0; i < n; i++) {
      if (!world.land[i]) continue;
      const u = i % MW, v = (i / MW) | 0;
      const a = cs[world.prov[i]];
      for (const j of [world.idx(u + 1, v), world.idx(u, v + 1)]) {
        if (!world.land[j]) continue;
        const b = cs[world.prov[j]];
        if (a !== b) { const key = Math.min(a, b) + ',' + Math.max(a, b); counts.set(key, (counts.get(key) || 0) + 1); }
      }
    }
    let best = null, bc = 0;
    counts.forEach((c, k) => { if (c > bc) { bc = c; best = k; } });
    if (best) warPair = best.split(',').map(Number);
  }
  /* Cities: how many sites are settled and lit follows stage and prosperity. */
  const sitesN = [7, 16, 46, 58, 66, 72, 40][stage];
  const pk = 0.55 + P * 0.75;
  const famine = pattern === 'famine', plague = pattern === 'plague', dark = pattern === 'dark', golden = pattern === 'golden';
  const cities = world.sites.slice(0, Math.round(sitesN * (stage === 0 ? 1 : Math.min(1.25, pk)))).map((site, k) => {
    let size = stage === 0 ? 0 : stage === 1 ? (k < 2 ? 1 : 0) : k < 4 ? 3 : k < 14 ? 2 : 1;
    if (stage >= 3 && k < 8) size = 3;
    if (golden && size < 3 && k < 20) size++;
    const lit = stage === 6 ? 0 : (dark && k % 2 === 1) || (plague && k % 3 === 0) ? 0 : 1;
    return { ...site, size, lit, rank: k };
  });
  const cover = [0.004, 0.06, 0.3, 0.42, 0.46, 0.55, 0][stage] * (0.6 + P * 0.5);
  const claimR = stage === 1 ? 9 : stage === 0 ? 0 : 99;
  const claimed = new Uint8Array(n);
  const farm = new Uint8Array(n);
  const road = new Uint8Array(n);
  if (stage >= 1) {
    for (const c of cities) {
      const fr = stage === 1 ? 3 : stage === 6 ? 0 : 4;
      for (let dv = -claimR; dv <= claimR && claimR < 99; dv++) for (let du = -claimR; du <= claimR; du++) {
        if (du * du + dv * dv > claimR * claimR) continue;
        const j = world.idx(c.u + du, c.v + dv);
        if (world.land[j]) claimed[j] = 1;
      }
      for (let dv = -fr; dv <= fr; dv++) for (let du = -fr - 1; du <= fr + 1; du++) {
        const j = world.idx(c.u + du, c.v + dv);
        if (world.land[j] && !world.ice[j] && world.biome[j] !== 3 && (du * du + dv * dv) <= fr * fr + 2) farm[j] = 1;
      }
    }
    if (claimR >= 99) for (let i = 0; i < n; i++) if (world.land[i] && !world.ice[i]) claimed[i] = 1;
    if (stage >= 2) {
      const pts = cities.map((c) => ({ x: c.u, y: c.v }));
      for (const [a, b] of mst(pts)) {
        const A = cities[a], B = cities[b];
        let du = B.u - A.u;
        if (Math.abs(du) > MW / 2) continue;
        const steps = Math.max(Math.abs(du), Math.abs(B.v - A.v));
        let sea = 0;
        for (let k = 0; k <= steps; k++) {
          const j = world.idx(Math.round(A.u + (du * k) / steps), Math.round(A.v + ((B.v - A.v) * k) / steps));
          if (!world.land[j]) sea++;
        }
        for (let k = 0; k <= steps; k++) {
          const j = world.idx(Math.round(A.u + (du * k) / steps), Math.round(A.v + ((B.v - A.v) * k) / steps));
          road[j] = world.land[j] ? 1 : sea > 0 ? 2 : 0;
        }
      }
    }
  }
  const capC = country[world.capital.prov];
  if (!world.provPal) {
    const P = world.seeds.length;
    const padj = Array.from({ length: P }, () => new Set());
    for (let i = 0; i < n; i++) {
      if (!world.land[i]) continue;
      const u = i % MW, v = (i / MW) | 0, a = world.prov[i];
      for (const j of [world.idx(u + 1, v), world.idx(u, v + 1)]) {
        const b = world.prov[j];
        if (world.land[j] && a !== b) { padj[a].add(b); padj[b].add(a); }
      }
    }
    const base = countryPalette(204);
    const dist = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
    const used = new Set();
    world.provPal = [];
    for (let k = 0; k < P; k++) {
      let best = -1, bs = -1;
      for (let c = 0; c < base.length; c++) {
        if (used.has(c)) continue;
        let md = 1e9;
        padj[k].forEach((o) => { if (world.provPal[o] !== undefined) md = Math.min(md, dist(base[c], base[world.provPal[o]])); });
        if (md > bs) { bs = md; best = c; }
      }
      used.add(best);
      world.provPal[k] = best;
    }
  }
  /* Each country wears the colour of its lowest province, fixed per world, so merging or splitting never recolours the others. */
  const colour = (k) => pal[world.provPal[k]];
  const border = (i, u, v) => {
    const a = country[world.prov[i]];
    for (const j of [world.idx(u + 1, v), world.idx(u, v + 1)]) {
      if (world.land[j] && claimed[j] && country[world.prov[j]] !== a) return country[world.prov[j]];
    }
    return -1;
  };
  const ruin = stage === 6;
  const front = [];
  for (let i = 0; i < n; i++) {
    const u = i % MW, v = (i / MW) | 0;
    let c = [world.natural[i * 3], world.natural[i * 3 + 1], world.natural[i * 3 + 2]];
    let nl = [0, 0, 0];
    const L = world.land[i] && !world.river[i];
    if (L && farm[i] && view !== 'countries') {
      const stripe = (u + v * 2) % 4 < 2;
      const fc = famine ? [150, 120, 70] : ruin ? [70, 110, 60] : stripe ? [196, 186, 96] : [128, 170, 76];
      c = mix(c, fc, ruin ? 0.25 : 0.7);
    }
    if (view === 'countries') {
      if (L && claimed[i]) {
        const k = country[world.prov[i]];
        let cc = colour(k);
        if (k === breakaway) cc = [232, 120, 110];
        const lum = (c[0] + c[1] + c[2]) / 600;
        c = mix(scale(cc, 0.86 + lum * 0.35), c, 0.12);
        if (golden) c = mix(c, [255, 214, 120], 0.12);
        const b = border(i, u, v);
        if (b >= 0) {
          const atWar = warPair && ((warPair[0] === k && warPair[1] === b) || (warPair[1] === k && warPair[0] === b));
          const brk = breakaway >= 0 && (k === breakaway || b === breakaway);
          c = atWar ? [255, 90, 70] : brk ? [255, 190, 180] : mix(colour(k), [255, 255, 255], 0.72);
          if (atWar || brk) { nl = [255, 90, 70]; front.push(i); }
          else nl = scale(colour(k), 0.35);
        }
      } else if (!world.land[i]) c = scale(c, 0.55);
      if (ruin && L) c = mix(c, [60, 70, 60], 0.5);
    } else if (view === 'cities') {
      c = scale(mix(c, [70, 80, 96], farm[i] && L ? 0.15 : 0.45), farm[i] && L ? 0.95 : 0.55);
      if (road[i] === 1) c = [176, 150, 112];
      if (road[i] === 2 && (u + v) % 2 === 0) c = [140, 200, 230];
    } else if (road[i] === 1 && !ruin) c = mix(c, [170, 150, 120], 0.6);
    if (road[i] === 1 && stage >= 2 && !ruin) nl = [120, 80, 30];
    if (road[i] === 2 && stage >= 2 && !ruin && view === 'cities') nl = [40, 70, 100];
    day[i * 3] = c[0]; day[i * 3 + 1] = c[1]; day[i * 3 + 2] = c[2];
    night[i * 3] = nl[0]; night[i * 3 + 1] = nl[1]; night[i * 3 + 2] = nl[2];
  }
  for (const i of front) {
    const u0 = i % MW, v0 = (i / MW) | 0;
    for (let dv = -2; dv <= 2; dv++) for (let du = -2; du <= 2; du++) {
      if ((du + dv + 4) % 2) continue;
      const j = world.idx(u0 + du, v0 + dv);
      if (!world.land[j]) continue;
      day[j * 3] = 255; day[j * 3 + 1] = 90; day[j * 3 + 2] = 70;
      night[j * 3] = 255; night[j * 3 + 1] = 90; night[j * 3 + 2] = 70;
    }
  }
  const stamp = (u, v, cd, cn) => {
    const j = world.idx(u, v);
    if (cd) { day[j * 3] = cd[0]; day[j * 3 + 1] = cd[1]; day[j * 3 + 2] = cd[2]; }
    if (cn) { night[j * 3] = Math.max(night[j * 3], cn[0]); night[j * 3 + 1] = Math.max(night[j * 3 + 1], cn[1]); night[j * 3 + 2] = Math.max(night[j * 3 + 2], cn[2]); }
  };
  const lightK = clamp(0.45 + P * 0.7, 0, 1) * (plague ? 0.6 : 1);
  for (const c of cities) {
    const roof = ruin ? [120, 118, 112] : view === 'cities' ? [255, 240, 200] : [222, 214, 200];
    const glow = c.lit ? scale(golden ? [255, 220, 120] : [255, 196, 96], lightK) : null;
    if (stage === 0) { stamp(c.u, c.v, [255, 150, 60], [255, 120, 40]); if (view === 'cities') { stamp(c.u + 1, c.v, [255, 190, 90], [200, 90, 30]); stamp(c.u, c.v + 1, [255, 120, 40], [200, 90, 30]); } continue; }
    if (view === 'countries' && c !== cities[0] && c.size < 2) { stamp(c.u, c.v, [250, 250, 255], glow); continue; }
    const sz = c.size;
    stamp(c.u, c.v, roof, glow);
    if (sz >= 2) { stamp(c.u + 1, c.v, roof, glow); stamp(c.u, c.v + 1, view === 'cities' ? [230, 200, 150] : roof, glow); }
    if (sz >= 3) {
      stamp(c.u + 1, c.v + 1, roof, glow);
      if (view === 'cities' || stage >= 3) { stamp(c.u - 1, c.v, null, glow && scale(glow, 0.6)); stamp(c.u, c.v - 1, null, glow && scale(glow, 0.6)); stamp(c.u + 2, c.v + 1, null, glow && scale(glow, 0.5)); }
    }
    if (ruin) stamp(c.u + 1, c.v, [90, 120, 80], null);
  }
  const countriesNow = new Set(world.seeds.map((_, k) => country[k])).size;
  return { day, night, cities, nC: stage === 0 ? 0 : countriesNow, cover, capC, warPair, breakaway, stage };
}

function renderGlobe(px, layers, opt) {
  const W = px.w, H = px.h;
  const cx = opt.cx !== undefined ? opt.cx : W / 2, cy = opt.cy !== undefined ? opt.cy : H / 2, R = opt.R;
  const rot = opt.rot, tilt = -0.16, ct = Math.cos(tilt), st = Math.sin(tilt);
  const L = opt.light || [-0.8, 0.2, 0.56];
  const time = opt.time || 0;
  const flash = Math.floor(time * 3) % 2;
  if (!opt.keepBg) {
    px.clear([5, 6, 11]);
    const r = rng(77);
    for (let k = 0; k < (W * H) / 90; k++) px.set(r() * W, r() * H, r() < 0.5 ? [70, 80, 120] : [120, 100, 80]);
  }
  for (let y = Math.floor(cy - R - 2); y <= cy + R + 2; y++) {
    for (let x = Math.floor(cx - R - 2); x <= cx + R + 2; x++) {
      const nx = (x + 0.5 - cx) / R, ny = (y + 0.5 - cy) / R;
      const d2 = nx * nx + ny * ny;
      if (d2 > 1) {
        if (d2 < 1.06) px.blend(x, y, [110, 170, 230], 0.35 * (1 - (d2 - 1) / 0.06));
        continue;
      }
      const nz = Math.sqrt(1 - d2);
      const wy = -ny * ct - nz * st, wz = -ny * st + nz * ct;
      const lat = Math.asin(clamp(wy, -1, 1));
      const lon = Math.atan2(nx, wz) + rot;
      const u = Math.floor((((lon / (Math.PI * 2)) % 1) + 1) % 1 * MW) % MW;
      const v = clamp(Math.floor((0.5 - lat / Math.PI) * MH), 0, MH - 1);
      const i = (v * MW + u) * 3;
      const lit = nx * L[0] - ny * L[1] + nz * L[2];
      const dayK = smooth((lit + 0.08) / 0.3);
      const shade = 0.55 + 0.45 * clamp(lit, 0, 1);
      let col = [layers.day[i] * shade, layers.day[i + 1] * shade, layers.day[i + 2] * shade];
      const nightBase = [layers.day[i] * 0.07 + 3, layers.day[i + 1] * 0.07 + 5, layers.day[i + 2] * 0.09 + 12];
      let nl = [layers.night[i], layers.night[i + 1], layers.night[i + 2]];
      if (opt.war && nl[0] > 200 && nl[1] < 120) { col = flash ? [255, 240, 220] : [255, 70, 50]; nl = flash ? [255, 200, 160] : [255, 60, 40]; }
      const night = [nightBase[0] + nl[0], nightBase[1] + nl[1], nightBase[2] + nl[2]];
      const t = dayK > bayer(x, y) * 0.999 ? dayK : dayK * 0.6;
      const c = mix(night, col, t);
      const rim = 1 - nz;
      px.set(x, y, mix(c, [120, 180, 240], rim * rim * 0.45));
    }
  }
  return { cx, cy, R, rot, tilt, project(u, v) {
    const lon = ((u + 0.5) / MW) * Math.PI * 2 - rot, lat = (0.5 - (v + 0.5) / MH) * Math.PI;
    const x = Math.cos(lat) * Math.sin(lon), wy = Math.sin(lat), wz = Math.cos(lat) * Math.cos(lon);
    const ny = -(wy * ct + wz * st) , nz = -wy * st + wz * ct;
    return { x: cx + x * R, y: cy + ny * R, front: nz > 0.05 };
  } };
}

/* Orbit traffic, stations and departing ships: from the space age on. */
function renderOrbit(px, g, stage, time, front) {
  if (stage < 3 || stage === 6) return;
  const n = stage === 3 ? 8 : stage === 5 ? 5 : 20;
  for (let k = 0; k < n; k++) {
    const inc = 0.5 + (k % 3) * 0.35;
    const a = time * (0.35 + (k % 4) * 0.08) + k * 2.1;
    const rr = g.R * (1.12 + (k % 3) * 0.06);
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const y = z * Math.sin(inc) * 0.35;
    const isFront = Math.sin(a) > 0;
    if (isFront !== front) continue;
    px.set(g.cx + x, g.cy + y, k % 5 === 0 ? [255, 210, 140] : [220, 236, 255]);
  }
  if (g.R < 40 && front && stage === 4) {
    const ring = g.R * 1.28;
    for (let a = 0; a < Math.PI * 2; a += 0.04) {
      const x = g.cx + Math.cos(a) * ring, y = g.cy + Math.sin(a) * ring * 0.22;
      if (Math.sin(a) > -0.2) px.blend(x, y, stage === 4 ? [255, 214, 140] : [159, 224, 230], stage === 4 ? 0.8 : 0.55);
    }
  }
  if (stage === 4 && front) {
    for (let k = 0; k < 4; k++) {
      const p = (time * 0.18 + k * 0.25) % 1;
      const dir = [0.9, -0.5 + k * 0.3];
      const x0 = g.cx + dir[0] * g.R * (1.05 + p * 1.6), y0 = g.cy + dir[1] * g.R * (0.6 + p * 1.2);
      px.set(x0, y0, [255, 255, 255]);
      px.blend(x0 - 1, y0 - dir[1] * 0.5, [159, 224, 230], 0.6);
      px.blend(x0 - 2, y0 - dir[1], [159, 224, 230], 0.3);
    }
  }
}

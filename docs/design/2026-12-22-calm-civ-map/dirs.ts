/* The three calm maps. Each has an `under` (beneath the stars) and an `over` (after them), in whole art pixels and palette inks. */
import type { Framebuffer } from './src/render/framebuffer'
import type { Built, V } from './civ'
import { get } from './civ'
import { hash32 } from './src/sim/rng'
import { PALETTE_SIZE } from './src/render/palette'
import { giantCorePx, starCorePx } from './src/render/stars'
import { flowLevelOf, flowMulOf, grossOf } from './src/app/civFlow'
import { crown } from './src/render/civMarks'
import { galaxyShares } from './src/app/civShare'
import { C, nightOf, inks, MAP_INK } from './ink'
export const sm = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const h01 = (a: number, b: number): number => hash32(a, b) / 4294967296
export interface Held { x: number; y: number; core: number; civ: number; hue: number; tone: number; cap: boolean; rebel: boolean; war: boolean; plate: number; id: number; row: number; share: number }
export interface Opt { sel?: number; shareOf?: (x: number, y: number) => number; art?: number; plain?: boolean }
export const TAU = Math.PI * 2
/* In the peoples' view star discs are drawn slimmer while the stars stand close, so a crowded core keeps its gaps. */
export const slim = (zoom: number): number => 0.45 + 0.55 * sm(0.5, 3, zoom)
/* The stars a people holds, as this view shows them. */
export function heldOf(b: Built, o: V, shareOf?: (x: number, y: number) => number): Held[] {
  const { layer } = b, bk = layer.book, r = get(o.rec), out: Held[] = [], done = new Set<number>()
  const add = (i: number, x: number, y: number, civ: number, cap: boolean, rebel: boolean, row: number): void => {
    if (!(x > -40 && y > -40 && x < o.w + 40 && y < o.h + 40)) return
    const hue = layer.hues.hueOf(civ); if (hue < 0) return
    const share = shareOf ? shareOf(x, y) : 0, px = Math.max(1, r.radius[i] * o.zoom * slim(o.zoom)), plate = layer.swarms.plated.has(r.sysId[i]) ? b.input.plateAt(i) : 0
    const core = plate > 0 ? plate : r.kind[i] !== 2 && r.kind[i] !== 1 ? 1 : (r.flags[i] & 2) ? giantCorePx(px, 1) : starCorePx(px)
    out.push({ x, y, core: 1 + (core - 1) * (1 - share), civ, hue, tone: layer.hues.patternOf(civ), cap, rebel, war: bk.civs.get(civ)?.pattern === 11, plate, id: r.id[i], row, share }); if (cap) done.add(civ)
  }
  for (let k = 0; k < bk.count; k++) { if (bk.isMark(k)) continue; const i = bk.indexOfRow(k); if (i < 0) continue; const c = bk.civs.get(bk.civ[k]); add(i, layer.map.rowX[k], layer.map.rowY[k], bk.civ[k], c !== undefined && bk.capitalSysOf(c) === bk.sys[k], (bk.flags[k] & 2) !== 0, k) }
  for (const c of bk.civs.values()) if (!done.has(c.id)) { const i = bk.indexOfSys.get(bk.capitalSysOf(c)); if (i !== undefined) add(i, b.cam.worldToScreenX(b.v.x[i]), b.cam.worldToScreenY(b.v.y[i]), c.id, true, false, -1) }
  return out
}
const px = (fb: Framebuffer, x: number, y: number, c: number): void => { if (x >= 0 && y >= 0 && x < fb.width && y < fb.height) fb.pixels[y * fb.width + x] = c }
/* Nebulae keep their colour: the pixels the effects wrote this frame (the build marks them as they are drawn). */
export const NEB = new WeakMap<object, Int16Array>()
/* The art steps back; an inhabited star keeps its light, so lit means lived in. */
export function stepBack(fb: Framebuffer, held: readonly Held[], d: number, keep = 1, glow = 0.45, T = nightOf(d)): void {
  if (d >= 0.999) { for (let i = 0; i < fb.emissive.length; i++) fb.emissive[i] *= 0.16; return }
  const w = fb.width, h = fb.height, mask = new Uint8Array(w * h)
  for (const s of held) { const R = s.core + keep, x0 = Math.round(s.x), y0 = Math.round(s.y), n = Math.ceil(R); for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) if (x * x + y * y <= R * R + 0.5 && x0 + x >= 0 && y0 + y >= 0 && x0 + x < w && y0 + y < h) mask[(y0 + y) * w + x0 + x] = 1 }
  const neb = NEB.get(fb)
  for (let i = 0; i < w * h; i++) if (mask[i] === 0) { if (neb !== undefined && neb[i] === fb.pixels[i]) continue; const p = fb.pixels[i]; if (p < PALETTE_SIZE) fb.pixels[i] = T[p] }
  for (let i = 0; i < w * h * 3; i++) fb.emissive[i] *= mask[(i / 3) | 0] ? glow : glow * d
}
/* ---- traffic, shared by all three ---- */
export interface Lane { p: number; q: number; civ: number; hue: number; tone: number; level: number; busy: number; ax: number; ay: number; bx: number; by: number; mx: number; my: number; len: number; seed: number; show: number }
export function lanesOf(b: Built, o: V): Lane[] {
  const { layer } = b, m = layer.map, bk = layer.book, S = layer.shapes, tr = m.tradeFlow.trunk, out: Lane[] = []; tr.sync(bk, S)
  const off = (x: number, y: number): number => Math.max(0, -x, -y, x - o.w, y - o.h)
  for (let k = 0; k < S.routeCount; k++) {
    let p = S.routes[2 * k], q = S.routes[2 * k + 1]; const hue = layer.hues.hueOf(bk.civ[p]); if (hue < 0) continue
    if (!Number.isFinite(m.rowX[p]) || !Number.isFinite(m.rowX[q])) continue
    const info = bk.civs.get(bk.civ[p]), mul = info ? flowMulOf(info.pattern, layer.fx.phase.get(info.id) ?? 0) : 0, lane = tr.laneOf(p, q, bk.sys[p], bk.sys[q])
    const level = flowLevelOf(Math.abs(lane) * grossOf(bk.share[p], bk.share[q], bk.stock[p], bk.stock[q]) * mul); if (level < 0) continue
    const seed = hash32(Math.min(bk.sys[p], bk.sys[q]), Math.max(bk.sys[p], bk.sys[q]))
    if (lane < 0) [p, q] = [q, p]
    const ax = m.rowX[p], ay = m.rowY[p], bx = m.rowX[q], by = m.rowY[q], len = Math.hypot(bx - ax, by - ay)
    /* A lane is seen by how near its nearest end is, so none appears at once. */
    const show = sm(0.05, 0.12, o.zoom) * (1 - sm(0, 60, Math.min(off(ax, ay), off(bx, by)))); if (show <= 0 || len < 6) continue
    const low = bk.sys[p] < bk.sys[q] ? 1 : -1, bow = 0.16 * ((seed & 1) ? 1 : -1) * low
    out.push({ p, q, civ: bk.civ[p], hue, tone: layer.hues.patternOf(bk.civ[p]), level, busy: Math.abs(lane), ax, ay, bx, by, mx: (ax + bx) / 2 - (by - ay) * bow, my: (ay + by) / 2 + (bx - ax) * bow, len: len * 1.04, seed, show })
  }
  return out
}
const at = (l: Lane, u: number): [number, number] => { const a = (1 - u) ** 2, m = 2 * u * (1 - u), c = u * u; return [a * l.ax + m * l.mx + c * l.bx, a * l.ay + m * l.my + c * l.by] }
/* The lane itself: a thread of single dots, or for the chosen people a whole line. */
export function threads(fb: Framebuffer, lanes: readonly Lane[], inkOf: (l: Lane) => number, every: (l: Lane) => number): void {
  for (const l of lanes) { const c = inkOf(l), e = every(l); if (e <= 0 || c < 0) continue; const n = Math.ceil(l.len / e); let lx = -99, ly = -99
    for (let k = 1; k < n; k++) { const u = k / n; if (u * l.len < 5 || (1 - u) * l.len < 5) continue; if (h01(l.seed, k) >= l.show) continue; const [x, y] = at(l, u), X = Math.round(x), Y = Math.round(y); if (X === lx && Y === ly) continue; lx = X; ly = Y; if (X < 0 || Y < 0 || X >= fb.width || Y >= fb.height) continue; px(fb, X, Y, c) } }
}
/* Only the busiest few lanes in view keep a thread, so a trunk reads and the rest is lights alone. */
export function trunks(lanes: readonly Lane[], max: number): Set<Lane> { return new Set(lanes.filter((l) => l.level > 0).sort((a, b) => b.busy - a.busy || a.seed - b.seed).slice(0, max)) }
const GAP = [48, 32, 24, 16]
const MAX_LIGHTS = 110
export let heads = 0
/* Moving lights: a pale head and a tail that sinks into the lane, always whole pixels, never dithered. */
export function lights(fb: Framebuffer, lanes: readonly Lane[], flow: number, tail: (l: Lane) => readonly number[], glow = 0, speed = 16): void {
  heads = 0; let sum = 0; for (const l of lanes) if (tail(l).length > 0) sum += (Math.min(l.len, 300) * l.show) / GAP[l.level]
  const keep = Math.min(1, MAX_LIGHTS / sum)
  for (const l of lanes) { const t = tail(l); if (t.length === 0) continue; const gap = GAP[l.level], M = 96 / gap, n = Math.floor(l.len / gap) + 2, d0 = (flow * speed + (l.seed % 1024)) / gap, turn = Math.floor(d0)
    for (let k = -1; k < n; k++) { const d = (k + d0 - turn) * gap; if (d < 4 || d > l.len - 4) continue; if (h01(l.seed, (((k - turn) % M) + M) % M) >= l.show * (l.level > 1 ? Math.max(keep, 0.6) : keep)) continue; heads++
      for (let j = t.length - 1; j >= 0; j--) { const dd = d - j; if (dd < 3) continue; const [x, y] = at(l, dd / l.len); px(fb, Math.round(x), Math.round(y), t[j]); if (j === 0 && glow > 0) fb.emit(x, y, t[Math.min(1, t.length - 1)], glow) } } }
}
/* A real ship keeps its white head and a long wake. */
export function ships(fb: Framebuffer, b: Built): void { const s = b.scene!.ships; for (let o = 0; o < s.length; o += 5) { const L = Math.hypot(s[o] - s[o + 2], s[o + 1] - s[o + 3]) || 1, n = Math.min(12, L); for (let j = Math.floor(n); j >= 0; j--) px(fb, Math.round(s[o] + (s[o + 2] - s[o]) * j / L), Math.round(s[o + 1] + (s[o + 3] - s[o + 1]) * j / L), j === 0 ? MAP_INK.ship : s[o + 4]) } }
/* ---- capitals ---- */
/* A held star's own point: one soft pixel while the stars stand close, then a small square with a bright corner. */
export function lamp(fb: Framebuffer, X: number, Y: number, i: ReturnType<typeof inks>, zoom: number): void { if (zoom < 0.36 + 0.2 * h01(X * 7 + Y, 9)) { px(fb, X, Y, i.line); return } px(fb, X, Y, i.pale); px(fb, X + 1, Y, i.line); px(fb, X, Y + 1, i.line); px(fb, X + 1, Y + 1, i.shade) }
/* The thin collar a held star wears where the ground cannot say whose it is. */
export function collar(fb: Framebuffer, s: Held, r: number, ink: number): void { const X = Math.round(s.x), Y = Math.round(s.y), n = Math.ceil(r); for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) { const d = Math.hypot(x, y); if (d <= r + 0.3 && d > r - 0.7) px(fb, X + x, Y + y, ink) } }
/* A capital: a four-point spark in the people's pale ink round its star, and a crown once there is room. */
export function capital(fb: Framebuffer, s: Held, ink: number, withCrown: boolean): void {
  const x = Math.round(s.x), y = Math.round(s.y), r = Math.ceil(s.core) + 2
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let j = 0; j < 2; j++) px(fb, x + dx * (r + j), y + dy * (r + j), ink)
  if (withCrown) crown(fb, s.x, s.y - s.core - 3, 1)
}
/* Capitals nobody else crowds, biggest people first. */
export function roomy(b: Built, held: readonly Held[], gap: number, max: number): Set<Held> {
  const caps = held.filter((s) => s.cap).sort((p, q) => (b.layer.book.civs.get(q.civ)?.lights ?? 0) - (b.layer.book.civs.get(p.civ)?.lights ?? 0) || p.civ - q.civ), out = new Set<Held>()
  for (const s of caps) { if (out.size >= max) break; let ok = true; for (const q of out) if (Math.hypot(q.x - s.x, q.y - s.y) < gap) ok = false; if (ok) out.add(s) }
  return out
}
/* ---- war: rebels and loyal stars that face each other ---- */
export function warPairs(held: readonly Held[], reach: number): [Held, Held][] {
  const out: [Held, Held][] = []
  for (const s of held) if (s.war && s.rebel) { let best: Held | null = null, bd = reach; for (const q of held) if (q.civ === s.civ && !q.rebel) { const d = Math.hypot(q.x - s.x, q.y - s.y); if (d < bd) { bd = d; best = q } } if (best) out.push([s, best]) }
  return out
}
/* A clash between two stars of a people at war: a short warm bar halfway, with a spark that swings between them. */
export function clash(fb: Framebuffer, a: Held, q: Held, t: number): void {
  const dx = q.x - a.x, dy = q.y - a.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, mx = (a.x + q.x) / 2, my = (a.y + q.y) / 2
  for (let j = -2; j <= 2; j++) px(fb, Math.round(mx - uy * j), Math.round(my + ux * j), MAP_INK.front)
  const lo = Math.min(L / 2, a.core + 3), u = lo + (L - 2 * lo) * (0.5 - 0.5 * Math.cos(t * 2.2 + (a.id % 64) / 10)); px(fb, Math.round(a.x + ux * u), Math.round(a.y + uy * u), MAP_INK.hatch)
}
/* ---- fields for washes and halos ---- */
/* Nearest-holder halos: every pixel within reach of a held star belongs to the nearest one (by distance from its edge); own halos join, and where two peoples meet a dark seam is left. */
export function halos(fb: Framebuffer, held: readonly Held[], reach: (s: Held) => number, paint: (s: Held, d: number, R: number, x: number, y: number) => number, seam = true, seamInk: (a: Held, q: Held) => number = () => -1): void {
  const w = fb.width, h = fb.height, own = new Int16Array(w * h).fill(-1), dist = new Float32Array(w * h).fill(1e9)
  held.forEach((s, k) => { const R = s.core + reach(s), n = Math.ceil(R), X = Math.round(s.x), Y = Math.round(s.y); for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) { const x = X + dx, y = Y + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue; const d = Math.hypot(dx, dy); if (d > R + 0.3) continue; const e = d - s.core * 0.5, i = y * w + x; if (e < dist[i] || (e === dist[i] && s.civ < held[own[i]].civ)) { dist[i] = e; own[i] = k } } })
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, k = own[i]; if (k < 0) continue; const s = held[k]; let cut: Held | null = null
    if (seam) for (const j of [x < w - 1 ? i + 1 : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && own[j] >= 0 && held[own[j]].civ !== s.civ) { cut = held[own[j]]; break }
    const c = cut ? seamInk(s, cut) : paint(s, Math.hypot(x - Math.round(s.x), y - Math.round(s.y)), s.core + reach(s), x, y); if (c >= 0) fb.pixels[i] = c }
}
/* The part of a pixel the camera sits between two pixels by: taken off every star, so the ground slides whole with a pan and never crawls. */
export const restOf = (b: Built, o: V): [number, number] => { const x = o.w / 2 - b.cam.x * b.cam.zoom, y = o.h / 2 - b.cam.y * b.cam.zoom; return [x - Math.round(x), y - Math.round(y)] }
/* Each pixel's nearest held star (by the distance past half its disc), within a reach. */
export function nearest(fb: Framebuffer, held: readonly Held[], reach: (s: Held) => number, rest: readonly [number, number] = [0, 0]): Int16Array {
  const w = fb.width, h = fb.height, own = new Int16Array(w * h).fill(-1), dist = new Float32Array(w * h).fill(1e9)
  held.forEach((s, k) => { const R = Math.max(s.core + 2, reach(s) + (s.plate > 0 ? s.plate * 0.6 : 0)), n = Math.ceil(R), X = Math.round(s.x - rest[0]), Y = Math.round(s.y - rest[1]); for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) { const x = X + dx, y = Y + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue; const d2 = dx * dx + dy * dy; if (d2 > (R + 0.3) ** 2) continue; const i = y * w + x; if (d2 < dist[i] || (d2 === dist[i] && s.civ < held[own[i]].civ)) { dist[i] = d2; own[i] = k } } })
  return own
}
/* A lane's light by how busy it is: a frontier lane's is a faint spark, a trunk's a bright one. */
export const tails = (l: Lane): readonly number[] => { const q = inks(l.hue, l.tone); return l.level === 0 ? [q.pale, q.shade] : l.level === 1 ? [q.pale, q.line, q.shade] : [MAP_INK.ship, q.pale, q.shade, q.tint] }
export interface Ground { w: number; h: number; cell: number; ox: number; oy: number; total: Float32Array; best: Float32Array; lead: Int32Array; hue: Map<number, [number, number]> }
/* Settled ground: summed kernels per people, on a lattice fixed to the world. */
export function ground(b: Built, o: V, held: readonly Held[], R: number, cell: number): Ground {
  const ax = o.w / 2 - b.cam.x * b.cam.zoom, ay = o.h / 2 - b.cam.y * b.cam.zoom, ox = Math.round(ax) - cell * Math.ceil(Math.round(ax) / cell), oy = Math.round(ay) - cell * Math.ceil(Math.round(ay) / cell)
  const w = Math.ceil((o.w - ox) / cell) + 1, h = Math.ceil((o.h - oy) / cell) + 1, total = new Float32Array(w * h), best = new Float32Array(w * h), lead = new Int32Array(w * h).fill(-1), acc = new Float32Array(w * h), hue = new Map<number, [number, number]>()
  const by = new Map<number, Held[]>(); for (const s of held) { (by.get(s.civ) ?? by.set(s.civ, []).get(s.civ)!).push(s); hue.set(s.civ, [s.hue, s.tone]) }
  for (const [civ, list] of by) { const hit: number[] = []
    for (const s of list) { const c0 = Math.max(0, Math.floor((s.x - R - ox) / cell)), c1 = Math.min(w - 1, Math.floor((s.x + R - ox) / cell)), r0 = Math.max(0, Math.floor((s.y - R - oy) / cell)), r1 = Math.min(h - 1, Math.floor((s.y + R - oy) / cell)); for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const q = 1 - ((ox + (c + .5) * cell - s.x) ** 2 + (oy + (r + .5) * cell - s.y) ** 2) / (R * R); if (q <= 0) continue; const i = r * w + c; if (acc[i] === 0) hit.push(i); acc[i] += q * q } }
    for (const i of hit) { const v = acc[i]; acc[i] = 0; total[i] += v; if (v > best[i]) { best[i] = v; lead[i] = civ } } }
  return { w, h, cell, ox, oy, total, best, lead, hue }
}
void TAU

/* ---- far: a ring round each galaxy with peoples, its lit part the settled share, one arc a people ---- */
const mid = (a: number[]): number => { a.sort((p, q) => p - q); return a[a.length >> 1] }
/* The ring sits on the settled stars themselves (their median and the reach of four in five), so it never stands beside its galaxy. */
export function shareRings(fb: Framebuffer, b: Built, o: V, sel: number): void {
  if (!b.gs.some((g) => g.radius * o.zoom < 70 && Math.abs(b.cam.worldToScreenX(g.cx) - o.w / 2) < o.w / 2 + 200 && Math.abs(b.cam.worldToScreenY(g.cy) - o.h / 2) < o.h / 2 + 200)) return
  const bk = b.layer.book, m = b.layer.map, of = new Map<number, number>(); b.gs.forEach((g, k) => { for (const id of g.members) of.set(id, k) })
  const pts: { x: number[]; y: number[]; n: Map<number, number> }[] = b.gs.map(() => ({ x: [], y: [], n: new Map() }))
  for (let k = 0; k < bk.count; k++) { if (bk.isMark(k)) continue; const i = bk.indexOfRow(k); if (i < 0) continue; const g = of.get(b.v.id[i]); if (g === undefined || !Number.isFinite(m.rowX[k])) continue; const p = pts[g]; p.x.push(m.rowX[k]); p.y.push(m.rowY[k]); p.n.set(bk.civ[k], (p.n.get(bk.civ[k]) ?? 0) + 1) }
  b.gs.forEach((g, k) => {
    const p = pts[k]; if (p.x.length === 0) return
    const sh = galaxyShares(bk, g.members, g.count), whole = Math.max(1, sh.settled + sh.rest), cx = mid([...p.x]), cy = mid([...p.y]), ds = p.x.map((x, j) => Math.hypot(x - cx, p.y[j] - cy)).sort((q, r) => q - r), reach = ds[Math.floor(ds.length * 0.8)]
    const a = 1 - sm(34, 62, reach); if (a <= 0 || cx < -60 || cy < -60 || cx > o.w + 60 || cy > o.h + 60) return
    const R = Math.max(6, reach * 1.15 + 4), X = Math.round(cx), Y = Math.round(cy), arcs = [...sh.civs].sort((q, r) => r.here - q.here || q.civ - r.civ), ends: number[] = []; let sum = 0; for (const c of arcs) { sum += c.here / whole; ends.push(sum) }
    const n = Math.ceil(R + 3)
    for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) { const d = Math.hypot(x, y) - R; if (d < -1.6 || d > 2.4) continue
      if (h01((x + 512) * 1024 + y + 512, 0x51) >= a) continue
      if (d < -0.6 || d > 1.4) { px(fb, X + x, Y + y, C.void); continue }
      const u = (Math.atan2(x, -y) / TAU + 1) % 1; let j = 0; while (j < arcs.length && u >= ends[j]) j++
      const c = arcs[j]; if (c === undefined) { px(fb, X + x, Y + y, C.navy); continue }
      const hue = b.layer.hues.hueOf(c.civ); if (hue < 0) { px(fb, X + x, Y + y, C.slate); continue } const q = inks(hue, 0); px(fb, X + x, Y + y, sel >= 0 && sel !== c.civ ? q.wash : d < 0.4 ? q.fill : q.pale) }
  })
}
/* ---- what all three share on top: ships, clashes, capitals and, from afar, the share ring ---- */
export function topMarks(fb: Framebuffer, b: Built, o: V, held: readonly Held[], sel: number): void {
  const on = (c: number): boolean => sel < 0 || c === sel
  ships(fb, b); if (o.zoom > 0.05) for (const [p, q] of warPairs(held, 26)) if (on(p.civ)) { if (shown(p, o.zoom)) clash(fb, p, q, o.t ?? 7.3) }
  shareRings(fb, b, o, sel)
  { const live = held.filter((q) => on(q.civ) && shown(q, o.zoom)), crowns = roomy(b, live, 40, 8); for (const q of live) if (q.cap) capital(fb, q, inks(q.hue, q.tone).pale, crowns.has(q)) }
}
export function traffic(fb: Framebuffer, b: Built, o: V, sel: number, glow = 0): void {
  if (o.zoom < 0.05) return
  const lanes = lanesOf(b, o).filter((l) => sel < 0 || l.civ === sel), T = trunks(lanes, sel >= 0 ? 22 : 10)
  threads(fb, lanes, (l) => inks(l.hue, l.tone).shade, (l) => (T.has(l) ? 4 : 0)); lights(fb, lanes, o.t ?? 7.3, tails, glow)
}
/* A held star's mark comes in one star at a time as its galaxy opens, each at its own fixed zoom. */
export const shown = (q: Held, zoom: number): boolean => (q.id * 0.618034) % 1 < sm(0.05, 0.12, zoom)
/* The art steps back only as far as there are settled stars to read: a young universe keeps its galaxy bright. */
export const dimOf = (b: Built, zoom: number, to = 0.34): number => { const full = to + (0.66 - to) * (1 - sm(4, 90, b.layer.book.count)); return Math.round((1 - (1 - full) * sm(0.02, 0.12, zoom) * (1 - b.system)) * 50) / 50 }

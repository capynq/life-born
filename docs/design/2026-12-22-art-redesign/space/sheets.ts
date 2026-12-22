import { Sheet, GOLD, DIM, INK, type Panel } from './lib'
import { textW } from './font'
import { shot, Kind, type Body } from './game'
import { selfPanel } from './today'
import { mapNew, mapToday, withPairs } from './mapnew'
import { blit, dwarfStamp, glow, newGiant, newStar, neutronStamp, pairStamp, rogueStamp, sizeOf, youngStamp } from './nstar'
import { NewStar } from './nclose'
import { look } from './b1'
import { planetary, supernova, type Death, type Shape } from './ndeath'
import { sysPanel, type SysOpt } from './sysnew'
import { drawCometHead } from './src/render/cometHead'
import { drawNewComet } from './nsystem'
import { C } from './src/render/palette'
import { drawMarks } from './src/render/civMarks'
const HALF = 537, GAP = 6
class Book {
  s = new Sheet(9000); y = 0
  title(t: string): void { this.s.say(t, 16, this.y + 14, 6, GOLD); this.y += 72; this.s.mid('TODAY', 0, HALF, this.y, 5, DIM); this.s.mid('NEW', HALF + GAP, HALF, this.y, 5, INK); this.y += 48 }
  head(t: string): void { if (textW(t, 4) > 1050) throw new Error('long: ' + t + textW(t, 4)); this.s.say(t, 14, this.y + 8, 4, GOLD); this.y += 46 }
  pair(l: Panel[], r: Panel[], caps: string[] = []): void {
    const h = Math.max(...l.map((p) => p.h), ...r.map((p) => p.h))
    for (const [side, ps] of [[0, l], [HALF + GAP, r]] as const) { const w = Math.floor(HALF / ps.length); ps.forEach((p, i) => { this.s.put(p, side + i * w, this.y); if (caps[i]) this.s.mid(caps[i], side + i * w, w, this.y + h + 8, 3, DIM) }) }
    this.y += h + (caps.length ? 40 : 6)
  }
  wide(p: Panel): void { this.s.put(p, 0, this.y); this.y += p.h + 6 }
  async save(name: string): Promise<void> { const o = new Sheet(this.y + 8); o.out.set(this.s.out.subarray(0, o.out.length)); await o.save(name); const id = Bun.spawnSync(['sips', '-Z', String(Math.round((o.h * 390) / 1080)), name, '--out', 'phone-' + name]); void id }
}
const v = await withPairs('settled-war')
const cell = (n: number, k: number, h: number): { w: number; h: number; k: number } => ({ w: Math.floor(HALF / n / k), h, k })
const cx = 240, cy = 150
const old = (b: Partial<Body>, c: any, zoom = 3): Panel => shot([{ kind: Kind.Star, mass: 10, id: 5, life: 0.4, age: 500, ...b } as Body], { zoom, ...c })
const neu = (f: (fb: any) => void, c: any, zoom = 3): Panel => shot([], { zoom, ...c, after: f })
function starsMap(b: Book, short = false): void {
  b.head('A REAL GALAXY, REAL SIZE'); const o = { zoom: 1.4, x: 15208, y: 8478, w: 179, h: short ? 130 : 190 }; b.pair([mapToday(v, o)], [mapNew(v, o)])
  const ms = [[2.5, 6, 10.5], [16.5, 25, 60]]
  b.head('CLOSER: SIZE AND COLOUR FOLLOW MASS')
  for (const m of short ? [[2.5, 10.5, 60]] : ms) { const c = cell(3, 5, 32); b.pair(m.map((q, i) => old({ mass: q, id: 1202 + i }, c)), m.map((q, i) => neu((fb) => newStar(fb, cx, cy, 5, q, 3, 1202 + i, q < 5 ? 0.15 : q < 8 ? 0.02 : 0), c)), m.map((q) => `${q}`)) }
  if (short) return
  b.head('THE COMMON STARS, REAL SIZE'); { const c = { w: 179, h: 30, k: 3 }, m = [3, 4, 5, 6, 8, 10, 12, 14]; const at = (fb: any, f: (x: number, q: number, i: number) => void): void => m.forEach((q, i) => f(cx - 77 + i * 22, q, i)); b.pair([shot(m.map((q, i) => ({ kind: Kind.Star, mass: q, id: 1300 + i, x: (-77 + i * 22) / 3, life: 0.4, age: 500 })), { zoom: 3, ...c })], [neu((fb) => at(fb, (x, q, i) => newStar(fb, x, cy, 5, q, 3, 1300 + i, q < 4 ? 0.15 : q < 6 ? 0.03 : 0)), c)]) }
  b.head('PEOPLED STARS: THE MARK MOVES ASIDE'); { const c = cell(3, 6, 24), mk = (fb: any, x: number, y: number): void => drawMarks(fb, { pips: [x, y, 73, 1, 0], rings: [], diamonds: [], dots: [], lines: [], crowns: [], ships: [] } as never, 1); const ms3 = [3, 6, 12]; b.pair(ms3.map((q, i) => shot([{ kind: Kind.Star, mass: q, id: 1202 + i, life: 0.4, age: 500 }], { zoom: 3, ...c, after: (fb) => mk(fb, cx, cy) })), ms3.map((q, i) => neu((fb) => { newStar(fb, cx, cy, 5, q, 3, 1303 + i, 0); const e = Math.round(sizeOf(q) * 0.72) + 2; mk(fb, cx + e, cy + e) }, c)), ['3', '6', '12']) }
  b.head('GIANTS SWELL AND BOIL AS FUEL RUNS OUT'); { const c = cell(3, 5, 34), g = [[9, 0.91], [9, 0.96], [25, 0.99]]; b.pair(g.map(([m, l], i) => old({ mass: m, life: l, flags: 2, id: 40 + i, radius: 8 }, c)), g.map(([m, l], i) => neu((fb) => newGiant(fb, cx, cy, 12, m, l, 5, 40 + i), c)), ['EARLY', 'LATER', 'HEAVY']) }
  b.head('YOUNG STARS AND PAIRS SHOW WHAT THEY ARE'); { const c = cell(3, 6, 26); b.pair([old({ mass: 9, age: 1 }, c), old({ mass: 18, pair: [1, 13, 5, 0.5] }, c), old({ mass: 12, pair: [1, 8, 4, 300] }, c)], [neu((fb) => { glow(fb, cx, cy, 14, C.ember, 0.8); blit(fb, cx, cy, youngStamp(9, 1)) }, c), neu((fb) => { glow(fb, cx, cy, 18, C.starYellow, 0.7); blit(fb, cx, cy, pairStamp(13, 5, 0.6, false)) }, c), neu((fb) => { glow(fb, cx, cy, 16, C.starYellow, 0.6); blit(fb, cx, cy, pairStamp(8, 4, 3.8, true)) }, c)], ['YOUNG', 'CLOSE', 'WIDE']) }
  b.head('DEAD STARS COOL FROM WHITE TO ORANGE'); { const c = cell(3, 6, 22), a = [10, 800, 3000]; b.pair(a.map((q) => old({ kind: Kind.WhiteDwarf, mass: 3, age: q }, c)), a.map((q) => neu((fb) => { blit(fb, cx, cy, dwarfStamp(q)); glow(fb, cx, cy, 6, q < 60 ? C.starBlue : C.starOrange, 0.4) }, c)), ['NEW', 'OLDER', 'OLD']) }
  b.head('LOST WORLDS ARE WORLDS, NOT TARGETS'); { const c = cell(3, 6, 20); b.pair([1, 2, 3].map((i) => old({ kind: 1, mass: 0.1, flags: 4, id: i }, c)), (['rock', 'ice', 'gas'] as const).map((k) => neu((fb) => blit(fb, cx, cy, rogueStamp(k)), c)), ['ROCK', 'ICE', 'GAS']) }
}
const close = (m: number, om: number, id: number, giant: boolean, size: number, k: number, R: number): [Panel, Panel] => [selfPanel({ mass: m, id, omega: om, giant }, size, k, R), shot([], { zoom: 9000, w: size, h: size, k, clouds: false, after: (fb) => new NewStar().draw(fb, cx, cy, R, look(m, om, id, giant), 0.6, 3) })]
const STARS: [string, number, number, number, boolean][] = [['RED DWARF: BIG SPOTS, TALL LOOPS', 2.5, 1.2e-6, 11, false], ['SUN: FINE CELLS, FEW SPOTS, CORONA', 10.5, 3.9e-6, 3, false], ['FAST SPINNER: FLAT, BANDED', 20, 1.4e-4, 5, false], ['BLUE STAR: BANDS AND WIND', 60, 1.1e-5, 6, false], ['GIANT: A FEW HUGE CELLS, ROUGH EDGE', 9, 1e-7, 7, true]]
function starsClose(b: Book, short = false): void {
  for (const [n, m, om, id, g] of short ? [STARS[1], STARS[3]] : STARS) { b.head(n); const [l, r] = close(m, om, id, g, 179, 3, 62); b.pair([l], [r]) }
  if (short) return
  b.head('MAP DOT INTO CLOSE-UP: SAME COLOUR'); { const o = { w: 89, h: 40, k: 3 }; for (const two of [[STARS[0], STARS[1]], [STARS[2], STARS[3]]]) b.pair(two.map(([, m, om, id]) => { const a = shot([{ kind: Kind.Star, mass: m, id, life: 0.4, age: 500 }], { zoom: 3, w: 29, h: 40, k: 3 }), z = selfPanel({ mass: m, id, omega: om }, 60, 3, 16); return join(a, z, 40) }), two.map(([, m, om, id]) => shot([], { zoom: 9000, ...o, clouds: false, after: (fb) => { newStar(fb, cx - 30, cy, 5, m, 3, id); new NewStar().draw(fb, cx + 14, cy, 16, look(m, om, id), 0.6, 3) } }))) }
  b.head('ONE STAR GROWING ON SCREEN, REAL SIZE'); const rs = [9, 18, 30]; const c = rs.map((R) => close(10.5, 3.9e-6, 3, false, 59, 3, Math.min(R, 27))); b.pair(c.map((q) => q[0]), c.map((q) => q[1]), rs.map((R) => `${Math.min(R, 27)} PX`))
}
const sn = (d: Death, t: number, zoom: number, c: any): [Panel, Panel] => [shot([], { zoom, ...c, age: t, events: [d.shape === 'ia' ? { type: 'typeIa', core: 4, id: d.seed } : { type: 'starDied', supernova: true, end: d.shape === 'hole' ? 'blackHole' : 'neutronStar', mass: d.mass, id: d.seed }] }), shot([], { zoom, ...c, after: (fb) => supernova(fb, cx, cy, d, t, zoom) })]
const N: Death = { shape: 'neutron', seed: 5, mass: 16 }, H: Death = { shape: 'hole', seed: 8, mass: 45 }, I: Death = { shape: 'ia', seed: 3, mass: 6 }
function join(a: Panel, z: Panel, h: number): Panel { const W = a.w + z.w, H = h * 3, rgba = new Uint8Array(W * H * 4), off = (z.h - H) >> 1; for (let y = 0; y < H; y++) { rgba.set(a.rgba.subarray(y * a.w * 4, (y + 1) * a.w * 4), y * W * 4); rgba.set(z.rgba.subarray((y + off) * z.w * 4, (y + off + 1) * z.w * 4), (y * W + a.w) * 4) } return { rgba, w: W, h: H } }
/* A death where most are seen: in the middle of a real galaxy. */
function inMap(d: Death, t: number, zoom: number, x: number, y: number, w: number, h: number): [Panel, Panel] { const o = { zoom, x, y, w, h, k: 3 }; const ev = d.shape === 'lobes' ? { supernova: false, end: 'whiteDwarf' } : { supernova: true, end: d.shape === 'hole' ? 'blackHole' : 'neutronStar' }; return [mapToday(v, { ...o, age: t, events: [{ type: 'starDied', ...ev, mass: d.mass, id: d.seed, x, y }] }), mapToday(v, { ...o, after: (fb: any) => (d.shape === 'lobes' ? planetary(fb, cx, cy, d, t, zoom) : supernova(fb, cx, cy, d, t, zoom)) })] }
const split = (p: [Panel, Panel][]): [Panel[], Panel[]] => [p.map((q) => q[0]), p.map((q) => q[1])]
function deaths(b: Book, short = false): void {
  b.head('A SUPERNOVA, REAL SIZE'); for (const ts of short ? [[0.15, 0.6, 3]] : [[0.15, 0.6, 1.5], [2, 3.5, 5]]) { const c = cell(3, 3, 62); b.pair(...split(ts.map((t) => sn(N, t, 3, c))), ts.map((t) => `${t} S`)) }
  b.head(short ? 'CLOSER: IT LEAVES A NEUTRON STAR' : 'IT LEAVES A NEUTRON STAR, ZOOMED IN'); b.pair(...split([sn(N, 1.9, 8, { w: 179, h: 122, k: 3 })]))
  if (!short) { b.head('ON THE GALAXY MAP, REAL SIZE'); { const c: [number, number] = [59, 50]; b.pair(...split([0.15, 0.6, 2.5].map((t) => inMap(N, t, 1.4, 15235, 8478, ...c))), ['0.15 S', '0.6 S', '2.5 S']); b.pair(...split([[N, 0.3, 0.35], [N, 2, 0.35], [{ shape: 'lobes', seed: 21, mass: 5 } as Death, 2.6, 1.4]].map(([d, t, z]) => inMap(d as Death, t as number, z as number, 15235, 8478, ...c))), ['FAR 0.3 S', 'FAR 2 S', 'NEBULA']) }
    b.head('IT LEAVES A BLACK HOLE: HOLLOW, LOPSIDED'); b.pair(...split([sn(H, 1.6, 8, { w: 179, h: 134, k: 3 })])); b.head('A WHITE DWARF BLOWS UP: ROUND, FLUFFY'); b.pair(...split([sn(I, 1.2, 8, { w: 179, h: 92, k: 3 })])) }
  b.head(short ? 'SMALL STARS LEAVE NEBULAE' : 'SMALL STARS LEAVE NEBULAE: FOUR SHAPES'); const all = [['ring', 'lobes'], ['hourglass', 'eye']] as Shape[][]
  for (const [j, row] of (short ? [['lobes', 'eye'] as Shape[]] : all).entries()) { const c = cell(2, 3, 76); b.pair(row.map((_, i) => shot([], { zoom: 8, ...c, age: 2.4, events: [{ type: 'starDied', supernova: false, end: 'whiteDwarf', mass: 5, id: 21 + i + j * 2 }] })), row.map((q) => shot([], { zoom: 8, ...c, after: (fb) => planetary(fb, cx, cy, { shape: q, seed: 20 + ['ring', 'lobes', 'hourglass', 'eye'].indexOf(q), mass: 5 }, 2.6, 8) }))) }
}
const A: SysOpt = { id: 23807, m: 10.5, zoom: 110, w: 179, h: 200, seed: v.seed, comet: [-46, 58, 3, 0.9] }, B: SysOpt = { id: 32253, m: 5, zoom: 163, w: 179, h: 180, seed: v.seed }
function system(b: Book, short = false): void {
  b.head('A SYSTEM, REAL SIZE'); b.pair([sysPanel(A, false)], [sysPanel(A, true)]); if (short) return
  b.head('ANOTHER SYSTEM, REAL SIZE'); b.pair([sysPanel(B, false)], [sysPanel(B, true)])
  b.head('CLOSER ON THE BELT'); { const z = { ...B, w: 89, h: 80, k: 6 }; b.pair([sysPanel(z, false)], [sysPanel(z, true)]) }
  b.head('A COMET WAKES AS IT FALLS IN'); for (const q of [[[3, 6], [3, 2]], [[3, 0.8], [4, 0.9]]]) { const c = cell(2, 4, 34); b.pair(q.map(([t, au]) => neu((fb) => drawCometHead(fb, cx - 20, cy - 5, t, au, 0.94, 0.34, 1), c, 9000)), q.map(([t, au]) => neu((fb) => drawNewComet(fb, cx - 20, cy - 5, t, Math.min(1, Math.max(0.05, (5 / au - 1) / 6.1)), 0.94, 0.34), c, 9000)), q.map(([t, au]) => (t === 4 ? `GIANT ${au} AU` : `${au} AU`))) }
}
const only = process.argv[2]
const make = async (name: string, title: string, f: (b: Book) => void): Promise<void> => { if (only && !name.includes(only)) return; const b = new Book(); b.title(title); f(b); await b.save(name) }
await make('stars-map.png', 'STARS ON THE MAP', starsMap)
await make('stars-close.png', 'STARS CLOSE UP', starsClose)
await make('star-deaths.png', 'HOW STARS DIE', deaths)
await make('system-view.png', 'INSIDE A SYSTEM', system)
await make('sheet-top.png', 'SPACE: FOUR REDRAWS', (b) => { for (const f of [starsMap, starsClose, deaths, system]) f(b, true) })

import { Sheet, GOLD, DIM, INK, type Panel } from './lib'
import { textW } from './font'
import { shot, Kind, type Body } from './game'
import { focus, selfPanel } from './today'
import { SelfRigs } from './src/render/closeSelfRigs'
import { holeStarShare } from './src/render/closeSelfDraw'
import { card } from './t0'
import { starLook } from './src/ui/starPortrait'
import { holeAxis } from './src/systems/holeAxis'
import { holeRimCapPx, DISC_SPAN } from './src/render/holeSize'
import { drawHole } from './nh'
import { drawNeutron } from './nn'
import { NV } from './t2'
import { frame, panel } from './view'
import { PALETTE_RGB } from './src/render/palette'
import type { Framebuffer } from './src/render/framebuffer'
import { AX, HOLES, STARS } from './variants'
const HALF = 537, GAP = 6, TAU = Math.PI * 2
/* A body whose own seeded axis is the one the new pictures use, so left and right are the same hole. */
let id0 = 1; for (let i = 1, best = 9; i < 60000; i++) { const d = Math.abs(((holeAxis(5, i, 100) - AX) % TAU + TAU + Math.PI) % TAU - Math.PI); if (d < best) { best = d; id0 = i } }
class Book { s = new Sheet(9000); y = 0
  title(t: string, u: string): void { this.s.say(t, 16, this.y + 14, 6, GOLD); this.y += 66; this.s.say(u, 16, this.y, 3, DIM); this.y += 34; this.s.rect(0, this.y, 1080, 46, [20, 26, 46]); this.s.mid('TODAY', 0, HALF, this.y + 6, 5, DIM); this.s.mid('NEW', HALF + GAP, HALF, this.y + 6, 5, INK); this.y += 52 }
  head(t: string, d: string): void { if (textW(t, 5) + textW(d, 3) > 1030) throw new Error(t); this.s.say(t, 14, this.y + 6, 5, GOLD); this.s.say(d, 1066 - textW(d, 3), this.y + 16, 3, DIM); this.y += 48 }
  row(l: Panel[], r: Panel[]): void { let h = 0; for (const [side, ps] of [[0, l], [HALF + GAP, r]] as const) { let x: number = side; for (const p of ps) { this.s.put(p, x, this.y); x += p.w + 3; h = Math.max(h, p.h) } } this.y += h + 4 }
  async save(n: string): Promise<void> { const o = new Sheet(this.y + 8); o.out.set(this.s.out.subarray(0, o.out.length)); const path = new URL(n, import.meta.url).pathname; await Bun.write(path, (await import('./src/render/png')).encodePNG(o.w, o.h, o.out)); console.log(n, o.w, o.h); Bun.spawnSync(['sips', '-Z', String(Math.round((o.h * 390) / 1080)), path, '--out', path.replace(n, 'phone-' + n)]) } }
/* A card canvas has no bloom: palette colours only, as today's card is shown. */
function plain(d: (fb: Framebuffer) => void): Panel { const f = frame(72, 72, d), o = new Uint8Array(216 * 216 * 4); for (let y = 0; y < 216; y++) for (let x = 0; x < 216; x++) { const c = f.pixels[((y / 3) | 0) * 72 + ((x / 3) | 0)] * 3, q = (y * 216 + x) * 4; o[q] = PALETTE_RGB[c]; o[q + 1] = PALETTE_RGB[c + 1]; o[q + 2] = PALETTE_RGB[c + 2]; o[q + 3] = 255 } return { rgba: o, w: 216, h: 216 } }
const T0 = 1.0
/* The game's own close-up of a hole: the scene's `close.self` path, which bends the starfield and adds the layer of 800 stars around the hole. Used from 8 px up, where the game starts bending. */
const selfState = (v: (typeof HOLES)[number], r: number, cx = 240, cy = 150): object => r < 8 ? {} : { close: { starId: id0, self: { focus: focus({ kind: 'hole', id: id0, mass: v.today.mass, lambda: v.today.lambda, jet: v.today.jet === 1, axis: holeAxis(5, id0, 100) }), cx, cy, r, realTime: 7.3, rigs: new SelfRigs(), fade: 0, viewLon: 0.6 }, suns: [], actors: [], rings: [] } }
void holeStarShare
function todayHole(v: (typeof HOLES)[number], r: number | 'map', w: number, h: number): Panel {
  const base = holeRimCapPx(v.today.mass) / DISC_SPAN, zoom = r === 'map' ? 3 : (400 * r) / base, R = r === 'map' ? base : r, bs: Body[] = [{ kind: Kind.BlackHole, mass: v.today.mass, id: id0, feed: v.today.lambda, jet: v.today.jet }]
  if (v.key === 'companion') { const d = (r === 'map' ? 8.6 : 7.6 * R) / zoom; bs.push({ kind: Kind.Star, mass: 8, id: 3, x: -d * Math.cos(0.45), y: -d * Math.sin(0.45), life: 0.4, age: 500, ...(r === 'map' ? { radius: 2 / 3 } : {}) }) }
  return shot(bs, { zoom, w, h, k: 3, state: selfState(v, R), ...(v.key === 'torn' ? { events: [{ type: 'blackHoleCapture', holeId: id0, starId: 4, tidal: true, angle: 0.5, mass: 25 }], age: 3 } : {}) })
}
const MAPR = (v: (typeof HOLES)[number]): number => holeRimCapPx(v.today.mass) / DISC_SPAN
const cardR: Record<string, number> = { quiet: 11, sipping: 7, feeding: 7, jets: 6, torn: 6, companion: 4.4 }
const newHole = (v: (typeof HOLES)[number], r: number, w: number, h: number, t: number, x = w / 2, y = h / 2): Panel => panel(w, h, 3, (fb) => drawHole(fb, x, y, v.make(r, t)))
const newCard = (v: (typeof HOLES)[number]): Panel => { const m = v.key === 'companion'; return plain((fb) => drawHole(fb, m ? 47 : 36, m ? 42 : 36, v.make(cardR[v.key], v.key === 'quiet' ? 3 : T0))) }
function holeRow(b: Book, v: (typeof HOLES)[number]): void {
  const m = v.key === 'companion', t = v.key === 'quiet' ? 3 : T0; b.head(v.name, v.data)
  b.row([todayHole(v, 'map', 46, 72), todayHole(v, 5, 59, 72), card(starLook(Kind.BlackHole, 0, v.today.mass, 0, v.today.lambda), 72, 3)], [newHole(v, MAPR(v), 46, 72, t, m ? 28 : 23, m ? 38 : 36), newHole(v, m ? 3.6 : 5, 59, 72, t, m ? 39 : 29, m ? 42 : 36), newCard(v)])
  const R = m ? 14 : v.key === 'jets' || v.key === 'torn' ? 16 : 24, H = v.key === 'jets' ? 140 : m ? 116 : 122, ox = m ? 125 : 89, oy = m ? 74 : H / 2
  b.row([m ? shiftToday(v, R, H, ox, oy) : todayHole(v, R, 179, H)], [newHole(v, R, 179, H, t, ox, oy)])
}
export function tornAt(age: number, r: number | 'map', w: number, h: number): Panel { const v = HOLES[4], base = MAPR(v), R = r === 'map' ? base : r; return shot([{ kind: Kind.BlackHole, mass: 150, id: id0, feed: 0.3 }], { zoom: r === 'map' ? 3 : (400 * r) / base, w, h, k: 3, state: selfState(v, R), events: [{ type: 'blackHoleCapture', holeId: id0, starId: 4, tidal: true, angle: 0.5, mass: 25 }], age }) }
function shiftToday(v: (typeof HOLES)[number], r: number, h: number, ox: number, oy: number): Panel { const base = MAPR(v), zoom = (400 * r) / base, d = (7.6 * r) / zoom; return shot([{ kind: Kind.BlackHole, mass: 20, id: id0, feed: v.today.lambda }, { kind: Kind.Star, mass: 8, id: 3, x: -d * Math.cos(0.45), y: -d * Math.sin(0.45), life: 0.4, age: 500 }], { zoom, x: (89.5 - ox) / zoom, y: (h / 2 - oy) / zoom, w: 179, h, k: 3, state: selfState(v, r, 240 + ox - 89.5, 150 + oy - h / 2) }) }
const NT: Record<string, number> = { newborn: 0.35, pulsar: 0.5, spunup: 1, magnetar: 2.4, old: 1.4 }
const newN = (v: (typeof STARS)[number], R: number, w: number, h: number): Panel => panel(w, h, 3, (fb) => drawNeutron(fb, w / 2, h / 2, v.make(R, NT[v.key])))
const todayN = (p: boolean, w: number, h: number): Panel => shot([{ kind: Kind.NeutronStar, mass: 4.2, id: 9, age: p ? 1 : 500, rot: 40 }], { zoom: 3, w, h, k: 3, clouds: false })
const selfN = (p: boolean, r: number, s: number, h: number): Panel => { const q = selfPanel({ kind: 'neutron', id: 9, mass: 4.2, pulsar: p, omega: 20, periodS: 0.3 }, s, 3, r, 0.1); const off = ((s - h) >> 1) * 3, out = new Uint8Array(q.w * h * 3 * 4); out.set(q.rgba.subarray(off * q.w * 4, (off + h * 3) * q.w * 4)); return { rgba: out, w: q.w, h: h * 3 } }
const nCard: Record<string, number> = { newborn: 4.5, pulsar: 4.5, spunup: 5.5, magnetar: 5, old: 17 }
function starRow(b: Book, v: (typeof STARS)[number]): void {
  b.head(v.name, v.data); b.row([todayN(v.pulsar, 46, 72), selfN(v.pulsar, 3, 59 + 13, 72).w ? cropW(selfN(v.pulsar, 3, 72, 72), 59) : selfN(v.pulsar, 3, 59, 59), card(starLook(Kind.NeutronStar, 0, 4.2), 72, 3)], [newN(v, 1, 46, 72), newN(v, 3.4, 59, 72), plain((fb) => drawNeutron(fb, 36, 36, v.make(nCard[v.key], NT[v.key])))])
  b.row([selfN(v.pulsar, 5, 179, 122)], [newN(v, v.key === 'old' ? 8 : 14, 179, 122)])
}
function cropW(p: Panel, w: number): Panel { const W = w * 3, o = ((p.w - W) >> 1), out = new Uint8Array(W * p.h * 4); for (let y = 0; y < p.h; y++) out.set(p.rgba.subarray((y * p.w + o) * 4, (y * p.w + o + W) * 4), y * W * 4); return { rgba: out, w: W, h: p.h } }
if (import.meta.main) {
{ const b = new Book(); b.title('BLACK HOLES', 'SMALL: ON THE MAP, CLOSER, CARD.  BIG: CLOSE UP'); for (const v of HOLES) holeRow(b, v); await b.save('sheet-holes.png') }
{ const b = new Book(); b.title('NEUTRON STARS', 'CLOSE UP: THE NEW ONES ARE DRAWN LARGER'); for (const v of STARS) starRow(b, v)
  b.s.say('IT COOLS: JUST QUIET, LATER, AGES OLD', 14, b.y + 10, 4, GOLD); b.y += 50; [0.99, 0.4, 0.1].forEach((heat, i) => b.s.put(panel(119, 56, 3, (fb) => { drawNeutron(fb, 72, 28, { ...NV[4][1](20), heat, t: 1.4 }); drawNeutron(fb, 22, 28, { ...NV[4][1](1), heat, t: 1.4 }) }), i * 361, b.y)); b.y += 174; await b.save('sheet-neutron.png') }
{ const b = new Book(); b.s.say('BLACK HOLES', 16, 14, 6, GOLD); b.s.say('AND NEUTRON STARS', 16, 66, 6, GOLD); b.y = 122
  const bar = (t: string, c: readonly [number, number, number]): void => { b.s.rect(0, b.y, 1080, 44, [20, 26, 46]); b.s.mid(t, 0, 1080, b.y + 5, 5, c); b.y += 50 }
  const caps = (ns: string[], w: number, k = 3): void => { ns.forEach((n, i) => b.s.mid(n, i * w, w - 4, b.y + 6, k, DIM)); b.y += 36 }
  bar('TODAY', DIM); [todayHole(HOLES[0], 11, 119, 74), todayHole(HOLES[2], 11, 119, 74), todayHole(HOLES[3], 11, 119, 74)].forEach((p, i) => b.s.put(p, i * 361, b.y)); b.y += 222; caps(['QUIET', 'FEEDING', 'JETS'], 361)
  ;[selfN(true, 5, 180, 60), selfN(false, 5, 180, 60)].forEach((p, i) => b.s.put(p, i * 541, b.y)); b.y += 180; caps(['PULSAR', 'OLD NEUTRON STAR'], 541)
  bar('NEW BLACK HOLES', INK); const big: [string, number, number, number][] = [['quiet', 17, 89, 56], ['sipping', 15, 89, 56], ['feeding', 15, 89, 56], ['jets', 12, 89, 56], ['torn', 12, 89, 58], ['companion', 10, 122, 66]]
  for (let i = 0; i < 6; i += 2) { [0, 1].forEach((k) => { const [n, r, x, y] = big[i + k], v = HOLES[i + k]; void n; b.s.put(newHole(v, r, 179, 112, v.key === 'quiet' ? 3 : T0, x, y), k * 543, b.y) }); b.y += 336; caps([HOLES[i].name, HOLES[i + 1].name], 543, 4) }
  bar('NEW NEUTRON STARS', INK); for (const [i, n] of [[0, 2], [2, 2]]) { for (let k = 0; k < n; k++) b.s.put(newN(STARS[i + k], 11, 179, 112), k * 543, b.y); b.y += 336; caps(STARS.slice(i, i + n).map((v) => v.name), 543, 4) }
  ;[0.99, 0.4, 0.1].forEach((heat, i) => b.s.put(panel(119, 60, 3, (fb) => drawNeutron(fb, 59, 30, { ...NV[4][1](22), heat, t: 1.4 })), i * 361, b.y)); b.y += 180; caps(['JUST QUIET', 'LATER', 'AGES OLD'], 361, 4)
  bar('ON THE MAP, REAL SIZE', INK); const cw = 32; const lab = (t: string): void => { b.s.say(t, 6, b.y + 4, 3, DIM); b.y += 28 }
  lab('TODAY'); HOLES.forEach((v, i) => b.s.put(todayHole(v, 'map', cw - 1, 30), i * cw * 3, b.y)); STARS.forEach((v, i) => b.s.put(todayN(v.pulsar, cw - 1, 30), (i + 6) * cw * 3, b.y)); b.y += 94
  lab('NEW'); HOLES.forEach((v, i) => b.s.put(newHole(v, MAPR(v), cw - 1, 30, T0, v.key === 'companion' ? 20 : 15, v.key === 'companion' ? 17 : 15), i * cw * 3, b.y)); STARS.forEach((v, i) => b.s.put(newN(v, 1, cw - 1, 30), (i + 6) * cw * 3, b.y)); b.y += 94; await b.save('sheet-top.png') }
}

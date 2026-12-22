import { load, today, Sheet, crop } from './base'
import { looksOf } from './look'
import { scene } from './comp'
import { PAINT } from './painters'
import { nearImage } from './src/render/period'
import type { Panel } from './lib'
const GOLD = [255, 210, 122] as const, DIM = [139, 155, 180] as const
type Who = [string, string]
const at = (w: Who) => { const r = load(w[0]), L = looksOf(r).find((l) => l.name === w[1])!; return { r, L } }
/* Panel of one galaxy at a size on screen (0 = zoomed fully out), d = '0' today or a direction. */
export function pic(d: string, who: Who, R: number, w: number, h: number, k = 3, off: [number, number] = [0, 0]): Panel {
  const { r, L } = at(who), zoom = R === 0 ? 480 / r.period : R / L.R, o = { w, h, k, zoom, x: L.cx + off[0], y: L.cy + off[1] }
  /* drawn on the game's own screen size and cut out, so haze and glow are the game's */
  const f = { ...o, w: Math.max(480, w), h: Math.max(300, h) }, p = d === '0' ? today(r, f) : scene(r, f, PAINT[d])
  return crop(p, k, Math.round((f.w - w) / 2), Math.round((f.h - h) / 2), w, h)
}
const YOUNG: Who = ['s1-848', 'Mireitar'], SPIRAL: Who = ['settled-war-2202', 'Venuomne'], ZOR: Who = ['settled-war-2202', 'Zoraka'], LIT: Who = ['s3-2064', 'Rhueiorix'], OLD: Who = ['late-5853', 'Queneith'], BALL: Who = ['resettled-4480', 'Naheomran'], DWARF: Who = ['late-5853', 'Oroda'], QSO: Who = ['s2-1200', 'Lumeivex'], MERGE: Who = ['s2-2064', 'Evaiven']
export const NAMES: Record<string, string> = { A: 'A. PAINTED', B: 'B. LIT DUST', C: 'C. ALL STARS' }
const PAIR = ((): [number, number] => { const { r, L } = at(MERGE), Q = looksOf(r).find((l) => l.name === 'Kelaieltar')!; return [(nearImage(Q.cx, L.cx, r.period) - L.cx) / 2, (nearImage(Q.cy, L.cy, r.period) - L.cy) / 2] })()
const HW = 537
async function sheet(d: string): Promise<void> {
  const S = new Sheet(5000); let y = 14
  S.say(NAMES[d], 14, y, 6, GOLD); y += 58
  S.mid('TODAY', 0, HW, y, 5, DIM); S.mid('NEW', 543, HW, y, 5); y += 48
  const head = (t: string): void => { S.say(t, 12, y, 4, GOLD); y += 40 }
  const half = (f: (dd: string, x: number) => void, h: number): void => { f('0', 0); f(d, 543); y += h + 6 }
  const three = (ws: Who[], R: number, k: number): void => half((dd, x) => ws.forEach((w, i) => S.put(pic(dd, w, R, k === 3 ? 59 : 29, k === 3 ? 59 : 29, k === 3 ? 3 : 6), x + i * 180, y)), k === 3 ? 177 : 174)
  const labels = (t: string[]): void => { for (const x of [0, 543]) t.forEach((q, i) => S.mid(q, x + i * 180, 177, y, 3, DIM)); y += 30 }
  head('ZOOMED FULLY OUT, REAL SIZE'); three([YOUNG, SPIRAL, BALL], 0, 3)
  head('THE SAME, TWICE AS LARGE'); three([YOUNG, SPIRAL, BALL], 0, 6); three([LIT, OLD, DWARF], 0, 6); labels(['LIT CORE', 'OLD DISC', 'DWARF'])
  head('CLOSER, REAL SIZE'); three([YOUNG, SPIRAL, BALL], 25, 3); three([LIT, OLD, QSO], 25, 3)
  head('A THIRD OF THE SCREEN, REAL SIZE')
  for (const [w, t] of [[YOUNG, 'YOUNG: NO SPIN YET'], [SPIRAL, 'GROWN: IT SPINS'], [OLD, 'OLD: OUT OF GAS'], [BALL, 'A BIG BALL, NO SPIN']] as [Who, string][]) { half((dd, x) => S.put(pic(dd, w, 50, 179, 106), x, y), 318); for (const x of [8, 551]) S.say(t, x, y - 316, 3, DIM) }
  head('TWO GALAXIES MEET'); half((dd, x) => S.put(pic(dd, MERGE, 28, 179, 106, 3, PAIR), x, y), 318)
  head('HANDING OVER TO REAL STARS'); half((dd, x) => S.put(pic(dd, SPIRAL, 82, 179, 120), x, y), 360); half((dd, x) => S.put(pic(dd, SPIRAL, 140, 179, 120), x, y), 360)
  const r = load('s2-1872'), o = { w: 360, h: 160, k: 3, zoom: 480 / r.period, x: 10200, y: 5350 }
  head('MANY GALAXIES, REAL SIZE: TODAY'); S.put(today(r, o), 0, y); y += 486; head('NEW'); S.put(scene(r, o, PAINT[d]), 0, y); y += 486
  const out = new Sheet(y); out.out.set(S.out.subarray(0, 1080 * y * 4)); await out.save(`sheet-${d === 'A' ? 'painted' : d === 'B' ? 'lit-dust' : 'star-points'}.png`)
}
async function compare(): Promise<void> {
  const S = new Sheet(6000); let y = 12; const D = ['0', 'A', 'B', 'C'], CW = 270
  ;['TODAY', 'A', 'B', 'C'].forEach((t, i) => S.mid(t, i * CW, CW - 3, y, 6, i ? GOLD : DIM)); y += 54
  ;['', 'PAINTED', 'LIT DUST', 'ALL STARS'].forEach((t, i) => S.mid(t, i * CW, CW - 3, y, 3, DIM)); y += 32
  const row = (w: Who, R: number, h: number, k = 3, off?: [number, number]): void => { D.forEach((d, i) => S.put(pic(d, w, R, 267 / k, Math.round(h / k), k, off), i * CW, y)); y += h + 3 }
  const head = (t: string): void => { y += 5; S.say(t, 12, y, 4, GOLD); y += 38 }
  head('A THIRD OF THE SCREEN'); row(SPIRAL, 45, 267); row(LIT, 45, 267); row(OLD, 45, 267); row(BALL, 45, 267); row(YOUNG, 45, 267)
  head('TWO GALAXIES MEET'); row(MERGE, 19, 267, 3, PAIR)
  head('STARS TAKE OVER'); row(SPIRAL, 80, 267)
  const r = load('s2-1872'), o = { w: 360, h: 150, k: 3, zoom: 480 / r.period, x: 10200, y: 5350 }
  head('ZOOMED FULLY OUT: TODAY, A, B, C'); for (const d of D) { S.put(d === '0' ? today(r, o) : scene(r, o, PAINT[d]), 0, y); y += 453 }
  const out = new Sheet(y); out.out.set(S.out.subarray(0, 1080 * y * 4)); await out.save('sheet-compare.png')
}
void crop; void ZOR
const which = process.argv[2] ?? 'all'
for (const d of ['A', 'B', 'C']) if (which === 'all' || which === d) await sheet(d)
if (which === 'all' || which === 'cmp') await compare()

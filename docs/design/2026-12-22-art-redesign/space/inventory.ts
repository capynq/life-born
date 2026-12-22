import { Sheet, DIM, GOLD, loadView, type Panel } from './lib'
import { drawGiant, drawPulsar, drawQuietNeutron, drawStar, drawWhiteDwarf, selfPanel, sky } from './today'
import { shot, Kind, type Body } from './game'
import { Camera } from './src/render/camera'
import { drawCometHead } from './src/render/cometHead'
import { drawCometBody } from './src/render/cometBody'
import { drawSingularity } from './src/render/sceneOverlays'
import { openingLook } from './src/render/opening'
import { NS_RADIUS_PX } from './src/render/closeRemnant'
class Page {
  s: Sheet; y = 66
  constructor(title: string, h: number) { this.s = new Sheet(h); this.s.say(title, 20, 14, 5, GOLD) }
  row(title: string, ps: Panel[], caps: string[]): void {
    this.s.say(title, 16, this.y, 3); this.y += 30
    const cw = Math.floor(1080 / ps.length)
    ps.forEach((p, i) => { this.s.put(p, i * cw, this.y); this.s.mid(caps[i], i * cw, cw, this.y + p.h + 5, 3, DIM) })
    this.y += ps[0].h + 40
  }
  async save(n: string): Promise<void> { const h = this.y; const out = new Sheet(h); out.out.set(this.s.out.subarray(0, 1080 * h * 4)); await out.save(n) }
}
const st = (mass: number, id: number, o: Partial<Body> = {}): Body => ({ kind: Kind.Star, mass, id, ...o })
const v = await loadView('settled-war')
{
  const p = new Page('INVENTORY 1: STARS, MAP TO SYSTEM', 6000)
  const ms = [2.5, 4, 6, 10.5, 13.5, 16.5, 20, 60]
  const line = (k: number, r: number, id0 = 1201): Panel => sky(Math.floor(1080 / k), k === 3 ? 34 : 18, k, (fb) => ms.forEach((m, i) => drawStar(fb, (i + 0.5) * 1080 / k / 8, k === 3 ? 17 : 9, r, m, 7.3, id0 + i)))
  const cap = ms.map((m) => `M${m}`)
  const strip = (t: string, q: Panel): void => { p.s.say(t, 16, p.y, 3); p.y += 30; p.s.put(q, 0, p.y); p.y += q.h + 5; cap.forEach((c, i) => p.s.mid(c, i * 135, 135, p.y, 3, DIM)); p.y += 34 }
  strip('ZOOM UNDER 1: CORE 3 PX, REAL SIZE', line(3, 3))
  strip('ZOOM 2 TO 400: ALL AT THE 5 PX CAP, REAL SIZE', line(3, 5))
  strip('THE SAME, 9X (SAVE QUANTILES 2% TO MAX)', line(9, 5))
  const kinds: [string, (fb: any, x: number, y: number) => void][] = [['GIANT', (fb, x, y) => drawGiant(fb, x, y, 5, 0.97, 7, 40)], ['WHITE DWARF', (fb, x, y) => drawWhiteDwarf(fb, x, y)], ['PULSAR', (fb, x, y) => drawPulsar(fb, x, y, 9, 2.2)], ['OLD NEUTRON', (fb, x, y) => drawQuietNeutron(fb, x, y)]]
  p.row('OTHER BODIES ON THE MAP, REAL SIZE', kinds.map(([, d]) => sky(88, 36, 3, (fb) => d(fb, 44, 18))), kinds.map((k) => k[0]))
  p.row('9X', kinds.map(([, d]) => sky(29, 26, 9, (fb) => d(fb, 14, 13))), kinds.map((k) => k[0]))
  const holes: [string, Body][] = [['HOLE STARVED', { kind: 3, mass: 150, id: 3 }], ['FEEDING', { kind: 3, mass: 150, id: 3, feed: 0.3 }], ['BIG, JET', { kind: 3, mass: 450, id: 4, feed: 0.5, jet: 1 }], ['ROGUE PLANET', { kind: 1, mass: 1, id: 6, flags: 4 }]]
  p.row('HOLES AND A ROGUE, ZOOM 10, REAL SIZE', holes.map(([, b]) => shot([b], { zoom: 10, w: 88, h: 60 })), holes.map((h) => h[0]))
  p.row('REAL SAVE: EDGE OF A GALAXY, ZOOM 1.4', [shot(v, { zoom: 1.4, x: 15260, y: 8478, seed: v.seed, w: 360, h: 190 })], [''])
  p.row('REAL SAVE: SAME GALAXY, ZOOM 0.35', [shot(v, { zoom: 0.35, x: 15187, y: 8478, seed: v.seed, w: 360, h: 190 })], [''])
  await p.save('inventory-1.png')
}
{
  const p = new Page('INVENTORY 2: CLOSE UPS', 6000)
  const S = [['M2.5 P61D', { mass: 2.5, id: 1, omega: 1.2e-6 }], ['M6', { mass: 6, id: 2, omega: 2e-6 }], ['M10.5', { mass: 10.5, id: 3, omega: 3.9e-6 }], ['M16.5 FAST', { mass: 16.5, id: 4, omega: 1.13e-4 }], ['M20 FAST', { mass: 20, id: 5, omega: 1.4e-4 }], ['M60', { mass: 60, id: 6, omega: 1.1e-5 }]] as const
  p.row('BETWEEN: RADIUS 14 PX, 3X', S.map(([, f]) => selfPanel(f, 60, 3, 14)), S.map((x) => x[0]))
  const grow = [5, 9, 18, 36]
  p.row('ONE STAR GROWING, M10.5, 3X', grow.map((r) => selfPanel({ mass: 10.5, id: 3, omega: 3.9e-6 }, 90, 3, r)), grow.map((r) => `R ${r}`))
  p.row('FRAMED, RADIUS 115, 2X (SMALLER THAN GAME 3X)', S.slice(0, 2).map(([, f]) => selfPanel(f, 268, 2, 115)), ['M2.5', 'M6'])
  p.row('', S.slice(2, 4).map(([, f]) => selfPanel(f, 268, 2, 115)), ['M10.5', 'M16.5'])
  p.row('', [selfPanel(S[5][1], 268, 2, 115), selfPanel({ giant: true, id: 6, mass: 9, omega: 1e-7 }, 268, 2, 115)], ['M60', 'GIANT'])
  p.row('YOUNG STARS AND WHITE DWARFS', [selfPanel({ protostar: true, disc: 'gas', id: 7, mass: 9 }, 134, 2, 13), selfPanel({ disc: 'belt', id: 8, mass: 9 }, 134, 2, 15), selfPanel({ kind: 'whiteDwarf', age: 5, id: 9 }, 134, 2, 50), selfPanel({ kind: 'whiteDwarf', age: 3000, id: 10 }, 134, 2, 50)], ['GAS DISC', 'BELT', 'NEW DWARF', 'OLD DWARF'])
  p.row('NEUTRON STARS', [selfPanel({ kind: 'neutron', pulsar: true, id: 11 }, 134, 2, NS_RADIUS_PX), selfPanel({ kind: 'neutron', id: 12 }, 134, 2, NS_RADIUS_PX), selfPanel({ kind: 'neutron', pulsar: true, id: 11 }, 134, 2, 10), selfPanel({ kind: 'neutron', id: 12 }, 134, 2, 10)], ['PULSAR', 'QUIET', 'PULSAR', 'QUIET'])
  p.row('BLACK HOLES', [0, 0.004, 0.3].map((lambda) => selfPanel({ kind: 'hole', mass: 150, id: 13, lambda, jet: lambda > 0.1 }, 178, 2, 22)), ['STARVED', 'FAINT', 'FEEDING'])
  await p.save('inventory-2.png')
}
{
  const p = new Page('INVENTORY 3: DEATHS AND EVENTS', 6000)
  const T = [0.15, 0.6, 1.5, 3, 5]
  const ev = (e: any, zoom: number, ages: number[]): Panel[] => ages.map((age) => shot([], { zoom, events: [e], age, w: 71, h: 66 }))
  const sn = { type: 'starDied', supernova: true, end: 'neutronStar' }
  p.row('SUPERNOVA, ZOOM 3, REAL SIZE', ev(sn, 3, T), T.map((t) => `${t}S`))
  p.row('FOUR OTHER SUPERNOVAE AT 1.5 S', [6, 7, 8, 9, 10].map((id) => shot([], { zoom: 3, events: [{ ...sn, id }], age: 1.5, w: 71, h: 66 })), ['ID 6', '7', '8', '9', '10'])
  p.row('SUPERNOVA, ZOOM 8', [0.6, 1.5, 3].map((age) => shot([], { zoom: 8, events: [sn], age, w: 119, h: 170 })), ['0.6S', '1.5S', '3S'])
  p.row('WHITE DWARF BORN, ZOOM 8', ev({ type: 'starDied', supernova: false, end: 'whiteDwarf' }, 8, T), T.map((t) => `${t}S`))
  p.row('NOVA, ZOOM 8', ev({ type: 'nova', sysId: 5, count: 1, core: 2 }, 8, [0.5, 1.5, 4, 9, 15]), ['0.5S', '1.5S', '4S', '9S', '15S'])
  p.row('TYPE IA', ev({ type: 'typeIa', core: 4 }, 8, [0.1, 0.4, 0.9, 1.5, 2]), ['0.1S', '0.4S', '0.9S', '1.5S', '2S'])
  p.row('STAR TORN APART', ev({ type: 'blackHoleCapture', holeId: 5, starId: 6 }, 8, [0.2, 0.8, 2, 3.5, 5]), ['0.2S', '0.8S', '2S', '3.5S', '5S'])
  p.row('STAR BORN', ev({ type: 'starBorn' }, 3, T), T.map((t) => `${t}S`))
  await p.save('inventory-3.png')
}
{
  const p = new Page('INVENTORY 4: SYSTEMS, COMETS, START', 7000)
  const sys = (id: number, m: number, zoom: number, w = 360, h = 220, o: Partial<Body> = {}): Panel => shot([st(m, id, { sys: true, ...o })], { zoom, w, h, seed: v.seed })
  p.row('SYSTEM VIEW AS FRAMED, REAL SIZE', [sys(23807, 10.5, 110, 360, 270)], ['ASTEROID BELT AND KUIPER BELT ARE IN THIS PICTURE'])
  p.row('', [sys(32253, 5, 163, 360, 220)], ['A SECOND SYSTEM WITH TWO BELTS'])
  p.row('COMET HEAD IN A SYSTEM, 3X', [[3, 12], [3, 2], [3, 0.8], [4, 1]].map(([t, au]) => sky(90, 34, 3, (fb) => drawCometHead(fb, 30, 17, t, au, 0.94, 0.34, 1))), ['12 AU', '2 AU', '0.8 AU', 'GIANT'])
  p.row('COMET CLOSE, 2X', [[8, 4, 11], [14, 1.2, 12], [40, 3, 13]].map(([r, au, sh]) => sky(178, 130, 2, (fb) => drawCometBody(fb, 60, 65, r, { shape: sh * 7919, sizeKm: 100, rAU: au, tailX: 0.94, tailY: 0.34, tier: 3 }, { x: -0.94, y: -0.34 }))), ['4 AU', '1.2 AU', '3 AU'])
  const cam = new Camera(); cam.setView(120, 80); cam.zoom = 1
  p.row('THE SINGULARITY, REAL SIZE', [sky(120, 80, 3, (fb) => drawSingularity(fb, cam, 1, undefined)), sky(120, 80, 3, (fb) => drawSingularity(fb, cam, 1, { gather: 0, hover: 1, ringPeriod: 1, rings: [{ radius: 11, density: 0.7 }] })), sky(120, 80, 3, (fb) => drawSingularity(fb, cam, 1, { gather: 0.8, hover: 1, ringPeriod: 1, rings: [] }))], ['WAITING', 'POINTED AT', 'PRESSED'])
  p.row('THE START SCREEN, WHOLE VIEW AT 2 OF 3 SIZE', [shot([], { zoom: 1, k: 2, state: { epoch: 'singularity' } })], [''])
  p.row('THE BANG, WHOLE VIEW, SMALL', [0.3, 1.5, 4, 9].map((t) => shot([], { zoom: 1, k: 1, w: 268, h: 200, state: { opening: openingLook(t) } })), ['0.3S', '1.5S', '4S', '9S'])
  await p.save('inventory-4.png')
}

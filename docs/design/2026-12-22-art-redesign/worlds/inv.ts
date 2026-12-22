import { finish, newFb, Sheet, DIM, GOLD, INK } from './lib'
import { today, at, NEUTRAL_LOOK, type Ask } from './kit'
import { readPng, crop } from './png'
import { cityPanel } from './inv3'
import { sampleCity } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/closer/sample'
import { drawSystem } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/planetSystem'
import { systemOfStar } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/systems'
import { STAGE } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/systems/civ/config'
import { CloseGlobe } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/closeGlobe'
import { moonSurface } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/moons'
import { slotOf, LIGHT } from './lib'
const A = (cls: string, seed: number, R: number, f = 0.1, o = {}): Ask => ({ cls: cls as never, seed, R, name: 'W' + seed, f, ...o })
class Page { y = 70; s = new Sheet(5200); constructor(t: string) { this.s.say(t, 24, 20, 5, INK) }
  label(t: string, c: readonly [number, number, number] = DIM): void { this.s.say(t, 24, this.y + 8, 3, c); this.y += 36 }
  row(asks: Ask[], h: number, k = 3): void { const w = Math.floor(1080 / k), fb = newFb(w, h); asks.forEach((a, c) => today(fb, (w / asks.length) * (c + 0.5), h / 2, a)); this.s.put(finish(fb, k), 0, this.y); this.y += h * k + 6 }
  async save(n: string): Promise<void> { const t = new Sheet(this.y + 8); t.out.set(this.s.out.subarray(0, t.out.length)); await t.save(n) } }
const p = new Page('TODAY 1: EVERY KIND OF WORLD'); p.label('REAL SIZE (ONE ART PIXEL = 3), FIVE WORLDS OF EACH KIND', GOLD)
for (const c of ['temperate', 'ocean', 'super-earth', 'desert', 'frozen', 'icy-ocean', 'barren', 'lava', 'greenhouse', 'sub-neptune', 'ice-giant', 'hot-jupiter']) { p.label(c.toUpperCase()); p.row([101, 108, 115, 122, 129].map((s) => A(c, s, 32)), 70) }
p.label('GAS GIANT WITH AND WITHOUT RINGS'); p.row([A('gas-giant', 225, 34, 0.6), A('gas-giant', 218, 34), A('gas-giant', 201, 34, 0.6)], 90)
await p.save('inventory-1.png')
const q = new Page('TODAY 2: STATES AND SIZES')
q.label('DEEP ZOOM, EARTH SIZE: 130 PIXELS RADIUS', GOLD); q.row([A('temperate', 101, 130, 0.5)], 268)
const civ = (stage: number, cover: number) => ({ light: { x: 0.8, y: 0.45 }, look: { ...NEUTRAL_LOOK, life: 7, civ: { stage, hue: 3, cover, mode: 0, ice: false, colony: false } } })
q.label('LIFE, RUNGS 0 1 3 5 7'); q.row([0, 1, 3, 5, 7].map((n) => A('temperate', 101, 32, 0.5, { look: { ...NEUTRAL_LOOK, life: n } })), 70)
q.label('LIFE UNDER ICE, RUNGS 0 1 3 5 7'); q.row([0, 1, 3, 5, 7].map((n) => A('icy-ocean', 115, 32, 0.1, { look: { ...NEUTRAL_LOOK, life: n } })), 70)
q.label('PEOPLE: SETTLED, WORLDWIDE, SPACE, STARS, ENDED'); q.row(([[STAGE.settled, 0.15], [STAGE.worldwide, 0.35], [STAGE.spacefaring, 0.45], [STAGE.starfaring, 0.55], [STAGE.ended, 0.4]] as const).map(([s, c]) => A('temperate', 101, 32, 0.4, civ(s, c))), 70)
{ q.label('THE NIGHT SIDE, X6: LIGHTS ARE LOOSE CRUMBS'); const f = newFb(200, 200); today(f, 100, 100, A('temperate', 101, 68, 0.4, civ(STAGE.starfaring, 0.55))); const g = finish(f, 6); q.s.put(crop(g, 180, 210, 1080 > 1000 ? 1000 : 1000, 480), 40, q.y); q.y += 486 }
q.label('A HIT: FRESH, COOLING, OLD (ROCK, DESERT)'); for (const [c, s, f] of [['barren', 108, 0.25], ['desert', 129, 0.5]] as const) q.row([1, 90, 9000].map((now) => A(c, s, 40, f, { hits: [{ lat: 0.3, off: -0.35, r: 7 }, { lat: -0.2, off: 0.45, r: 3.5 }].map((h) => ({ lat: h.lat, lon: at(f, h.off), radiusCells: h.r, now, age: now / 60 })) })), 86)
{ q.label('MOONS: FIVE OF THEM'); const f = newFb(360, 60); for (let k = 0; k < 5; k++) { const slot = slotOf(A(k > 2 ? 'gas-giant' : 'temperate', 115, 24)); Object.assign(slot, { surface: moonSurface({ xm: 0.1 + k * 0.1, radiusEarth: 0.2 + 0.05 * k } as never, k > 2 ? 'gas-giant' : 'temperate', 77 + k, k), climate: null }); const g = new CloseGlobe(); g.settle(slot, 24); g.draw(f, 36 + k * 72, 30, 24, slot, LIGHT, 0) } q.s.put(finish(f, 3), 0, q.y); q.y += 186 }
await q.save('inventory-2.png')
const r = new Page('TODAY 3: SYSTEM, MARKS, CITY')
r.label('SYSTEM VIEW, REAL SIZE'); { const f = newFb(360, 190); drawSystem(f, 90, 95, 105, systemOfStar(5, 202, 14 as never), 14, 40, { emissive: true }); drawSystem(f, 270, 95, 125, systemOfStar(5, 411, 18 as never), 18, 90, { emissive: true }); r.s.put(finish(f, 3), 0, r.y); r.y += 576 }
r.label('ITS LARGEST PLANET, X12'); { const f = newFb(180, 180); drawSystem(f, 90, 90, 105, systemOfStar(5, 202, 14 as never), 14, 40, { emissive: true }); r.s.put(crop(finish(f, 12), 1080, 600, 1080, 300), 0, r.y); r.y += 306 }
const c1 = readPng('/private/tmp/claude-501/s/162941065142/scratchpad/mega-shots/shots/try-globe-35936-cities.png'), c2 = readPng('/private/tmp/claude-501/s/162941065142/scratchpad/mega-shots/final/3b-globe-day-side-countries-usha.png')
r.label('CITIES VIEW, REAL SHOT'); r.s.put(crop(c1, 1010, 500, 1080, 460), 0, r.y); r.y += 466
r.label('COUNTRIES VIEW, REAL SHOT'); r.s.put(crop(c2, 1100, 480, 1080, 460), 0, r.y); r.y += 466
r.label('CITY VIEW: FOUR STYLES, FOUR AGES (KEEP)'); for (let k = 0; k < 2; k++) { for (let j = 0; j < 2; j++) r.s.put(cityPanel(sampleCity(k * 2 + j, [1, 3, 5, 7][k * 2 + j], 0), 2), j * 530 + 20, r.y); r.y += 262 }
r.label('CITY RUINS BY CAUSE (KEEP)'); for (let j = 0; j < 8; j++) r.s.put(cityPanel(sampleCity(0, 4, 0, { cause: j + 1, ruinAge: 1e6 } as never), 1), 20 + (j % 4) * 262, r.y + (j >> 2) * 132); r.y += 268
await r.save('inventory-3.png')

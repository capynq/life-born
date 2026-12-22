import { Sheet, finish } from './lib'
import { shot, Kind } from './game'
import { selfPanel, sky } from './today'
import { renderStar, starLook } from './src/ui/starPortrait'
import { PORTRAIT_ART } from './src/ui/artUnit'
import type { Panel } from './lib'
export function card(look: any, art: number, k: number): Panel { const px = new Uint8ClampedArray(art * art * 4); renderStar(look, px, art); const o = new Uint8Array(art * art * k * k * 4); for (let y = 0; y < art * k; y++) for (let x = 0; x < art * k; x++) { const s = (((y / k) | 0) * art + ((x / k) | 0)) * 4, d = (y * art * k + x) * 4, a = px[s + 3] / 255; for (let c = 0; c < 3; c++) o[d + c] = px[s + c] * a + [5, 6, 11][c] * (1 - a); o[d + 3] = 255 } return { rgba: o, w: art * k, h: art * k } }
if (import.meta.main) {
  const s = new Sheet(1500); console.log(PORTRAIT_ART)
  const L = [0, 0.001, 0.03, 0.5]
  L.forEach((l, i) => { const x = i * 270
    s.put(shot([{ kind: Kind.BlackHole, mass: 150, id: 9, feed: l, jet: i === 3 ? 1 : 0 }], { zoom: 3, w: 88, h: 60, k: 3 }), x, 0)
    s.put(selfPanel({ kind: 'hole', id: 9, mass: 150, lambda: l, jet: i === 3 }, 88, 3, 10), x, 190)
    s.put(selfPanel({ kind: 'hole', id: 9, mass: 150, lambda: l, jet: i === 3 }, 176, 1.5 as any === 1 ? 1 : 1, 24), x, 460)
    s.put(card(starLook(Kind.BlackHole, 0, 150, 0, l), 72, 3), x, 650) })
  for (const [i, p] of [true, false].entries()) { const x = i * 540
    s.put(shot([{ kind: Kind.NeutronStar, mass: 4.2, id: 9, age: p ? 1 : 500 }], { zoom: 3, w: 40, h: 30, k: 6 }), x, 880)
    s.put(selfPanel({ kind: 'neutron', id: 9, mass: 4.2, pulsar: p, omega: 20, periodS: 0.3 }, 170, 3, 5, 0.1), x, 1060) ; s.put(card(starLook(Kind.NeutronStar, 0, 4.2), 72, 3), x + 260, 880) }
  await s.save('t0.png')
}

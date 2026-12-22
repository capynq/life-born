/* The families: what each variant is called and the fields its data sets. */
import { BLUE, FIRE, type Hole } from './nh'
import { NV } from './t2'
import type { Neutron } from './nn'
import { C } from './src/render/palette'
void BLUE
export const AX = -Math.PI / 2 + 0.45
const HOTSTAR = [C.indigo, C.ocean, C.steel, C.starBlue, C.starWhiteBlue, C.white, C.white] as const
const B = Math.PI - 0.0
void B
export const HOLES: { key: string; name: string; data: string; make: (r: number, t: number) => Hole; today: { lambda: number; jet: number; mass: number } }[] = [
  { key: 'quiet', name: 'QUIET', data: 'NO MEALS LATELY', make: (r, t) => ({ r, t, axis: AX, lambda: 0 }), today: { lambda: 0, jet: 0, mass: 150 } },
  { key: 'sipping', name: 'SIPPING', data: 'A THIN FEED', make: (r, t) => ({ r, t, axis: AX, lambda: 0.002 }), today: { lambda: 0.002, jet: 0, mass: 150 } },
  { key: 'feeding', name: 'FEEDING', data: 'A STRONG FEED', make: (r, t) => ({ r, t, axis: AX, lambda: 0.2 }), today: { lambda: 0.2, jet: 0, mass: 150 } },
  { key: 'jets', name: 'GIANT WITH JETS', data: 'CENTRAL, JUST BLEW', make: (r, t) => ({ r, t, axis: AX, lambda: 0.5, jet: 1 }), today: { lambda: 0.5, jet: 1, mass: 150 } },
  { key: 'torn', name: 'TORN STAR', data: 'A STAR DIED HERE', make: (r, t) => ({ r, t, axis: AX, lambda: 0.3, torn: { angle: 0.6, fall: 1, tone: HOTSTAR } }), today: { lambda: 0.3, jet: 0, mass: 150 } },
  { key: 'companion', name: 'COMPANION', data: 'SMALL HOLE, NEAR STAR', make: (r, t) => ({ r, t, axis: AX, lambda: 0.05, stellar: true, mate: { x: -r * 7.6 * Math.cos(0.45), y: -r * 7.6 * Math.sin(0.45), r: r * 1.8, tone: FIRE } }), today: { lambda: 0.05, jet: 0, mass: 20 } },
]
const nv = (k: number) => (R: number, t: number): Neutron => ({ ...NV[k][1](R), t })
export const STARS: { key: string; name: string; data: string; make: (R: number, t: number) => Neutron; pulsar: boolean }[] = [
  { key: 'newborn', name: 'NEWBORN', data: 'FIRST SECONDS', make: nv(0), pulsar: true },
  { key: 'pulsar', name: 'PULSAR', data: 'YOUNG, BEAMING', make: nv(1), pulsar: true },
  { key: 'spunup', name: 'SPUN UP', data: 'ATE A WHITE DWARF', make: nv(2), pulsar: true },
  { key: 'magnetar', name: 'MAGNETAR', data: 'FROM A HEAVY STAR', make: nv(3), pulsar: true },
  { key: 'old', name: 'OLD AND QUIET', data: 'COOLING WITH AGE', make: nv(4), pulsar: false },
]

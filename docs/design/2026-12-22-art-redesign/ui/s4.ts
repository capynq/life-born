import { Img, head, twins, cap, done, W, GOLD, DIM, INK, VOID } from './kit'
import { portrait, type Look } from './port'
import { pic, type Pic } from './today'
import { renderStar, starLook, STAR_PORTRAIT_ART } from '../../fastage/tree/src/ui/starPortrait'
import { Kind, Flag } from '../../fastage/tree/src/sim/bodies'
import { starTempK } from '../../fastage/tree/src/systems/spin'
export const now = (k: number, f: number, m: number, age: number, n: number): Pic => { const p = pic(n); renderStar(starLook(k, f, m, age, 0), p.d as never, n); return p }
export const temp = (m: number): number => Math.round(starTempK(m))
export const ROWS: [string, [number, number, number, number], Look][] = [
  ['RED DWARF', [Kind.Star, 0, 5, 0], { kind: 'star', seed: 3, tempK: temp(5), r: 11.5, days: 6 }],
  ['STAR LIKE THE SUN', [Kind.Star, 0, 12, 0], { kind: 'star', seed: 8, tempK: temp(12), r: 13.5, days: 9 }],
  ['RED GIANT', [Kind.Star, Flag.Giant, 12, 0], { kind: 'giant', seed: 4, tempK: 3500, r: 18 }],
  ['YOUNG WHITE DWARF', [Kind.WhiteDwarf, 0, 8, 0], { kind: 'white', seed: 6, age: 0 }],
  ['PULSAR', [Kind.NeutronStar, 0, 16, 0], { kind: 'neutron', seed: 1, pulsar: true }],
  ['ROGUE PLANET', [Kind.Planet, 0, 1, 0], { kind: 'rogue', seed: 3, cls: 'frozen' }],
]
export function pair(o: Img, y: number, i: number, k = 3, x0 = 0): number {
  const [n, a, l] = ROWS[i], s = 72 * k
  for (const [x, f] of [[0, (m: number): Pic => now(...a, m)], [543, (m: number): Pic => portrait(l, m)]] as const) { o.rect(x + 40, y, s, s, VOID); o.put(f(72), x + 40, y, k); o.rect(x + 40 + s + 40, y + s - 84, 84, 84, VOID); o.put(f(21), x + 40 + s + 40, y + s - 84, 4) }
  void x0; return cap(o, n, y + s)
}
if (import.meta.main) {
  console.log(ROWS.map((r) => (r[2] as { tempK?: number }).tempK))
  const o = new Img(W, 3200)
  let y = head(o, '4. PORTRAITS ON CARDS', 'REAL SPOTS, REAL HEAT, REAL LIGHT')
  y = twins(o, y)
  for (let i = 0; i < ROWS.length; i++) y = pair(o, y + 4, i)
  y = cap(o, 'LARGE: THE CARD. SMALL: THE SAVED LIST.', y)
  o.mid('NO TWO ARE THE SAME', 0, W, y + 8, 5, GOLD); y += 60
  const v: Look[] = [{ kind: 'star', seed: 31, tempK: temp(5), r: 10, days: 3 }, { kind: 'star', seed: 32, tempK: temp(7), r: 10.5, days: 25 }, { kind: 'star', seed: 35, tempK: temp(9), r: 11, days: 8 }, { kind: 'star', seed: 36, tempK: temp(16), r: 12.5 }, { kind: 'star', seed: 37, tempK: temp(26), r: 13 }, { kind: 'giant', seed: 41, tempK: 3500, r: 18 }, { kind: 'white', seed: 9, age: 900 }, { kind: 'neutron', seed: 2, pulsar: false }, { kind: 'rogue', seed: 5, cls: 'barren' }, { kind: 'rogue', seed: 8, cls: 'gas-giant' }]
  v.forEach((l, i) => o.put(portrait(l, 72), 14 + (i % 5) * 212, y + Math.floor(i / 5) * 154 + 0, 2)); 
  y += 2 * 154
  o.mid('FROM SPIN, HEAT, AGE AND ID', 0, W, y + 4, 4, DIM); y += 46
  await done(o, y, 'sheet-portraits')
}

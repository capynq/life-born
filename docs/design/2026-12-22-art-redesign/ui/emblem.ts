/* Redesign 1: a people's shield. Shape = home world, texture = its map texture, charge = a creature or sign of that world, breakaways = a cut banner with the parent's charge and a bar. */
import { CIV_INK_HEX, edgeInk, fillInk, routeInk, washInk, INK_BASE } from '../../fastage/tree/src/render/civInk'
import { hash32, hx, pic, setPx, tex, type Pic, type RGB } from './today'
const S = (r: string): string[] => r.trim().split(/\s+/)
const mir = (r: string[]): string[] => r.map((s) => s + [...s].reverse().join(''))
/* '#' face, '+' shade, 'o' dark */
export const CHARGE: Record<string, [string[], string[]]> = {
  fish: [S('.......... ...###.... ..#####..# .#######.# #o######## #########. .#######.# ..++++#..# ...++.....'), S('..... .##.# ##### .##.# .....')],
  wave: [S('....####.. ..######.. .###..##.. .##....#.. ###....... ###...##.. ####.####. ########## ++++++++++'), S('..##. .#..# ##... ##.## #####')],
  octopus: [mir(S('..### .#### .#o## .#### ..### ##.## #.#.# +.#.+ ..+..')), S('.###. .###. .###. #.#.# #.#.#')],
  shell: [mir(S('...## .#+#+ ##+#+ ##+#+ ##+#+ .#+#+ ..#+# ...## ..###')), S('.###. #+#+# #+#+# .###. ..#..')],
  whale: [S('..#.#..... ...#...... ..####...# .######.## ########.# #o######## #########. +++#####.. .++++.....'), S('.#... ..... .##.# ##### ###..')],
  tree: [mir(S('....# ...## ..##+ ...## ..##+ .##++ ..##+ .##++ ....#')), S('..#.. .###. ##### ..#.. .###.')],
  bird: [mir(S('....# #..## ##.## ##### +#### .+### ..+## ...## ..#.#')), S('#.#.# ##### .###. ..#.. .#.#.')],
  stag: [mir(S('#.#.. #.#.. ###.. .##.. ..### ..#o# ..### ...## ...+#')), S('#...# ##.## .###. .###. ..#..')],
  leaf: [mir(S('....# ...## ..##+ .###+ .#+#+ .##++ ..##+ ...#+ ....+')), S('..#.. .#+#. .#+#. .#+#. ..+..')],
  paw: [mir(S('..##. ..##. ##... ##.## ..### .#### .#### ..#.# .....')), S('.#.#. #...# .###. .###. .....')],
  flower: [mir(S('...## ..### .#.## ##+#o ##+#o .#.## ..### ...## .....')), S('.#.#. ##### .#o#. ##### .#.#.')],
  snow: [mir(S('..#.# ...## #...# ##..# .#### ##..# #...# ...## ..#.#')), S('#.#.# .###. ##### .###. #.#.#')],
  crystal: [mir(S('....# ...#+ ...#+ #..#+ ##.#+ #+.#+ #+##+ #+##+ .####')), S('..#.. ..#.. #.#.# #.#.# #####')],
  peak: [mir(S('....# ...## ..### ..#+# .#+++ .++++ #++++ #++++ #####')), S('..... ..#.. .###. .+++. +++++')],
  angler: [S('.##....... #..#...... #...#####. .#.####### ..###o#### .######### ..+#.##### ...+#####. ....+++...'), S('##... #.### .#### ##### ..##.')],
  jelly: [mir(S('..### .#### ##### ##### +#+#+ .#..# .+..# .#..+ ....#')), S('.###. ##### ##### .#.#. .#.#.')],
  sun: [mir(S('....# .#... ...## ..#++ #.#++ ..#++ ...## .#... ....#')), S('#.#.# .###. ##### .###. #.#.#')],
  beetle: [mir(S('..#.. ...## #.### .###+ ..##+ ####+ ..##+ .###+ #..##')), S('.#.#. #.#.# .###. ##+## .###.')],
  serpent: [S('..###..... .#o##..... .#####.... ....##.... ..####.... .###...... .##....... .########. ..######+.'), S('.##.. ..##. .##.. .#... .####')],
  tower: [mir(S('#.#.# ##### +#### .#### .##+# .#### .###o ####o ####o')), S('#.#.# ##### .###. .#o#. ##o##')],
  cactus: [S('....##.... ...####... #..#+##..# #..#+##..# ##.#+##.## .###+####. ...#+##... ...#+##... ..++++++..'), S('..#.. #.#.# #.#.# ##### ..#..')],
  eye: [mir(S('..... ..### .##+# ##+oo ##+oo .##+# ..### ..... .....')), S('..... .###. ##o## .###. .....')],
  moon: [S('...###.... ..####.... .####..... .###...#.. .###..###. .###...#.. .####..... ..####.... ...###....'), S('.##.. ##... ##..# ##... .##..')],
  star: [mir(S('....# ....# ...## ..#+# ###+# ..#+# ...## ....# ....#')), S('..#.. ..#.. ##### ..#.. ..#..')],
  spiral: [S('.####..... ##..##.... #....##... ...##.##.. ...####... ..##.##... ...##....# ....##..## .....####.'), S('###.. #.... .###. ....# ..###')],
}
export type World = 'sea' | 'land' | 'ice' | 'dry'
export const BOOK: Record<World, string[]> = {
  sea: ['fish', 'wave', 'octopus', 'shell', 'whale'], land: ['tree', 'bird', 'stag', 'leaf', 'paw', 'flower'],
  ice: ['snow', 'crystal', 'angler', 'jelly', 'peak'], dry: ['sun', 'beetle', 'serpent', 'tower', 'cactus'],
}
const ANY = ['eye', 'moon', 'star', 'spiral']
const HALF: Record<World | 'split', number[]> = {
  land: [7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 6, 5, 4, 3, 1],
  sea: [4, 5, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 6, 6, 5, 3],
  ice: [3, 4, 5, 6, 7, 7, 7, 7, 7, 7, 7, 7, 6, 5, 4, 3],
  dry: [7, 6, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 5, 2],
  split: [7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7],
}
const CUT = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 3, 5]
const H7: Record<World | 'split', number[]> = { land: [3, 3, 3, 3, 3, 3, 2, 1], sea: [2, 3, 3, 3, 3, 3, 3, 2], ice: [1, 2, 3, 3, 3, 3, 2, 1], dry: [3, 2, 3, 3, 3, 3, 3, 1], split: [3, 3, 3, 3, 3, 3, 3, 3] }
export interface People { world: World; charge: string; hue: number; pattern: number; split?: boolean; stars?: boolean; ended?: boolean }
export function peopleOf(seed: number, civ: number, world: World, hue: number, pattern: number): People {
  const h = hash32(hash32(seed, 0x656d626c), civ)
  const list = [...BOOK[world], ANY[(h >>> 8) % 4]]
  return { world, charge: list[h % list.length], hue, pattern }
}
const ink = (i: number): RGB => hx(CIV_INK_HEX[i - INK_BASE])
const mid = (a: RGB, b: RGB, t: number): RGB => a.map((v, k) => Math.round(v + (b[k] - v) * t)) as unknown as RGB
const grey = (c: RGB): RGB => { const g = Math.round((c[0] + c[1] + c[2]) / 3 * 0.75); return [g, g, g + 8] }
export function shield(p: People, large: boolean): Pic {
  const W = large ? 14 : 7, H = large ? 16 : 8, out = pic(W, H)
  const shape = p.split ? 'split' : p.world
  const cx = W / 2
  const inn = (x: number, y: number): boolean => {
    if (y < 0 || y >= H || x < 0 || x >= W) return false
    const d = Math.abs(x + 0.5 - cx)
    if (large) return d < HALF[shape][y] && !(p.split && d < CUT[y])
    return d <= H7[shape][y] && !(p.split && y === 7 && d < 1) 
  }
  const g = p.ended ? grey : (c: RGB): RGB => c
  const fill = g(ink(fillInk(p.hue))), wash = g(ink(washInk(p.hue))), edge = g(ink(edgeInk(p.hue))), route = g(ink(routeInk(p.hue)))
  const cloth = mid(wash, fill, 0.5)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!inn(x, y)) continue
    const rim = !inn(x - 1, y) || !inn(x + 1, y) || !inn(x, y - 1) || !inn(x, y + 1)
    if (rim) { const lit = !inn(x, y - 1) || !inn(x - 1, y); setPx(out, x, y, large ? (lit ? route : fill) : fill) } 
    else setPx(out, x, y, tex(p.pattern, large ? x >> 1 : x, large ? y >> 1 : y) ? cloth : wash)
  }
  if (p.split) for (let x = 1; x < W - 1; x++) for (let y = 1; y < (large ? 3 : 1); y++) setPx(out, x, y, g(y === 1 ? [244, 246, 255] : [192, 203, 220]))
  const rows = CHARGE[p.charge][large ? 0 : 1], ox = large ? 2 : 1, oy = large ? (p.split ? 4 : 3) : p.split ? 2 : 1
  const at = (x: number, y: number): string => rows[y - oy]?.[x - ox] ?? '.'
  const dark: RGB = mid(wash, [5, 6, 11], 0.6)
  if (large) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (at(x, y) === '.' && inn(x - 1, y) && inn(x + 1, y) && inn(x, y - 1) && inn(x, y + 1) && (at(x - 1, y) !== '.' || at(x + 1, y) !== '.' || at(x, y - 1) !== '.' || at(x, y + 1) !== '.')) setPx(out, x, y, dark)
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') setPx(out, ox + x, oy + y, ch === '#' ? edge : ch === '+' ? mid(fill, edge, 0.35) : dark) }))
  if (p.stars && large && !p.split) { const y = 13; for (const [x, yy] of [[6, y], [7, y], [6, y - 0], [7, y]]) setPx(out, x, yy, g([255, 210, 122])); setPx(out, 6, 14, g([255, 159, 67])); setPx(out, 7, 14, g([255, 159, 67])) }
  if (p.ended && large) { let x = 8; for (let y = 0; y < 13; y++) { setPx(out, x, y, [5, 6, 11]); if (y % 3 === 1) x += y % 2 === 0 ? 1 : -1 } }
  return out
}

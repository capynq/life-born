import { pixelDataUrl } from './pixelCanvas'

/* Pixel icons for civilisations (LB-124, from the approved mock): one string per row, one character per pixel, '.' clear. Stage icons and status badges, each drawn once to a data URL and reused. The peoples' shields are in shieldPixels.ts. */

const PAL: Record<string, string> = {
  y: '#ffd27a', o: '#ff9f43', r: '#e0553e', R: '#9c3328', b: '#6b4a2e', B: '#3d2a1c', w: '#e8e2cf', W: '#9a958a',
  g: '#6fbf5a', G: '#3f7d3a', l: '#a7e36b', c: '#9fe0e6', C: '#4f8fa3', u: '#6aa8ff', U: '#2f5ea8', n: '#1a2a52',
  k: '#7a8496', K: '#454d5e', p: '#d88cff', P: '#8a4fb8', s: '#f2f6ff', m: '#ff7a6b', t: '#d9c38f',
  e: '#fff1b8', M: '#c0cbdc', v: '#05060b',
}

export const CIV_ICONS = {
  rising: ['....y....', '...yoy...', '...yoo...', '..oyroy..', '..orrro..', '...rRr...', '.b.....b.', '..bbBbb..', '.B..B..B.'],
  farms: ['....r....', '...rrr...', '..rrrrr..', '.rrrrrrr.', '..wwwww..', '..wBwww..', '..wBwww..', 'GgGgGgGgG', 'ylylylyly'],
  cities: ['......c..', '..c...c..', '..c..ccc.', '.ccc.cyc.', '.cyc.ccc.', 'ccccccyc.', 'cyccyccc.', 'ccccccccc', 'KKKKKKKKK'],
  space: ['....s....', '...sss...', '...sCs...', '...sss...', '..ssCss..', '..s.s.s..', '....o....', '...oyo...', '....o....'],
  stars: ['.c.......', 'csc....e.', '.c.C..eye', '....C..o.', '..C.ey...', '....esy..', '.cC.yo.cC', 'csc...Ccs', '.c.....cC'],
  home: ['..uuuuu..', '.uugguuu.', 'uugggguuu', 'uggwgguuu', 'uugwwgguu', 'uuugggguu', 'uuuuugguu', '.uuuuuuu.', '..uuuuu..'],
  ended: ['.........', '.kk......', '.kk..kk..', '.kk..kk..', '.kk..k...', '.kk..k...', '.kkg.k.g.', 'gGkkgkkGg', 'KKKKKKKKK'],
  ice: ['ccccccccc', 'cCccCccCc', 'ccccccccc', 'uuuuuuuuu', 'uuu.y.uuu', 'uu.yoy.uu', 'uuu.y.uuu', 'UUUUUUUUU', 'nnnnnnnnn'],
  contact: ['.........', '.cc...pp.', 'cccc.pppp', 'cccc.pppp', '.cc...pp.', '...ysy...', '..y.s.y..', '.........', '.........'],
  brink: ['...oyyo..', '.oyyeyyo.', '.yeeseey.', '.oyyeyyo.', '..oosoo..', '....s....', '...ooy...', '..oooyy..', '.RRooooy.'],
  golden: ['....y....', '.y..y..y.', '..yyyyy..', '..yyoyy..', 'yyyoooyyy', '..yyoyy..', '..yyyyy..', '.y..y..y.', '....y....'],
  boom: ['.........', '......lll', '.......ll', '......l.l', '.....l...', '..l.l....', '.l.l.....', 'l........', '.........'],
  stagnation: ['.ttttttt.', '..s...s..', '..so.os..', '...soo...', '....o....', '...s.s...', '..s...s..', '..sooos..', '.ttttttt.'],
  dark: ['nnnnKnnnn', 'nKnnnnnen', 'nnnnnnnnn', 'nnvvnnnnn', 'nnvvnvvvn', 'nvvvvvvvv', 'nvvvvytvv', 'vvvvvttvv', 'vvvvvvvvv'],
  famine: ['....t....', '...t.t...', '....t....', '...t.t...', '....t....', '....b....', '...b.b...', '..b...b..', '.bbbbbbb.'],
  plague: ['...PPP...', '..PpppP..', '.PpsPspP.', '.PppppP..', '..PpppP..', '...PPP...', '..P.P.P..', '.........', '.........'],
  war: ['m.......m', '.m.....m.', '..m...m..', '...m.m...', '....m....', '...m.m...', '.bm...mb.', 'b.......b', '.........'],
  uprising: ['..m......', '..mmmm...', '..mmmmm..', '..mmmm...', '..m......', '..m......', '..m......', '..m......', '.kkk.....'],
  crown: ['.........', 'y...y...y', 'yy.eee.yy', 'yyyyyyyye', 'yyryyryyy', 'yyyyyyyyo', 'oooooooo.', 'ooooooooo', '.........'],
  filter: ['.wwwwwww.', '..wcccw..', '...wcw...', '....w....', '....w....', '...w.w...', '..wyyyw..', '.wyyyyyw.', '.wwwwwww.'],
  probe: ['s.......s', '.s.....s.', '..sCCCs..', '..CkkkC..', '..CkskC..', '..CkkkC..', '..sCCCs..', '.s.....s.', 's.......s'],
  watch: ['.........', '..sssss..', '.s.....s.', 's..uuu..s', 's.uunuu.s', 's..uuu..s', '.s.....s.', '..sssss..', '.........'],
  crisis: ['...uuu...', '..uugGu..', '.uugmgGu.', '.ugmmgGu.', '.uGgmgGu.', '.uugGmuu.', '..uuumu..', '...uuu...', '.........'],
} as const

export type CivIcon = keyof typeof CIV_ICONS

/* The two sizes of a people's shield, in art pixels. */
export const EMBLEM_SMALL: readonly [number, number] = [7, 8]
export const EMBLEM_LARGE: readonly [number, number] = [14, 16]

const urls = new Map<string, string>()

/* An icon as a data URL, one canvas pixel per icon pixel (CSS scales it with crisp edges); dim greys it for an ended civ. */
export function iconUrl(name: CivIcon, dim = false): string {
  return pixelUrl(name, CIV_ICONS[name], dim)
}

/* Any pixel picture in the icon palette, drawn once per key and kept: the card's life, world and kind pictures share it with the civ icons. */
export function pixelUrl(name: string, rows: readonly string[], dim = false): string {
  const key = `${name}:${dim ? 1 : 0}`
  const held = urls.get(key)
  if (held !== undefined) {
    return held
  }
  const url = pixelDataUrl(rows[0]?.length ?? 9, rows.length, (x, y) => {
    const col = PAL[rows[y][x]]
    return col !== undefined && dim ? greyOf(col) : col
  })
  urls.set(key, url)
  return url
}

function greyOf(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const g = Math.round((((n >> 16) & 255) + ((n >> 8) & 255) + (n & 255)) / 3 * 0.5)
  return `rgb(${g},${g},${g + 8})`
}

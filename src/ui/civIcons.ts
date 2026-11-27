import { hash32 } from '../sim/rng'

/* Pixel icons for civilisations (LB-124, from the approved mock): one string per row, one character per pixel, '.' clear. Stage icons, status badges and a civ's emblem (a shield in its hue with a mirrored charge from its id). Each is drawn once to a data URL and reused. */

const PAL: Record<string, string> = {
  y: '#ffd27a', o: '#ff9f43', r: '#e0553e', R: '#9c3328', b: '#6b4a2e', B: '#3d2a1c', w: '#e8e2cf', W: '#9a958a',
  g: '#6fbf5a', G: '#3f7d3a', l: '#a7e36b', c: '#9fe0e6', C: '#4f8fa3', u: '#6aa8ff', U: '#2f5ea8', n: '#1a2a52',
  k: '#7a8496', K: '#454d5e', p: '#d88cff', P: '#8a4fb8', s: '#f2f6ff', m: '#ff7a6b', t: '#d9c38f',
}

export const CIV_ICONS = {
  rising: ['....y....', '...yoy...', '...yoo...', '..oyroy..', '..orrro..', '...rRr...', '.b.....b.', '..bbBbb..', '.B..B..B.'],
  farms: ['....r....', '...rrr...', '..rrrrr..', '.rrrrrrr.', '..wwwww..', '..wBwww..', '..wBwww..', 'GgGgGgGgG', 'ylylylyly'],
  cities: ['......c..', '..c...c..', '..c..ccc.', '.ccc.cyc.', '.cyc.ccc.', 'ccccccyc.', 'cyccyccc.', 'ccccccccc', 'KKKKKKKKK'],
  space: ['....s....', '...sss...', '...sCs...', '...sss...', '..ssCss..', '..s.s.s..', '....o....', '...oyo...', '....o....'],
  stars: ['....y....', '....y....', '..yysyy..', '....y.c..', '.c..y..c.', 'c.......c', '.c.....c.', '..ccccc..', '.........'],
  home: ['..uuuuu..', '.uugguuu.', 'uugggguuu', 'uggwgguuu', 'uugwwgguu', 'uuugggguu', 'uuuuugguu', '.uuuuuuu.', '..uuuuu..'],
  ended: ['.........', '.kk......', '.kk..kk..', '.kk..kk..', '.kk..k...', '.kk..k...', '.kkg.k.g.', 'gGkkgkkGg', 'KKKKKKKKK'],
  ice: ['ccccccccc', 'cCccCccCc', 'ccccccccc', 'uuuuuuuuu', 'uuu.y.uuu', 'uu.yoy.uu', 'uuu.y.uuu', 'UUUUUUUUU', 'nnnnnnnnn'],
  contact: ['.........', '.cc...pp.', 'cccc.pppp', 'cccc.pppp', '.cc...pp.', '...ysy...', '..y.s.y..', '.........', '.........'],
  brink: ['.........', '.....s...', '....sss..', '.....s...', 'kkkkk.s..', 'kkkkk....', 'kkkk.....', 'kkkk.....', 'kkk......'],
  golden: ['....y....', '.y..y..y.', '..yyyyy..', '..yyoyy..', 'yyyoooyyy', '..yyoyy..', '..yyyyy..', '.y..y..y.', '....y....'],
  boom: ['.........', '......lll', '.......ll', '......l.l', '.....l...', '..l.l....', '.l.l.....', 'l........', '.........'],
  stagnation: ['.........', '.........', '.........', 'kkkkkkkkk', '.........', 'kkkkkkkkk', '.........', '.........', '.........'],
  dark: ['...kkk...', '..k......', '.k.......', '.k.......', '.k.......', '.k.......', '..k......', '...kkk...', '.........'],
  famine: ['....t....', '...t.t...', '....t....', '...t.t...', '....t....', '....b....', '...b.b...', '..b...b..', '.bbbbbbb.'],
  plague: ['...PPP...', '..PpppP..', '.PpsPspP.', '.PppppP..', '..PpppP..', '...PPP...', '..P.P.P..', '.........', '.........'],
  war: ['m.......m', '.m.....m.', '..m...m..', '...m.m...', '....m....', '...m.m...', '.bm...mb.', 'b.......b', '.........'],
  uprising: ['..m......', '..mmmm...', '..mmmmm..', '..mmmm...', '..m......', '..m......', '..m......', '..m......', '.kkk.....'],
  crown: ['y.y.y.y.y', 'yyyyyyyyy', 'yoyyoyyoy', 'yyyyyyyyy', '.........', '.........', '.........', '.........', '.........'],
  filter: ['.wwwwwww.', '..wcccw..', '...wcw...', '....w....', '....w....', '...w.w...', '..wyyyw..', '.wyyyyyw.', '.wwwwwww.'],
  probe: ['s.......s', '.s.....s.', '..sCCCs..', '..CkkkC..', '..CkskC..', '..CkkkC..', '..sCCCs..', '.s.....s.', 's.......s'],
  watch: ['.........', '..sssss..', '.s.....s.', 's..uuu..s', 's.uunuu.s', 's..uuu..s', '.s.....s.', '..sssss..', '.........'],
  crisis: ['...uuu...', '..uugGu..', '.uugmgGu.', '.ugmmgGu.', '.uGgmgGu.', '.uugGmuu.', '..uuumu..', '...uuu...', '.........'],
} as const

export type CivIcon = keyof typeof CIV_ICONS

const urls = new Map<string, string>()

function canvasOf(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') {
    return null
  }
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  return ctx === null ? null : { canvas, ctx }
}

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
  const c = canvasOf(rows[0]?.length ?? 9, rows.length)
  if (c === null) {
    return ''
  }
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const col = PAL[rows[y][x]]
      if (col !== undefined) {
        c.ctx.fillStyle = dim ? greyOf(col) : col
        c.ctx.fillRect(x, y, 1, 1)
      }
    }
  }
  const url = c.canvas.toDataURL()
  urls.set(key, url)
  return url
}

function greyOf(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const g = Math.round((((n >> 16) & 255) + ((n >> 8) & 255) + (n & 255)) / 3 * 0.5)
  return `rgb(${g},${g},${g + 8})`
}

const SHIELD = ['HHHHHHH', 'H.....H', 'H.....H', 'H.....H', 'H.....H', 'H.....H', '.H...H.', '..HHH..']

function mix(hex: string, toward: number, t: number): string {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number): number => Math.round(v + (toward - v) * t)
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`
}

/* A civ's texture inside its emblem (civHues PATTERNS, as its map region is laid): plain, rows, columns or dots in a mid tone of its hue. */
function textured(pattern: number, x: number, y: number): boolean {
  return pattern === 1 ? y % 2 === 1 : pattern === 2 ? x % 2 === 1 : pattern === 3 ? x % 2 === 1 && y % 2 === 1 : false
}

/* A civ's emblem: a 7 x 8 shield in its hue, dark inside (laid in its texture), with a 3 x 4 charge mirrored across the middle, its bits from the world seed and the civ id. `large` draws the same shield, texture and charge at 14 x 16 for the info card (LB-127): a one-pixel rim with a lit top and left, a softer point, and each charge cell as a lit 2 x 2 block. */
export function emblemUrl(seed: number, civ: number, hue: string, pattern = 0, large = false): string {
  const key = `${large ? 'E' : 'e'}:${seed}:${civ}:${hue}:${pattern}`
  const held = urls.get(key)
  if (held !== undefined) {
    return held
  }
  const c = large ? canvasOf(EMBLEM_LARGE[0], EMBLEM_LARGE[1]) : canvasOf(7, 8)
  if (c === null) {
    return ''
  }
  const bits = hash32(hash32(seed, 0x656d626c), civ)
  if (large) {
    drawLargeEmblem(c.ctx, bits, hue, pattern)
  } else {
    drawEmblem(c.ctx, bits, hue, pattern)
  }
  const url = c.canvas.toDataURL()
  urls.set(key, url)
  return url
}

export const EMBLEM_SMALL: readonly [number, number] = [7, 8]
export const EMBLEM_LARGE: readonly [number, number] = [14, 16]

function drawEmblem(ctx: CanvasRenderingContext2D, bits: number, hue: string, pattern: number): void {
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 7; x++) {
      if (SHIELD[y][x] === 'H') {
        ctx.fillStyle = hue
        ctx.fillRect(x, y, 1, 1)
      } else if ((y < 6 && x > 0 && x < 6) || (y === 6 && x > 1 && x < 5)) {
        ctx.fillStyle = textured(pattern, x, y) ? mix(hue, 0, 0.38) : mix(hue, 0, 0.72)
        ctx.fillRect(x, y, 1, 1)
      }
    }
  }
  ctx.fillStyle = mix(hue, 255, 0.45)
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 3; x++) {
      if (((bits >>> (y * 3 + x)) & 1) === 1) {
        ctx.fillRect(1 + x, 1 + y, 1, 1)
        ctx.fillRect(5 - x, 1 + y, 1, 1)
      }
    }
  }
}

/* Half-width of the large shield from its middle, row by row: straight sides, then a rounded point. */
const LARGE_HALF = [7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 6.5, 6, 5, 4, 3, 2]

function inLarge(x: number, y: number): boolean {
  return y >= 0 && y < 16 && Math.abs(x + 0.5 - 7) < LARGE_HALF[y]
}

function drawLargeEmblem(ctx: CanvasRenderingContext2D, bits: number, hue: string, pattern: number): void {
  const dark = mix(hue, 0, 0.72)
  const laid = mix(hue, 0, 0.38)
  const lit = mix(hue, 255, 0.3)
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 14; x++) {
      if (!inLarge(x, y)) {
        continue
      }
      const rim = !inLarge(x - 1, y) || !inLarge(x + 1, y) || !inLarge(x, y - 1) || !inLarge(x, y + 1)
      ctx.fillStyle = rim ? (y === 0 || (x < 7 && y < 10) ? lit : hue) : textured(pattern, x >> 1, y >> 1) ? laid : dark
      ctx.fillRect(x, y, 1, 1)
    }
  }
  const face = mix(hue, 255, 0.45)
  const shine = mix(hue, 255, 0.75)
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 3; x++) {
      if (((bits >>> (y * 3 + x)) & 1) === 1) {
        for (const cx of [2 + 2 * x, 10 - 2 * x]) {
          ctx.fillStyle = face
          ctx.fillRect(cx, 2 + 2 * y, 2, 2)
          ctx.fillStyle = shine
          ctx.fillRect(cx, 2 + 2 * y, 1, 1)
        }
      }
    }
  }
}

/* A tiny growth line of a civ's star count: a line in its hue over a dotted fill, the latest point in white. */
export function drawSparkline(canvas: HTMLCanvasElement, values: readonly number[], hue: string, peak: number): void {
  const ctx = canvas.getContext('2d')
  if (ctx === null) {
    return
  }
  const w = canvas.width
  const h = canvas.height
  ctx.clearRect(0, 0, w, h)
  if (values.length === 0) {
    return
  }
  const max = Math.max(1, peak, ...values)
  const yOf = (v: number): number => Math.round(h - 1 - (v / max) * (h - 2))
  let prev = -1
  for (let x = 0; x < w; x++) {
    const v = values[Math.min(values.length - 1, Math.round((x / (w - 1)) * (values.length - 1)))]
    const y = yOf(v)
    if (max > 1.5) {
      ctx.fillStyle = mix(hue, 0, 0.55)
      for (let yy = y + 1; yy < h; yy++) {
        if ((x + yy) % 2 === 0) {
          ctx.fillRect(x, yy, 1, 1)
        }
      }
    }
    ctx.fillStyle = hue
    const top = prev < 0 ? y : Math.min(prev, y)
    const bottom = prev < 0 ? y : Math.max(prev, y)
    ctx.fillRect(x, top, 1, bottom - top + 1)
    prev = y
  }
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(w - 1, prev, 1, 1)
}

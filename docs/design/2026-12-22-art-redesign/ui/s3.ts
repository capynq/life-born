import { Img, head, cap, done, W, GOLD, DIM, INK, LINE, VOID, type RGB } from './kit'
import { DOCK, glyph10, RAIL, rail9, track } from './dock'
import { dock } from './inv'
import { CIV_ICONS, PAL, rows, CARD_ICONS } from './today'
const S = Img.load('shots/late-story.png')
const BTN: [number, string][] = [[464, 'pause'], [528, 'slower'], [1280, 'faster'], [1344, 'resetSpeed'], [1500, 'darkMatter'], [1564, 'planets'], [1628, 'zoomOut'], [1692, 'zoomIn'], [1756, 'dive'], [1820, 'nextWorld'], [1884, 'reset'], [1976, 'gear'], [2040, 'help']]
const at = (x: number, y: number): RGB => { const o = (y * S.w + x) * 4; return [S.d[o], S.d[o + 1], S.d[o + 2]] }
/* the real dock with my glyphs inside its own buttons */
const N = new Img(S.w, 200); N.put(S, 0, 0, 1, 0, 1400, S.w, 200)
for (const [x, n] of BTN) { N.rect(x + 4, 100, 48, 48, at(x + 5, 1501)); N.put(glyph10(n, n === 'dive' || n === 'resetSpeed' ? 'off' : 'on'), x + 8, 104, 4) }
N.rect(816, 84, 462, 74, at(1450, 1524)); N.put(track(94, 3), 824, 96, 4)
export const clockToday = (o: Img, y: number): void => { o.put(S, 22, y, 1, 440, 1480, 1036, 86) }
export const clockNew = (o: Img, y: number): void => { o.put(N, 22, y, 1, 440, 80, 1036, 86) }
export const toolsToday = (o: Img, x: number, y: number): void => { o.put(S, x, y, 1, 1480, 1480, 640, 86) }
export const toolsNew = (o: Img, x: number, y: number): void => { o.put(N, x, y, 1, 1480, 80, 640, 86) }
const button = (o: Img, x: number, y: number, k: number, frame: RGB, inner: RGB, glow?: RGB): void => { o.rect(x, y, 14 * k, 14 * k, frame); o.rect(x + k, y + k, 12 * k, 12 * k, inner); if (glow) o.rect(x + k, y + k, 12 * k, k, glow) }
if (import.meta.main) {
  const o = new Img(W, 3000)
  let y = head(o, '3. THE BOTTOM BAR', 'BUTTONS AND CLOCK YOU CAN READ')
  o.mid('TODAY', 0, W, y + 8, 5, DIM); y += 56; clockToday(o, y); y += 92; toolsToday(o, 220, y); y += 100
  o.mid('NEW', 0, W, y + 8, 5, INK); y += 56; clockNew(o, y); y += 92; toolsNew(o, 220, y); y += 88
  y = cap(o, 'REAL SIZE', y)
  o.mid('THE CLOCK SHOWS WHAT YOU WILL SEE', 0, W, y + 8, 5, GOLD); y += 60
  ;([[10, 0], [32, 1], [58, 2], [94, 3]] as const).forEach(([k, b]) => { o.put(track(k, b), 36, y, 9); y += 140 })
  y += 4; o.mid('BUTTONS, CLOSE UP', 0, W, y + 8, 5, GOLD); y += 60
  o.mid('TODAY', 0, 537, y, 4, DIM); o.mid('NEW', 543, 537, y, 4, INK); y += 40
  const list = ['darkMatter', 'planets', 'zoomOut', 'zoomIn', 'dive', 'nextWorld', 'reset', 'gear', 'codex', 'star', 'log', 'calendar', 'follow', 'play', 'pause', 'help']
  const K = 8, P = 14 * K + 14
  list.forEach((n, i) => { const x = 22 + (i % 4) * P, yy = y + Math.floor(i / 4) * P; button(o, x, yy, K, LINE, VOID); o.put(dock(n as never), x + 3 * K, yy + 3 * K, K); button(o, x + 543, yy, K, LINE, VOID); o.put(glyph10(n), x + 543 + 2 * K, yy + 2 * K, K) })
  y += 4 * P + 6
  o.mid('EACH STATE LOOKS DIFFERENT', 0, W, y + 8, 5, GOLD); y += 60
  const st: [string, RGB, RGB, RGB | undefined, 'on' | 'off'][] = [['REST', LINE, VOID, undefined, 'on'], ['POINT', [159, 224, 230], [18, 26, 46], undefined, 'on'], ['PRESS', [244, 246, 255], [38, 48, 78], VOID, 'on'], ['ON', [159, 224, 230], [29, 60, 84], [90, 150, 170], 'on'], ['OFF', [30, 36, 56], VOID, undefined, 'off']]
  st.forEach(([n, f, i, g, s], k) => { const x = 40 + k * 212; button(o, x, y, 10, f, i, g); o.put(glyph10('planets', s), x + 20, y + 20 + (n === 'PRESS' ? 10 : 0), 10); o.mid(n, x, 140, y + 152, 4) })
  y += 200
  o.mid('AND THE WEAK SMALL ICONS', 0, W, y + 8, 5, GOLD); y += 60
  const old: Record<string, readonly string[]> = { ...CIV_ICONS, moon: (CARD_ICONS as Record<string, readonly string[]>).moon ?? CIV_ICONS.dark }
  Object.keys(RAIL).forEach((n, i) => { const c = i % 2, x = c * 540 + 30, yy = y + Math.floor(i / 2) * 176; o.put(rows(old[n], PAL), x, yy, 13); o.put(rows(old[n], PAL), x + 128, yy + 40, 4); for (let q = 0; q < 5; q++) o.rect(x + 184 + q * 4, yy + 38 + q * 4, 4, 40 - q * 8, DIM); o.put(rail9(n), x + 230, yy, 13); o.put(rail9(n), x + 362, yy + 40, 4); o.mid(RAIL[n][1], x, 420, yy + 126, 4) })
  y += 3 * 176
  await done(o, y, 'sheet-bar')
}

import { Img, head, twins, cap, done, W, GOLD, DIM, INK, type RGB } from './kit'
import { story, SCENES, type Subject } from './story'
const st = Img.load('shots/late-story.png')
const PANEL: RGB = [st.d[(1370 * st.w + 300) * 4], st.d[(1370 * st.w + 300) * 4 + 1], st.d[(1370 * st.w + 300) * 4 + 2]]
const ROWS: [number, number, string, Subject][] = [[846, 76, 'world', { seed: 17, cls: 'temperate' }], [930, 76, 'metal', { seed: 4 }], [1016, 36, 'ignite', { seed: 9, tempK: 4300 }], [1064, 36, 'quasar', { seed: 6 }], [1112, 76, 'flare', { seed: 8 }], [1196, 76, 'rocky', { seed: 21 }], [1280, 36, 'giant', { seed: 5 }], [1328, 36, 'united', { seed: 12, hue: 0 }]]
export function storyPair(o: Img, y: number, n: number): number {
  const H = n * 94 + 12
  o.rect(0, y, 537, H, PANEL); o.rect(543, y, 537, H, PANEL)
  let ya = y + 8
  ROWS.slice(0, n).forEach(([ry, rh, key, sub], i) => {
    o.put(st, 0, ya, 1, 60, ry, 530, rh); ya += rh + 8
    const yb = y + 6 + i * 94
    o.put(story(key, sub), 547, yb + 3, 4)
    o.put(st, 636, yb + Math.floor((88 - rh) / 2), 1, 226, ry, 356, rh); o.put(st, 993, yb + 26, 1, 72, ry, 87, 36)
  })
  return y + H
}
if (import.meta.main) {
  const o = new Img(W, 2700)
  let y = head(o, '2. PICTURES IN THE STORY', 'EACH EVENT SHOWS WHAT HAPPENED')
  y = twins(o, y)
  y = storyPair(o, y, 8)
  y = cap(o, 'THE STORY LIST, AT REAL SIZE', y)
  o.mid('ONE FOR EACH KIND OF EVENT', 0, W, y + 8, 5, GOLD); y += 62
  const keys = ['bang', 'nova', 'hole', 'torn', 'pulsar', 'kilonova', 'forms', 'merge', 'life', 'minds', 'starfarers', 'contact', 'united', 'war', 'lost', 'gone', 'impact', 'last']
  keys.forEach((k, i) => { const x = 15 + (i % 6) * 178, yy = y + Math.floor(i / 6) * 180; o.put(story(k, { seed: 11 + i * 3, hue: [0, 4, 2, 7, 5, 1][i % 6], hue2: [7, 2, 0, 3, 6, 5][i % 6] }), x, yy, 8) })
  y += 3 * 180 + 6
  o.mid('PAINTED FROM THE REAL SUBJECT', 0, W, y + 8, 5, GOLD); y += 62
  const g: [string, string, Subject[]][] = [
    ['WORLD FOUND', 'world', [{ seed: 17, cls: 'temperate' }, { seed: 5, cls: 'ocean', tempK: 295 }, { seed: 31, cls: 'super-earth', tempK: 280 }, { seed: 44, cls: 'temperate', tempK: 262 }, { seed: 58, cls: 'desert', tempK: 315 }]],
    ['STAR IS BORN', 'ignite', [3200, 4300, 5600, 7200, 9800].map((t, i) => ({ seed: 9 + i * 7, tempK: t }))],
    ['FIRST CONTACT', 'contact', [[0, 7], [3, 6], [5, 1], [2, 7], [4, 0]].map(([a, b], i) => ({ seed: 3 + i, hue: a, hue2: b }))],
  ]
  for (const [n, k, subs] of g) { const [a, b, c] = n.split(' '); [a, b, c].filter(Boolean).forEach((w, i) => o.say(w, 16, y + 22 + i * 38, 4, INK)); subs.forEach((s, i) => o.put(story(k, s), 212 + i * 174, y, 7)); y += 158 }
  await done(o, y + 4, 'sheet-story')
}

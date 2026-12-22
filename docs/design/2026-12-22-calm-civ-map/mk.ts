import { Sheet } from './lib'; import { mine, onPaint, today, view, M } from './sheets'
const which = process.argv[2] ?? 'A', DIM: any = [139, 155, 180], NAME: any = { A: ['A. STAINED GLASS', 'THE GROUND TAKES THE COLOUR OF THE NEAREST STAR'], B: ['B. HALOS', 'EACH STAR WEARS ITS COLOUR, DARK SEAMS WHERE TWO MEET'], C: ['C. CITY LIGHTS', 'NO GROUND, NO BORDER, THE STARS THEMSELVES GLOW'] }
const HB = 280, HS = 190, WS = 267
if (which !== 'cmp') {
  const rows: [string, string, number, any?, any?][] = [
    ['far', 'THE UNIVERSE: A RING SAYS WHO LIVES THERE, DARK = EMPTY', 2], ['mid', 'TWO GALAXIES, 26 PEOPLES ON THE RIGHT', 0.9], ['half', 'HALF A GALAXY', 0.75], ['few', 'A FEW STARS', 0.75], ['half', 'ONE PEOPLE SELECTED (TODAY ONLY ITS ROUTES CHANGE)', 0.7, { sel: 45 }], ['neb', 'A BLACK HOLE (CENTRE) KEEPS ITS COLOUR', 1], ['five', 'FIVE PEOPLES', 0.62], ['giant', 'ONE GIANT PEOPLE', 0.62], ['war', 'A CIVIL WAR IN THE GREEN PEOPLE', 0.75], ['early', 'EARLY: TWO PEOPLES, ONE STAR EACH', 0.7]]
  const s = new Sheet(110 + 2 * (HB * 2 + 34) + rows.length * (HS * 2 + 34) + (HB * 2 + 34) + (which === 'A' ? HB * 2 + 34 : 0) + 10); let y = 14
  s.say(NAME[which][0], 12, y, 5); s.say(NAME[which][1], 12, y + 48, 3, DIM); y += 92
  const big = (t: string, p: any): void => { s.say(t, 12, y + 6, 3); y += 30; s.put(p, 0, y); y += HB * 2 + 4 }
  const o = view('crowd', 540, HB, 0.95)
  big('TODAY: 26 PEOPLES IN ONE GALAXY', today(o)); big('THE SAME GALAXY, THIS WAY', mine(o, which))
  for (const [n, t, k, more] of rows) { const v = view(n, WS, HS, k, more ?? {}); s.say(t, 12, y + 6, 3); y += 30; s.put(today(v), 0, y); s.put(mine(v, which, { sel: v.sel }), 1080 - WS * 2, y); y += HS * 2 + 4; console.log(n) }
  big('OVER THE REDRAWN GALAXIES', onPaint(view('crowd2', 540, HB, 0.9), which))
  if (which === 'A') big('CIVILISATION VIEW OFF: ONLY THE COAST AND THE TRAFFIC', onPaint(view('crowd2', 540, HB, 0.9), which, { plain: true }))
  await s.save(`sheet-${which.toLowerCase()}.png`)
} else {
  const s = new Sheet(60 + 4 * (HB * 2 + 34) * 2 + 10); let y = 14; s.say('26 PEOPLES IN ONE GALAXY, FOUR WAYS', 12, y, 4); y += 46
  for (const n of ['crowd', 'half']) { const o = view(n, 540, HB, n === 'half' ? 0.95 : 0.95); for (const [t, p] of [['TODAY', () => today(o)], ['A. STAINED GLASS', () => mine(o, 'A')], ['B. HALOS', () => mine(o, 'B')], ['C. CITY LIGHTS', () => mine(o, 'C')]] as const) { s.say(t + (n === 'half' ? ' - ANOTHER GALAXY, CLOSER' : ''), 12, y + 6, 3); y += 30; s.put(p(), 0, y); y += HB * 2 + 4 } }
  await s.save('compare.png')
}
void M

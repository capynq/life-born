import { newFb, finish, Sheet, INK, DIM, GOLD } from './lib'
import { today, next, NEUTRAL_LOOK, type Ask } from './kit'
const list: Ask[] = [{ cls: 'barren', seed: 101, R: 130, name: 'W101', f: 0.62 }, { cls: 'temperate', seed: 101, R: 130, name: 'W101', f: 0.5, look: { ...NEUTRAL_LOOK, life: 7 } }] as never
const s = new Sheet(70 + 4 * 806); s.say('DEEP ZOOM, REAL SIZE', 24, 22, 5, INK)
list.forEach((a, i) => [today, next].forEach((fn, v) => { const f = newFb(360, 266); fn(f, 180, 133, a); const y = 74 + (i * 2 + v) * 804; s.put(finish(f, 3), 0, y); s.say(v ? 'NEW' : 'TODAY', 24, y + 10, 4, v ? GOLD : DIM) }))
await s.save('deep-zoom.png')

import { Img, twins, done, W, GOLD } from './kit'
import { storyPair } from './s2'
import { clockToday, clockNew, toolsToday, toolsNew } from './s3'
import { ROWS, now } from './s4'
import { portrait } from './port'
const o = new Img(W, 2600); let y = 14
const t = (s: string): void => { o.say(s, 20, y, 6, GOLD); y += 56 }
const sh = Img.load('sheet-shields.png')
y = twins(o, y - 14) + 10
t('1. SHIELDS OF PEOPLES'); o.put(sh, 0, y, 1, 0, 186, W, 416); y += 424; o.put(sh, 0, y, 1, 0, 868, W, 176); y += 196
t('2. PICTURES IN THE STORY'); y = storyPair(o, y, 5) + 20
t('3. THE BOTTOM BAR'); clockToday(o, y); y += 90; toolsToday(o, 220, y); y += 92
for (let q = 0; q < 8; q++) o.rect(540 - 32 + q * 4, y + 2 + q * 4, 64 - q * 8, 4, GOLD); y += 42
clockNew(o, y); y += 90; toolsNew(o, 220, y); y += 106
t('4. PORTRAITS ON CARDS')
;[[1, 0], [3, 4], [5, 2]].forEach((r) => { r.forEach((i, c) => { const [, a, l] = ROWS[i]; o.put(portrait(l, 72), 543 + 40 + c * 236, y, 3); o.rect(40 + c * 236, y, 216, 216, [5, 6, 11]); o.put(now(...a, 72), 40 + c * 236, y, 3) }); y += 228 })
await done(o, y + 4, 'sheet-top')

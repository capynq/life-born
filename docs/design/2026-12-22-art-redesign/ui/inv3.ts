import { Img, GOLD, DIM } from './kit'
const f = (n: string): Img => Img.load(`shots/${n}.png`), o = new Img(1080, 2600); let y = 14
o.say('TODAY: ON THE REAL SCREEN', 16, y, 4); y += 44
const put = (t: string, n: string, x: number, sy: number, w: number, h: number): void => { o.say(t, 16, y, 3, GOLD); y += 28; o.put(f(n), 16, y, 1, x, sy, w, h); y += h + 16 }
put('BOTTOM BAR, TIME', 'late-story', 440, 1480, 1040, 90)
put('BOTTOM BAR, TOOLS', 'late-story', 1480, 1470, 660, 100)
const y0 = y; put('PEOPLES LIST', 'late-world', 48, 440, 540, 430); const y1 = y
y = y0; o.say('STORY', 600, y, 3, GOLD); o.put(f('late-story'), 600, y + 28, 1, 40, 756, 470, 430); y = y1
const y2 = y; put('TIMELINE', 'late-timeline', 40, 760, 540, 420); const y3 = y
y = y2; o.say('LEGEND', 600, y, 3, GOLD); const lg = f('city-legend'); o.put(lg, 600, y + 28, 1, 620, 370, 470, 420); y = y3
put('OPENING', 'late-opening', 770, 1070, 1020, 400); put('WELCOME BACK', 'late-welcome', 820, 500, 920, 600)
const r = new Img(1080, y); r.put(o, 0, 0, 1, 0, 0, 1080, y); r.save('inventory-screens.png')

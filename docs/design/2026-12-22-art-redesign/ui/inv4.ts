import { Img, GOLD } from './kit'
const o = new Img(1080, 3000); o.say('TODAY: CARDS, STRIPS AND MARKS', 16, 14, 4); const f = (n: string): Img => Img.load(`shots/${n}.png`)
const put = (t: string, n: string, x: number, y: number, sx: number, sy: number, w: number, h: number): void => { o.say(t, x, y, 3, GOLD); o.put(f(n), x, y + 28, 1, sx, sy, w, h) }
put('HOME WORLD CARD', 'late-world-hand', 10, 60, 1980, 30, 530, 1190); put('WHITE DWARF CARD', 'late-k7', 550, 60, 1980, 30, 530, 560); put('GALAXY CARD', 'late-galaxy', 550, 660, 1980, 30, 530, 590)
put('WATCH STRIP', 'late-watch', 10, 1300, 624, 1212, 1070, 230); put('A PEOPLE ON THE CARD', 'late-watch', 10, 1670, 1975, 160, 530, 420); put('MAP MARKS AND TAGS', 'late-world-hand', 550, 1670, 1040, 400, 530, 420)
const r = new Img(1080, 2130); r.put(o, 0, 0, 1, 0, 0, 1080, 2130); r.save('inventory-cards.png')

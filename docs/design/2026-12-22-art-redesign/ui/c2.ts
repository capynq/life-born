import { Img } from './img'
const o = new Img(590 * 4, 1000)
;['star','moon','civ','guide'].forEach((n, i) => { try { o.put(Img.load(`shots/city-${n}.png`), i * 590, 0, 1, n === 'guide' ? 1000 : 1960, 20, 580, 1000) } catch (e) { console.log(n, String(e)) } })
o.save('cards2.png')

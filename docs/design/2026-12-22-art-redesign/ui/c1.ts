import { Img } from './img'
import { existsSync } from 'node:fs'
const out = new Img(590 * 4, 1090 * 2)
;['star','k2','k7','k1','k5','binary','planet','moon'].forEach((n, i) => { const f = `shots/late-${n}.png`; if (existsSync(f)) out.put(Img.load(f), (i % 4) * 590, Math.floor(i / 4) * 1090, 1, 1960, 20, 580, 1080) })
out.save('cards.png')
const o2 = new Img(630 * 3, 700)
;['timeline','saved','finder'].forEach((n, i) => o2.put(Img.load(`shots/late-${n}.png`), i * 630, 0, 1, 20, 740, 620, 700))
o2.save('codex.png')

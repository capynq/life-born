import { portrait } from './port'; import { ROWS, now } from './s4'; import { shield } from './emblem'; import { emblemLarge, HUE, pic } from './today'; import { story, SCENES } from './story'; import { glyph10, track } from './dock'
import { renderGalaxy } from '../../fastage/tree/src/ui/galaxyPortrait'
const t = (n: string, f: (i: number) => unknown, N = 400): void => { for (let i = 0; i < N; i++) f(i); const r: number[] = []; for (let k = 0; k < 5; k++) { const a = performance.now(); for (let i = 0; i < N; i++) f(i); r.push((performance.now() - a) / N) } r.sort((a, b) => a - b); console.log(n.padEnd(34), r[2].toFixed(3), 'ms') }
t('emblem large today', (i) => emblemLarge(2, i, HUE[i % 8], i % 4)); t('emblem large new', (i) => shield({ world: 'sea', charge: 'whale', hue: i % 8, pattern: i % 4, stars: true }, true))
ROWS.forEach(([n, a, l]) => { t(n + ' 72 today', () => now(...a, 72)); t(n + ' 72 new', () => portrait(l, 72), 200) })
t('story picture, mean of all', (i) => { const k = Object.keys(SCENES); return story(k[i % k.length], { seed: 20 + (i % 5) }) }, 520)
t('dock glyph', () => glyph10('gear')); t('clock track', (i) => track(90, i % 4))
void renderGalaxy; void pic

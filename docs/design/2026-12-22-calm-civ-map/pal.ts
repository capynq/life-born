import { Sheet } from './lib'; import { PALETTE_RGB } from './src/render/palette'; import { inks, MAP_INK } from './ink'; import { hueHex } from './src/render/civInk'
const s = new Sheet(8 * 40 + 60, 9 * 90); const rgb = (i: number) => [PALETTE_RGB[i * 3], PALETTE_RGB[i * 3 + 1], PALETTE_RGB[i * 3 + 2]] as const
for (let h = 0; h < 8; h++) { const q = inks(h, 0); (['wash', 'tint', 'shade', 'line', 'fill', 'route', 'pale'] as const).forEach((k, i) => s.rect(i * 90, h * 40, 86, 36, rgb(q[k]))) }
Object.values(MAP_INK).forEach((c, i) => s.rect(i * 80, 325, 76, 36, rgb(c as number)))
await s.save('out/pal.png'); void hueHex

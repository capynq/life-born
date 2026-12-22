import { encodePNG } from '/Users/capynq/github/life-born/src/render/png'
import { SUN, systemPanel, closePanel } from './scenes'
const W = 1080, H = 1080, out = new Uint8Array(W * H * 4).fill(255)
let y = 0
for (const which of ['plates', 'rings', 'petals'] as const) { [0.3, 0.38, 0.46, 0.54].forEach((spin, c) => { const p = c < 9 ? systemPanel({ which, swarm: 0.6, p: SUN, w: 66, h: 60, k: 4, zoom: 274, spin }) : closePanel(which, 0.6, SUN, 60, 4, spin); for (let r = 0; r < p.h; r++) out.set(p.rgba.subarray(r * p.w * 4, (r + 1) * p.w * 4), ((y + r) * W + c * 270) * 4) }); y += 250 }
await Bun.write('spin.png', encodePNG(W, H, out))

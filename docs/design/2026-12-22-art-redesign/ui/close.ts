import { Img, INK } from './kit'
import { pic, type Pic } from './today'
import { portrait } from './port'
import { ROWS, now } from './s4'
import { Framebuffer } from '../../fastage/tree/src/render/framebuffer'
import { PALETTE_RGB, C } from '../../fastage/tree/src/render/palette'
import { CloseStar } from '../../fastage/tree/src/render/closeStar'
import { starSurfaceLook, spotCoverOf } from '../../fastage/tree/src/render/closeStarLook'
import { whiteDwarfLook, drawNeutronClose } from '../../fastage/tree/src/render/closeRemnant'
const conv = (fb: Framebuffer): Pic => { const o = pic(fb.width, fb.height); for (let i = 0; i < fb.width * fb.height; i++) { const c = fb.pixels[i]; o.d[i * 4] = PALETTE_RGB[c * 3]; o.d[i * 4 + 1] = PALETTE_RGB[c * 3 + 1]; o.d[i * 4 + 2] = PALETTE_RGB[c * 3 + 2]; o.d[i * 4 + 3] = 255 } return o }
const w = (d: number): number => (2 * Math.PI) / (d * 86400)
export const close = (i: number, n: number): Pic => { const fb = new Framebuffer(n, n); fb.clear(C.void); const h = n / 2, s = new CloseStar()
  if (i === 0) s.draw(fb, h, h, n * 0.4, starSurfaceLook({ id: 3, mass: 5, giant: false, omega: w(6) }), 0)
  if (i === 1) s.draw(fb, h, h, n * 0.4, starSurfaceLook({ id: 8, mass: 12, giant: false, omega: w(9) }), 0)
  if (i === 2) s.draw(fb, h, h, n * 0.4, starSurfaceLook({ id: 4, mass: 12, giant: true, omega: w(300) }), 0)
  if (i === 3) s.draw(fb, h, h, n * 0.4, whiteDwarfLook(6, 0), 0)
  if (i === 4) drawNeutronClose(fb, null, h, h, 5 * n / 72, { pulsar: true, angle: -0.95, reach: n / 2, strength: 1 })
  return conv(fb) }
if (import.meta.main) {
  console.log('spot cover', spotCoverOf(3504, 6), spotCoverOf(5772, 9), spotCoverOf(5772, 25))
  const o = new Img(1080, 1170); for (let i = 0; i < 5; i++) { o.put(now(...ROWS[i][1], 72), 10, 10 + i * 230, 3); o.put(close(i, 72), 240, 10 + i * 230, 3); o.put(portrait(ROWS[i][2], 72), 470, 10 + i * 230, 3); o.put(close(i, 160), 700, 10 + i * 230, 1) ; o.put(close(i, 21), 880, 10 + i * 230, 4) } o.say('NOW CLOSE-UP NEW', 10, 1140, 3, INK); o.save('cmp.png')
}

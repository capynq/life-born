import { Camera } from '../../src/render/camera'
import { detailTile, stepDetailTile } from '../../src/render/deathDetail'
import { Framebuffer } from '../../src/render/framebuffer'
import { C } from '../../src/render/palette'
import { PassingLights } from '../../src/render/passingLights'

/* The dots of gas in a light that came first, once the threads' tile is whole, and in the next light. A page makes the tile once, so only a fresh process begins without it (`early`). */
export function firstTwoLights(): { early: boolean; first: number; next: number } {
  const lights = new PassingLights()
  const fb = new Framebuffer(480, 300)
  const camera = new Camera()
  camera.setView(480, 300)
  camera.place(0, 0, 63)
  const dotsAtFullest = (): number => {
    lights.step(0, [{ key: {}, x: 1, y: 0, size: 10, age: 0, seed: 9 }], fb, camera)
    lights.step(1.3, [], fb, camera)
    while (!stepDetailTile()) {}
    fb.clear(C.void)
    lights.draw(fb, camera)
    const dots = fb.pixels.filter((p) => p !== C.void).length
    lights.clear()
    return dots
  }
  const early = detailTile() === null
  return { early, first: dotsAtFullest(), next: dotsAtFullest() }
}

if (import.meta.main) {
  console.log(JSON.stringify(firstTwoLights()))
}

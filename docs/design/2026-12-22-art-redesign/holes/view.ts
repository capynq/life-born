import { Framebuffer } from './src/render/framebuffer'
import { C } from './src/render/palette'
import { finish, type Panel } from './lib'
import { Starfield } from './src/render/background'
import { Camera } from './src/render/camera'
import { holeLadder } from './src/render/closeHoleLadder'
holeLadder.wantAll(); while (holeLadder.pending) holeLadder.pump()
export function frame(w: number, h: number, d: (fb: Framebuffer) => void, stars = true): Framebuffer { const fb = new Framebuffer(w, h); fb.clear(C.void); if (stars) { const cam = new Camera(); cam.setView(w, h); cam.zoom = 13; new Starfield(5).draw(fb, cam, 3) } d(fb); return fb }
export const panel = (w: number, h: number, k: number, d: (fb: Framebuffer) => void, stars = true): Panel => finish(frame(w, h, d, stars), k)

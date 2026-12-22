import { Framebuffer } from './lib'; import { mine, view } from './sheets'; import { mkdirSync } from 'node:fs'; import { Sheet } from './lib'; import { hash32 } from './src/sim/rng'; void Framebuffer; void hash32
mkdirSync('gif', { recursive: true })
/* a real galaxy whose lights move, 12 frames a second for 6 s; the camera and the stars stand still */
const FPS = 12, N = 72; for (let i = 0; i < N; i++) { const o = view('giant', 360, 240, 0.85, { t: 7.3 + i / FPS, k: 3 }), p = mine(o, 'A'), s = new Sheet(p.h, p.w); s.put(p, 0, 0); await s.save(`gif/${String(i).padStart(3, '0')}.png`) }

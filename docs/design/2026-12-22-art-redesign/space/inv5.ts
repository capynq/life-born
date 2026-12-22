import { readFileSync } from 'node:fs'
import { Sheet, GOLD, DIM, type Panel } from './lib'
import { shot, Kind } from './game'
import { openingLook } from './src/render/opening'
const bmp = (f: string, x: number, y: number, w: number, h: number): Panel => { const b = readFileSync(f), off = b.readUInt32LE(10), W = b.readInt32LE(18), H0 = b.readInt32LE(22), H = Math.abs(H0), bpp = b.readUInt16LE(28) >> 3, row = (W * bpp + 3) & ~3, out = new Uint8Array(w * h * 4); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const yy = H0 > 0 ? H - 1 - (y + j) : y + j, o = off + yy * row + (x + i) * bpp; out.set([b[o + 2], b[o + 1], b[o], 255], (j * w + i) * 4) } return { rgba: out, w, h } }
const s = new Sheet(3000); let y = 14
const head = (t: string): void => { s.say(t, 14, y, 4, GOLD); y += 42 }
s.say('INVENTORY 5: THE REST', 16, y, 6, GOLD); y += 62
head('STAR PAIRS: MAP DOT, THEN IN A SYSTEM'); { const p = (z: number): Panel => shot([{ kind: Kind.Star, mass: 18, id: 32253, sys: true, life: 0.3, age: 500, pair: [1, 13, 5, 0.6] }], { zoom: z, w: 179, h: 90, seed: 5 }); s.put(p(3), 0, y); s.put(p(150), 543, y); y += 280 }
head('THE BANG, GLOW ONLY, NO PARTICLES'); [0.3, 1.5, 4, 9].forEach((t, i) => { s.put(shot([], { zoom: 1, k: 1, w: 268, h: 200, state: { opening: openingLook(t) } }), i * 271, y); s.mid(`${t} S`, i * 271, 268, y + 208, 3, DIM) }); y += 246
head('REAL GAME: CRAFT IN A SYSTEM'); s.put(bmp('2-craft-real-trips-system.bmp', 900, 300, 1080, 1000), 0, y); y += 1010
head('REAL GAME: GALAXY WITH PEOPLES'); s.put(bmp('6-galaxy-map-civs-trade-feneika.bmp', 1000, 300, 1080, 900), 0, y); y += 910
const o = new Sheet(y); o.out.set(s.out.subarray(0, o.out.length)); await o.save('inventory-5.png')

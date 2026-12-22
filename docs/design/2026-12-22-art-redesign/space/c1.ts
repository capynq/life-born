import { Sheet } from './lib'
import { sky } from './today'
import { planetary, supernova, cloudOf, type Death } from './ndeath'
const s = new Sheet(2300); let y = 0
const N: Death = { shape: 'neutron', seed: 5, mass: 16 }, H: Death = { shape: 'hole', seed: 8, mass: 45 }, I: Death = { shape: 'ia', seed: 3, mass: 6 }
const row = (k: number, w: number, hh: number, fs: ((fb: any, cx: number, cy: number) => void)[]): void => { fs.forEach((f, i) => s.put(sky(w, hh, k, (fb) => f(fb, w >> 1, hh >> 1)), i * (w * k + (i ? 0 : 0)), y)); y += hh * k + 6 }
row(3, 71, 60, [0.15, 0.6, 1.5, 3, 5].map((t) => (fb, a, b) => supernova(fb, a, b, N, t, 3)))
row(3, 119, 150, [0.6, 1.5, 3].map((t) => (fb, a, b) => supernova(fb, a, b, N, t, 8)))
row(3, 119, 130, [N, H, I].map((d) => (fb, a, b) => supernova(fb, a, b, d, 1.8, 8)))
row(3, 71, 60, [0.3, 0.9, 1.5, 3, 5].map((t) => (fb, a, b) => supernova(fb, a, b, H, t, 3)))
row(3, 89, 80, (['ring', 'lobes', 'hourglass', 'eye'] as const).map((sh, i) => (fb, a, b) => planetary(fb, a, b, { shape: sh, seed: 20 + i, mass: 5 }, 2.6, 8)))
row(3, 89, 40, (['ring', 'lobes', 'hourglass', 'eye'] as const).map((sh, i) => (fb, a, b) => planetary(fb, a, b, { shape: sh, seed: 20 + i, mass: 5 }, 2.6, 3)))
await s.save('t-c.png'); console.log(cloudOf(N).ms, cloudOf(I).ms)

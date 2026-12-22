import { Pairs, at, type Ask } from './kit'
const p = new Pairs(5000, 'SOLID WORLDS')
const A = (cls: string, seed: number, R: number, f = 0.1, o = {}): Ask => ({ cls: cls as never, seed, R, name: `W${seed}`, f, ...o })
const block = (t: string, cls: string, seeds: number[], f = 0.1): void => { p.label(t); p.row([A(cls, seeds[0], 68, f)], 142); p.row(seeds.slice(1).map((s) => A(cls, s, 20, f)), 46) }
block('ROCK: CRATERS WITH RIMS, DARK SEAS, RAYS', 'barren', [101, 108, 115, 122, 129], 0.62)
block('DESERT: RED UPLANDS, DUNES, CANYONS', 'desert', [122, 101, 108, 115, 136])
block('FROZEN: RIDGES, PLAINS, BLUE CREVASSES', 'frozen', [115, 101, 108, 122, 129])
block('ICE SHELL OVER A SEA: LONG CROSSING CRACKS', 'icy-ocean', [108, 101, 115, 122, 129])
block('LAVA: COOLED CRUST, GLOWING CRACKS, LAKES', 'lava', [122, 101, 108, 115, 129])
p.label('A BIG HIT: MOLTEN, COOLING, OLD SCAR')
const hits = [{ lat: 0.3, off: -0.35, radiusCells: 7 }, { lat: -0.2, off: 0.45, radiusCells: 3.5 }]
for (const [cls, seed, f] of [['barren', 108, 0.25], ['desert', 129, 0.5]] as const) p.row([1, 90, 9000].map((now) => A(cls, seed, 28, f, { hits: hits.map((h) => ({ lat: h.lat, lon: at(f, h.off), radiusCells: h.radiusCells, now, age: now / 60 })) })), 62)
await p.save('solid.png')

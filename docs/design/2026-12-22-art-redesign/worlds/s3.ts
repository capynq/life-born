import { Pairs, type Ask } from './kit'
const p = new Pairs(5000, 'GIANTS AND RINGS')
const A = (cls: string, seed: number, R: number, f = 0.1, o = {}): Ask => ({ cls: cls as never, seed, R, name: `W${seed}`, f, ...o })
const block = (t: string, cls: string, seeds: number[], R = 68, h = 142, f = 0.1): void => { p.label(t); if (cls !== 'sub-neptune') p.row([A(cls, seeds[0], R, f)], h);
 p.row(seeds.slice(1).map((s) => A(cls, s, 20, f, { spec: { rings: false } })), 46) }
p.label('RINGS: PLATES, GAPS, SHADOW ON THE GLOBE'); for (const s of [218, 201]) p.row([A('gas-giant', s, 40, s === 201 ? 0.6 : 0.1)], 104); p.row([A('ice-giant', 203, 40)], 104)
block('GAS GIANT: ROLLED-UP BELTS, GREAT STORMS', 'gas-giant', [225, 220, 217, 223, 219], 68, 142, 0.6)
block('HOT GIANT: HEAT SHOWS ON THE NIGHT SIDE', 'hot-jupiter', [101, 108, 115, 122, 129])
block('ICE GIANT: SOFT BELTS, DARK SPOTS, WHITE WISPS', 'ice-giant', [223, 213, 204, 216, 226], 68, 142, 0.6)
block('SMALL GIANT: HAZE OVER FAINT BELTS', 'sub-neptune', [115, 101, 108, 122, 129])
block('SMOTHERED WORLD: SWIRLED CLOUD, HOT NIGHT', 'greenhouse', [115, 101, 108, 122, 129])
await p.save('giants.png')

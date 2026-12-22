import { Pairs, at, NEUTRAL_LOOK, type Ask } from './kit'
import { Sheet, newFb, finish, DIM } from './lib'
const p = new Pairs(4000, 'WORLDS: TODAY AND NEW')
const A = (cls: string, seed: number, R: number, f = 0.1, o = {}): Ask => ({ cls: cls as never, seed, R, name: `W${seed}`, f, ...o })
p.label('1. SOLID WORLDS GET HILLS, CRATERS AND CRACKS'); p.row([A('barren', 101, 44, 0.62), A('desert', 122, 44)], 92); p.row([A('icy-ocean', 108, 44), A('lava', 122, 44)], 92)
p.label('2. PLANETS IN A SYSTEM ARE LIT LITTLE GLOBES'); 
const { drawSystem } = await import('/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/planetSystem'), { systemOfStar } = await import('/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/systems'), { drawSystem2 } = await import('./sys2')
{ const sp = systemOfStar(5, 202, 14 as never), a = newFb(180, 130), b = newFb(180, 130); drawSystem(a, 76, 75, 105, sp, 14, 40, { emissive: true }); drawSystem2(b, 76, 75, 105, sp, 14, 40, 202, 1.5); p.s.put(finish(a, 3), 0, p.y); p.s.put(finish(b, 3), 540, p.y); p.y += 396; const { closePair } = await import('./closeup'); closePair(82, 42, 48, 1.5).forEach((c, v) => p.s.put(c, v * 540, p.y)); p.y += 438 }
p.label('3. GIANTS GET ROLLING BELTS, STORMS, REAL RINGS'); p.row([A('gas-giant', 201, 40, 0.6)], 84); p.row([A('gas-giant', 225, 44, 0.6), A('ice-giant', 223, 44, 0.6)], 92)
p.label('4. LIVING WORLDS GET FRONTS, STORMS AND HILLS'); p.row([A('temperate', 101, 44, 0.5, { look: { ...NEUTRAL_LOOK, life: 7 } }), A('ocean', 115, 44, 0.3)], 92)
void Sheet; void DIM; void at
await p.save('sheet-top.png')

import { Pairs, NEUTRAL_LOOK, type Ask } from './kit'
import { STAGE } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/systems/civ/config'
const p = new Pairs(5000, 'LIVING WORLDS AND WEATHER')
const A = (cls: string, seed: number, R: number, f = 0.1, o = {}): Ask => ({ cls: cls as never, seed, R, name: `W${seed}`, f, ...o })
const life = (n: number) => ({ look: { ...NEUTRAL_LOOK, life: n } })
const civ = (stage: number, cover: number) => ({ light: { x: 0.8, y: 0.45 }, look: { ...NEUTRAL_LOOK, life: 7, civ: { stage, hue: 3, cover, mode: 0, ice: false, colony: false } } })
p.label('FRONTS AND STORMS WITH SHADOWS, HILLS THAT CATCH LIGHT'); p.row([A('temperate', 101, 68, 0.5, life(7))], 142); p.row([108, 115, 122, 129].map((s) => A('temperate', s, 20, 0.3, life(7))), 46)
p.label('OCEAN WORLD: SHALLOWS, DEEPS, STORM TRACKS'); p.row([A('ocean', 108, 68, 0.1, life(5))], 142)
p.label('PEOPLE AT NIGHT: LIT TOWNS IN THEIR OWN COLOUR'); p.row([A('temperate', 101, 68, 0.4, civ(STAGE.starfaring, 0.5))], 142)
p.row(([[STAGE.settled, 0.15], [STAGE.worldwide, 0.35], [STAGE.starfaring, 0.5]] as const).map(([s, c]) => A('temperate', 101, 28, 0.4, civ(s, c))), 62)
p.label('LIFE: RUNGS 0, 3, 5 AND 7'); p.row([0, 3, 5, 7].map((n) => A('temperate', 101, 20, 0.5, life(n))), 46)
p.label('LIFE UNDER ICE: RUST CRACKS TURN TEAL'); p.row([0, 3, 5, 7].map((n) => A('icy-ocean', 115, 20, 0.1, life(n))), 46); p.row([A('icy-ocean', 115, 68, 0.1, life(6))], 142)
await p.save('living.png')

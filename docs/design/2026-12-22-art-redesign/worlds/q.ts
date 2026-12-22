import { slotOf } from './lib'
import { M, matOfShade } from './mats'
import { bake2 } from './bake2'
import { NEUTRAL_LOOK } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/look'
import { BIOME, BIOME_SHADE_BASE, LIFE_SHADE } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/biomes'
const nm = (m: number) => Object.entries(M).find(([,v]) => v === m)![0]
for (const life of [1,5,7]) { const a = { cls: 'temperate' as const, seed: 115, R: 56, look: { ...NEUTRAL_LOOK, life } }; const c = slotOf(a).climateMap!.shade; const h: Record<string, number> = {}; for (const v of c) h[v + '>' + nm(matOfShade[v])] = (h[v + '>' + nm(matOfShade[v])] ?? 0) + 1; console.log(life, JSON.stringify(h)); const b = bake2(a); const g: Record<string, number> = {}; for (const v of b.mat) g[nm(v)] = (g[nm(v)] ?? 0) + 1; console.log(JSON.stringify(g)) }
console.log(JSON.stringify(BIOME), BIOME_SHADE_BASE, JSON.stringify(LIFE_SHADE))

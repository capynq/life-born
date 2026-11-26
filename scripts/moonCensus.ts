import { MOONS, STAR_FORMATION } from '../src/config'
import { salpeterMass } from '../src/features/starFormation/assembly'
import { hash32 } from '../src/sim/rng'
import { isGiant } from '../src/systems/formation'
import { slotMode } from '../src/systems/habitability'
import { candidatesOf, isMoonCandidate, moonFacts, moonStateFor, type MoonFacts } from '../src/systems/moons'
import { starSystemSeed } from '../src/systems/seed'
import { specFor } from '../src/systems/specMemo'
import { GAME_MASS_PER_SUN, starLight } from '../src/systems/star'
import type { StarLight } from '../src/systems/types'

/* The moon census (LB-8 P1m and P3m). MODE=pure (the only mode so far) walks the generator's systems with every slot present and each star at its zero-age light, and prints design 2.6's counts and shares per 1,000 systems for a Sun-like light and for the birth IMF's mixed masses. The full-sim mode (P3m) comes with moon life. Env: SYSTEMS=20000 SEED=1 MODE=pure. */
const env = process.env
const mode = env.MODE ?? 'pure'
const systems = Number(env.SYSTEMS ?? 20000)
const worldSeed = Number(env.SEED ?? 1)
if (mode !== 'pure') {
  throw new Error(`MODE=${mode}: only the pure census exists (the full-sim census is P3m)`)
}

const SALT_IMF = 0x696d6631
const UINT32_SCALE = 1 / 4294967296
const SUN_LIGHT = starLight(GAME_MASS_PER_SUN)

function imfMass(sysId: number): number {
  const u = (hash32(hash32(worldSeed, sysId), SALT_IMF) + 0.5) * UINT32_SCALE
  return salpeterMass(u, STAR_FORMATION.imfMinMass, STAR_FORMATION.maxStarMass, STAR_FORMATION.salpeterSlope)
}

interface Tally {
  planets: number
  moons: number
  giants: number
  hotJupiters: number
  giantMoons: number
  otherPlanets: number
  otherMoons: number
  radii: number[]
  massMin: number
  massMax: number
  heatAll: number[]
  heatSnow: number[]
  rocky: number
  rockyWet: number
  snow: number
  cls: Record<string, number>
  haze: number
  ocean: number
  surface: number
  rockyAirInZone: number
  rockyHotNonGiant: number
  icyHotNonGiant: number
  candidates: number
  uncapped: number
  overCap: number
  icyCandidates: number
  planetIce: number
  planetSurface: number
  suns: number[]
}

function emptyTally(): Tally {
  return {
    planets: 0, moons: 0, giants: 0, hotJupiters: 0, giantMoons: 0, otherPlanets: 0, otherMoons: 0, radii: [], massMin: Infinity, massMax: 0, heatAll: [], heatSnow: [],
    rocky: 0, rockyWet: 0, snow: 0, cls: {}, haze: 0, ocean: 0, surface: 0, rockyAirInZone: 0, rockyHotNonGiant: 0, icyHotNonGiant: 0,
    candidates: 0, uncapped: 0, overCap: 0, icyCandidates: 0, planetIce: 0, planetSurface: 0, suns: [],
  }
}

function moonClassKey(facts: MoonFacts, cls: string): string {
  if (cls !== 'icy-ocean') {
    return cls
  }
  return facts.heat >= MOONS.oceanHeat ? 'ocean band' : 'radiogenic ocean'
}

function census(lightOf: (sysId: number) => { light: StarLight; suns: number }): Tally {
  const t = emptyTally()
  for (let sysId = 1; sysId <= systems; sysId++) {
    const spec = specFor(worldSeed, sysId)
    const sysSeed = starSystemSeed(worldSeed, sysId)
    const { light, suns } = lightOf(sysId)
    t.suns.push(suns)
    let uncapped = 0
    for (const parent of spec.planets) {
      t.planets++
      const giant = isGiant(parent)
      const hot = parent.composition === 'hotJupiter'
      t.hotJupiters += hot ? 1 : 0
      t.giants += giant && !hot ? 1 : 0
      t.otherPlanets += giant ? 0 : 1
      const planetMode = slotMode(parent, light, 0, 0, 0, null, 0, 0)
      t.planetIce += planetMode === 2 ? 1 : 0
      t.planetSurface += planetMode === 1 ? 1 : 0
      for (let k = 0; k < parent.moons.length; k++) {
        const facts = moonFacts(sysSeed, parent, parent.moons[k], k)
        const state = moonStateFor(parent, facts, light)
        t.moons++
        t.giantMoons += giant ? 1 : 0
        t.otherMoons += giant ? 0 : 1
        t.radii.push(facts.radiusEarth)
        t.massMin = Math.min(t.massMin, facts.massEarth)
        t.massMax = Math.max(t.massMax, facts.massEarth)
        t.heatAll.push(Math.log10(facts.heat))
        uncapped += isMoonCandidate(facts) ? 1 : 0
        t.ocean += state.mode === 2 ? 1 : 0
        t.surface += state.mode === 1 ? 1 : 0
        if (parent.x >= 1) {
          t.snow++
          t.heatSnow.push(Math.log10(facts.heat))
          const key = moonClassKey(facts, state.cls)
          t.cls[key] = (t.cls[key] ?? 0) + 1
          t.haze += state.haze ? 1 : 0
          t.icyHotNonGiant += !giant && facts.heat >= MOONS.volcanicHeat ? 1 : 0
        } else {
          t.rocky++
          t.rockyWet += facts.wetByNature ? 1 : 0
          t.rockyAirInZone += state.air && state.inHabitableZone ? 1 : 0
          t.rockyHotNonGiant += facts.heat >= MOONS.volcanicHeat ? 1 : 0
        }
      }
    }
    const list = candidatesOf(sysSeed, spec)
    t.candidates += list.length
    t.icyCandidates += list.filter((facts) => facts.composition === 'icy').length
    t.uncapped += uncapped
    t.overCap += uncapped > MOONS.maxLife ? 1 : 0
  }
  return t
}

function quantile(values: number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
}

const sun = census(() => ({ light: SUN_LIGHT, suns: 1 }))
const mixed = census((sysId) => {
  const mass = imfMass(sysId)
  return { light: starLight(mass), suns: mass / GAME_MASS_PER_SUN }
})

const per = (count: number): string => ((1000 * count) / systems).toFixed(2)
const share = (count: number, of: number): string => `${((100 * count) / Math.max(1, of)).toFixed(1)}%`
const fixed = (x: number, d = 2): string => x.toFixed(d)

const rows: [string, (t: Tally) => string][] = [
  ['star mass, suns: median (p10..p90)', (t) => `${fixed(quantile(t.suns, 0.5))} (${fixed(quantile(t.suns, 0.1))}..${fixed(quantile(t.suns, 0.9))})`],
  ['planets per system', (t) => fixed(t.planets / systems)],
  ['moons per system', (t) => fixed(t.moons / systems)],
  ['moons per gas or ice giant / other planet; moonless hot Jupiters per 1,000', (t) => `${fixed(t.giantMoons / t.giants)} / ${fixed(t.otherMoons / t.otherPlanets)}; ${per(t.hotJupiters)}`],
  ['moon radius median (p10..p90), Earth radii', (t) => `${fixed(quantile(t.radii, 0.5))} (${fixed(quantile(t.radii, 0.1))}..${fixed(quantile(t.radii, 0.9))})`],
  ['moon mass range, Earth masses', (t) => `${t.massMin.toExponential(2)} .. ${fixed(t.massMax, 3)}`],
  ['rocky moons (parent x < 1) per system', (t) => fixed(t.rocky / systems)],
  ['icy moons (parent x >= 1) per system', (t) => fixed(t.snow / systems)],
  ['log10 h, all moons: p10 / median / p95', (t) => `${fixed(quantile(t.heatAll, 0.1), 1)} / ${fixed(quantile(t.heatAll, 0.5), 1)} / ${fixed(quantile(t.heatAll, 0.95), 1)}`],
  ['log10 h, icy moons: p10 / median / p95', (t) => `${fixed(quantile(t.heatSnow, 0.1), 1)} / ${fixed(quantile(t.heatSnow, 0.5), 1)} / ${fixed(quantile(t.heatSnow, 0.95), 1)}`],
  ['icy moons: ocean band', (t) => share(t.cls['ocean band'] ?? 0, t.snow)],
  ['icy moons: radiogenic ocean', (t) => share(t.cls['radiogenic ocean'] ?? 0, t.snow)],
  ['icy moons: volcanic', (t) => share(t.cls.volcanic ?? 0, t.snow)],
  ['icy moons: frozen', (t) => share(t.cls.frozen ?? 0, t.snow)],
  ['icy moons: barren (parent inside the cold edge)', (t) => share(t.cls.barren ?? 0, t.snow)],
  ['icy moons: haze (look only)', (t) => share(t.haze, t.snow)],
  ['icy moons of non-giants with h >= H23v (ocean) per 1,000', (t) => per(t.icyHotNonGiant)],
  ['rocky moons with h >= H23v (no giant: rocky rows) per 1,000', (t) => per(t.rockyHotNonGiant)],
  ['rocky moons wet by the draw', (t) => share(t.rockyWet, t.rocky)],
  ['rocky moons holding air in the zone per 1,000', (t) => per(t.rockyAirInZone)],
  ['ocean moons (under ice) per 1,000', (t) => per(t.ocean)],
  ['surface moons per 1,000', (t) => per(t.surface)],
  ['under-ice planets per 1,000 (one light, all slots)', (t) => per(t.planetIce)],
  ['surface planets per 1,000 (one light, all slots)', (t) => per(t.planetSurface)],
  ['natural candidates per system (capped at H25)', (t) => `${fixed(t.candidates / systems, 3)} (icy ${fixed(t.icyCandidates / systems, 3)})`],
  ['natural candidates per system, uncapped', (t) => fixed(t.uncapped / systems, 3)],
  ['systems over the H25 cap per 1,000', (t) => per(t.overCap)],
]

const width = Math.max(...rows.map(([label]) => label.length))
console.log(`moon census, MODE=pure: ${systems} systems, world seed ${worldSeed}; every slot present, zero-age light, no comets`)
console.log(`mixed = Salpeter ${STAR_FORMATION.salpeterSlope} over ${STAR_FORMATION.imfMinMass}..${STAR_FORMATION.maxStarMass} game mass (the birth IMF), one keyed draw per system`)
console.log(`${''.padEnd(width)}  ${'sun-like'.padStart(22)}  ${'mixed'.padStart(22)}`)
for (const [label, cell] of rows) {
  console.log(`${label.padEnd(width)}  ${cell(sun).padStart(22)}  ${cell(mixed).padStart(22)}`)
}
console.log('not run: the comparison on lifeTune recorded slots (formation, masks, ageing) needs recorded universes; that is P3m')

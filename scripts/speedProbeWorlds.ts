import { resolve } from 'node:path'

/* The worlds' cost counters for scripts/speedLock.ts (LB-124 W3): PROBE=scripts/speedProbeWorlds.ts. Each arm imports its own tree's src/features/worlds; an arm without one reports null. `measure(t)` returns the window's counters and resets them: ticks run in the background and for the watched world, land builds and slices, live worlds and records, the most ticks in one step and the worlds still owing ticks. WORLDS_FORCED=<arm name or tree dir>[,...] puts those arms in the test-only worst case, every world kept current at every run, through setWorldsForced (a code seam, no URL or setting reaches it); compare a forced arm with the same tree unforced, naming the arm (a dir forces every arm on that tree). */

interface WorldsApi {
  worldStats(region: unknown, reset: boolean): Record<string, number>
  setWorldsForced(region: unknown, forced: boolean): void
}

const forcedArms = new Set((process.env.WORLDS_FORCED ?? '').split(',').filter((s) => s !== ''))

export default async function speedProbeWorlds(dir: string, host: unknown, _seed: number, arm = '') {
  const region = (host as { region: unknown }).region
  let api: WorldsApi | null = null
  try {
    api = (await import(resolve(dir, 'src/features/worlds/index.ts'))) as WorldsApi
  } catch {
    api = null
  }
  const forced = api !== null && (forcedArms.has(arm) || forcedArms.has(dir) || forcedArms.has(resolve(dir)))
  if (forced) {
    api?.setWorldsForced(region, true)
  }
  api?.worldStats(region, true)
  return {
    observe(): void {},
    measure(_t: number): Record<string, number | boolean> | null {
      return api === null ? null : { forced, ...api.worldStats(region, true) }
    },
  }
}

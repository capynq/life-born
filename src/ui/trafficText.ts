/* The words of in-system traffic (LB-133 step 6): the Traffic row's tooltip. Every phrase names what the page really knows: the people's lanes, their ring's habitats, their swarm's share, a real launch's arrival. */

export const TRAFFIC_TIP = 'Traffic in this system: how many craft fly follows the people\'s stage, fortunes, ring and swarm; a colony ship or probe is a real launch.'

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

export function trafficHops(moons: number, worlds: number): string {
  const parts = [moons > 0 ? plural(moons, 'moon', 'moons') : '', worlds > 0 ? plural(worlds, 'world', 'worlds') : ''].filter((p) => p !== '')
  return `Craft to ${parts.join(' and ')}`
}

export const trafficShuttles = (n: number): string => `Shuttles to ${plural(n, 'habitat', 'habitats')}`
export const trafficBuilders = (percent: number): string => `Builders to the swarm · ${percent}% built`
export const TRAFFIC_DARK = 'No craft fly in their dark age'

export function trafficLaunches(probe: boolean, n: number, inbound: boolean, first: string): string {
  const what = probe ? plural(n, 'probe', 'probes') : plural(n, 'colony ship', 'colony ships')
  return `${what} ${inbound ? 'inbound' : 'outbound'} · ${n === 1 ? 'arrives' : 'first arrives'} in ${first}`
}

/* A real trip's hover (LB-133 sysTrips): what its row says, in true terms. */
export const TRIP_KIND_WORDS: readonly string[] = ['Hop', 'Shuttle', 'Builder', 'Ship']
export const TRIP_MOON_HOP = 'Moon hop'
export const TRIP_CARGO_WORDS: readonly string[] = ['people', 'ore', 'collectors', 'a probe']
export const TRIP_SWARM = 'the swarm'
export const TRIP_EDGE = 'deep space'
export const TRIP_ARRIVED = 'arrived'
export const TRIP_RECALLED = 'recalled, flying home'
export const TRIP_LOST = 'lost'
export const tripHabitat = (n: number): string => `habitat ${n}`
export const tripArrives = (when: string): string => `arrives in ${when}`

const DAYS_PER_YEAR = 365.25

/* A trip's time left in the plainest unit: hours under a day, days under two months, months under two years, else years. */
export function tripSpan(years: number): string {
  const days = years * DAYS_PER_YEAR
  if (days < 1) {
    return plural(Math.max(1, Math.round(days * 24)), 'hour', 'hours')
  }
  if (days < 60) {
    return plural(Math.round(days), 'day', 'days')
  }
  if (years < 2) {
    return plural(Math.round(years * 12), 'month', 'months')
  }
  return `${(Math.round(years * 10) / 10).toLocaleString('en-US')} years`
}

export function tripLine(kind: string, from: string, to: string, cargo: string, state: string): string {
  return `${kind} · ${from} to ${to} · ${cargo} · ${state}`
}

export const tripFlyingLine = (hops: number, shuttles: number, builders: number): string => `In flight now, each a real trip: ${[hops > 0 ? plural(hops, 'hop', 'hops') : '', shuttles > 0 ? plural(shuttles, 'shuttle', 'shuttles') : '', builders > 0 ? plural(builders, 'builder', 'builders') : ''].filter((p) => p !== '').join(', ')}`

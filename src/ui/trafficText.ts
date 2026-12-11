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

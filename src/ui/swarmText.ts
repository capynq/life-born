/* The words of the energy ladder (W5, world-sim design 11.1 and 11.5): the roster's rung glyph and its tip, and the card's swarm line. */

export const RUNG_GLYPH = ['0', 'I', 'I+', 'II', 'II+', '~III'] as const

export const RUNG_TIP = [
  'Energy rung 0: they live on what their world gives',
  'Type I: they use the power of their whole world',
  'Type I+: a ring of stations circles their home world',
  'Type II: a swarm catches half their home star\'s light',
  'Type II+: ten or more of their stars are swarmed',
  'Towards Type III: a quarter of their galaxy\'s stars are swarmed',
] as const

export const swarmCaptured = (percent: number): string => `Light captured ${percent}%`
export const swarmBuiltBy = (who: string): string => `Built by ${who}`
export const SWARM_ABANDONED = 'An abandoned swarm, falling'
export const SWARM_PICTURE_TIP = 'A swarm of collectors round the star: the ring fills as more of its light is caught, and the star dims and reddens'

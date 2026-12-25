/* The rarer worlds the generator may make (LB-144 B1), inside real physics or openly lightened. */

/* A moon holds at most this share of its planet's mass. */
export const MOON_MASS_SHARE = 0.1

/* A planet with a hydrogen envelope holds at most this share of its host's mass: a generous ceiling, not an observed one. One over it by less than CLAMP_SLACK is cut down to it, one further over never forms. */
export const PLANET_HOST_SHARE = 0.01
export const CLAMP_SLACK = 1.5

/* A cold giant far out, made by the gas disc breaking up. The slot is rolled from the seed; the star's birth mass then decides whether it forms. Real surveys find about 9% of heavy stars with one (GPIES 2019); 12% is lightened. Imaging surveys find them at a few in a hundred Sun-like stars. */
export const WIDE = {
  salt: 0x71de5107,
  gateSalt: 0x57696465,
  chance: 0.12,
  chanceMid: 0.03,
  heavySuns: 1.5,
  midSuns: 0.8,
  x: [8, 20] as [number, number],
  ecc: [0, 0.15] as [number, number],
  mass: [950, 3000] as [number, number],
  slotsMost: 8,
} as const

/* Two light stars that share one skin. Some of the tightest close pairs spiral in after 1 to 2 Gyr, until the gap between their middles is their two radii less `depth`. A main-sequence radius is suns^0.8 Suns. */
export const CONTACT = {
  salt: 0x436f6e74,
  totalSunsMost: 2.5,
  a0Below: 0.0225,
  chance: 0.3,
  afterS: [360, 720] as [number, number],
  depth: [0.05, 0.2] as [number, number],
  radiusExponent: 0.8,
  sunRadiiPerAU: 215.03,
} as const

/* What a pixel of the city view is made of. A material is a colour before light; the light (light/lut.ts) turns it into day, dusk and night. Seven bits hold them. */
const NAMES = [
  'deep', 'sea', 'shallow', 'river', 'foam', 'seaIce', 'glint',
  'wetSand', 'sand', 'sandDark', 'grassA', 'grassB', 'grassC', 'meadow', 'dry', 'moss', 'mud', 'path', 'cobble', 'paving', 'asphalt', 'roadLine', 'ballast', 'rail', 'tramBed',
  'rockA', 'rockB', 'rockC', 'snow', 'snowDark',
  'cropA', 'cropB', 'cropC', 'cropD', 'furrow', 'hedge', 'reed',
  'leafA', 'leafB', 'leafC', 'conifer', 'coniferDark', 'blossom', 'trunk', 'palm', 'coralA', 'coralB', 'kelp',
  'timber', 'timberDark', 'wattle', 'plasterA', 'plasterB', 'plasterC', 'stoneA', 'stoneB', 'stoneDark', 'brickA', 'brickB', 'adobeA', 'adobeB', 'concreteA', 'concreteB', 'steelA', 'steelB', 'glassA', 'glassB', 'glassC', 'iceWall', 'iceDark', 'shell',
  'thatch', 'thatchDark', 'tileA', 'tileB', 'tileC', 'slate', 'slateDark', 'shingle', 'turf', 'copper', 'flatA', 'flatB', 'garden', 'solar', 'metalA', 'metalB', 'gold',
  'peopleA', 'peopleB', 'peopleC', 'canvas', 'canvasDark',
  'pane', 'door', 'dark', 'lit', 'litCool', 'fire', 'ember', 'glow', 'glowSoft', 'lamp', 'beacon',
  'scaffold', 'crane', 'rubble', 'char', 'ash', 'bone', 'hide',
] as const

export type MatName = (typeof NAMES)[number]

export const M = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Readonly<Record<MatName, number>>
export const MAT_NAMES: readonly MatName[] = NAMES
export const MAT_BITS = 7

/* Materials that shine by themselves: the light does not touch them. */
export const SHINES: ReadonlySet<number> = new Set([M.lit, M.litCool, M.fire, M.ember, M.glow, M.lamp, M.beacon])
/* Water keeps its own even light: no wall is ever drawn in it, and glints run over it. */
export const WATERS: ReadonlySet<number> = new Set([M.deep, M.sea, M.shallow, M.river])

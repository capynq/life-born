import { SMBH } from '../config'
import { C, PALETTE_HEX } from '../render/palette'
import { CIV_INK_HEX, edgeInk, ENDED_HEX, fillInk, HUE_ORDER, MAP_INK, routeInk, tintInk } from '../render/civInk'
import { COUNTRY_HEX } from '../render/worldInk'

interface LegendEntry {
  swatch: string
  ring?: string
  round?: boolean
  dim?: boolean
  dashed?: boolean
  diamond?: boolean
  name: string
  note: string
}

const ink = (index: number): string => CIV_INK_HEX[index - tintInk(0)]
const CIV_SAMPLE = HUE_ORDER.slice(0, 4)

export const LEGEND: readonly LegendEntry[] = [
  {
    swatch: `linear-gradient(90deg, ${PALETTE_HEX[C.indigo]}, ${PALETTE_HEX[C.teal]}, ${PALETTE_HEX[C.cyan]}, ${PALETTE_HEX[C.ice]}, ${PALETTE_HEX[C.mist]}, ${PALETTE_HEX[C.white]})`,
    name: 'Gas cloud',
    note: 'the raw material of stars · indigo to white, denser is brighter',
  },
  { swatch: PALETTE_HEX[C.rockyDust], name: 'Rocky dust', note: 'grey grit that still feeds older stars' },
  {
    swatch: `linear-gradient(90deg, ${PALETTE_HEX[C.starDeepRed]}, ${PALETTE_HEX[C.starYellow]}, ${PALETTE_HEX[C.starBlue]})`,
    name: 'Stars',
    note: 'red is small and cool, blue is massive and hot',
  },
  { swatch: PALETTE_HEX[C.starRed], round: true, name: 'Red giant', note: 'an old star swelling before it dies' },
  {
    swatch: `radial-gradient(circle, ${PALETTE_HEX[C.white]}, ${PALETTE_HEX[C.starBlue]})`,
    round: true,
    name: 'White dwarf',
    note: 'the small hot core a gentle star leaves behind',
  },
  {
    swatch: PALETTE_HEX[C.cyan],
    ring: PALETTE_HEX[C.teal],
    name: 'Pulsar',
    note: 'a young neutron star sweeping a beam; as it ages the beam dies and it fades to a dim point',
  },
  {
    swatch: PALETTE_HEX[C.void],
    ring: PALETTE_HEX[C.starPale],
    round: true,
    name: 'Black hole',
    note: 'a dark core with a pale gold rim, the point of no return',
  },
  {
    swatch: `radial-gradient(circle, ${PALETTE_HEX[C.white]}, ${PALETTE_HEX[C.peach]}, ${PALETTE_HEX[C.orchid]})`,
    round: true,
    name: 'Supernova',
    note: 'a massive star explodes · its gas seeds new stars',
  },
  {
    swatch: `radial-gradient(circle, ${PALETTE_HEX[C.cyan]}, ${PALETTE_HEX[C.teal]}, ${PALETTE_HEX[C.jungle]})`,
    round: true,
    name: 'Planetary nebula',
    note: 'the glowing shell a small star sheds',
  },
  {
    swatch: `linear-gradient(0deg, ${PALETTE_HEX[C.ice]}, transparent)`,
    name: 'Black-hole jets',
    note: "what a black hole couldn't swallow, blown back out",
  },
  {
    swatch: `radial-gradient(circle, ${PALETTE_HEX[C.white]}, ${PALETTE_HEX[C.starBlue]})`,
    round: true,
    name: 'Binary star',
    note: 'two suns, one centre: close pairs share it, wide ones have a companion on its own path',
  },
  { swatch: PALETTE_HEX[C.ice], name: 'Debris stream', note: 'a star torn apart by a black hole, or gas pouring onto a white dwarf' },
  { swatch: PALETTE_HEX[C.cyan], ring: PALETTE_HEX[C.teal], round: true, name: 'Nova shell', note: 'a white dwarf flares as a nova: a thin ring spreads out' },
  {
    swatch: `linear-gradient(90deg, ${PALETTE_HEX[C.plum]}, ${PALETTE_HEX[C.violet]}, ${PALETTE_HEX[C.orchid]})`,
    name: 'Dark matter',
    note: 'shown in the dark matter view (D) · plum to orchid',
  },
  {
    swatch: `radial-gradient(circle, ${PALETTE_HEX[C.violet]}, transparent)`,
    round: true,
    name: 'Dark halo',
    note: `the unseen mass around a galaxy. Its central black hole stops growing by feeding at ${Math.round(SMBH.share * 100)}% of its stars' mass.`,
  },
  { swatch: PALETTE_HEX[C.orchid], name: 'Nebula', note: 'left behind by star collisions' },
  { swatch: PALETTE_HEX[C.slate], round: true, name: 'Rogue planet', note: 'a world torn loose from its star, drifting cold' },
  {
    swatch: `linear-gradient(90deg, ${PALETTE_HEX[C.lava]}, ${PALETTE_HEX[C.desert]}, ${PALETTE_HEX[C.ocean]}, ${PALETTE_HEX[C.cyan]}, ${PALETTE_HEX[C.snow]}, ${PALETTE_HEX[C.sand]}, ${PALETTE_HEX[C.ice]}, ${PALETTE_HEX[C.mist]}, ${PALETTE_HEX[C.peach]}, ${PALETTE_HEX[C.glacier]})`,
    round: true,
    name: 'Planets',
    note: 'colour shows the world type (rock, ocean, ice, sub-Neptune, giant, hot Jupiter); a faded slot in the strip is a lost world (hover it)',
  },
  {
    swatch: 'transparent',
    ring: PALETTE_HEX[C.slate],
    round: true,
    dim: true,
    name: 'Lost world',
    note: 'a faded slot in the planet strip: torn away or swallowed',
  },
  { swatch: PALETTE_HEX[C.haze], round: true, name: 'Moon', note: 'orbits a planet; click one in the planet card to select it' },
  { swatch: PALETTE_HEX[C.navy], name: 'Orbit', note: 'the path a planet or moon follows around its star' },
  { swatch: PALETTE_HEX[C.taiga], name: 'Habitable zone', note: 'where water can stay liquid' },
  { swatch: PALETTE_HEX[C.indigo], name: 'Frost line', note: 'beyond it, ice and giant planets form (the same 2.7 AU for every star)' },
  {
    swatch: 'transparent',
    ring: PALETTE_HEX[C.grass],
    round: true,
    name: 'Habitable world',
    note: 'a green ring (P): this star has a planet where water can stay liquid',
  },
  {
    swatch: `radial-gradient(circle, ${PALETTE_HEX[C.grass]}, transparent)`,
    round: true,
    name: 'World with life',
    note: 'a dim glow behind a planet in the strip: blue for microbes, green for plants and animals, amber for minds (hover it for the word)',
  },
  {
    swatch: `radial-gradient(circle at 25% 30%, ${PALETTE_HEX[C.mist]} 1px, transparent 1.5px), radial-gradient(circle at 70% 65%, ${PALETTE_HEX[C.mist]} 1px, transparent 1.5px), radial-gradient(circle at 45% 80%, ${PALETTE_HEX[C.mist]} 1px, transparent 1.5px)`,
    name: 'Belts',
    note: 'asteroids and icy leftovers',
  },
  {
    swatch: PALETTE_HEX[C.mist],
    round: true,
    name: 'Galaxy names',
    note: 'groups of stars bound together; click a name to inspect',
  },
  {
    swatch: PALETTE_HEX[C.mist],
    round: true,
    dim: true,
    name: 'Forming group',
    note: 'a young group of stars marked "forming", not counted as a galaxy yet; it gets a name once it holds together',
  },
  { swatch: PALETTE_HEX[C.teal], name: 'Galaxy border', note: 'a solid outline around a galaxy; cyan when selected' },
  { swatch: PALETTE_HEX[C.teal], dim: true, name: 'Galaxy reach', note: 'a faint fade past the border, with its stars tinted; shown on hover or select' },
  {
    swatch: 'transparent',
    ring: PALETTE_HEX[C.grass],
    round: true,
    dim: true,
    name: 'Rocky-world band',
    note: 'faint speckled green circles while a galaxy card is open: where its stars were born with enough metals for rocky worlds (one circle when it reaches the core)',
  },
  {
    swatch: `linear-gradient(90deg, ${CIV_SAMPLE.map((hue) => ink(fillInk(hue))).join(', ')})`,
    name: 'Civilisation',
    note: 'one hue each, kept for good; where two in one galaxy share a hue, one is laid in rows, columns or dots, with a notched border, a pip of another shape and the same texture on its emblem · where it clearly holds a stretch of stars, a half-tone region with a bright border in its hue · where several civilisations\' stars mingle, shared ground: from afar left clear so the stars show (V shows it in stripes of the two that hold most there), closer in grey with a grey border and a pip in each star\'s owner\'s hue · a banner names it with its stage and star count, and blinks at war or at the brink; an arrow at the screen\'s edge points to a capital out of view · V dims everything else',
  },
  { swatch: ink(MAP_INK.crown), name: 'Capital', note: 'a gold crown over the star of its capital world · at system zoom a double ring round that world (round the star for a breakaway, which has no home world), a single ring round its home world and each colony' },
  { swatch: ink(MAP_INK.hatch), name: 'Border', note: 'a steady pale line where the ground of two civilisations that chose a border with each other meets' },
  { swatch: `repeating-linear-gradient(90deg, ${ink(routeInk(HUE_ORDER[2]))} 0 3px, transparent 3px 6px)`, name: 'Routes and ships', note: 'dashed lines in its hue along its trade links · a white dot with a short trail is a colony ship, a lone dot a probe' },
  { swatch: 'transparent', ring: ink(edgeInk(HUE_ORDER[1])), diamond: true, name: 'Probe mark', note: 'a diamond in its maker\'s hue, seen close in: a probe reached this star; it never settles there' },
  {
    swatch: `radial-gradient(circle, ${PALETTE_HEX[C.rust]} 30%, ${PALETTE_HEX[C.maroon]} 60%, transparent)`,
    round: true,
    dim: true,
    name: 'Swarmed star',
    note: 'a megastructure: a swarm of collectors catches the star\'s light, so it shines dim and wine red; with V a dull red halo marks each, and a people that has swarmed many stars reads as a dim red patch · an abandoned swarm keeps its dimming and slowly falls apart',
  },
  {
    swatch: `radial-gradient(circle, ${PALETTE_HEX[C.rust]} 18%, transparent 22%)`,
    ring: ink(fillInk(HUE_ORDER[3])),
    round: true,
    name: 'Collector swarm',
    note: 'in a star\'s system: arcs of collectors on tilted circles round a swarmed star, in its builders\' hue, as much of the shell as the light they catch, slowly turning · close in the star goes dark behind them · grey arcs drifting apart are an abandoned swarm',
  },
  {
    swatch: `radial-gradient(circle, ${PALETTE_HEX[C.ocean]} 30%, transparent 34%)`,
    ring: ink(edgeInk(HUE_ORDER[2])),
    round: true,
    name: 'Home ring',
    note: 'a thin line round a people\'s home world in its hue, growing once they reach the stars, with up to twelve habitats on it as dots',
  },
  {
    swatch: `repeating-linear-gradient(135deg, ${COUNTRY_HEX[0]} 0 3px, ${COUNTRY_HEX[6]} 3px 6px)`,
    ring: COUNTRY_HEX[1],
    name: 'War on a home world',
    note: 'close up on a home world: the fighting border flashes red and a cross marks where a war is fought · a region it took is striped in both colours, and fills with its new owner\'s colour from the border it was taken across',
  },
  { swatch: 'transparent', ring: ENDED_HEX, dim: true, name: 'Ended civilisation', note: 'a broken grey outline where a civilisation ended, fading over a few seconds' },
  { swatch: PALETTE_HEX[C.slate], dim: true, dashed: true, name: 'Distant sky', note: 'decorative background, not an object' },
]

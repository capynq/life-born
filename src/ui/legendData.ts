import { SMBH } from '../config'
import { C, PALETTE_HEX } from '../render/palette'
import { CIV_INK_HEX, edgeInk, ENDED_HEX, fillInk, HUE_ORDER, MAP_INK, routeInk, tintInk } from '../render/civInk'
import { COUNTRY_HEX, FRONT_HEX } from '../render/worldInk'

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
    swatch: `radial-gradient(circle, ${PALETTE_HEX[C.cyan]}, ${PALETTE_HEX[C.teal]}, ${PALETTE_HEX[C.starRed]})`,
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
    note: 'two suns circling one centre, the lighter one on the wider path; click either one to go to it',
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
    note: 'one hue each, kept for good: dark glass behind its stars, each spot in the hue of the people whose star is nearest, with one thin coast round it all · where peoples of one galaxy share a hue, one has lighter glass, a thin frame or both, and rows, columns or dots on its shield · its shield is round for a people of the sea, pointed for land, an egg for a world of ice, a stretched hide for desert, with an animal, a plant or a sign of its own; a gold gem means they live among the stars, a torn banner that they broke away, grey and cracked that they are gone · from afar a ring round each lived-in galaxy: an arc as long as each people\'s share of its stars, dark where nobody lives · click one of its stars and its glass, coast and routes light up while the others lose their colour; the pointer lights a coast alone · grey glass that shrinks away: a people that ended · a banner names it with its stage and star count, and blinks at war or at the brink; an arrow at the screen\'s edge points to a capital out of view · V shows or hides the glass and dims the sky behind it',
  },
  { swatch: ink(MAP_INK.crown), name: 'Capital', note: 'four points of light round the star of its capital world, and a gold crown over the biggest peoples in view · at system zoom a double ring round that world (round the star for a breakaway, which has no home world), a single ring round its home world and each colony' },
  { swatch: ink(MAP_INK.front), name: 'Civil war', note: 'a coral line where the ground of rebels touches the ground of those still loyal, with small sparks between their stars; the rebels\' glass is a little lighter' },
  { swatch: `repeating-linear-gradient(90deg, ${ink(edgeInk(HUE_ORDER[2]))} 0 2px, ${ink(routeInk(HUE_ORDER[2]))} 2px 4px, transparent 4px 10px)`, name: 'Trade and ships', note: 'small lights in its hue that run along its trade links toward its capital, closer together the more a link carries; the busiest links are dotted, a chosen people\'s are lit lines · a white light with a short trail is a colony ship, a lone dot a probe' },
  { swatch: 'transparent', ring: ink(edgeInk(HUE_ORDER[1])), diamond: true, name: 'Probe mark', note: 'a small diamond, seen close in once you pick a people: its probe reached this star and nobody of it has settled there' },
  {
    swatch: `radial-gradient(circle, ${PALETTE_HEX[C.starYellow]} 0 24%, ${ink(fillInk(HUE_ORDER[3]))} 26% 58%, ${PALETTE_HEX[C.starRed]} 60%)`,
    ring: ink(routeInk(HUE_ORDER[3])),
    round: true,
    name: 'Star swarm',
    note: 'a megastructure round a star, the same at every zoom: six-sided plates in its builders\' hue, lit from inside in the star\'s own colour · a belt at first, closing toward both poles as more of the star\'s light is caught; at 100% a whole ball with starlight in the seams · grey, holed and shedding pieces: an abandoned swarm, falling apart',
  },
  {
    swatch: `radial-gradient(circle, ${PALETTE_HEX[C.ocean]} 30%, transparent 34%)`,
    ring: ink(edgeInk(HUE_ORDER[2])),
    round: true,
    name: 'Home ring',
    note: 'a thin line round a people\'s home world in its hue, growing once they reach the stars, with up to twelve habitats on it as dots',
  },
  {
    swatch: `repeating-linear-gradient(135deg, ${FRONT_HEX} 0 2px, ${COUNTRY_HEX[6]} 2px 6px)`,
    ring: FRONT_HEX,
    name: 'War on a home world',
    note: 'close up on a home world: the border between two countries at war flashes red, and crossed swords and red stripes mark the stretch being fought over · a region that is taken fills with its new owner\'s colour from the border it was taken across',
  },
  { swatch: 'transparent', ring: ENDED_HEX, dim: true, name: 'Ended civilisation', note: 'a broken grey outline where a civilisation ended, fading over a few seconds' },
  { swatch: PALETTE_HEX[C.slate], dim: true, dashed: true, name: 'Distant sky', note: 'decorative background, not an object' },
]

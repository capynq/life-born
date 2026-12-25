import { RARE_DISC } from './birthDiscText.constants'
import { TROJAN_TEXT } from './trojanText.constants'

/* The kinds of rare things the finder lists (LB-144): the name on the tile, what the heading says of the one pointed at, and what the toast of the first one says. */
export const RARE_KIND_WORDS = {
  greatDisc: { tile: 'Great disc', tip: 'A giant in a birth disc wider than the path of the Earth round the Sun', first: 'First great disc · wider than the path of the Earth round the Sun' },
  runaway: { tile: 'Runaway star', tip: 'A star its partner let go when it blew up, too fast for the gas ahead', first: 'First runaway star · its partner blew up and let it go' },
  spun: { tile: 'Spun flat', tip: 'A heavy star that spins itself flat and sheds a disc of gas', first: 'First star spun flat · it sheds a disc of gas' },
  carbon: { tile: 'Carbon giant', tip: 'A dying giant that puffs out shells of soot', first: 'First carbon giant · it puffs out shells of soot' },
  dusted: { tile: 'Dusted star', tip: 'A star seen through the dust of a world that was struck', first: 'First dusted star · the dust of a struck world hides part of it' },
  touching: { tile: 'Touching', tip: 'Two stars so close that they share one skin', first: 'First touching stars · two that share one skin' },
  brown: { tile: 'Brown dwarf', tip: 'Too light to burn like a star, it glows with the heat of its birth', first: 'First brown dwarf · too light to burn like a star' },
  twoSuns: { tile: 'Two suns', tip: 'Worlds that circle both stars of a pair', first: 'First worlds with two suns' },
  deadSun: { tile: 'Dead sun', tip: 'Worlds that outlived their star', first: 'First worlds of a dead sun · they outlived their star' },
  day: { tile: 'Year of a day', tip: 'A world so near its star that a year takes less than a day', first: 'First world with a year of a day' },
  tailed: { tile: 'Tailed world', tip: 'Its star blows its air away in a long tail', first: 'First world with a tail · its star blows its air away' },
  crumbling: { tile: 'Crumbling', tip: 'A lava world so hot that its rock boils off as dust', first: 'First crumbling world · its rock boils off as dust' },
  puff: { tile: 'Super-puff', tip: 'A young light world whose air is still puffed up', first: 'First super-puff · its young air is still puffed up' },
  core: { tile: 'Bare core', tip: 'The core of a giant whose star boiled off its gas', first: 'First bare core · its star boiled off the gas of a giant' },
  trojans: { tile: TROJAN_TEXT.name, tip: 'A giant with two swarms of rocks on its orbit, ahead and behind', first: 'First shared orbit · two swarms of rocks keep to the path of a giant' },
  lost: { tile: 'Lost world', tip: 'A world with no star, adrift in the dark', first: 'First lost world · it drifts with no star' },
  hole: { tile: 'Lone hole', tip: 'A black hole outside every galaxy', first: 'First lone black hole · outside every galaxy' },
  bornDisc: { tile: 'Birth disc', tip: RARE_DISC.giant, first: 'First giant in its birth disc · moons are being made' },
  lostDisc: { tile: 'Disc adrift', tip: RARE_DISC.lost, first: 'First wanderer with a disc · thrown out young' },
  dwarfDisc: { tile: 'Dwarf disc', tip: RARE_DISC.dwarf, first: 'First brown dwarf with a disc' },
} as const

export type RareKind = keyof typeof RARE_KIND_WORDS

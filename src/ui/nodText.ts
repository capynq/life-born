/* The famous peoples (LB-134): now and then a people is a nod to a classic of science fiction, with a name bent out of the one it nods to, its own shield (nodCharges.constants.ts) and one calm line on its card. This table is all the words there are: to take a name out, write its `spare` over `name`; the spares are made up and nod to nobody. Who becomes one is in app/civNods.ts, and the drawings are the game's own. */
export const NOD_TEXT = {
  logic: { name: 'Vulcanny', spare: 'Solenni', line: 'Your joke has been noted. It was adequate.' },
  warrior: { name: 'Clangons', spare: 'Oathren', line: 'Honour first. Then a feast. Then songs.' },
  cube: { name: 'Cuborg', spare: 'Allonu', line: 'They think as one. There is room.' },
  worm: { name: 'Fremworm', spare: 'Hushelo', line: 'Walk softly. Something large is listening.' },
  tall: { name: 'Navine', spare: 'Talliva', line: 'Please ask the tree before you sit.' },
  furry: { name: 'Ewoolks', spare: 'Tuffeli', line: 'Small, soft, and very good with logs.' },
  empire: { name: 'Stormtrips', spare: 'Ordrann', line: 'Everything in its place. Except their aim.' },
  rebel: { name: 'Rebeloons', spare: 'Slinnari', line: 'Old ships. Much hope. One lucky shot.' },
  monk: { name: 'Jedlight', spare: 'Vespari', line: 'Calm minds, long robes, very bright swords.' },
  hunter: { name: 'Predatusk', spare: 'Thornavel', line: 'They hunt only what can hunt back.' },
  egg: { name: 'Xenomunch', spare: 'Hatchuli', line: 'Please do not lean over the eggs.' },
  machine: { name: 'Cylonely', spare: 'Tikkeren', line: 'Their makers forgot to say thank you.' },
  chair: { name: 'Chairlings', spare: 'Seemuli', line: 'That chair was not here before.' },
  tripod: { name: 'Marchians', spare: 'Threllin', line: 'Long legs. Big plans. Afraid of colds.' },
  dolphin: { name: 'Dolfinks', spare: 'Merrifin', line: 'Far cleverer than you. Fond of fish.' },
  ape: { name: 'Planetapes', spare: 'Grumbeli', line: 'They keep finding statues. Nobody will explain.' },
} as const satisfies Record<string, { name: string; spare: string; line: string }>

export type NodKey = keyof typeof NOD_TEXT

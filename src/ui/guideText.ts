/* The words of the [?] guides (LB-124 guides): one or two short lines per step, for a player who has never seen the game. Plain words, mixed case, no model symbols. Keys are `${guide}.${step}` from guides.ts. */

export type GuideLines = readonly [string] | readonly [string, string]

export const GUIDE_TEXT: Readonly<Record<string, GuideLines>> = {
  'hud.age': ['How old the universe is.', 'It began with the Big Bang you set off.'],
  'hud.era': ['The age it is in: early on stars are', 'born fast, then slower and slower.'],
  'hud.focus': ['Point at it for more: what you picked,', 'and how many stars, planets and galaxies.'],
  'hud.civs': ['How many civilisations are alive.', 'Click the number, or press J, to visit one.'],

  'dock.pause': ['Pause and play (Space).', 'Time stops, but you can still look around.'],
  'dock.clock': ['How fast time runs: one second here', 'is this many years. Gold when held.'],
  'dock.slider': ['Drag, or [ and ]. The pictures are bands,', 'from Orbits to Galaxies; { and } jump one.'],
  'dock.theirs': ['The eye: watching a civilisation, their', 'pace slows time so you see them change.'],
  'dock.view': ['Dark matter, habitable worlds, zoom,', 'frame your pick, next world, reset.'],
  'dock.panels': ['Settings, and Help (H or ?).', 'Help lists every key and every guide.'],

  'rail.row': ['Every people, biggest first. Click a flag,', 'or press J, to fly; the foot folds the list.'],
  'rail.world': ['Point at a flag: their name and stage,', 'their stars, countries and cities.'],
  'rail.stars': ['How many stars they hold.', 'A picture instead: no star but their own.'],
  'rail.badge': ['What is happening to them now: a golden', 'age, a war, a split. Hover it for words.'],
  'rail.eye': ['Watch them: time slows to their pace', 'and one long line tells their story.'],
  'rail.news': ['The newest big moment of any people.', 'Click it to go there.'],

  'map.view': ['The glass key on the list, or V, lays', "dark glass behind every people's stars."],
  'map.land': ['A colour is a people: each spot goes', 'to the one whose star is nearest.'],
  'map.traffic': ['Small lights are trade on its way to', 'a capital. More lights, more trade.'],
  'map.banner': ['A banner names a people and its stars.', 'A crown marks the biggest capitals.'],
  'map.edge': ['A banner at the screen edge points', 'to a people out of view.'],
  'map.pick': ['Click a star and its people light up,', 'while the others lose their colour.'],

  'world.globe': ['The world itself, as it looks now.', 'Click it to frame it in view (Enter).'],
  'world.pictures': ['Its orbit, green where water stays liquid;', 'warmth, then water, air, ice if it has them.'],
  'world.ladder': ['Steps of life, from first cells to minds.', 'A bar under one marks where it is now.'],
  'world.hand': ['Your hand: comet, shield, warmer, cooler.', 'Sparks: firsts of life and saved worlds.'],
  'world.preview': ['What it would do, before and after, and', 'its cost. The row fades till it lands.'],
  'world.strip': ['Its star, the worlds round it, their', 'people and moons. Click one to go there.'],

  'home.views': ['A world with a people: pick Countries,', 'Cities or Natural for its globe.'],
  'home.countries': ['Countries: each in its own colour, a', 'crown on its capital, red where at war.'],
  'home.cities': ['Cities: towns by size and age, roads,', 'sea lanes, and their lights at night.'],
  'home.counts': ['Their ruins, and crossed swords for a', 'war. Counts stand in the buttons.'],

  'civ.head': ['Their shield, name, and stage or state.', 'Watch follows them at their pace (W).'],
  'civ.ladder': ['Stages: fire, farms, cities, the leap,', 'then stars or home. A bar marks now.'],
  'civ.holds': ['Stars held, worlds with cities, and stars', 'their probes reached; the line is growth.'],
  'civ.meters': ['Unity, wealth, and how built up home is.', 'A fuller bar: more united, richer, busier.'],
  'civ.turns': ['The three dots open their turning points,', 'newest first, and when each one came.'],
  'civ.rel': ['Peoples they have met.', 'Click one to go to them.'],

  'star.head': ['The star’s name.', 'Click it to give it a name of your own.'],
  'star.picture': ['The star as it looks. Red stars live long;', 'blue ones burn out fast.'],
  'star.lines': ['Its mass, its age and how long it has left;', 'beside them, its life from start to end.'],
  'star.strip': ['The star, then its planets: click one.', 'A cross is lost; a ring went rogue.'],
  'star.pair': ['A double star has three keys: the pair,', 'star A and star B. Each has its own card.'],
  'star.save': ['Save (B) keeps it in the codex', 'and tells you what happens to it.'],

  'galaxy.head': ['The galaxy’s name.', 'Click it to give it a name of your own.'],
  'galaxy.picture': ['The galaxy as it looks now,', 'painted as the map shows it from afar.'],
  'galaxy.share': ['Who holds it: one colour per people,', 'as wide as their stars. Dim is no one’s.'],
  'galaxy.lines': ['Its stars, its habitable worlds, and', 'where life under ice and minds are.'],
  'galaxy.history': ['The line is its stars over time. The dots', 'open its story: mergers, a waking core.'],
  'galaxy.actions': ['Follow (F) keeps it in view', 'as the universe moves.'],

  'hole.picture': ['A black hole, with the hot gas', 'that swirls around it while it feeds.'],
  'hole.lines': ['Its mass and age, and what it', 'is doing now.'],
  'hole.actions': ['Follow (F) keeps it in view.', 'The star saves it (B).'],

  'watch.head': ['Who you watch, their stage and their stars:', 'the count ticks up or down as they change.'],
  'watch.segs': ['Their stages, oldest on the left.', 'The bright line at the end is now.'],
  'watch.area': ['The line over this stage is their stars:', 'higher when they hold more.'],
  'watch.marks': ['Their big moments, over their stages.', 'Click one to fly to where it happened.'],
  'watch.heirs': ['If they break apart, their heirs show', 'beside their name. Click one to watch it.'],
  'watch.stop': ['Click Watching (or W, or Esc) to stop and', 'get your clock back. The crown: their card.'],

  'past.icons': ['Their world’s big moments: wars, unions,', 'splits, plague. Hover one for who and when.'],
  'past.look': ['Click a stage to look back', 'at their world as it was then.'],
  'past.window': ['Their countries and cities in that age,', 'and how many. Esc or a click closes it.'],
  'past.chips': ['Each mark is a moment kept: an age, a', 'look, the Fall. Arrow keys step through.'],

  'saved.tabs': ['The codex has three tabs:', 'Saved (Y), Story (L) and Timeline (T).'],
  'saved.rows': ['Everything you saved, with its picture.', 'Click a row to fly there.'],
  'saved.state': ['How it is doing now:', 'its kind, its life, its people.'],
  'saved.unsave': ['The cross unsaves it.', 'It goes back to being one body among many.'],

  'story.tabs': ['The codex has three tabs:', 'Saved (Y), Story (L) and Timeline (T).'],
  'story.rows': ['The story of the universe, newest first.', 'Click a line to fly to where it happened.'],
  'story.kinds': ['The small picture shows what happened.', 'Point at it: a first, saved, or rare.'],

  'timeline.tabs': ['The codex has three tabs:', 'Saved (Y), Story (L) and Timeline (T).'],
  'timeline.strip': ['From the Big Bang on the left to now.', 'Each tick is a first; hover or click one.'],
  'timeline.late': ['Where the late story starts: star birth', 'has peaked and slowly fades.'],
  'timeline.list': ['Every first with its time.', 'The first life and first minds are lit.'],

  'settings.look': ['How it looks: the size of the panels', 'and how strong the glowing haze is.'],
  'settings.comfort': ['Comfort: less motion, fewer pop-ups,', 'and a tour when you leave it alone.'],
  'settings.advanced': ['Pick gas clouds with a click too, and', 'show the frame rate and the counts.'],
  'settings.saves': ['The universe saves itself in this browser.', 'Export it to a file, or open one.'],

  'ask.head': ['A people on a saved world must choose.', 'Show flies you to them.'],
  'ask.question': ['What they face, in plain words.', 'Time slows to a year a second.'],
  'ask.answers': ['Pick an answer, or press its number.', 'Each says what it will do.'],
  'ask.left': ['How long they wait for you.', 'Then they decide on their own.'],

  'finder.rows': ['Every galaxy, biggest first:', 'its name, its shape and its stars.'],
  'finder.rare': ['Rare things there are now, and how many.', 'Click one to fly there; a bar leads to more.'],
  'finder.here': ['The one nearest to where you are looking.'],
  'finder.keys': ['Click a row, or use the arrow keys', 'and Enter, to fly there.'],
}

export function guideLines(key: string): readonly string[] {
  return GUIDE_TEXT[key] ?? []
}

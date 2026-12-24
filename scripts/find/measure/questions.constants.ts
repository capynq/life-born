/* Questions in the words of someone who does not know the names, each with an export of the file that answers it, so files may move. Written before any tuning; only the first list was looked at while tuning. */

export type Question = [asked: string, exported: string]

export const TOP = 5

export const TUNED_ON: Question[] = [
  ['what decides how big a sun looks on the screen', 'drawnRadius'],
  ['what slows time down just before a rock strikes a world I am looking at', 'ImpactSlow'],
  ['how is my game kept in the browser so it comes back after a reload', 'SAVE_INTERVAL_MS'],
  ['the very first explosion that starts the universe, who paints it', 'BangShow'],
  ['how two rocks that bump into each other are joined into one', 'mergeInto'],
  ['what keeps the dice rolls the same every time a universe is replayed', 'Rng'],
  ['how long a sun burns before it dies and what it leaves behind', 'lifetimeOf'],
  ['how countries on a planet start fighting each other', 'startWar'],
  ['what happens when countries run out of food', 'startFamine'],
  ['the list of messages that scroll by about what happened', 'EventFeed'],
  ['the window where a civilisation asks me to choose for them', 'AskCard'],
  ['turning huge numbers into short words like billion', 'formatCount'],
  ['the little face picture of an alien', 'FaceStudio'],
  ['where it is decided what kind of land covers each spot of a planet', 'surfaceClassOf'],
  ['comet tails pointing away from the sun', 'drawCometTails'],
  ['where are keyboard shortcuts connected to what they do', 'buildActions'],
  ['how the page talks to the background thread that does the physics', 'SimClient'],
  ['how likely is it that a planet can hold living things', 'isHabitable'],
  ['the names given to galaxies', 'identityOf'],
  ['choosing how the universe will end', 'FatePicker'],
]

export const HELD_OUT: Question[] = [
  ['who paints the little boats that carry people from a planet up to its space outpost', 'drawFerries'],
  ['where the paths of the small bodies circling a planet are laid out', 'moonPathsPx'],
  ['where do the names of alien peoples come from', 'giveCivNames'],
  ['pressing a key to jump to the following living world', 'NextWorld'],
  ['the fast way to pull everything toward everything by lumping distant matter together', 'BarnesHutGravity'],
  ['what makes new suns light up out of thick gas clouds', 'starFormationFeature'],
  ['a hungry giant black hole shooting out beams', 'jetDue'],
  ['where sickness spreads between the cities', 'startPlague'],
  ['the small text box that pops up when the mouse points at a button', 'hoverTextOf'],
  ['the screen where I change options like sound, motion and interface size', 'SettingsPanel'],
  ['the coloured regions on the map showing which people owns which stars', 'CivGlass'],
  ['lightning flashing inside the storms of a planet', 'boltAt'],
  ['zooming with two fingers', 'pinchStep'],
  ['the loop that runs every screen refresh and calls each step in order', 'FrameLoop'],
  ['a sun that swells and swallows the planets close to it', 'engulfX'],
  ['who notices which bunches of stars make up a galaxy and keeps following them', 'GalaxyTracker'],
  ['the help window that lists all the controls', 'HelpOverlay'],
  ['the grid of pictures where I look for unusual stars and worlds', 'RareTiles'],
  ['spending points to send water or nudge a planet myself', 'handFeature'],
  ['what is shown on the card for a galaxy, its little graphs of history', 'GALAXY_SPARK_W'],
]

export interface Entry {
  keys: string
  text: string
}

export const START_HERE: readonly Entry[] = [
  { keys: 'Space', text: 'pause or resume · before the Big Bang, starts it' },
  { keys: '[ and ]', text: 'slower and faster' },
  { keys: 'Click', text: 'select a body' },
  { keys: 'N', text: 'jump to the next habitable world' },
  { keys: 'Enter', text: 'fly to the selection and frame it' },
  { keys: 'Esc', text: 'step out one level' },
]

export type ControlGroupId = 'move' | 'select' | 'time' | 'planets' | 'view'

export const CONTROL_GROUPS: readonly { id: ControlGroupId; entries: readonly Entry[] }[] = [
  {
    id: 'move',
    entries: [
      { keys: 'Drag', text: 'pan the view (touch: one finger)' },
      { keys: 'Scroll / pinch', text: 'zoom the selected body, brought to the centre · with nothing selected, zoom around the pointer' },
      { keys: 'Backspace', text: 'step out one level · or double-click empty space' },
      { keys: '+ / -', text: 'zoom in or out' },
      { keys: '0', text: 'reset the view · also clears selection and follow' },
    ],
  },
  {
    id: 'select',
    entries: [
      { keys: 'Click / tap', text: 'select a body and bring it to the centre · empty space deselects, except when zoomed into a body' },
      { keys: 'Click a galaxy name', text: 'inspect a galaxy' },
      { keys: 'Gas clouds', text: 'pass through to what is beneath · select them with "Select gas clouds" in settings' },
      { keys: 'Double-click a star', text: 'frame it and follow it (double-tap on touch)' },
      { keys: 'Click a name on a card', text: 'rename the star, planet, moon, remnant, black hole or galaxy · Enter saves, Esc cancels, empty restores the generated name' },
      { keys: 'Enter', text: "fly to the selection and frame it: a star's system, both stars of a binary and then one of them, a planet or moon with its moons, a neutron star, black hole or rogue planet on its own · on a galaxy it flies there and follows it" },
      { keys: 'F', text: 'follow the selected body' },
      { keys: 'Y', text: "codex, Saved tab: the bodies you saved, and how each one is doing · Unsave on a card or a row removes it" },
    ],
  },
  {
    id: 'time',
    entries: [
      { keys: 'Space', text: 'pause or resume (also with a button focused)' },
      { keys: '[ and ]', text: 'one stop slower or faster, from 3 months to 180 million years a second' },
      { keys: '{ and }', text: 'a band slower or faster: Orbits, Peoples, Stars, Galaxies' },
      { keys: 'Clock track', text: 'drag or use arrow keys · a dot per stop, white at the default · each picture is a band and shows what you will see move, the lit one is yours · a gold bar is a held rate, a hollow mark what this device actually runs' },
      { keys: '\\', text: 'reset the clock to 1 sec = 2.8 million years' },
    ],
  },
  {
    id: 'planets',
    entries: [
      { keys: 'Click a planet', text: 'inspect it, at any zoom' },
      { keys: 'Zoomed into a body', text: "Esc or Backspace steps out to the system · drag or the left and right keys turn the planet or star · C toggles a planet's clouds" },
      { keys: 'K', text: 'up to the parent planet from a moon' },
      { keys: 'P', text: 'highlight habitable · green rings mark stars with habitable worlds' },
      { keys: '', text: 'tiny dots circle each star with planets; a green dot means a habitable world' },
      { keys: 'N', text: 'next habitable world · flies to it and follows its best planet · in the open system of a binary, first star A and star B' },
    ],
  },
  {
    id: 'view',
    entries: [
      { keys: 'Gear', text: 'settings' },
      { keys: 'Settings', text: 'UI scale, reduced motion, Nebulae (the haze strength), Quiet mode and Stats' },
      { keys: 'U', text: 'hide the interface · press again to show it' },
      { keys: 'D', text: 'dark matter view' },
      { keys: 'L', text: 'codex, Story tab: firsts, saved bodies and big events · click an entry to go there' },
      { keys: 'X', text: 'codex: the panel at the bottom left, with the Saved, Story and Timeline tabs' },
      { keys: 'B', text: 'save the selected body: it is kept in the codex Saved tab, and its events reach the Story tab and pop-ups · a saved world also watches the civilisation that rises on it · press again to unsave' },
      { keys: '1 to 4', text: "a saved world's civilisation at a turning point: their card asks, and the clock holds at a year a second · press a number or click an answer, or let them decide · unsaved civilisations decide alone" },
      { keys: 'V', text: "civilisations view: lays dark glass in each people's colour behind its stars and dims the sky · the stained-glass key at the top of the list on the left does the same" },
      { keys: 'J', text: 'next civilisation: flies to its capital world, biggest first · the list on the left lists every civilisation (click a row to fly there), and the number at its top does the same as J' },
      { keys: 'W', text: "watch a civilisation: the clock moves to their pace and their card shows their stages and what happens to them · it picks the selected place's civilisation, or the one picked on the list · the eye beside a flag on the list and the Watch key on the card do the same · W, Esc or the Watching key ends it" },
      { keys: 'G', text: 'galaxy finder: galaxies by star count · click a row or use ↑ ↓ Enter to fly there · the pictures below are the rare things there are now: click one to fly there, then the arrows on its bar for the next · a click on the galaxies under the age flies there too: point at the age at the top left to see them' },
      { keys: 'T', text: 'codex, Timeline tab: a strip from the Big Bang to now, one tick per first · hover for its name and age, click to fly there' },
      { keys: 'Q', text: 'quiet mode: hides pop-ups and the hint line, Story keeps recording · the same switch is in settings' },
      { keys: 'I', text: 'stats: show or hide the counters and frame time' },
      { keys: 'H or ?', text: 'this help · other keys wait while it is open' },
      { keys: '/', text: 'guide to the panel under the pointer: pictures of its parts and what they mean · every panel has a [?] button, and this help lists every guide' },
      { keys: 'Esc', text: 'steps out one level at a time: a guide, settings, hidden UI, help, codex, galaxies, a zoomed-in body, then stops following, then clears the selection' },
      { keys: 'Idle', text: 'after 30 s with no input the view tours galaxies and habitable worlds · move the mouse or press a key to take over · Settings turns the tour off' },
    ],
  },
]

export const CONTROLS: readonly Entry[] = CONTROL_GROUPS.flatMap((group) => group.entries)

export const COSMOS_CONTROLS: readonly Entry[] = [
  { keys: 'Space ×1.3', text: 'how much space has stretched since the Big Bang · point at the age at the top left to read it, about once a second' },
  { keys: 'Afterglow', text: 'the glow of the Big Bang cools, tears open and leaves faint ripples on the matter, gone within the first minute · Nebulae Off hides the ripples' },
  { keys: 'Fate', text: 'how the universe ends, picked on the Singularity before the Big Bang · Realistic never ends, Freeze never ends with slowing expansion, Crunch falls back together at 60 minutes, Rip tears everything apart near 65 · the top line says space is shrinking or tearing once that starts' },
]

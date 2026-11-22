export interface Entry {
  keys: string
  text: string
}

export const START_HERE: readonly Entry[] = [
  { keys: 'Space', text: 'pause or resume · before the Big Bang, starts it' },
  { keys: '[ and ]', text: 'slower and faster' },
  { keys: 'Click', text: 'select a body' },
  { keys: 'N', text: 'jump to the next habitable world' },
  { keys: 'Enter', text: 'dive in: step closer to the selected star' },
  { keys: 'Esc', text: 'back out one layer' },
]

export type ControlGroupId = 'move' | 'select' | 'time' | 'planets' | 'view'

export const CONTROL_GROUPS: readonly { id: ControlGroupId; entries: readonly Entry[] }[] = [
  {
    id: 'move',
    entries: [
      { keys: 'Drag', text: 'pan the view (touch: one finger)' },
      { keys: 'Scroll / pinch', text: 'zoom around the pointer' },
      { keys: 'Backspace', text: 'zoom back out · double-click empty space' },
      { keys: '+ / -  0', text: 'zoom in or out · reset view' },
    ],
  },
  {
    id: 'select',
    entries: [
      { keys: 'Click / tap', text: 'select a body · empty space deselects (ignored while following)' },
      { keys: 'Click a galaxy name', text: 'inspect a galaxy' },
      { keys: 'Gas clouds', text: 'pass through to what is beneath · select them with "Select gas clouds" in settings' },
      { keys: 'Double-click a star', text: 'dive in and follow it (double-tap on touch)' },
      { keys: "Click a star's name", text: 'rename it on its card · Enter saves, Esc cancels, empty restores the generated name' },
      { keys: 'Enter', text: "Dive in: a star's system, then its planet or moon, or the star itself · a neutron star, black hole or rogue planet goes straight to its own close-up" },
      { keys: 'F', text: 'follow the selected body' },
      { keys: 'Y', text: "codex, Saved tab: the stars you named, and how each one's life went · Let go on a star's card gives it back" },
    ],
  },
  {
    id: 'time',
    entries: [
      { keys: 'Space', text: 'pause or resume (also with a button focused)' },
      { keys: '[ and ]', text: 'slower and faster (¼x – 64x)' },
      { keys: 'Speed slider', text: 'drag or use arrow keys · the hollow mark shows the speed this device actually runs' },
      { keys: '\\', text: 'reset speed to 1x' },
    ],
  },
  {
    id: 'planets',
    entries: [
      { keys: 'Click a planet', text: 'inspect it (in a close-up of a star)' },
      { keys: 'In a close-up', text: 'Enter dives in · Backspace steps out · drag or ← → turns the planet or star · C toggles the clouds' },
      { keys: 'K', text: 'up to the parent planet from a moon close-up (or click the edge marker)' },
      { keys: 'P', text: 'highlight habitable · green rings mark stars with habitable worlds' },
      { keys: '', text: 'tiny dots circle each star with planets; a green dot means a habitable world' },
      { keys: 'N', text: 'next habitable world · dives to it and follows its best planet' },
    ],
  },
  {
    id: 'view',
    entries: [
      { keys: 'Gear', text: 'settings' },
      { keys: 'Settings', text: 'UI scale, reduced motion, Nebulae (the haze strength), Quiet and stats' },
      { keys: 'U', text: 'hide the interface · press again to show it' },
      { keys: 'D', text: 'dark matter view' },
      { keys: 'L', text: 'codex, Story tab: firsts, saved stars and big events · click an entry to go there' },
      { keys: 'X', text: 'codex: the panel at the bottom left, with the Saved, Story and Timeline tabs' },
      { keys: 'B', text: 'bookmark the selected star: it is kept in the codex Saved tab, and its events reach the Story tab and pop-ups' },
      { keys: 'G', text: 'galaxy finder: established galaxies by star count · click a row or use ↑ ↓ Enter to fly there · the HUD galaxy line opens it too' },
      { keys: 'T', text: 'codex, Timeline tab: a strip from the Big Bang to now, one tick per first · hover for its name and age, click to fly there' },
      { keys: 'Q', text: 'quiet: hides pop-ups and the hint line, the log keeps recording · the same switch is in settings' },
      { keys: 'I', text: 'stats: show or hide the counters' },
      { keys: 'H or ?', text: 'this help · other keys wait while it is open' },
      { keys: 'Esc', text: 'closes one layer at a time: settings, hidden UI, help, codex, galaxies, close-up, stop following, then deselect' },
      { keys: 'Idle', text: 'after 30 s with no input the view tours galaxies and habitable worlds · any input takes over · Settings turns the tour off' },
    ],
  },
]

export const CONTROLS: readonly Entry[] = CONTROL_GROUPS.flatMap((group) => group.entries)

export const COSMOS_CONTROLS: readonly Entry[] = [
  { keys: 'Space ×N', text: 'how much space has stretched since the Big Bang · the readout in the top panel updates about once a second' },
  { keys: 'Afterglow', text: 'the faint, mottled warmth across the view is the light left over from the first moments · Nebulae Off hides it' },
  { keys: 'Fate', text: 'how the universe ends, picked on the Singularity before the Big Bang · Realistic never ends, Freeze never ends with slowing expansion, Crunch falls back together at 60 minutes, Rip tears everything apart near 65 · the top panel says shrinking or tearing once that starts' },
]

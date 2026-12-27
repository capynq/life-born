/* Every word of the start menu. */
export const MENU_TITLE = 'Life-Born'
export const MENU_LABEL = 'Start menu'
export const STORY_CARD = { title: 'Story', line: 'A pilot and a broken ship among the stars', shut: 'Not ready yet' } as const
export const EXPLORE_CARD = { title: 'Explore', line: 'A new universe, seen from above' } as const
export const KEPT_CARD = { title: 'Continue' } as const
/* Why a kept universe does not open. */
export const SHUT_LINES = { refused: 'Would not open', otherVersion: 'Made by another version', unreadable: 'Cannot be read', gone: 'No longer here' } as const
export const KEPT_TOOLS = { out: 'Save it as a file', again: 'Once more from its beginning' } as const
export const ROOM = { begin: 'Begin', back: 'Back' } as const
export const QUESTIONS = {
  room: { title: 'Make room?', line: (age: string) => `Only three are kept. This one would be lost, ${age} old.` },
  again: { title: 'Begin again?', line: (age: string) => `The same beginning. What it is now would be lost, ${age} old.` },
} as const
/* The line that names what would be lost, for the dialog that asks. */
export const ROOM_LINE_ID = 'menu-room-line'
export const OPEN_FILE = 'Open a universe file'
export const FILE_GIVEN = 'Saved as a file'
export const SIGN_TIPS = { age: 'Age', galaxies: 'Galaxies', stars: 'Stars', peoples: 'Peoples alive', pause: 'Goes on paused', slower: 'Goes on slower than you left it' } as const
export const FILE_FAILED = 'The file could not be made'

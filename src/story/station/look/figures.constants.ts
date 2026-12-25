import { BODY } from '../../land/pilot/pilot.constants'

const HEAD = BODY.side.slice(0, 7)

/* The pilot seen from the side with no weight under him; all look to the right. */
export const FLOAT = {
  /* Gone from the ground: the arms ahead, the legs trailing. */
  leap: ['...wwwww......', '..wwwwwww.....', '..wwwwgggg....', '..wwwggglg....', '..wwwggggg....', '..swwwGGg.....', '...ssssss.....', '.prrrrrr..wbb.', 'ppPwwwwwwwwbb.', 'pppwwwwssss...', 'pPpwwsws......', 'pppwwsws......', '.ppwwwss......', '..wwwsss......', '..wwssss......', '.www.sss......', '.ww..ssb......', 'bbb..sbb......', 'bb............'],
  /* Both hands before him, knees up: he will land. */
  land: [...HEAD, '.prrrrrr..wbb.', 'ppPwwwwwwwwbb.', 'pppwwwwssss...', 'pPpwwsws......', 'pppwwsws......', '.ppwwwwwss....', '...wwwwwsss...', '....sss.sss...', '....ss..bbb...', '....bbb.......'].map((r) => r.padEnd(14, '.')),
} as const

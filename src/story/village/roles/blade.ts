import { IRON } from '../folk/folk.constants'
import type { Person } from '../folk/person'

/* His tool has been on the anvil, or the smiths' iron of long ago was enough for it. */
export const isBright = ({ bright, id, home: { hamlet: { keepsakes } } }: Person): boolean => bright || id < (keepsakes?.iron ?? 0) * IRON.each

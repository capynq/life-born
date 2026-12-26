import type { Ground } from '../../land/ground/ground'

/* As much of a ground as tells where its water goes: how high each cell is, and where water stands already. */
export type Relief = Pick<Ground, 'w' | 'rows' | 'floor' | 'wet'>

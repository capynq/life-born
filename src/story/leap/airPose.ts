import type { Pilot } from '../land/pilot/pilot'
import { FALLS, RISES } from './leap.constants'

type Legs = readonly string[]

/* His legs in the air, from the front or the back and from the side: they trail as he goes up, his knees come up at the top, and his feet reach for the ground as he comes down. */
const POSES: Record<'front' | 'side', { up: Legs; top: Legs; down: Legs }> = {
  front: {
    up: ['..www.sss..', '...ww.ss...', '...ww.ss...', '...bb.bb...'],
    top: ['..www.sss..', '..bbb.bbb..'],
    down: ['..www.sss..', '.www...sss.', '.ww.....ss.', '.bb.....bb.'],
  },
  side: {
    up: ['...wwss....', '..wwss.....', '.wwss......', '.bbb.......'],
    top: ['...wwwsss..', '..bbb.wss..', '......bbb..'],
    down: ['...wwsss...', '...ww.sss..', '..ww...ss..', '..bb...bbb.'],
  },
}

export function airLegs({ face, lift }: Pilot): Legs {
  const pose = POSES[face === 'side' ? 'side' : 'front']
  return lift > RISES ? pose.up : lift > FALLS ? pose.top : pose.down
}

/* How many cells his head and breast are before his hips. */
export const leanOf = ({ aloft, face, left, lift, vx }: Pilot): number => (aloft && face === 'side' && lift > FALLS && Math.abs(vx) > 1 ? (left ? -1 : 1) : 0)

import { FOLLOW_BLEND_MS, FOLLOW_TRANSFER_MS } from './camera'

export type SelectionMove = 'hold' | 'transfer' | 'legacy' | 'travel'
export type StripMove = 'hold' | 'transfer' | 'glide'

export interface SelectionMoveState {
  sameSystem: boolean
  following: boolean
  followsBody: boolean
  closeUp?: boolean
}

export function selectionMove(state: SelectionMoveState): SelectionMove {
  if (state.closeUp === true) {
    return 'travel'
  }
  if (!state.sameSystem) {
    return 'legacy'
  }
  return state.following && state.followsBody ? 'transfer' : 'hold'
}

export function handoffMs(move: SelectionMove): number {
  return move === 'transfer' ? FOLLOW_TRANSFER_MS : FOLLOW_BLEND_MS
}

export function stripMove(move: SelectionMove, framing: boolean): StripMove {
  if (move === 'transfer') {
    return 'transfer'
  }
  if (move === 'hold' && framing) {
    return 'hold'
  }
  return 'glide'
}

export function moonMove(move: SelectionMove, framing: boolean, zoom: number, revealZoom: number): StripMove {
  if (zoom < revealZoom) {
    return 'glide'
  }
  return stripMove(move, framing)
}

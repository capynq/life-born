import { KEYS } from '../../flight/keys.constants'

/* The key and the button of her scanner, and of his. */
export const isScan = (code: string): boolean => code === KEYS.look[0] || code === 'Right'

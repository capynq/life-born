import type { Message } from './messages'

export const FIRST_TOAST_KEYS: ReadonlySet<string> = new Set<string>([
  'firstLight',
  'firstLife',
  'firstMinds',
  'firstNova',
  'firstTidal',
  'firstBinary',
  'firstGalaxies',
  'firstDisc',
  'firstMerger',
  'firstQuasar',
  'firstKilonova',
  'starCollision',
  'supernova',
  'whiteDwarf',
  'pulsar',
  'stellarBlackHole',
  'redGiant',
  'planetarySystem',
  'temperateHabitable',
  'lavaWorld',
  'overlayRings',
  'firstStarfarers',
  'firstContact',
  'firstMegastructure',
  'galaxyUnited',
  'firstCivLost',
  'firstRare',
])

const SAVED_TOAST_KEY = /^yourStar|^starAdopted$|^savedEvent$|^savedWorld|^civAsk$|^civDecidedAlone$|^civEnded$/

export function firstToast(message: Message): boolean {
  return message.featured === true || FIRST_TOAST_KEYS.has(message.key)
}

export function savedToast(message: Message): boolean {
  return SAVED_TOAST_KEY.test(message.key)
}

export function keptToast(message: Message): boolean {
  return firstToast(message) || savedToast(message)
}

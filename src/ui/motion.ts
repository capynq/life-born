export type MotionSetting = 'auto' | 'on' | 'off'

export const MOTION_SETTINGS: readonly MotionSetting[] = ['auto', 'on', 'off']

export const OS_REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

export function resolveReducedMotion(setting: MotionSetting, osPrefersReduced: boolean): boolean {
  if (setting === 'on') {
    return true
  }
  if (setting === 'off') {
    return false
  }
  return osPrefersReduced
}

type Listener = (reduced: boolean) => void

let setting: MotionSetting = 'auto'
const listeners = new Set<Listener>()
let osQuery: MediaQueryList | null = null
let watched: MediaQueryList | null = null

function osQueryList(): MediaQueryList | null {
  if (osQuery === null && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    osQuery = window.matchMedia(OS_REDUCED_MOTION_QUERY)
  }
  return osQuery
}

function osPrefersReduced(): boolean {
  return osQueryList()?.matches ?? false
}

export function reducedMotion(): boolean {
  return resolveReducedMotion(setting, osPrefersReduced())
}

export function motionSetting(): MotionSetting {
  return setting
}

function emit(): void {
  const reduced = reducedMotion()
  for (const listener of listeners) {
    listener(reduced)
  }
}

export function setMotionSetting(next: MotionSetting): void {
  setting = next
  emit()
}

/* A list of its own that nothing reads: Chromium drops the change event of a list whose `matches` was read between the change and the event, and reducedMotion() reads the other one every tick. */
function watchOs(): void {
  if (watched === null && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const list = window.matchMedia(OS_REDUCED_MOTION_QUERY)
    list.addEventListener('change', emit)
    watched = list
  }
}

export function onMotionChange(listener: Listener): () => void {
  listeners.add(listener)
  listener(reducedMotion())
  watchOs()
  return () => {
    listeners.delete(listener)
  }
}

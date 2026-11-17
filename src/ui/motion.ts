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
let watching = false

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

export function onMotionChange(listener: Listener): () => void {
  listeners.add(listener)
  listener(reducedMotion())
  if (!watching) {
    watching = true
    osQueryList()?.addEventListener('change', emit)
  }
  return () => {
    listeners.delete(listener)
  }
}

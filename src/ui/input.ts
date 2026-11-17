import { ART_SCALE } from '../config'
import { ZOOM_STEP } from '../render/camera'
import { pinchStep, type Point } from './pinch'

export interface InputHandlers {
  onPan(dx: number, dy: number): void
  onZoom(ax: number, ay: number, factor: number): void
  onClick(ax: number, ay: number, touch: boolean): void
  onDoubleClick(ax: number, ay: number, touch: boolean): void
  onHover(ax: number, ay: number): void
  onHoverEnd(): void
  onKey(key: string): void
}

const DRAG_THRESHOLD_CSS_PX = 4
const WHEEL_NOTCH_DELTA = 100
const WHEEL_ZOOM_RATE = Math.log(ZOOM_STEP) / WHEEL_NOTCH_DELTA
const DOUBLE_TAP_MS = 350
const DOUBLE_TAP_CSS_PX = 24

interface Gesture {
  id: number
  startX: number
  startY: number
  lastX: number
  lastY: number
  dragging: boolean
}

function isTextEntry(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement
}

function isButton(target: EventTarget | null): boolean {
  return target instanceof HTMLButtonElement
}

function isNativeActivation(target: EventTarget | null, key: string): boolean {
  return isButton(target) && key === 'Enter'
}

export function attachInput(canvas: HTMLCanvasElement, handlers: InputHandlers): () => void {
  const pointers = new Map<number, Point>()
  let gesture: Gesture | null = null
  let pinchDistance = 0
  let lastTap: { time: number; x: number; y: number } | null = null

  const release = (id: number): void => {
    if (canvas.hasPointerCapture(id)) {
      canvas.releasePointerCapture(id)
    }
  }

  const pinchPoints = (): [Point, Point] | null => {
    const points = Array.from(pointers.values())
    return points.length >= 2 ? [points[0], points[1]] : null
  }

  const onPointerDown = (event: PointerEvent): void => {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    canvas.setPointerCapture(event.pointerId)
    if (pointers.size === 1) {
      gesture = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastX: event.clientX,
        lastY: event.clientY,
        dragging: false,
      }
      return
    }
    gesture = null
    const pair = pinchPoints()
    pinchDistance = pair ? Math.hypot(pair[1].x - pair[0].x, pair[1].y - pair[0].y) : 0
  }

  const onPointerMove = (event: PointerEvent): void => {
    const known = pointers.get(event.pointerId)
    if (!known) {
      if (event.pointerType === 'mouse' && event.buttons === 0) {
        handlers.onHover(event.clientX / ART_SCALE, event.clientY / ART_SCALE)
      }
      return
    }
    known.x = event.clientX
    known.y = event.clientY

    if (pointers.size >= 2) {
      const pair = pinchPoints()
      const step = pair ? pinchStep(pinchDistance, pair[0], pair[1]) : null
      if (step) {
        handlers.onZoom(step.midX / ART_SCALE, step.midY / ART_SCALE, step.ratio)
        pinchDistance = step.distance
      }
      return
    }

    if (event.pointerType === 'mouse' && event.buttons === 0) {
      handlers.onHover(event.clientX / ART_SCALE, event.clientY / ART_SCALE)
      return
    }
    if (!gesture || event.pointerId !== gesture.id) {
      return
    }
    if (!gesture.dragging) {
      const travelled = Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY)
      if (travelled <= DRAG_THRESHOLD_CSS_PX) {
        return
      }
      gesture.dragging = true
    }
    handlers.onPan((event.clientX - gesture.lastX) / ART_SCALE, (event.clientY - gesture.lastY) / ART_SCALE)
    gesture.lastX = event.clientX
    gesture.lastY = event.clientY
  }

  const endPointer = (event: PointerEvent): void => {
    const wasPinching = pointers.size >= 2
    pointers.delete(event.pointerId)
    release(event.pointerId)
    if (gesture && gesture.id === event.pointerId) {
      if (!gesture.dragging && !wasPinching && event.type === 'pointerup') {
        const touch = event.pointerType === 'touch'
        handlers.onClick(event.clientX / ART_SCALE, event.clientY / ART_SCALE, touch)
        const repeat =
          lastTap !== null &&
          event.timeStamp - lastTap.time <= DOUBLE_TAP_MS &&
          Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) <= DOUBLE_TAP_CSS_PX
        if (repeat) {
          lastTap = null
          handlers.onDoubleClick(event.clientX / ART_SCALE, event.clientY / ART_SCALE, touch)
        } else {
          lastTap = { time: event.timeStamp, x: event.clientX, y: event.clientY }
        }
      }
      gesture = null
    }
    if (pointers.size < 2) {
      pinchDistance = 0
    }
  }

  const onPointerUp = (event: PointerEvent): void => {
    endPointer(event)
  }

  const onPointerCancel = (event: PointerEvent): void => {
    endPointer(event)
  }

  const onPointerLeave = (): void => {
    handlers.onHoverEnd()
  }

  const onWheel = (event: WheelEvent): void => {
    event.preventDefault()
    handlers.onZoom(event.clientX / ART_SCALE, event.clientY / ART_SCALE, Math.exp(-event.deltaY * WHEEL_ZOOM_RATE))
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    if (isTextEntry(event.target) || isNativeActivation(event.target, event.key)) {
      return
    }
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return
    }
    if (event.key === ' ') {
      event.preventDefault()
    }
    handlers.onKey(event.key)
  }

  const onKeyUp = (event: KeyboardEvent): void => {
    if (event.key === ' ' && isButton(event.target)) {
      event.preventDefault()
    }
  }

  const onClick = (event: MouseEvent): void => {
    if (event.detail > 0 && event.target instanceof Element) {
      event.target.closest('button')?.blur()
    }
  }

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerCancel)
  canvas.addEventListener('pointerleave', onPointerLeave)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('click', onClick)

  return () => {
    window.removeEventListener('click', onClick)
    window.removeEventListener('keyup', onKeyUp)
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('pointermove', onPointerMove)
    canvas.removeEventListener('pointerup', onPointerUp)
    canvas.removeEventListener('pointercancel', onPointerCancel)
    canvas.removeEventListener('pointerleave', onPointerLeave)
    canvas.removeEventListener('wheel', onWheel)
    window.removeEventListener('keydown', onKeyDown)
  }
}

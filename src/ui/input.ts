import { ART_SCALE } from '../config'

export interface InputHandlers {
  onPan(dx: number, dy: number): void
  onZoom(ax: number, ay: number, factor: number): void
  onClick(ax: number, ay: number): void
  onKey(key: string): void
}

const DRAG_THRESHOLD_CSS_PX = 4
const WHEEL_ZOOM_RATE = 0.0015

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

export function attachInput(canvas: HTMLCanvasElement, handlers: InputHandlers): () => void {
  let gesture: Gesture | null = null

  const release = (id: number): void => {
    if (canvas.hasPointerCapture(id)) {
      canvas.releasePointerCapture(id)
    }
  }

  const onPointerDown = (event: PointerEvent): void => {
    if (!event.isPrimary) {
      return
    }
    gesture = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      dragging: false,
    }
    canvas.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: PointerEvent): void => {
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

  const onPointerUp = (event: PointerEvent): void => {
    if (!gesture || event.pointerId !== gesture.id) {
      return
    }
    if (!gesture.dragging) {
      handlers.onClick(event.clientX / ART_SCALE, event.clientY / ART_SCALE)
    }
    release(gesture.id)
    gesture = null
  }

  const onPointerCancel = (event: PointerEvent): void => {
    if (!gesture || event.pointerId !== gesture.id) {
      return
    }
    release(gesture.id)
    gesture = null
  }

  const onWheel = (event: WheelEvent): void => {
    event.preventDefault()
    handlers.onZoom(event.clientX / ART_SCALE, event.clientY / ART_SCALE, Math.exp(-event.deltaY * WHEEL_ZOOM_RATE))
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    if (isTextEntry(event.target)) {
      return
    }
    if (event.key === ' ') {
      event.preventDefault()
    }
    handlers.onKey(event.key)
  }

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerCancel)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  window.addEventListener('keydown', onKeyDown)

  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('pointermove', onPointerMove)
    canvas.removeEventListener('pointerup', onPointerUp)
    canvas.removeEventListener('pointercancel', onPointerCancel)
    canvas.removeEventListener('wheel', onWheel)
    window.removeEventListener('keydown', onKeyDown)
  }
}

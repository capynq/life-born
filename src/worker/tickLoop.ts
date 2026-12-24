import { packSave } from '../save/packed'
import type { WorkerSave } from './protocol'
import type { FaultInfo } from './fault'
import { describeFault } from './fault'
import type { SimHost, TickResult } from './simHost'

const FRAME_HZ = 60
const FAST_FRAME_HZ = 30
const FAST_FRAME_ABOVE = 16
const SLICE_MS = 8

export interface TickLoop {
  stop(): void
}

function frameIntervalMs(speed: number): number {
  return 1000 / (speed > FAST_FRAME_ABOVE ? FAST_FRAME_HZ : FRAME_HZ)
}

export function startTickLoop(host: SimHost, emit: (result: TickResult) => void, emitSave?: (save: WorkerSave) => void, fault?: (info: FaultInfo) => void): TickLoop {
  const channel = typeof MessageChannel === 'undefined' ? null : new MessageChannel()
  let timer: ReturnType<typeof setTimeout> | null = null
  let stopped = false
  let last = performance.now()
  let nextFrameAt = last

  const yieldNow = (): void => {
    if (channel !== null) {
      channel.port2.postMessage(null)
    } else {
      timer = setTimeout(pump, 0)
    }
  }

  host.anchor(last)

  const runSlice = (): void => {
    const now = performance.now()
    const realMs = now - last
    last = now
    const backlog = host.advance(realMs, SLICE_MS)
    const postedAt = performance.now()
    const saving = emitSave !== undefined && host.wantsSave(postedAt)
    if (saving || now >= nextFrameAt) {
      emit(host.snapshot(postedAt))
      nextFrameAt = Math.max(nextFrameAt + frameIntervalMs(host.speed * host.paceScaleNow), now)
    }
    if (saving) {
      emitSave(packSave(host.takeSave(postedAt)))
    }
    if (backlog) {
      yieldNow()
      return
    }
    const untilFrame = nextFrameAt - performance.now()
    timer = setTimeout(pump, Math.max(0, Math.min(untilFrame, host.msUntilNextStep())))
  }

  const pump = (): void => {
    timer = null
    if (stopped) {
      return
    }
    try {
      runSlice()
    } catch (error) {
      stopped = true
      fault?.(describeFault(error))
    }
  }

  if (channel !== null) {
    channel.port1.onmessage = (): void => {
      pump()
    }
  }
  yieldNow()

  return {
    stop: () => {
      stopped = true
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
      channel?.port1.close()
      channel?.port2.close()
    },
  }
}

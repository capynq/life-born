import { describe, expect, test } from 'bun:test'
import type { SimEvent } from '../src/engine/events'
import { Starfield } from '../src/render/background'
import { Camera } from '../src/render/camera'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { pickBody, type PickView } from '../src/render/pick'
import { SceneRenderer } from '../src/render/scene'
import { Kind } from '../src/sim/bodies'
import { actionForKey, ACTION_LABELS, type Action } from '../src/ui/actions'
import { cardLines, describe as describeBody, kindName, speedLabel } from '../src/ui/describe'
import { iconSvg, type IconName } from '../src/ui/icons'
import { ICONS } from '../src/ui/icons.constants'
import { Onboarding, ONBOARDING_KEY, type KeyValueStorage } from '../src/ui/onboarding'
import { pinchStep } from '../src/ui/pinch'
import { Selection, indexOfId } from '../src/ui/selection'
import {
  MAX_SPEED,
  MIN_SPEED,
  SPEED_LADDER,
  SpeedControl,
  SpeedLag,
  snapToRung,
  speedFromSearch,
} from '../src/ui/speed'
import { ToastPolicy, observedToasts } from '../src/ui/toastPolicy'
import { say, type Message } from '../src/ui/messages'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { stopOfYears, wireOf } from '../src/speedLadder'

const WIDTH = 320
const HEIGHT = 180

function centredCamera(zoom = 1): Camera {
  const camera = new Camera()
  camera.setView(WIDTH, HEIGHT)
  camera.zoom = zoom
  camera.x = 0
  camera.y = 0
  return camera
}

function pickView(bodies: { id: number; kind: number; x: number; y: number; radius: number }[]): PickView {
  return {
    count: bodies.length,
    id: Uint32Array.from(bodies, (b) => b.id),
    kind: Uint8Array.from(bodies, (b) => b.kind),
    x: Float64Array.from(bodies, (b) => b.x),
    y: Float64Array.from(bodies, (b) => b.y),
    radius: Float64Array.from(bodies, (b) => b.radius),
  }
}

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>(Object.entries(initial))
  return {
    data,
    get: (key) => data.get(key) ?? null,
    set: (key, value) => {
      data.set(key, value)
    },
  }
}

describe('starfield', () => {
  test('only dim palette indices are written and nothing is emissive', () => {
    const allowed = new Set<number>([C.void, C.abyss, C.deep, C.navy, C.slate, C.steel])
    const field = new Starfield(11)
    const poses: [number, number, number][] = [
      [0, 0, 0.2],
      [300, -120, 5.5],
      [-900, 410, 13.7],
      [41, 9, 19],
    ]
    for (const [x, y, time] of poses) {
      const camera = centredCamera(0.5)
      camera.x = x
      camera.y = y
      const fb = new Framebuffer(WIDTH, HEIGHT)
      fb.clear(C.void)
      field.draw(fb, camera, time)
      for (let i = 0; i < fb.pixels.length; i++) {
        expect(allowed.has(fb.pixels[i])).toBe(true)
      }
      expect(fb.emissive.every((value) => value === 0)).toBe(true)
    }
  })
})

describe('pickBody', () => {
  const origin = { cx: WIDTH / 2, cy: HEIGHT / 2 }

  test('a star beats a dust particle within range', () => {
    const view = pickView([
      { id: 5, kind: Kind.Dust, x: 3, y: 0, radius: 0.5 },
      { id: 9, kind: Kind.Star, x: 0, y: 0, radius: 2 },
    ])
    expect(pickBody(view, centredCamera(), origin.cx, origin.cy, 1)).toBe(1)
  })

  test('dust within 6 px is picked when nothing else is in range', () => {
    const view = { ...pickView([{ id: 4, kind: Kind.Dust, x: 4, y: 0, radius: 0.5 }]), selectGas: true }
    expect(pickBody(view, centredCamera(), origin.cx, origin.cy, 1)).toBe(0)
  })

  test('nothing within range returns -1', () => {
    const view = pickView([{ id: 4, kind: Kind.Dust, x: 40, y: 0, radius: 0.5 }])
    expect(pickBody(view, centredCamera(), origin.cx, origin.cy, 1)).toBe(-1)
  })

  test('dark matter under the cursor is ignored', () => {
    const view = pickView([{ id: 1, kind: Kind.DarkMatter, x: 0, y: 0, radius: 3 }])
    expect(pickBody(view, centredCamera(), origin.cx, origin.cy, 1)).toBe(-1)
  })

  test('gas clouds are not picked by default, and the star beneath is', () => {
    const bodies = [
      { id: 5, kind: Kind.Dust, x: 0, y: 0, radius: 0.5 },
      { id: 9, kind: Kind.Star, x: 0, y: 0, radius: 2 },
    ]
    expect(pickBody(pickView(bodies), centredCamera(), origin.cx, origin.cy, 1)).toBe(1)
    expect(pickBody(pickView([bodies[0]]), centredCamera(), origin.cx, origin.cy, 1)).toBe(-1)
  })

  test('gas clouds are picked when selectGas is on', () => {
    const view = { ...pickView([{ id: 5, kind: Kind.Dust, x: 0, y: 0, radius: 0.5 }]), selectGas: true }
    expect(pickBody(view, centredCamera(), origin.cx, origin.cy, 1)).toBe(0)
  })

  test('a large star is picked only within its clamped core plus 3 px, at normal and max zoom', () => {
    const view = pickView([{ id: 2, kind: Kind.Star, x: 0, y: 0, radius: 20 }])
    expect(pickBody(view, centredCamera(1), origin.cx + 18, origin.cy, 1)).toBe(-1)
    expect(pickBody(view, centredCamera(1), origin.cx + 7, origin.cy, 1)).toBe(0)
    const maxZoom = centredCamera().maxZoom
    expect(pickBody(view, centredCamera(maxZoom), origin.cx + 7, origin.cy, 1)).toBe(0)
    expect(pickBody(view, centredCamera(maxZoom), origin.cx + 11, origin.cy, 1)).toBe(-1)
  })

  test('equal priority and distance resolves to the lower id', () => {
    const view = pickView([
      { id: 8, kind: Kind.Planet, x: 1, y: 0, radius: 1 },
      { id: 3, kind: Kind.Planet, x: -1, y: 0, radius: 1 },
    ])
    expect(pickBody(view, centredCamera(), origin.cx, origin.cy, 1)).toBe(1)
  })
})

describe('actionForKey', () => {
  test('maps every documented key and rejects others', () => {
    const expected: [string, Action][] = [
      [' ', 'pause'],
      ['[', 'slower'],
      [']', 'faster'],
      ['d', 'toggleDarkMatter'],
      ['D', 'toggleDarkMatter'],
      ['+', 'zoomIn'],
      ['=', 'zoomIn'],
      ['-', 'zoomOut'],
      ['_', 'zoomOut'],
      ['0', 'resetView'],
      ['h', 'help'],
      ['H', 'help'],
      ['?', 'help'],
      ['f', 'follow'],
      ['F', 'follow'],
      ['Escape', 'deselect'],
    ]
    for (const [key, action] of expected) {
      expect(actionForKey(key)).toBe(action)
    }
    expect(actionForKey('x')).toBe('codex')
    expect(actionForKey('z')).toBeNull()
  })

  test('every action has a label and hotkey', () => {
    for (const entry of Object.values(ACTION_LABELS)) {
      expect(entry.label.length).toBeGreaterThan(0)
      expect(entry.hotkey.length).toBeGreaterThan(0)
    }
  })
})

describe('ToastPolicy', () => {
  const starBorn = (id: number): SimEvent => ({ type: 'starBorn', time: 0, id, x: 0, y: 0, mass: 12, z: 1 })
  const capGrew = (cap: number): SimEvent => ({ type: 'capGrew', time: 0, cap, previous: cap - 1 })
  const collision = (remnantKind: number): SimEvent => ({
    type: 'starCollision',
    time: 0,
    x: 0,
    y: 0,
    mass: 30,
    aId: 1,
    bId: 2,
    heavyId: 1,
    remnantId: 3,
    ejecta: 4,
    remnantKind,
    youngAge: 0,
    oldAge: 0,
    speedRatio: 0,
    holeDistance: Infinity,
  })

  test('star births and dust growth are log-only routine events, never toasts', () => {
    const policy = new ToastPolicy()
    expect(policy.onEvent(starBorn(1), 0)).toEqual([])
    expect(policy.onEvent(starBorn(10), 0)).toEqual([])
    expect(policy.onEvent(capGrew(10), 0)).toEqual([])
  })

  test('the Big Bang and inflation end are routed to the log only', () => {
    const policy = new ToastPolicy()
    const bang = { type: 'bang', time: 0 } as SimEvent
    expect(policy.onEvent(bang, 0)).toEqual([])
    expect(policy.logOnly(bang, 0)).toEqual([say('bang')])
  })

  test('a collision that leaves a black hole toasts both messages', () => {
    const policy = new ToastPolicy()
    expect(policy.onEvent(collision(Kind.BlackHole), 0)).toEqual([say('starCollision'), say('mergeBlackHole')])
  })

  test('observed toasts log every message but show only while the log is closed', () => {
    const shown: string[] = []
    const logged: Message[] = []
    let open = false
    const sink = observedToasts({ push: (m) => shown.push(...m) }, (t) => logged.push(t), () => open, () => 1)
    sink.push([say('starCollision')])
    open = true
    sink.push([say('planetSwallowed', 'A planet')])
    sink.hint('Esc or ✕ to stop following')
    sink.log([say('bang')])
    expect(shown).toEqual([say('starCollision').text, 'Esc or ✕ to stop following'])
    expect(logged).toEqual([say('starCollision'), say('planetSwallowed', 'A planet'), say('bang')])
  })
})

describe('Onboarding', () => {
  test('walks through the steps and persists completion', () => {
    const storage = memoryStorage()
    const onboarding = new Onboarding(storage)
    expect(onboarding.hint).toBe('Click the Singularity, or press Space, to begin')

    onboarding.notify('bang', 0)
    expect(onboarding.hint).toBe('Drag to pan · scroll or pinch to zoom')

    onboarding.notify('zoomed', 0)
    expect(onboarding.hint).toBeNull()

    onboarding.notify('firstStar', 0)
    expect(onboarding.hint).toBe('Click a star to inspect it · ? for all controls')

    onboarding.notify('selected', 0)
    expect(onboarding.hint).toBe('Space pauses · [ ] or the slider change speed · \\ resets')

    onboarding.notify('speedChanged', 0)
    expect(onboarding.hint).toBe('Press D to reveal the dark matter')

    onboarding.notify('darkMatterToggled', 0)
    expect(onboarding.hint).toBeNull()
    expect(storage.data.get(ONBOARDING_KEY)).toBe('done')

    expect(new Onboarding(storage).hint).toBeNull()
  })

  test('skip marks the tips done from the start', () => {
    const storage = memoryStorage()
    const onboarding = new Onboarding(storage)
    onboarding.skip()
    expect(onboarding.hint).toBeNull()
    expect(storage.data.get(ONBOARDING_KEY)).toBe('done')
  })

  test('a step auto-advances after 20 seconds of ticks', () => {
    const onboarding = new Onboarding(memoryStorage())
    onboarding.notify('bang', 0)
    onboarding.notify('firstStar', 0)
    onboarding.notify('tick', 1000)
    onboarding.notify('tick', 20999)
    expect(onboarding.hint).toBe('Drag to pan · scroll or pinch to zoom')
    onboarding.notify('tick', 21000)
    expect(onboarding.hint).toBe('Click a star to inspect it · ? for all controls')
  })

  test('reset restarts from the first step', () => {
    const storage = memoryStorage({ [ONBOARDING_KEY]: 'done' })
    const onboarding = new Onboarding(storage)
    onboarding.reset()
    expect(onboarding.hint).toBe('Click the Singularity, or press Space, to begin')
    expect(storage.data.get(ONBOARDING_KEY)).toBe('0')
  })
})

describe('describe', () => {
  test('exact strings for each kind', () => {
    expect(describeBody(Kind.Star, 14.23)).toBe('Star · 14.2')
    expect(describeBody(Kind.Dust, 2.5)).toBe('Gas cloud · 2.5')
    expect(describeBody(Kind.BlackHole, 160)).toBe('Black hole · 160.0')
    expect(describeBody(Kind.Planet, 9)).toBe('Planet · 9.0')
    expect(describeBody(Kind.Comet, 1)).toBe('Comet · 1.0')
    expect(kindName(99)).toBe('Body')
  })

  test('card lines and speed labels', () => {
    expect(cardLines(Kind.Star, 14.23)).toEqual({
      title: 'Star',
      mass: 'Mass 1.2 Sun',
      age: 'Age 0 years',
      stage: 'Stage main sequence',
      life: 'About 6.5 billion years left',
    })
    expect(speedLabel(1, false)).toBe('1×')
    expect(speedLabel(0.25, false)).toBe('0.25×')
    expect(speedLabel(1, true)).toBe('Paused')
  })
})

describe('scene markers', () => {
  test('a selected body gets ice brackets near it and nothing stays above the palette', () => {
    const scene = new SceneRenderer(WIDTH, HEIGHT, 4)
    const camera = centredCamera(0.25)
    const world = { x: 40, y: -20 }
    const sx = camera.worldToScreenX(world.x)
    const sy = camera.worldToScreenY(world.y)
    scene.draw(
      { count: 0, kind: new Uint8Array(0), x: new Float64Array(0), y: new Float64Array(0), radius: new Float64Array(0) },
      camera,
      { epoch: 'cosmos', time: 0, realTime: 0.3, showDarkMatter: false, selected: { ...world, r: 2 } },
    )

    let iceNear = 0
    let iceFar = 0
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        const index = scene.fb.get(x, y)
        expect(index).toBeLessThan(49)
        if (index !== C.ice) {
          continue
        }
        if (Math.hypot(x - sx, y - sy) <= 12) {
          iceNear++
        } else {
          iceFar++
        }
      }
    }
    expect(iceNear).toBeGreaterThan(0)
    expect(iceFar).toBe(0)
  })
})

describe('selection lifecycle', () => {
  test('tracks and reports absorption without ever timing out', () => {
    const selection = new Selection()
    selection.select(7)
    expect(selection.observe(true)).toBe('tracking')
    expect(selection.observe(false)).toBe('absorbed')
    expect(selection.observe(false)).toBe('absorbed')
    expect(selection.id).toBe(7)
  })

  test('follow toggles only with a selection and manual stop clears it', () => {
    const selection = new Selection()
    expect(selection.toggleFollow()).toBe(false)
    selection.select(3)
    expect(selection.toggleFollow()).toBe(true)
    selection.stopFollowing()
    expect(selection.following).toBe(false)
  })

  test('indexOfId scans only the live count', () => {
    const ids = Uint32Array.from([4, 9, 2, 0])
    expect(indexOfId(ids, 3, 2)).toBe(2)
    expect(indexOfId(ids, 3, 0)).toBe(-1)
  })
})

describe('speed control', () => {
  test('pause remembers the last rate and steps stay within limits', () => {
    const speed = new SpeedControl(1)
    speed.togglePause()
    expect(speed.speed).toBe(0)
    expect(speed.paused).toBe(true)
    speed.togglePause()
    expect(speed.speed).toBe(1)

    for (let i = 0; i < SPEED_LADDER.length; i++) {
      speed.faster()
    }
    expect(speed.effective).toBe(MAX_SPEED)
    expect(speed.canFaster).toBe(false)

    for (let i = 0; i < SPEED_LADDER.length; i++) {
      speed.slower()
    }
    expect(speed.effective).toBe(MIN_SPEED)
    expect(speed.canSlower).toBe(false)
  })

  test('the ladder is exact and exported', () => {
    expect(SPEED_LADDER.slice(19)).toEqual([0.25, 0.5, 1, 2, 4, 8, 16, 32, 64])
    expect(SPEED_LADDER.slice(0, 19).map((rate) => Math.round(rate * YEARS_PER_GAME_SECOND * 100) / 100)).toEqual([0.25, 0.5, 1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000])
    expect(MIN_SPEED).toBe(SPEED_LADDER[0])
    expect(MAX_SPEED).toBe(64)
  })

  test('faster and slower walk one rung at a time', () => {
    const speed = new SpeedControl(1)
    const up: number[] = []
    while (speed.canFaster) {
      speed.faster()
      up.push(speed.speed)
    }
    expect(up).toEqual([2, 4, 8, 16, 32, 64])
    const down: number[] = []
    while (speed.canSlower) {
      speed.slower()
      down.push(speed.speed)
    }
    expect(down).toEqual([32, 16, 8, 4, 2, 1, 0.5, 0.25, ...SPEED_LADDER.slice(0, 19).reverse()])
  })

  test('canSlower is false at 1 yr/s and canFaster is false at 64x', () => {
    expect(new SpeedControl(0.25).canSlower).toBe(true)
    expect(new SpeedControl(MIN_SPEED).canSlower).toBe(false)
    expect(new SpeedControl(0.5).canSlower).toBe(true)
    expect(new SpeedControl(64).canFaster).toBe(false)
    expect(new SpeedControl(16).canFaster).toBe(true)
  })

  test('pause and resume restore the rung', () => {
    const speed = new SpeedControl(16)
    speed.togglePause()
    expect(speed.paused).toBe(true)
    expect(speed.effective).toBe(16)
    speed.togglePause()
    expect(speed.speed).toBe(16)
  })

  test('Url speed snaps to the nearest rung, with ties going to the slower rung', () => {
    expect(snapToRung(7)).toBe(8)
    expect(snapToRung(18)).toBe(16)
    expect(snapToRung(10)).toBe(8)
    expect(snapToRung(99)).toBe(64)
    expect(snapToRung(0.01)).toBe(SPEED_LADDER[stopOfYears(25_000)])
    expect(snapToRung(0.2)).toBe(0.25)
    expect(snapToRung(1e-9)).toBe(MIN_SPEED)
    expect(speedFromSearch('?speed=7')).toBe(8)
    expect(speedFromSearch('?speed=18')).toBe(16)
    expect(speedFromSearch('?speed=40')).toBe(32)
    expect(speedFromSearch('?speed=99')).toBe(1)
    expect(speedFromSearch('?speed=0')).toBe(0)
    expect(speedFromSearch('?speed=abc')).toBe(1)
    expect(speedFromSearch('')).toBe(1)
  })
})

describe('SpeedLag', () => {
  test('no flag before two seconds below 85 percent', () => {
    const lag = new SpeedLag()
    expect(lag.update(20, 10, 0).lagging).toBe(false)
    expect(lag.update(20, 10, 1999).lagging).toBe(false)
    expect(lag.update(20, 10, 2000).lagging).toBe(true)
  })

  test('the flag survives brief recoveries and clears after two seconds at or above 85 percent', () => {
    const lag = new SpeedLag()
    lag.update(20, 10, 0)
    expect(lag.update(20, 10, 2000).lagging).toBe(true)
    expect(lag.update(20, 20, 3000).lagging).toBe(true)
    expect(lag.update(20, 10, 4000).lagging).toBe(true)
    expect(lag.update(20, 20, 5000).lagging).toBe(true)
    expect(lag.update(20, 20, 6999).lagging).toBe(true)
    expect(lag.update(20, 20, 7000).lagging).toBe(false)
  })

  test('exactly 85 percent counts as caught up', () => {
    const lag = new SpeedLag()
    lag.update(20, 17, 0)
    expect(lag.update(20, 17, 5000).lagging).toBe(false)
  })

  test('a catch-up that takes about 1.9 seconds after unpausing never shows the flag', () => {
    const lag = new SpeedLag()
    let flagged = false
    for (let t = 0; t <= 6000; t += 100) {
      const effective = 20 * (1 - Math.exp(-t / 1000))
      flagged = flagged || lag.update(20, effective, t).lagging
    }
    expect(flagged).toBe(false)
  })

  test('a speed change restarts the hold clock and paused resets it', () => {
    const lag = new SpeedLag()
    lag.update(20, 10, 0)
    expect(lag.update(20, 10, 2000).lagging).toBe(true)
    expect(lag.update(16, 10, 2100).lagging).toBe(false)
    expect(lag.update(16, 10, 4000).lagging).toBe(false)
    expect(lag.update(16, 10, 4100).lagging).toBe(true)
    expect(lag.update(0, 0, 4200).lagging).toBe(false)
    expect(lag.update(20, 10, 4300).lagging).toBe(false)
  })

  test('at a decade stop the request is the carrier speed times the pace scale', () => {
    const galaxy = wireOf(SPEED_LADDER[stopOfYears(100_000)]).scale
    const lag = new SpeedLag()
    lag.update(4, 4 * galaxy, 0, galaxy)
    expect(lag.update(4, 4 * galaxy, 5000, galaxy).lagging).toBe(false)
    const slow = new SpeedLag()
    slow.update(4, 2 * galaxy, 0, galaxy)
    expect(slow.update(4, 2 * galaxy, 2000, galaxy).lagging).toBe(true)
  })

  test('a moving pace scale restarts the hold clock, so an ease never shows the flag', () => {
    const lag = new SpeedLag()
    lag.update(4, 1, 0, 1)
    lag.update(4, 1, 1900, 0.5)
    expect(lag.update(4, 1, 3800, 0.4).lagging).toBe(false)
    expect(lag.update(4, 1, 5800, 0.4).lagging).toBe(true)
  })

  test('at the slow decade stops, where no step is due inside the hold window, nothing is judged', () => {
    for (const scale of [wireOf(SPEED_LADDER[3]).scale, wireOf(SPEED_LADDER[0]).scale]) {
      const lag = new SpeedLag()
      lag.update(1, 0, 0, scale)
      expect(lag.update(1, 0, 60000, scale).lagging).toBe(false)
    }
  })
})

describe('pinch', () => {
  test('ratio is the current over the previous distance and the midpoint is central', () => {
    const step = pinchStep(100, { x: 0, y: 0 }, { x: 200, y: 0 })
    expect(step).not.toBeNull()
    expect(step?.ratio).toBeCloseTo(2)
    expect(step?.midX).toBe(100)
    expect(pinchStep(0, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeNull()
  })
})

describe('icons', () => {
  test('every icon is a crisp 10x10 svg in tones of the game palette', () => {
    for (const [name, rows] of Object.entries(ICONS)) {
      expect(rows.length).toBe(10)
      const letters = [...new Set(rows.join(''))].filter((letter) => letter !== '.')
      for (const row of rows) {
        expect(row.length).toBe(10)
      }
      const svg = iconSvg(name as IconName)
      expect(svg).toContain('viewBox="0 0 10 10"')
      expect(svg).toContain('shape-rendering="crispEdges"')
      expect(svg).not.toContain('undefined')
      expect(svg.match(/<path fill="#/g)?.length).toBe(letters.length)
      expect(letters.length).toBeGreaterThanOrEqual(2)
    }
  })
})

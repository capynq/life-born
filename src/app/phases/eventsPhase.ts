import { HOLE_CAPPED } from '../../galaxies/haloRows'
import { type EffectContext, FAST_EFFECT_SPEED, MEMORY_S, effectsFor } from '../../render/effects'
import { C } from '../../render/palette'
import { Kind } from '../../sim/bodies'
import { indexOfId } from '../../ui/selection'
import { BIG_BANG, COSMOS_BIG_BANG } from '../../ui/titleCard'
import type { LoopDeps } from '../loopDeps'
import type { LoopState } from '../loopState'
import type { TickContext } from '../tickContext'

const STAR_FLASH_RADIUS = 12
const STAR_FLASH_DURATION = 0.9
const COLLISION_FLASH_RADIUS = 16
const COLLISION_FLASH_DURATION = 1
const COLLISION_SHOCK_RADIUS = 60
const COLLISION_SHOCK_DURATION = 1.6
const COLLISION_NEBULA_RADIUS = 80
const COLLISION_NEBULA_DURATION = MEMORY_S

type EventsPhaseDeps = Pick<LoopDeps, 'cosmos' | 'client' | 'intake' | 'persist' | 'scene' | 'selection' | 'hud' | 'feedWiring' | 'opening' | 'bangFx' | 'galaxyWatch' | 'milestones' | 'onboarding' | 'titleCard' | 'rogueCauses' | 'selector'>

export class EventsPhase {
  private readonly d: EventsPhaseDeps
  private readonly ls: LoopState

  constructor(deps: EventsPhaseDeps, ls: LoopState) {
    this.d = deps
    this.ls = ls
  }

  pollBang(c: TickContext): void {
    const { client, bangFx } = this.d
    const { at } = c
    if (bangFx.poll(at)) {
      client.command({ type: 'bang' })
    }
  }

  applyPendingSelect(): void {
    const { client, persist, selection, selector } = this.d
    const liveFrame = client.latest
    persist.observeLive(liveFrame)
    const pendingPick = persist.takePendingSelect(liveFrame)
    if (pendingPick !== null && liveFrame !== null && indexOfId(liveFrame.id, liveFrame.count, pendingPick.id) >= 0) {
      selector.selectStar(pendingPick.id)
      if (pendingPick.following && !selection.following) {
        selection.toggleFollow()
      }
    }
  }

  drainFeed(c: TickContext): void {
    const { client, feedWiring } = this.d
    const feedBatch = client.drainFeed()
    feedWiring.intake(feedBatch)
    c.feedBatch = feedBatch
  }

  playEvents(c: TickContext): void {
    const { cosmos, client, intake, scene, hud, feedWiring, opening, bangFx, galaxyWatch, milestones, onboarding, titleCard } = this.d
    const ls = this.ls
    const { at, realTime } = c
    const fastEffects = (client.latest?.effectiveSpeed ?? 0) > FAST_EFFECT_SPEED
    for (const event of client.drainEvents()) {
      if (event.type === 'cosmicFate') {
        opening.onEvent(event.kind)
        continue
      }
      const holeMass = event.type === 'blackHoleCapture' ? intake.massOf(event.holeId) : undefined
      const capped = event.type === 'blackHoleJet' && intake.holeStateOf(event.id) === HOLE_CAPPED
      const effectContext: EffectContext = { fast: fastEffects, holeMass, capped, clouds: scene.cloudLevel !== 'off' }
      galaxyWatch.noteEvent(event)
      feedWiring.noteEvent(event, at, holeMass)
      if (event.type === 'bang') {
        ls.bangAt = at
        onboarding.notify('bang', at)
        milestones.notify('bang', at)
        bangFx.bang(at)
        titleCard.request(cosmos ? COSMOS_BIG_BANG : BIG_BANG, at, true)
      } else if (event.type === 'starBorn') {
        onboarding.notify('firstStar', at)
        if (cosmos && !milestones.has('star')) {
          opening.noteFirstStar(event.id, event.x, event.y, event.time, realTime)
        }
        scene.effects.add({
          kind: 'flash',
          x: event.x,
          y: event.y,
          born: realTime,
          duration: STAR_FLASH_DURATION,
          radius: STAR_FLASH_RADIUS,
          color: C.starPale,
        })
        for (const effect of effectsFor(event, realTime, effectContext)) {
          scene.effects.add(effect)
        }
      } else if (event.type === 'starCollision') {
        scene.effects.add({
          kind: 'flash',
          x: event.x,
          y: event.y,
          born: realTime,
          duration: COLLISION_FLASH_DURATION,
          radius: COLLISION_FLASH_RADIUS,
          color: C.white,
        })
        scene.effects.add({
          kind: 'shockwave',
          x: event.x,
          y: event.y,
          born: realTime,
          duration: COLLISION_SHOCK_DURATION,
          maxRadius: COLLISION_SHOCK_RADIUS,
          color: C.peach,
        })
        scene.effects.add({
          kind: 'nebula',
          x: event.x,
          y: event.y,
          born: realTime,
          duration: COLLISION_NEBULA_DURATION,
          radius: COLLISION_NEBULA_RADIUS,
          ramp: event.remnantKind === Kind.BlackHole ? 'warm' : 'magenta',
          seed: Math.round(event.time * 1000) >>> 0,
        })
      } else if (event.type === 'capGrew') {
        hud.flashDust()
      } else {
        for (const effect of effectsFor(event, realTime, effectContext)) {
          scene.effects.add(effect)
        }
      }
    }
  }

  noteFeedRecords(c: TickContext): void {
    const { galaxyWatch, rogueCauses } = this.d
    const { feedBatch } = c
    for (const record of feedBatch) {
      if (record.type === 'planetStripped') {
        rogueCauses.record(record.subjectId, record.value, { cause: String(record.extra?.cause ?? 'ejected'), rogue: record.otherId >= 0, origin: record.names?.subject })
      }
      if (record.type === 'quasarWind') {
        galaxyWatch.noteWind(record.subjectId, record.time)
      }
    }
  }
}

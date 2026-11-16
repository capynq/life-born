import { runProfile, type ProfileMessage, type ProfileStart } from './profileRun'

const scope = self as unknown as {
  postMessage(message: ProfileMessage): void
  onmessage: ((event: MessageEvent<ProfileStart>) => void) | null
}

scope.onmessage = (event: MessageEvent<ProfileStart>): void => {
  const { seed, duration } = event.data
  const run = runProfile({
    seed,
    duration,
    runtime: `browser ${navigator.userAgent}`,
    onCheckpoint: (checkpoint) => {
      scope.postMessage({ type: 'checkpoint', checkpoint })
    },
  })
  scope.postMessage({ type: 'done', run })
}

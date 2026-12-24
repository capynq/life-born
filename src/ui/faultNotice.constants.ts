export interface FaultWords {
  title: string
  line: string
}

export const FAULT_NOTICES = {
  step: { title: 'The simulation stopped', line: 'It broke part way through a step, so it will not go on and nothing more is saved. Reload to go back to the last save, or to begin again if there is none.' },
  start: { title: 'The simulation did not start', line: 'Nothing runs, and the last save is as it was. Reload to try again.' },
  uncaught: { title: 'An error in the simulation', line: 'It goes on running. If the view stays still, reload to go back to the last save.' },
  message: { title: 'A message from the simulation was lost', line: 'The simulation goes on. If the view stays still, reload to go back to the last save.' },
  canvas: { title: 'The picture was lost', line: '' },
  frame: { title: 'A picture from the simulation was lost', line: 'The simulation goes on. If the view stays still, reload to go back to the last save.' },
  save: { title: 'The universe was not saved', line: 'It goes on running, the last save is kept, and it will try again.' },
  command: { title: 'That did not work', line: 'The simulation did not carry it out. It goes on running.' },
  page: { title: 'Something went wrong', line: '' },
} as const satisfies Record<string, FaultWords>

export const FAULT_RELOAD = 'Reload'

export const FAULT_DISMISS = 'Dismiss'

export const CANVAS_LOST_MESSAGE = 'The picture was lost and did not come back.'

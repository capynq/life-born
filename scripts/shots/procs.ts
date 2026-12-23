const GONE_WAIT_MS = 5000

export function alive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

async function goneWithin(pid: number, ms: number): Promise<boolean> {
  const until = Date.now() + ms
  while (alive(pid) && Date.now() < until) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return !alive(pid)
}

/* For a process this run started, by its id: waits for it to end, kills it if it does not, and says what happened. */
export async function seeEnded(pid: number, what: string): Promise<boolean> {
  let gone = await goneWithin(pid, GONE_WAIT_MS)
  if (!gone) {
    process.kill(pid, 'SIGKILL')
    gone = await goneWithin(pid, GONE_WAIT_MS)
  }
  console.log(`  ${what} ${pid} ${gone ? 'ended' : 'IS STILL RUNNING'}`)
  return gone
}

export type NbaPikkitStartupPhase = 'connection' | 'context' | 'page'
export type NbaPikkitStartupKind = 'timeout' | 'connection' | 'context-unavailable' | 'setup' | 'usage-stop'

/** No provider URL, credentials or page contents enter this error. */
export class NbaPikkitStartupError extends Error {
  constructor(public phase: NbaPikkitStartupPhase, public confirmedClosed: boolean, public kind: NbaPikkitStartupKind) {
    super('NBA Pikkit browser startup failed')
    this.name = 'NbaPikkitStartupError'
  }
}
export function nbaPikkitStartupKind(error: unknown, phase: NbaPikkitStartupPhase): NbaPikkitStartupKind {
  const message = error instanceof Error ? error.message : ''
  if (/usage|allowance expired/i.test(message)) return 'usage-stop'
  if (/timeout|timed out/i.test(message)) return 'timeout'
  return phase === 'connection' ? 'connection' : phase === 'context' ? 'context-unavailable' : 'setup'
}

/** One new ordinary session may resume the SAME saved context only after the
 * first session and its reservation both closed, with the normal sync gap.
 * Uncertain creates/releases, budgets, usage stops and auth never qualify. */
export async function openNbaPikkitStartup<T>(options: {
  open: () => Promise<T>; pause: () => Promise<void>; canRetry: () => boolean
  onRetry: (error: NbaPikkitStartupError) => void
}): Promise<T> {
  try { return await options.open() }
  catch (error) {
    if (!(error instanceof NbaPikkitStartupError) || !error.confirmedClosed || error.kind === 'usage-stop' || !options.canRetry()) throw error
    options.onRetry(error)
    await options.pause()
    if (!options.canRetry()) throw error
    return options.open()
  }
}

const hostStates = ['idle', 'compile', 'bake', 'starting', 'online', 'missing', 'busy', 'failed'] as const
export type HostState = {state: typeof hostStates[number], canImport: boolean}

// The web build can also be served from a static host that returns HTML for
// unknown routes. Only contact the launch API after a valid capability check.
export async function inspectHost(request = fetch): Promise<HostState | undefined> {
  try {
    const response = await request('/__astranoid', {cache:'no-store', signal:AbortSignal.timeout(1800)})
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return
    const info = await response.json()
    if (info && hostStates.includes(info.state)) return {state:info.state, canImport:info.canImport === true}
  } catch { /* An unreachable host leaves the browser game available. */ }
}

type StreamHost = HostState & {state: Exclude<HostState['state'], 'missing' | 'busy'>}
export function canStream(info: HostState | undefined): info is StreamHost {
  return !!info && info.state !== 'missing' && info.state !== 'busy'
}

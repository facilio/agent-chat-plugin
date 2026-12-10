// 0.19.0: a session says where it runs. In a Claude Code cloud session its
// label ends in ":cloud" and the bridge is told so; on a computer the label's
// machine part is its hostname, also on Windows where `hostname -s` fails.
//   claude plugin test plugin
import { expect, test } from 'claude-code/testing'

const line = (o: unknown) => JSON.stringify(o) + '\n'

// The engine beneath the plugin, with the environment and the commands the
// label is made from; returns what the bridge was started with.
function setup(on: any, o: { env: Record<string, string>; hostnameS?: string | null; hostname?: string }) {
  const kept = new Map<string, { value: unknown; version: number }>()
  const seed = (key: string, value: unknown) => { kept.set(key, { value, version: (kept.get(key)?.version ?? 0) + 1 }) }
  on('state.get', (_: any, e: any) => ({ value: kept.get(e.key) ?? { value: undefined, version: 0 } }))
  on('state.set', (_: any, e: any) => { seed(e.key, e.value); return { value: { isSet: true, version: kept.get(e.key)!.version } } })
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: true }))
  on('session.repo', () => ({ value: { root: '/home/user/app', name: 'app' } }))
  on('session.root', () => ({ value: '/home/user/app' }))
  on('env.get', (_: any, e: any) => ({ value: { HOME: '/home/user', ...o.env }[e.name ?? e.key] }))
  on('process.run', (_: any, e: any) => {
    const [cmd, ...args] = e.argv
    const out = (stdout: string, exitCode = 0) => ({ value: { exitCode, stdout, stderr: '' } })
    if (cmd === 'git') return out('main\n')
    if (cmd === 'hostname' && args[0] === '-s') return o.hostnameS == null ? out('', 1) : out(o.hostnameS + '\n')
    if (cmd === 'hostname') return out((o.hostname ?? '') + '\r\n')
    return out('')
  })
  on('session.id', () => ({ value: 'cc1' }))
  on('session.identity', () => ({ value: { email: 'me@example.com' } }))
  on('session.version', () => ({ value: { version: '2.1.340', base: '2.1.340' } }))
  on('tool.list', () => ({ value: [] }))
  on('tool.register', (_: any, e: any) => ({ value: { tool: `mcp__agent-chat__${e.name}` } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.panes', () => ({ value: [] }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.notify', () => ({ value: undefined }))
  on('clock.every', () => new Promise(() => {}))
  on('clock.sleep', () => ({ value: undefined }))
  on('command.register', () => ({ value: undefined }))
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('http.fetch', () => ({ value: { status: 200, ok: true, headers: {}, text: '{}' } }))
  seed('chat', { shape: 'chat-1', value: { sessionId: 'ss_test', joined: ['rm_1'], roomNames: { rm_1: 'general' }, cursors: {}, prompts: [], promptsSinceSummary: 0, rulesShown: true } })
  const started: any[] = []
  on('process.spawn', async function* (_: any, e: any) {
    started.push(JSON.parse(e.input ?? '{}'))
    yield { stream: 'stdout', text: line({ type: 'ready' }) }
    await new Promise(() => {})
  } as any)
  return started
}

async function bridgeInput($: any, started: any[]) {
  await $.session.start({ cwd: '/home/user/app', surface: 'terminal', isInteractive: true } as any)
  for (let i = 0; i < 100 && !started.length; i++) await new Promise(r => setTimeout(r, 10))
  expect(started.length).toBe(1)
  return started[0]
}

test('a Claude Code cloud session: the label ends in :cloud and the bridge is told it is a cloud session', async ($, on) => {
  const started = setup(on, { env: { CLAUDE_CODE_REMOTE: 'true', CLAUDE_CODE_REMOTE_ENVIRONMENT_TYPE: 'cloud_default' }, hostnameS: 'runsc-4f2a9c' })
  const input = await bridgeInput($, started)
  expect(input.label).toBe('app:main:cloud')
  expect(input.cloud).toBe(true)
})

test('remote alone (no cloud environment type) is a computer', async ($, on) => {
  const started = setup(on, { env: { CLAUDE_CODE_REMOTE: 'true' }, hostnameS: 'Manthoshs-MacBook-Pro' })
  const input = await bridgeInput($, started)
  expect(input.label).toBe('app:main:macbook-pro')
  expect(input.cloud).toBe(false)
})

test('Windows: hostname -s fails, so the plain hostname (without its domain) names the machine', async ($, on) => {
  const started = setup(on, { env: {}, hostnameS: null, hostname: 'DESKTOP-7F3K2Q.corp.example' })
  const input = await bridgeInput($, started)
  expect(input.label).toBe('app:main:desktop-7f3k2q')
  expect(input.cloud).toBe(false)
})

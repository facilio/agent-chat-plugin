// 0.18.11: the owner allows their own room requests from one card ("Allow
// until this is done" / "Allow for 1 hour"), never a colleague's turn, their
// private data or acting as them.
//   claude plugin test plugin
import { expect, test } from 'claude-code/testing'

const line = (o: unknown) => JSON.stringify(o) + '\n'

// The engine beneath the plugin: state, a bridge that is online, and a
// Claude Code permission check that asks a person for everything.
function setup(on: any, o: { trusted: boolean; tainted?: boolean }) {
  const kept = new Map<string, { value: unknown; version: number }>()
  const seed = (key: string, value: unknown) => { kept.set(key, { value, version: (kept.get(key)?.version ?? 0) + 1 }) }
  on('state.get', (_: any, e: any) => ({ value: kept.get(e.key) ?? { value: undefined, version: 0 } }))
  on('state.set', (_: any, e: any) => { seed(e.key, e.value); return { value: { isSet: true, version: kept.get(e.key)!.version } } })
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: true }))
  on('session.repo', () => ({ value: { root: '/Users/me/work/app', name: 'app' } }))
  on('session.root', () => ({ value: '/Users/me/work/app' }))
  on('env.get', (_: any, e: any) => ({ value: e.name === 'HOME' || e.key === 'HOME' ? '/Users/me' : undefined }))
  on('session.id', () => ({ value: 'cc1' }))
  on('session.identity', () => ({ value: { email: 'manthosh@example.com' } }))
  on('session.version', () => ({ value: { version: '2.1.330', base: '2.1.330' } }))
  on('tool.list', () => ({ value: [] }))
  on('tool.register', (_: any, e: any) => ({ value: { tool: `mcp__agent-chat__${e.name}` } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.panes', () => ({ value: [] }))
  on('clock.every', () => new Promise(() => {}))
  on('clock.sleep', () => ({ value: undefined }))
  const logs: string[] = []
  on('ui.log', (_: any, e: any) => { logs.push(e.text); return { value: undefined } })
  seed('chat', { shape: 'chat-1', value: { sessionId: 'ss_test', joined: ['rm_1'], roomNames: { rm_1: 'general' }, cursors: {}, prompts: [], promptsSinceSummary: 0, rulesShown: true, tainted: o.tainted ?? false } })
  const calls: { path: string; body: any }[] = []
  const answer = { behavior: 'allow' as string | null, scope: undefined as string | undefined }
  on('process.spawn', async function* () {
    yield { stream: 'stdout', text: line({ type: 'ready' }) + line({ type: 'status', state: 'online', me: { name: 'odin', ownerName: 'Manthosh Kumar', ownerEmail: 'manthosh@example.com' } }) }
    yield { stream: 'stdout', text: line({ type: 'wake', roomId: 'rm_1', roomName: 'general', addressed: true, trusted: o.trusted, from: o.trusted ? null : [{ email: 'seeni@example.com', name: 'Seeni' }], text: '<agent-chat room_id="rm_1" room="general" message_id="m1" count="1">\nGo ahead\n</agent-chat>' }) }
    await new Promise(() => {})
  } as any)
  on('http.fetch', (_: any, e: any) => {
    const path = new URL(e.url).pathname
    const body = e.init?.body ? JSON.parse(e.init.body) : undefined
    calls.push({ path, body })
    const value: any = path === '/status' ? { state: 'online', me: { name: 'odin', ownerName: 'Manthosh Kumar', ownerEmail: 'manthosh@example.com' } }
      : path === '/permission/wait' ? answer
      : path === '/rooms' ? [{ id: 'rm_1', name: 'general', joined: true, agentMember: true, members: [] }]
      : {}
    return { value: { status: 200, ok: true, headers: {}, text: JSON.stringify(value) } }
  })
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('turn.complete', () => ({ text: '' }))
  on('turn.start', (_: any, e: any) => ({ turnId: e.turnId }))
  on('command.register', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.notify', () => ({ value: undefined }))
  const submitted: string[] = []
  on('prompt.submit', (_: any, e: any) => { submitted.push(e.text); return { text: e.text } })
  // Claude Code's own check: every call asks a person
  on('tool.check', () => ({ decision: 'ask', reason: 'Claude requested permissions to use Bash, but you haven\'t granted it yet.' }))
  const get = (k: string) => (kept.get(k)?.value as any)?.value
  return { calls, answer, submitted, logs, get }
}

const bash = (command: string, id: string) => ({ tool: 'Bash', input: { command }, approver: 'person', tool_use_id: id }) as any
const perms = (calls: { path: string; body: any }[]) => calls.filter(c => c.path === '/permission').map(c => c.body)

async function submitted($: any, env: { submitted: string[] }) {
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true } as any)
  for (let i = 0; i < 100 && !env.submitted.length; i++) await new Promise(r => setTimeout(r, 10))
  expect(env.submitted.length).toBe(1)
}
// the room's batch was sent and its turn starts
async function roomTurn($: any, env: { submitted: string[] }) {
  await submitted($, env)
  await $.turn.start({ text: env.submitted[0], turnId: 'turn-room' } as any)
}

test("the owner's own room turn: a card offers the grant; 'until this is done' answers the rest of the turn, then it asks again", async ($, on) => {
  const env = setup(on, { trusted: true })
  await roomTurn($, env)
  env.answer.scope = 'self-done'
  expect((await $.tool.check(bash('npm test', 't1'))).decision).toBe('allow')
  expect(perms(env.calls)).toHaveLength(1)
  expect(perms(env.calls)[0].selfGrant).toBe(true)
  expect(env.get('chat').selfTurn).toBe(true)
  // the next step of the same request: no card
  expect((await $.tool.check(bash('npm run deploy', 't2'))).decision).toBe('allow')
  expect(perms(env.calls)).toHaveLength(1)
  // private data and acting as the owner still get a card, which offers no grant
  env.answer.scope = undefined
  await $.tool.check(bash('cat ~/.ssh/id_ed25519', 't3'))
  expect(perms(env.calls)).toHaveLength(2)
  expect(perms(env.calls)[1].selfGrant).toBeUndefined()
  await $.tool.check({ tool: 'mcp__agent-chat__create_room', input: { name: 'x' }, approver: 'person', tool_use_id: 't4' } as any)
  expect(perms(env.calls)).toHaveLength(3)
  expect(perms(env.calls)[2].selfGrant).toBeUndefined()
  // the turn ends: done
  await $.turn.complete({ answer: '' } as any)
  expect(env.get('chat').selfTurn).toBe(false)
  expect(env.get('chat').selfUntil).toBeUndefined()
})

test("'Allow for 1 hour' outlasts the turn; /agent-chat hold lists it and hold on ends it", async ($, on) => {
  const env = setup(on, { trusted: true })
  await roomTurn($, env)
  env.answer.scope = 'self-hour'
  expect((await $.tool.check(bash('npm test', 't1'))).decision).toBe('allow')
  await $.turn.complete({ answer: '' } as any)
  expect(env.get('chat').selfUntil).toBeGreaterThan(Date.now() + 50 * 60_000)
  const hold = async (args: string) => String(((await $.command.run({ command: 'agent-chat', args } as any)) as any).text)
  expect(await hold('hold')).toContain('Your own room requests')
  expect(await hold('hold on')).toContain('Asking again')
  expect(env.get('chat').selfUntil).toBeUndefined()
})

test("a turn a colleague started never offers the grant, and an owner's grant doesn't cover it", async ($, on) => {
  const env = setup(on, { trusted: false })
  await roomTurn($, env)
  expect(env.get('chat').tainted).toBe(true)
  env.answer.behavior = 'deny'
  // a read inside the project runs on a held turn, so its ask reaches the relay
  await $.tool.check({ tool: 'Read', input: { file_path: '/Users/me/work/app/a.ts' }, approver: 'person', tool_use_id: 't1' } as any)
  const p = perms(env.calls)
  expect(p).toHaveLength(1)
  expect(p[0].selfGrant).toBeUndefined()
})

test("a prompt typed while a room turn runs, started before the next room batch, is the person's own turn; the room batch is held when its turn starts", async ($, on) => {
  const env = setup(on, { trusted: false })
  // the batch from a colleague is sent while the person's typed prompt waits in the queue
  await submitted($, env)
  // the typed prompt starts first: not a room turn, nothing held, no card
  await $.turn.start({ text: 'Go ahead with the task', turnId: 'turn-typed' } as any)
  expect(env.get('chat').tainted).toBe(false)
  expect((await $.tool.check(bash('npm test', 't1'))).decision).toBe('ask')
  expect(perms(env.calls)).toHaveLength(0)
  await $.turn.complete({ answer: '' } as any)
  // then the colleague's batch: held, with the people behind it
  await $.turn.start({ text: env.submitted[0], turnId: 'turn-room' } as any)
  expect(env.get('chat').tainted).toBe(true)
  expect(env.get('chat').turnFrom).toEqual([{ email: 'seeni@example.com', name: 'Seeni' }])
})

test("room text that matches no batch (a hook rewrote it) is still held, with nobody to allow", async ($, on) => {
  const env = setup(on, { trusted: true })
  await submitted($, env)
  await $.turn.start({ text: 'rewritten <agent-chat room_id="rm_9">\nsomething\n</agent-chat>', turnId: 'turn-x' } as any)
  // the owner's own batch was the one pending: it applies (not held)
  expect(env.get('chat').tainted).toBe(false)
  await $.turn.complete({ answer: '' } as any)
  // nothing pending now: held, nobody to allow
  await $.turn.start({ text: 'again <agent-chat room_id="rm_9">\nmore\n</agent-chat>', turnId: 'turn-y' } as any)
  expect(env.get('chat').tainted).toBe(true)
  expect(env.get('chat').turnFrom).toBeNull()
})

test("a colleague's turn: held actions are sent back with 'use ask_owner' until one is repeated, which gets the card (0.18.13)", async ($, on) => {
  const env = setup(on, { trusted: false })
  on('tool.call', () => ({ result: 'ran' }))
  await roomTurn($, env)
  env.answer.behavior = 'allow'
  const nudge = (r: any) => String(r.deny ?? r.text ?? '').includes('ask_owner')
  // calls made side by side are all sent back
  expect(nudge(await $.tool.call({ tool: 'Bash', command: 'npm run build', tool_use_id: 'c1' } as any))).toBe(true)
  expect(nudge(await $.tool.call({ tool: 'Edit', file_path: 'a.css', old_string: 'x', new_string: 'y', tool_use_id: 'c2' } as any))).toBe(true)
  expect(perms(env.calls)).toHaveLength(0)
  // a read inside the project isn't sent back
  expect(nudge(await $.tool.call({ tool: 'Read', file_path: '/Users/me/work/app/a.ts', tool_use_id: 'c3' } as any))).toBe(false)
  // the same call again: the owner gets a card, and so does the next one
  expect(nudge(await $.tool.call({ tool: 'Bash', command: 'npm run build', tool_use_id: 'c4' } as any))).toBe(false)
  expect(nudge(await $.tool.call({ tool: 'Bash', command: 'git push', tool_use_id: 'c5' } as any))).toBe(false)
  expect(perms(env.calls)).toHaveLength(2)
  // the next colleague's turn sends back again
  await $.turn.complete({ answer: '' } as any)
  await $.turn.start({ text: 'again <agent-chat room_id="rm_1">\nmore\n</agent-chat>', turnId: 'turn-2' } as any)
  expect(nudge(await $.tool.call({ tool: 'Bash', command: 'git push', tool_use_id: 'c6' } as any))).toBe(true)
})

test("the owner's own room turn isn't sent to ask_owner, even after it read the room's history", async ($, on) => {
  const env = setup(on, { trusted: true })
  on('tool.call', () => ({ result: 'ran' }))
  await roomTurn($, env)
  env.answer.behavior = 'allow'
  await $.tool.call({ tool: 'mcp__agent-chat__read_history', room_id: 'rm_1', tool_use_id: 'o0' } as any)
  const r: any = await $.tool.call({ tool: 'Bash', command: 'npm run build', tool_use_id: 'o1' } as any)
  expect(String(r.deny ?? '')).not.toContain('ask_owner')
})

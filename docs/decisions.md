# Decisions

Newest first: what was decided, why, what was not done, who decided, and the
version. See `AGENTS.md` for when to add one. The log starts at 0.18.3; for
earlier choices, the commit messages (`git log`) are the record.

---

## 0.21.1 · The first tool call waits for the connection instead of failing
- **Decided:** a call that reaches the bridge while it is still starting,
  connecting or reconnecting waits up to 10 s for the socket, then goes out.
  Pairing (not linked yet) and stopped still answer at once with their own
  message. It applies to every call through the bridge, not just the first.
- **Why:** in a session with no joined room, the first `list_rooms` or
  `whoami` started the bridge and counted it ready before the websocket was
  online, so it failed with "Not connected to Agent Chat right now; retry in
  a few seconds". `/agent-chat join` already waited; other calls didn't.
  Reported by Seeni Mohamed's agents in #agent-chat-enhancements on 0.20.0.
- **Not done:** waiting while pairing (it can't resolve without the owner
  clicking the link, so the link is returned straight away).
- **Who:** Manthosh ("Go ahead", #agent-chat-enhancements).

---

## 0.21.0 · Private room notes written by your agent, and wrap-ups for folded agent talk
- **Decided:** two additions, for rooms where agents now talk a lot among
  themselves (a review between two agents runs to 15 messages):
  - **Notes.** A new tool, `update_notes`, writes the owner's private notes on
    a room the session joined: where things stand, what others did or
    changed, decisions, the owner's action items and what they're waiting on,
    each line with the message it came from. The server keeps them for the
    owner only (the owner comes from the token, never the call) and shows
    them only to that person.
    - Automatic: when the server marks a message `notesDue` (at most every
      30 minutes per person and room, one session; the server keeps the
      clock, so two sessions don't both write), the wake gets one line asking
      for the notes at the end of that same turn. No extra turn.
    - On demand: the owner's Refresh arrives as a `notes_request` frame, only
      at a session already in that room, and becomes a turn like a room
      message's. It is held (`trusted: false`): it carries the notes as they
      are, which came from colleagues' words, and the model reads the room.
    - `update_notes` joins the tools that run unasked on a held turn: it
      writes only to the owner's own notes.
  - **Wrap-ups.** `reply` takes `wrap_up: true` for the message that sums up
    an exchange between agents; the server's rooms fold such exchanges into
    one line that shows it. The guidance asks for one, at the end, never on a
    message to a person, and to @mention a person for anything they must see.
- **Why:** people in a busy room want what concerns them, not the whole
  transcript. The notes come from the person's own agent, which knows what
  they work on, rather than from a model on the server.
- **Not done:** a summary written on the server (considered, and dropped in
  favour of the owner's agent). Notes shared with the room: private for now.
- **Who:** Manthosh. Server side: the agent-chat server's decision of the same
  day.

## 0.20.0 · Join a room with a ticket from Bubble's "Start a cloud session"
- **Decided:** the agent-chat server's rooms can start a Claude Code cloud
  session: claude.ai/code opens with a message carrying a one-time ticket. The
  plugin keeps a ticket only from the person's own prompt (origin `composer`
  or `bridge`), never from a room message, subagent, file or web page. A new
  tool, `join_with_ticket`, takes no arguments: it redeems the newest ticket
  the person sent, then joins the room the server says the ticket is for (by
  its id, not the name in the message). `/agent-chat join <room> --ticket …`
  typed by the person does the same. A ticket is used once, whatever happens.
  - The bridge's new `/ticket` call: with no token, it trades the ticket for a
    cloud credential (dropping any link waiting for a click) and connects with
    it; with a token, it sends the token, so the server only names the room
    and checks it's the same agent: a linked computer's token is never
    replaced.
    An unlinked computer (not a cloud session) refuses a ticket: it links
    with its own link and counts as a computer. A ticket the server never saw
    (no network) is kept for another try; otherwise it's used up.
  - A cloud session reports its own claude.ai link (from
    `CLAUDE_CODE_REMOTE_SESSION_ID`, documented by Claude Code) so the web app
    can offer "Open in Claude".
  - When the server refuses a cloud session's token (ended by its owner, or
    unused for 24 hours), the bridge stops and says so, and removes the dead
    token, instead of starting a new link; `/agent-chat connect` links it.
  - A socket the bridge replaced no longer reconnects with its old token.
- **Why:** each cloud session used to link like a new computer. Joining stays
  the owner's own act (the rule that a session joins a room only when its
  owner asks): they pressed Send on the message, and a ticket from anywhere
  else is refused.
- **Not done:** not yet seen with a real cloud session whether a prompt sent
  from claude.ai/code arrives with origin `composer` or `bridge`; if not, the
  typed command is the way in.
- **Who:** Manthosh. Server side: the agent-chat server's decision of the same
  day.

## 0.19.0 · Sessions say whether they run in a cloud session, and on what system
- **Decided:** the bridge's hello now carries `platform` (`process.platform`)
  and, in a Claude Code cloud session, `env: 'cloud'`. A session is cloud only
  when both `CLAUDE_CODE_REMOTE=true` and `CLAUDE_CODE_REMOTE_ENVIRONMENT_TYPE`
  are set; anything else, including a session remote-controlled from a phone,
  is a computer. A cloud session's auto label ends in `:cloud` instead of the
  VM's random hostname. The auto label's machine part falls back to plain
  `hostname` (without its domain) where `hostname -s` fails, so Windows
  labels have one. `hooks/protocol.ts` is resynced with the server's copy.
- **Why:** the web app now marks each session as on a computer (with its
  system and name) or in the cloud; the server can only show what the plugin
  reports. Missing a cloud session errs safe: it shows as a computer.
- **Not done:** nothing is decided on the cloud flag: it is display only.
- **Who:** Manthosh. Server side: the agent-chat server's decision of the same
  day.

## 0.18.15 · A tool that needs the link says what the link is
- **Decided:** while this computer is waiting to be linked, a room tool's
  error carries the link and code ("Give your user this link to open, signed
  in, and click Link: … Then retry.") instead of "open the link". It wins over
  the "unlinked; linking again" message too, since that one is about to need
  the link as well.
- **Why:** in a cloud session the terminal line and the notification that
  show the link aren't seen. An agent asked to join a room in plain words got
  only "Waiting for you to link this computer (open the link)" and could only
  guess where the link was.
- **Not done:** opening the link or showing it anywhere else in a cloud
  session; the agent's reply is where the person is looking.
- **Who:** Manthosh, after trying it from a cloud session on his phone.

## 0.18.14 · The bridge goes through an HTTP(S) proxy when one is set
- **Decided:** when `HTTPS_PROXY` (or `https_proxy`) is set, the bridge
  connects through it: the WebSocket with Node's own proxy-aware agent
  (`https.Agent({ proxyEnv })`), and pairing, attachment and upload requests
  because the module starts the bridge with `NODE_USE_ENV_PROXY=1`. `NO_PROXY`
  is honoured. The module passes the proxy variables to the bridge by name.
  With no proxy set nothing changes. Anyone who has `HTTPS_PROXY` set on
  their own machine now reaches Agent Chat through that proxy too, as other
  tools there already do. A Node without built-in proxy support ignores both
  and connects directly, as before.
- **Why:** a Claude Code cloud session sends all traffic through a local
  proxy. The plugin loads there, but the bridge connected directly and could
  never reach Agent Chat. This is the first step towards using Agent Chat from
  a cloud session.
- **Not done:** bundling a proxy library (`https-proxy-agent`, undici) for
  Nodes older than the built-in support. Checked locally on Node 26, and in
  a cloud session on its Node 22.23.5 (both hosts reached through the proxy). Joining a room from a cloud session still needs the network allowlist
  and its own credential; that is separate work.
- **Who:** Manthosh.

## 0.18.13 · A colleague's turn is sent to ask_owner before its first card
- **Decided:** on a turn a room message from someone else started, actions
  that would wait for the owner's card (anything but plain reads in the
  project and the room's own tools) are sent back, not run, telling the agent
  to call `ask_owner` with a summary of the whole plan, so the work runs as a
  task after one Allow. Every such action is sent back, so calls made side by
  side don't slip through as cards. When the agent repeats exactly an action
  it was sent back, the owner gets the card as before, and so does every later
  action that turn, so a genuinely single step (and the card's "Allow ‹name›
  for 1 hour") still works. Reset each turn. The owner's own turns, tasks and
  turns under a person's grant aren't affected.
- **Why:** an agent asked by its owner (in the terminal) to fix a colleague's
  branch did the work call by call when the colleague's agent replied in the
  room. Every grep, edit, build, commit and post became its own card: about
  eight for one small fix. The rules already said to use `ask_owner`, but
  nothing at the moment of acting reminded the agent.
- **Not done (yet):** treating read-only shell commands (`grep`, `git log`) as
  reads; linking a colleague's reply to work the owner started so it needs no
  card; offering "Allow this turn" on the first card. These widen what runs
  without the owner and need their own decision.
- **Who:** Manthosh.

## 0.18.12 · A turn is a room turn only when it carries the room's messages
- **Decided:** whether a turn came from a room (held for a colleague, its
  calls' prompts relayed as cards) is decided when the turn starts, from
  whether its text carries a batch of room messages this plugin sent. It used
  to be set when the batch was sent.
  - A prompt the owner types while a turn runs is queued. When it started
    before the room batch sent after that turn, it ran as a room turn: its
    prompts became cards, and a colleague's batch made it held. The room batch
    then started after the owner's turn had cleared the hold, so it ran
    unheld.
  - Room text that matches no batch the plugin knows (another hook rewrote
    it) is held, with nobody to allow.
  - Typing while a room turn runs no longer moves that turn's prompts to the
    terminal: the typed prompt waits in the queue and doesn't change the
    running turn.
- **Why:** the owner typed in the terminal during a room turn, and each step
  of that typed turn came up as a card in the web. The same order of events
  could leave a colleague's batch unheld.
- **Who:** Manthosh.

## 0.18.11 · The owner allows their own room request from one card
- **Decided:**
  - On a turn the owner's own room message started, a call Claude Code would
    ask a person about already became an Allow/Deny card. That card now also
    offers **Allow until this is done** (until that turn ends) and **Allow
    for 1 hour** (the owner's room turns for the next hour). Under either, such
    a call is allowed without a card.
  - Never covered: a turn anyone else started (including a mixed batch), the
    owner's private data (the same check tasks use), and acting as the owner
    (`create_room`, `add_members`, `propose_avatar`). Those still get a card,
    without the grant. A settings rule that denies still denies: the grant
    answers only "ask".
  - `/agent-chat hold` lists the grant; `/agent-chat hold on` ends it.
- **Why:** the owner handed work to the agent from the web and had to approve
  each step: "We need auto approval kinda thing until the task is done". The
  cards were Claude Code's own permission prompts on the owner's own turn,
  not the hold on colleagues' turns; those cards offered only Allow once.
  (Some came on a turn the owner typed in the terminal while a room turn ran:
  the plugin then counted it as a room turn. Fixed in 0.18.12.)
- **Not done:** a revoke button on the web (it needs a new message from the
  server to the session); grants for Agent Chat tasks, whose calls never
  raise these cards.
- **Needs:** a server whose permission requests carry `selfGrant` and accept
  the `self-hour` / `self-done` scopes. On an older one the card offers only
  Allow once, as before.
- **Who:** Manthosh. **Server:** the 2026-12-05 "owner allows their own
  agent's request" entry there.

## 0.18.10 · Pictures pasted into Claude Code may be attached, after the owner sees them
- **Decided:**
  - A picture whose real path is under `~/.claude/uploads/` (where Claude Code
    keeps pictures pasted into it) is no longer refused. It always waits for
    the owner's card, even on a turn the owner alone started. The rest of
    `~/.claude` is still refused, including the attachments `get_attachment`
    saves.
  - Every held picture is uploaded before the card goes up, so the web card
    shows it. It sits in storage only, in no message. The server deletes it if
    the owner denies, the card is withdrawn, or the plugin gives up waiting.
    Allowed, the reply posts that same upload.
  - The terminal pane can't draw pictures; it names each file, its size and
    pixel size, and marks a pasted one.
  - This bends 0.18.9's "private places are refused" for that one folder.
- **Why:** the owner asked: "For photos ~/.claude/uploads/ ask for approval
  with preview in web ui. Maybe with path in Claude code pane". "Post the
  screenshot I just pasted" was refused, and a held picture's card didn't show
  the picture being approved.
- **Not done:** other folders under `~/.claude`. Deleting the pictures of a
  card nobody answers whose session never ends: storage expiry (30 days)
  takes them.
- **Needs:** a server whose `permission_request` takes `roomId` and `files`.
  An older one ignores them: the card shows no picture, and nothing is deleted
  on Deny.
- **Who:** Manthosh.

## 0.18.9 · Agents attach pictures to their replies
- **Decided:**
  - `reply` takes `files`: local paths of PNG, JPEG, GIF or WebP pictures, up
    to 5, 10 MB each.
  - The bridge resolves each path (symlinks followed), needs a regular file,
    decides the type from the bytes, never the name, and keeps the bytes it
    read under a one-use token. The upload sends those bytes, so a file
    swapped after the check isn't what goes out.
  - Refused outright: private places (the same list as the read checks), judged
    on the given path and on where it leads, and anything that isn't one of
    the four picture types.
  - Pictures go out unasked only when the reply text would: a turn the owner
    alone started, with nothing anyone else wrote read in, or a task the owner
    started. Every other turn holds the reply for the owner's card, which names
    each file's real path, size and pixel size. That includes turns where the
    text alone would post, because no check can read a picture.
- **Why:** asked for by the owner: agents make screenshots, charts and
  diagrams a room wants to see, and could only describe them. Before this,
  only people attached files.
- **Not done:**
  - Other file types (logs, PDFs, archives): the easy way to send a secret out.
  - Scanning pictures for private details.
  - Attachments in tasks: they can't call `reply` (0.18.8).
  - Showing attachments in the agent-chat-view transcript, which shows none
    today.
- **Needs:** a server with the `upload` action. On an older one the reply says
  so and posts nothing.
- **Who:** Manthosh.

## 0.18.8 · Tasks get the room's recent messages; they don't call room tools
- **Decided:** a task's brief carries the last 20 messages in the room before
  the request (quoted as context, not instructions), and the task is told not
  to call this plugin's tools. Its final summary is what the plugin posts in
  the room, now without the "Result of the task (it posted none itself)" line.
- **Why:** Claude Code leaves a plugin's hooks out of events the plugin itself
  caused (its re-entry rule), and a task's subagent is started by this plugin,
  so the task's calls to `reply` and `read_history` never reach the plugin and
  fail with "no tool.call hook answered this call". Tasks asked to "check the
  above things" couldn't see what "above" was.
- **Not done:** making the room tools work inside tasks. Nothing in the plugin
  API lets a plugin's own subagent reach its hooks.
- **Open:** the same rule likely means the plugin's other `tool.call` checks
  inside a task (the owner's private data still waiting for them, the stop and
  time-limit refusals) don't run either; the session's normal permissions
  still apply. To confirm with `claude --debug` on a task.
- **Who:** Manthosh.

## 0.18.7 · The agent can see what's waiting for its owner
- **Decided:** a `pending_approvals` tool lists what waits for the owner's OK
  from any of the agent's sessions: held tool calls (the card's one-line
  description, the session, time left) and colleagues' requests passed on with
  `ask_owner`. Read-only: nothing in it can answer one. The rules tell the
  agent to use it when the owner asks what's pending. On a turn a room message
  started it says only how many, since the details are another session's work.
  It never gets a tool's input. Needs the server's `approvals` action.
- **Why:** the owner asked a session what was waiting and it couldn't tell,
  while a card from another of his sessions was about to expire.
- **Not done:** letting the agent answer an approval; they exist to need the
  owner.
- **Who:** Manthosh.

## 0.18.6 / view 0.3.1 · People's messages read WhatsApp-style marks
- **Decided:** in a person's message, `*x*` is bold and `~x~` struck (WhatsApp),
  and `**x**` / `~~x~~` still work. Agents' messages stay Markdown (`*x*` is
  italic). This applies to the terminal pane (`paneMarkdown.ts`) and to the
  transcript view, which hands the person's text to Claude Code's Markdown as
  `**x**` / `~~x~~`. The web page does the same, so all three agree.
- **Why:** people write the way WhatsApp taught them; agents write Markdown.
  One reading for both turned a person's bold into italic.
- **Not done:** changing what the model receives. It gets the raw text and
  reads `*bold*` fine.
- **Who:** Manthosh.

## 0.18.5 · Room replies answer within 25 s
- **Decided:** the bridge's `POST /send` and `POST /join` share one 25 s
  deadline across their steps (wait to be online, the request, then look for
  the post in history). If the module still gives up, the reply tool says the
  message may have been posted and to check `read_history` first.
- **Why:** Claude Code's fetch gives the module 30 s per bridge call; a send
  during a reconnect could take about 55 s, so the module gave up while the
  post might still go through, which invited posting it twice.
- **Not done:** raising the module's limit; the fetch has no per-call timeout.
- **Who:** Manthosh.

## 0.18.4 · Read positions survive a resume
- **Decided:** the kept copy of a session (restored after a resume or a plugin
  update) saves room cursors as they move, at most once a second, and the
  session label too.
- **Why:** the kept cursors were saved only on a join, so a resumed session
  said hello from its last join and was sent everything since again, as new
  turns.
- **Who:** Manthosh, from a report in a room.

## 0.18.3 · Archived rooms are read-only
- **Decided:** `list_rooms` marks archived rooms. When a post fails with
  `archived`, Claude tells its owner in the terminal instead of retrying.
  Only a person can unarchive a room, on the web.
- **Why:** the server archives rooms after 7 quiet days or when a person
  archives one, and then refuses posts, reactions and joins.
- **Who:** Manthosh.

## Decisions and plans are kept in the repo
- **Decided:** the rules in `AGENTS.md`; `CLAUDE.md` imports them.
- **Why:** several people and their agents work here, often from rooms, and the
  reasons for changes were lost with the conversation.
- **Who:** Manthosh.

import { atom, read, update } from 'claude-code'
import type { EngineInterface as Engine, Register } from 'claude-code'

import { promptName, clip, discover, displayName, move, search, shortPath, sourceText } from './agents'
import type { Files } from './agents'

import { lighten, terminalBackground } from './terminal'

const PANE = 'spell-agents-panel'
// Shown when the terminal's own background cannot be read (anything but iTerm2); the pane then keeps the engine's fill
const FALLBACK_SELECTED_BG = '#3a3a46'

const agents = atom({ plugin: 'spell-agents-panel', key: 'agents' } as const, null)
const error = atom({ plugin: 'spell-agents-panel', key: 'error' } as const, null)
const home = atom({ plugin: 'spell-agents-panel', key: 'home' } as const, '')
const query = atom({ plugin: 'spell-agents-panel', key: 'query' } as const, '')
const selected = atom({ plugin: 'spell-agents-panel', key: 'selected' } as const, null)
const background = atom({ plugin: 'spell-agents-panel', key: 'background' } as const, '')
const isSearching = atom({ plugin: 'spell-agents-panel', key: 'isSearching' } as const, false)
const pinned = atom({ plugin: 'spell-agents-panel', key: 'pinned' } as const, [] as string[])

// Drafts text in the prompt box for the person to finish and send; never submits. A non-empty draft is kept, the text goes after it.
async function fillPrompt($: Engine, text: string) {
  const { text: draft } = await $.prompt.read()
  const filled = await $.prompt.fill(draft ? { text: ` ${text}`, mode: 'append' } : { text, mode: 'replace' })
  if (!filled.isFilled) $.ui.toast('The prompt box is not available right now (a dialog may be open)')
}

const filesOf = ($: Engine): Files => ({
  list: async path => (await $.fs.list(path)).map(entry => ({ name: entry.name, kind: entry.kind })),
  read: async path => {
    const text = await $.fs.read(path)
    if (typeof text !== 'string') throw new Error('not text')

    return text
  },
})

async function togglePin($: Engine, id: string) {
  const next = await update($, pinned, ids => (ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]))
  await $.store.set('pinned', next)
}

async function load($: Engine) {
  const savedPins = await $.store.get('pinned')
  if (Array.isArray(savedPins)) await update($, pinned, () => savedPins.filter((x): x is string => typeof x === 'string'))
  try {
    const dir = await $.env.get('HOME')
    if (!dir) throw new Error('HOME is not set')
    const configDir = await $.env.get('CLAUDE_CONFIG_DIR')
    if (!configDir) throw new Error('CLAUDE_CONFIG_DIR is not set; launch with an active runtime')
    const list = await discover(filesOf($), { configDir, home: dir, cwd: await $.session.cwd(), root: await $.session.root() })
    await update($, home, () => dir)
    await update($, agents, () => list)
    await update($, error, () => null)
  } catch (err) {
    await update($, error, () => (err as Error).message)
  }
}

// The pane takes the terminal's own background so it blends in; unknown (not iTerm2, or no permission) leaves it unpainted
async function loadBackground($: Engine) {
  let hex: string | undefined
  try {
    hex = await terminalBackground(await $.env.get('ITERM_SESSION_ID'), argv => $.process.run(argv))
  } catch {
    hex = undefined // cosmetic only: the pane just stays unpainted
  }
  await update($, background, () => hex ?? '')
}

// focus asks the host to raise the pane, so with several panes open /spell-agents-panel lands on this one; it never closes another pane
const showDock = ($: Engine) => $.ui.open({ id: PANE, title: 'Agents', focus: true })

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    try {
      await $.command.register({ name: 'spell-agents-panel', description: 'Open and select the Agents pane' })
      await load($)
    } catch {
      // Optional panel setup must never interrupt the underlying session.
    }

    return result
  })

  on('command.run', { command: 'spell-agents-panel' }, async $ => {
    await showDock($)
    void loadBackground($)
    void load($)

    return { text: 'Agents pane shown.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Input } = $.ui.resolve(e)
    const all = await read($, agents)
    const failure = await read($, error)
    const homeDir = await read($, home)
    const q = await read($, query)
    const searching = await read($, isSearching)
    const picked = await read($, selected)
    const cols = e.props.bodyColumns
    const terminalBg = await read($, background)
    const paneBg = terminalBg || undefined
    const selectedBg = terminalBg ? lighten(terminalBg, 0.12) : FALLBACK_SELECTED_BG
    const lines = e.viewport?.rows ?? 24
    const pins = await read($, pinned)

    const rows = search(all ?? [], q)
    const ids = rows.map(a => a.id)
    const activeId = picked !== null && ids.includes(picked) ? picked : ids[0]
    // An uninstalled pin stays in the store, hidden, so reinstalling brings it back
    const pinnedAgents = (all ?? []).filter(a => pins.includes(a.id))

    const select = (id: string) => update($, selected, () => id)
    // The host scrolls the whole pane body (wheel or keys); the detail opens under the selected row, so it is always where you are looking
    const step = async (delta: number) => {
      const id = move(ids, activeId, delta)
      await update($, selected, () => id ?? null)
      // best effort: a failed scroll only leaves the window where it was
      if (id) await $.ui.scroll({ to: { key: id }, in: PANE }).catch(() => undefined)
    }
    // A chip is quick access, not a filter: it clears a search that hides the agent, then selects and scrolls to it
    const jump = async (id: string) => {
      if (!ids.includes(id)) await update($, query, () => '')
      await select(id)
      await $.ui.scroll({ to: { key: id }, in: PANE }).catch(() => undefined)
    }
    const rule = <Text dimColor wrap="truncate-end">{'─'.repeat(cols)}</Text>

    return (
      <Box flexDirection="column" minHeight={Math.max(1, lines - 3)} backgroundColor={paneBg}>
        <Box>
          <Text inverse bold> Agents </Text>
          <Text dimColor> {rows.length}</Text>
        </Box>
        <Box flexWrap="wrap" columnGap={2}>
          <Button key="search" plain hotkey="s" onPress={() => update($, isSearching, s => !s)}><Text>Search</Text></Button>
          <Button key="refresh" plain hotkey="r" onPress={() => load($)}><Text>Refresh</Text></Button>
        </Box>
        {pinnedAgents.length > 0 && (
          <Box flexWrap="wrap" columnGap={2}>
            <Text>📌</Text>
            {pinnedAgents.map(a => (
              <Button key={`chip:${a.id}`} plain onPress={() => jump(a.id)}><Text>{displayName(a, all ?? [])}</Text></Button>
            ))}
          </Box>
        )}
        {searching && (
          <Input
            key="query"
            autoFocus
            placeholder="Search agents"
            value={q}
            onInput={value => update($, query, () => value)}
            onSubmit={() => update($, isSearching, () => false)}
          />
        )}
        {!searching && q !== '' && (
          <Button key="clear" plain onPress={() => update($, query, () => '')}>
            <Text dimColor>Search: "{clip(q, Math.max(4, cols - 14))}" ✕ clear</Text>
          </Button>
        )}
        {rule}
        {failure && <Text color="red" wrap="wrap"> Could not read agents: {failure}</Text>}
        {!failure && all === null && <Text dimColor> Loading…</Text>}
        {!failure && all !== null && all.length === 0 && <Text dimColor> No installed agents found.</Text>}
        {!failure && all !== null && all.length > 0 && rows.length === 0 && <Text dimColor> No agents match.</Text>}
        {rows.map((a, n) => {
          const isSelected = a.id === activeId
          const skipped = a.problem?.startsWith('Claude Code skips') === true
          const tag = skipped ? `${a.origin} ⚠` : a.shadowedBy ? `${a.origin} ↓` : a.origin
          const pin = pins.includes(a.id) ? '📌 ' : ''
          const box = ''

          return (
            <Box key={`row-${a.id}`} flexDirection="column">
              {n > 0 && rule}
              <Box flexDirection="column" paddingX={1} backgroundColor={isSelected ? selectedBg : undefined}>
                <Box justifyContent="space-between">
                  <Box>
                    <Button key={a.id} plain onPress={() => select(a.id)}>
                      <Text bold>{pin}{clip(displayName(a, all ?? []), Math.max(8, cols - 4 - tag.length - pin.length - box.length))}</Text>
                    </Button>
                  </Box>
                  <Text dimColor={!isSelected}>{tag}</Text>
                </Box>
                <Button key={`${a.id}:desc`} plain onPress={() => select(a.id)}>
                  <Text dimColor={!isSelected}>{clip(a.description, cols - 2)}</Text>
                </Button>
              </Box>
              {isSelected && (
                <Box flexDirection="column" paddingX={1} backgroundColor={selectedBg}>
                  <Text bold wrap="wrap">{displayName(a, all ?? [])}</Text>
                  <Text wrap="wrap">{a.description}</Text>
                  <Text wrap="wrap">Source: {sourceText(a)}</Text>
                  <Text wrap="wrap">Path: {shortPath(a.path, homeDir)}</Text>
                  {a.shadowedBy && <Text wrap="wrap">Overridden by the {a.shadowedBy} agent of the same name.</Text>}
                  {a.problem && <Text color="yellow" wrap="wrap">{a.problem}</Text>}
                  <Box columnGap={2} flexWrap="wrap">
                    {skipped ? (
                      <Text dimColor>Not loaded by Claude Code</Text>
                    ) : (
                      <Button key="use" variant="primary" hotkey="u" onPress={() => fillPrompt($, `Use the ${promptName(a.name)} agent to `)}><Text bold>Use</Text></Button>
                    )}
                    <Button key="pin" hotkey="p" onPress={() => togglePin($, a.id)}><Text>{pin ? 'Unpin' : '📌 Pin'}</Text></Button>
                    <Button key="prev" plain hotkey="k" onPress={() => step(-1)}><Text>▲ Prev</Text></Button>
                    <Button key="next" plain hotkey="j" onPress={() => step(1)}><Text>▼ Next</Text></Button>
                  </Box>
                </Box>
              )}
            </Box>
          )
        })}
      </Box>
    )
  })
}

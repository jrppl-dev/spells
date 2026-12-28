import { atom, read, update } from 'claude-code'
import type { EngineInterface as Engine, Register } from 'claude-code'

import { promptName, clip, discover, displayName, move, search, sourceText } from './skills'
import type { Files } from './skills'

import { lighten, terminalBackground } from './terminal'

const PANE = 'spell-skills-panel'
// Shown when the terminal's own background cannot be read (anything but iTerm2); the pane then keeps the engine's fill
const FALLBACK_SELECTED_BG = '#3a3a46'

const skills = atom({ plugin: 'spell-skills-panel', key: 'skills' } as const, null)
const problem = atom({ plugin: 'spell-skills-panel', key: 'problem' } as const, null)
const query = atom({ plugin: 'spell-skills-panel', key: 'query' } as const, '')
const selected = atom({ plugin: 'spell-skills-panel', key: 'selected' } as const, null)
const background = atom({ plugin: 'spell-skills-panel', key: 'background' } as const, '')
const isSearching = atom({ plugin: 'spell-skills-panel', key: 'isSearching' } as const, false)
const pinned = atom({ plugin: 'spell-skills-panel', key: 'pinned' } as const, [] as string[])

// Drafts text in the prompt box for the person to review and send; never submits. A non-empty draft is kept, the text goes after it.
async function fillPrompt($: Engine, text: string) {
  const { text: draft } = await $.prompt.read()
  const filled = await $.prompt.fill(draft ? { text: ` ${text}`, mode: 'append' } : { text, mode: 'replace' })
  if (!filled.isFilled) $.ui.toast('The prompt box is not available right now (a dialog may be open)')
}

const filesOf = ($: Engine): Files => ({
  list: async path => (await $.fs.list(path)).map(entry => entry.name),
  read: async path => {
    const text = await $.fs.read(path)
    if (typeof text !== 'string') throw new Error('not text')

    return text
  },
})

async function load($: Engine) {
  try {
    const home = await $.env.get('HOME')
    if (!home) throw new Error('HOME is not set')
    const configDir = await $.env.get('CLAUDE_CONFIG_DIR')
    if (!configDir) throw new Error('CLAUDE_CONFIG_DIR is not set; launch with an active runtime')
    const list = await discover(filesOf($), { configDir, home, cwd: await $.session.cwd(), root: await $.session.root() })
    await update($, skills, () => list)
    await update($, problem, () => null)
  } catch (err) {
    await update($, problem, () => (err as Error).message)
  }
}

async function togglePin($: Engine, id: string) {
  const next = await update($, pinned, ids => (ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]))
  await $.store.set('pinned', next)
}

async function start($: Engine) {
  const savedPins = await $.store.get('pinned')
  if (Array.isArray(savedPins)) await update($, pinned, () => savedPins.filter((x): x is string => typeof x === 'string'))
  await load($)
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

// focus asks the host to raise the pane, so with several panes open /spell-skills-panel lands on this one; it never closes another pane
const showDock = ($: Engine) => $.ui.open({ id: PANE, title: 'Skills', focus: true })

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    try {
      await $.command.register({ name: 'spell-skills-panel', description: 'Open and select the Skills pane' })
      await start($)
    } catch {
      // Optional panel setup must never interrupt the underlying session.
    }

    return result
  })

  on('command.run', { command: 'spell-skills-panel' }, async $ => {
    await showDock($)
    void loadBackground($)
    void start($)

    return { text: 'Skills pane shown.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Input } = $.ui.resolve(e)
    const all = await read($, skills)
    const failure = await read($, problem)
    const q = await read($, query)
    const searching = await read($, isSearching)
    const picked = await read($, selected)
    const cols = e.props.bodyColumns
    const terminalBg = await read($, background)
    const paneBg = terminalBg || undefined
    const selectedBg = terminalBg ? lighten(terminalBg, 0.12) : FALLBACK_SELECTED_BG
    const lines = e.viewport?.rows ?? 24
    const pins = await read($, pinned)

    // An uninstalled pin stays in the store, hidden, so reinstalling brings it back
    const pinnedSkills = (all ?? []).filter(s => pins.includes(s.id))
    const rows = search(all ?? [], q)
    const ids = rows.map(s => s.id)
    const activeId = picked !== null && ids.includes(picked) ? picked : ids[0]
    const active = rows.find(s => s.id === activeId)

    const select = (id: string) => update($, selected, () => id)
    // The host scrolls the whole pane body (wheel or keys); the detail opens under the selected row, so it is always where you are looking
    const step = async (delta: number) => {
      const id = move(ids, activeId, delta)
      await update($, selected, () => id ?? null)
      // best effort: a failed scroll only leaves the window where it was
      if (id) await $.ui.scroll({ to: { key: id }, in: PANE }).catch(() => undefined)
    }
    // A chip is quick access, not a filter: it clears a search that hides the skill, then selects and scrolls to it
    const jump = async (id: string) => {
      if (!ids.includes(id)) await update($, query, () => '')
      await select(id)
      await $.ui.scroll({ to: { key: id }, in: PANE }).catch(() => undefined)
    }
    const openGithub = async () => {
      const url = active?.repo?.url
      if (!url) return
      try {
        await $.process.run(['open', url])
      } catch (err) {
        $.ui.toast(`Could not open ${url}: ${(err as Error).message}`)
      }
    }
    const rule = <Text dimColor wrap="truncate-end">{'─'.repeat(cols)}</Text>

    return (
      <Box flexDirection="column" minHeight={Math.max(1, lines - 3)} backgroundColor={paneBg}>
        <Box>
          <Text inverse bold> Skills </Text>
          <Text dimColor> {rows.length}</Text>
        </Box>
        <Box flexWrap="wrap" columnGap={2}>
          <Button key="search" plain hotkey="s" onPress={() => update($, isSearching, s => !s)}><Text>Search</Text></Button>
          <Button key="refresh" plain hotkey="r" onPress={() => start($)}><Text>Refresh</Text></Button>
        </Box>
        {pinnedSkills.length > 0 && (
          <Box flexWrap="wrap" columnGap={2}>
            <Text>📌</Text>
            {pinnedSkills.map(s => (
              <Button key={`chip:${s.id}`} plain onPress={() => jump(s.id)}><Text>{displayName(s, all ?? [])}</Text></Button>
            ))}
          </Box>
        )}
        {searching && (
          <Input
            key="query"
            autoFocus
            placeholder="Search skills"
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
        {failure && <Text color="red" wrap="wrap"> Could not read skills: {failure}</Text>}
        {!failure && all === null && <Text dimColor> Loading…</Text>}
        {!failure && all !== null && all.length === 0 && <Text dimColor> No installed skills found.</Text>}
        {!failure && all !== null && all.length > 0 && rows.length === 0 && <Text dimColor> No skills match.</Text>}
        {rows.map((s, n) => {
          const isSelected = s.id === activeId
          const tag = s.origin
          const pin = pins.includes(s.id) ? '📌 ' : ''
          const box = ''

          return (
            <Box key={`row-${s.id}`} flexDirection="column">
              {n > 0 && rule}
              <Box flexDirection="column" paddingX={1} backgroundColor={isSelected ? selectedBg : undefined}>
                <Box justifyContent="space-between">
                  <Box>
                    <Button key={s.id} plain onPress={() => select(s.id)}>
                      <Text bold>{pin}{clip(displayName(s, all ?? []), Math.max(8, cols - 4 - tag.length - pin.length - box.length))}</Text>
                    </Button>
                  </Box>
                  <Text dimColor={!isSelected}>{tag}</Text>
                </Box>
                <Button key={`${s.id}:desc`} plain onPress={() => select(s.id)}>
                  <Text dimColor={!isSelected}>{clip(s.description || 'No description', cols - 2)}</Text>
                </Button>
                <Box justifyContent="space-between">
                  <Button key={`${s.id}:src`} plain onPress={() => select(s.id)}>
                    <Text dimColor={!isSelected}>{s.repo ? `${s.repo.owner}/${s.repo.name}` : '—'}</Text>
                  </Button>
                  <Text dimColor={!isSelected}>{s.origin}</Text>
                </Box>
              </Box>
              {isSelected && (
                <Box flexDirection="column" paddingX={1} backgroundColor={selectedBg}>
                  <Text bold wrap="wrap">{displayName(s, all ?? [])}</Text>
                  <Text wrap="wrap">{s.description || 'No description'}</Text>
                  <Text wrap="wrap">Source: {sourceText(s)}</Text>
                  <Box columnGap={2} flexWrap="wrap">
                    <Button key="use" variant="primary" hotkey="u" onPress={() => fillPrompt($, `/${promptName(s.name)} `)}><Text bold>Use</Text></Button>
                    <Button key="pin" hotkey="p" onPress={() => togglePin($, s.id)}><Text>{pin ? 'Unpin' : '📌 Pin'}</Text></Button>
                    {s.repo ? (
                      <Button key="github" hotkey="g" onPress={openGithub}><Text>Open GitHub</Text></Button>
                    ) : (
                      <Text dimColor>No GitHub source</Text>
                    )}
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

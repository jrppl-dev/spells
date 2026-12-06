import type { Agent } from '../types'

// What discovery needs from the filesystem; the mod passes $.fs, tests pass a map
export type Files = {
  list: (path: string) => Promise<{ name: string; kind: 'file' | 'dir' | 'other' }[]>
  read: (path: string) => Promise<string>
}

export const NO_DESCRIPTION = 'No description provided'
const MAX_DEPTH = 6

// `broken` is set when the block opens but never closes; a file with no block at all just has no fields
export function parseFrontmatter(text: string): { name?: string; description?: string; hasBlock: boolean; broken: boolean } {
  if (!/^---\r?\n/.test(text)) return { hasBlock: false, broken: false }
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1]
  if (block === undefined) return { hasBlock: true, broken: true }
  const lines = block.split(/\r?\n/)
  const out: Record<string, string> = {}
  for (let i = 0; i < lines.length; i++) {
    const m = /^(name|description):\s*(.*)$/.exec(lines[i]!)
    if (!m) continue
    let value = m[2]!.trim()
    if (value === '' || /^[>|][+-]?$/.test(value)) {
      const parts: string[] = []
      while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1]!)) parts.push(lines[++i]!.trim())
      value = parts.join(' ')
    }
    out[m[1]!] = value.replace(/^(["'])([\s\S]*)\1$/, '$2').replace(/\\n/g, ' ')
  }

  return { name: out.name || undefined, description: out.description || undefined, hasBlock: true, broken: false }
}

async function readJson(files: Files, path: string): Promise<any> {
  try {
    return JSON.parse(await files.read(path))
  } catch {
    return null
  }
}

// Markdown files under `dir`, recursively, with the folders between `dir` and the file
async function markdownFiles(files: Files, dir: string, sub: string[] = []): Promise<{ path: string; sub: string[]; stem: string }[]> {
  if (sub.length > MAX_DEPTH) return []
  let entries: Awaited<ReturnType<Files['list']>>
  try {
    entries = await files.list(dir)
  } catch {
    return []
  }
  const found: { path: string; sub: string[]; stem: string }[] = []
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.kind === 'dir' || (entry.kind === 'other' && !/\.md$/i.test(entry.name))) {
      found.push(...(await markdownFiles(files, `${dir}/${entry.name}`, [...sub, entry.name])))
    } else if (/\.md$/i.test(entry.name)) {
      found.push({ path: `${dir}/${entry.name}`, sub, stem: entry.name.replace(/\.md$/i, '') })
    }
  }

  return found
}

// Frontmatter rules from the sub-agents docs: project and user agents need a valid name and a description or Claude Code skips the file;
// plugin agents without a name still load under the file name
function toAgent(text: string, file: { path: string; sub: string[]; stem: string }, origin: Agent['origin'], plugin?: string): Agent {
  const meta = parseFrontmatter(text)
  const problems: string[] = []
  if (meta.broken) problems.push('front matter is not closed')
  else if (!meta.hasBlock) problems.push('no front matter')
  if (origin !== 'plugin') {
    if (!meta.name) problems.push('no name')
    else if (meta.name.includes(':') || meta.name.startsWith('-') || meta.name.length > 256) problems.push('invalid name')
    if (!meta.description) problems.push('no description')
  }
  const base = meta.name && !problems.includes('invalid name') ? meta.name : file.stem
  const name = origin === 'plugin' ? [plugin?.split('@')[0] ?? 'plugin', ...file.sub, base].join(':') : base
  const skipped = origin !== 'plugin' && problems.length > 0

  return {
    id: `${origin}:${plugin ?? ''}:${file.path}`,
    name,
    description: meta.description ?? NO_DESCRIPTION,
    origin,
    plugin,
    path: file.path,
    problem: problems.length ? (skipped ? `Claude Code skips this file: ${problems.join(', ')}` : problems.join(', ')) : undefined,
  }
}

async function enabledPlugins(files: Files, where: { home: string; configDir: string; cwd: string; root: string }): Promise<Record<string, boolean> | null> {
  const layers = [`${where.configDir}/settings.json`]
  for (const base of new Set([where.root, where.cwd])) layers.push(`${base}/.claude/settings.json`, `${base}/.claude/settings.local.json`)
  let merged: Record<string, boolean> | null = null
  for (const layer of layers) {
    const found = (await readJson(files, layer))?.enabledPlugins
    if (found && typeof found === 'object') merged = { ...(merged as Record<string, boolean> | null ?? {}), ...found }
  }

  return merged
}

// Directories from `cwd` up to `root`, closest first: the docs scan every .claude/agents between them
export function projectDirs(cwd: string, root: string): string[] {
  const dirs: string[] = []
  root = root.replace(/\/+$/, '') || '/'
  const boundary = root === '/' ? '/' : `${root}/`
  let dir = cwd
  while (dir === root || dir.startsWith(boundary)) {
    dirs.push(dir)
    if (dir === root || !dir.includes('/')) break
    dir = dir.slice(0, dir.lastIndexOf('/')) || '/'
  }

  return dirs.length ? dirs : [cwd]
}

const rankOf = (a: Agent, order: Map<string, number>) => (a.origin === 'project' ? 0 : a.origin === 'user' ? 1 : 2) * 1000 + (order.get(a.id) ?? 0)

export async function discover(files: Files, where: { home: string; configDir: string; cwd: string; root: string }): Promise<Agent[]> {
  const found: Agent[] = []
  const order = new Map<string, number>()
  const add = async (file: { path: string; sub: string[]; stem: string }, origin: Agent['origin'], plugin?: string) => {
    let text: string
    try {
      text = await files.read(file.path)
    } catch {
      found.push({ id: `${origin}:${plugin ?? ''}:${file.path}`, name: file.stem, description: NO_DESCRIPTION, origin, plugin, path: file.path, problem: 'file could not be read' })
      return
    }
    const agent = toAgent(text, file, origin, plugin)
    if (!order.has(agent.id)) order.set(agent.id, order.size)
    found.push(agent)
  }

  for (const dir of projectDirs(where.cwd, where.root)) {
    for (const file of await markdownFiles(files, `${dir}/.claude/agents`)) await add(file, 'project')
  }
  for (const file of await markdownFiles(files, `${where.configDir}/agents`)) await add(file, 'user')

  const installed = await readJson(files, `${where.configDir}/plugins/installed_plugins.json`)
  const enabled = await enabledPlugins(files, where)
  for (const [id, installs] of Object.entries<any>(installed?.plugins ?? {})) {
    if (enabled && enabled[id] !== true) continue
    for (const install of Array.isArray(installs) ? installs : []) {
      if (typeof install?.installPath !== 'string') continue
      for (const file of await markdownFiles(files, `${install.installPath}/agents`)) await add(file, 'plugin', id)
    }
  }

  // The runtime keeps one agent per name: project (closest folder first), then user, then plugin; skipped files never win
  const winners = new Map<string, Agent>()
  for (const agent of [...found].sort((a, b) => rankOf(a, order) - rankOf(b, order))) {
    const key = agent.name.toLowerCase()
    const skipped = agent.origin !== 'plugin' && agent.problem?.startsWith('Claude Code skips')
    if (!skipped && !winners.has(key)) winners.set(key, agent)
  }
  for (const agent of found) {
    const winner = winners.get(agent.name.toLowerCase())
    if (winner && winner.id !== agent.id) agent.shadowedBy = sourceLabel(winner)
  }

  return found.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id))
}

export const sourceLabel = (a: Agent) => (a.origin === 'plugin' ? (a.plugin ?? 'plugin') : a.origin)

// Shows the source next to a name that more than one agent file carries
export function displayName(agent: Agent, all: readonly Agent[]): string {
  const clash = all.some(o => o.id !== agent.id && o.name.toLowerCase() === agent.name.toLowerCase())

  return clash ? `${agent.name} (${sourceLabel(agent)})` : agent.name
}

export const sourceText = (a: Agent) =>
  a.origin === 'plugin' ? `plugin ${a.plugin}` : a.origin === 'user' ? 'user agent' : 'project agent'



export const shortPath = (path: string, home: string) => (home && path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path)

export function search(agents: readonly Agent[], query: string): Agent[] {
  const q = query.trim().toLowerCase()

  return q ? agents.filter(a => [a.name, a.description].some(f => f.toLowerCase().includes(q))) : [...agents]
}

export const clip = (text: string, max: number) =>
  max < 2 ? text.slice(0, Math.max(max, 0)) : text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`

export function move(ids: readonly string[], current: string | undefined, delta: number): string | undefined {
  if (ids.length === 0) return undefined
  const at = current === undefined ? -1 : ids.indexOf(current)

  return ids[Math.min(Math.max(at < 0 ? 0 : at + delta, 0), ids.length - 1)]
}

// Frontmatter names are untrusted; a draft must stay one bounded line.
export const promptName = (name: string) => clip(name.replace(/[\r\n\u2028\u2029]+/g, ' '), 80)

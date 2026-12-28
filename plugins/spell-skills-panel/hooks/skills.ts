import type { Repo, Skill } from '../types'

// What discovery needs from the filesystem; the mod passes $.fs, tests pass a map
export type Files = {
  list: (path: string) => Promise<string[]>
  read: (path: string) => Promise<string>
}

const SLUG = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/

export function repoFromSlug(owner: string, name: string): Repo | null {
  const repo = name.replace(/\.git$/, '')
  if (!SLUG.test(owner) || !SLUG.test(repo)) return null

  return { owner, name: repo, url: `https://github.com/${owner}/${repo}` }
}

// Only github.com spellings count; anything else, or a name that merely looks like a repo, is not a source
export function repoFromUrl(value: unknown): Repo | null {
  const text = typeof value === 'string' ? value : (value as { url?: unknown } | null)?.url
  if (typeof text !== 'string') return null
  const match =
    /^(?:git\+)?https?:\/\/(?:www\.)?github\.com\/([^/\s]+)\/([^/\s#?]+)/.exec(text.trim()) ??
    /^git@github\.com:([^/\s]+)\/([^/\s#?]+)/.exec(text.trim()) ??
    /^github:([^/\s]+)\/([^/\s#?]+)/.exec(text.trim())

  return match ? repoFromSlug(match[1]!, match[2]!) : null
}

export function parseFrontmatter(text: string): { name?: string; description?: string } {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1]
  if (!block) return {}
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
    out[m[1]!] = value.replace(/^(["'])([\s\S]*)\1$/, '$2')
  }

  return out
}

async function readJson(files: Files, path: string): Promise<any> {
  try {
    return JSON.parse(await files.read(path))
  } catch {
    return null
  }
}

async function skillsIn(files: Files, dir: string): Promise<{ name: string; description: string }[]> {
  let entries: string[]
  try {
    entries = await files.list(dir)
  } catch {
    return []
  }
  const found: { name: string; description: string }[] = []
  for (const entry of entries) {
    try {
      const meta = parseFrontmatter(await files.read(`${dir}/${entry}/SKILL.md`))
      found.push({ name: meta.name || entry, description: meta.description ?? '' })
    } catch {
      // not a skill folder (a stray file, or no SKILL.md)
    }
  }

  return found
}

async function pluginRepo(files: Files, installPath: string, marketplace: string | undefined, known: any): Promise<Repo | null> {
  const manifest = await readJson(files, `${installPath}/.claude-plugin/plugin.json`)
  const own = repoFromUrl(manifest?.repository) ?? repoFromUrl(manifest?.homepage)
  if (own) return own
  const source = marketplace ? known?.[marketplace]?.source : undefined
  if (source?.source === 'github' && typeof source.repo === 'string') {
    const [owner, name, ...rest] = source.repo.split('/')
    return rest.length === 0 && name ? repoFromSlug(owner, name) : null
  }

  return repoFromUrl(source?.url)
}

// Later layers win (user < project < local), as in Claude Code's settings precedence; null when no layer says anything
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

export async function discover(files: Files, where: { home: string; configDir: string; cwd: string; root: string }): Promise<Skill[]> {
  const skills: Skill[] = []
  const seen = new Set<string>()
  const add = (skill: Omit<Skill, 'id'>, dir: string) => {
    const id = `${skill.origin}:${skill.plugin ?? ''}:${dir}`
    if (!seen.has(id)) {
      seen.add(id)
      skills.push({ ...skill, id })
    }
  }

  for (const base of new Set([where.cwd, where.root])) {
    for (const s of await skillsIn(files, `${base}/.claude/skills`)) {
      add({ ...s, origin: 'project', repo: null }, `${base}/${s.name}`)
    }
  }
  for (const s of await skillsIn(files, `${where.configDir}/skills`)) {
    add({ ...s, origin: 'user', repo: null }, `${where.configDir}/skills/${s.name}`)
  }

  const installed = await readJson(files, `${where.configDir}/plugins/installed_plugins.json`)
  const known = await readJson(files, `${where.configDir}/plugins/known_marketplaces.json`)
  const enabled = await enabledPlugins(files, where)
  for (const [id, installs] of Object.entries<any>(installed?.plugins ?? {})) {
    // With no settings to consult every installed plugin counts; otherwise only the ones switched on
    if (enabled && enabled[id] !== true) continue
    const [plugin, marketplace] = id.split('@')
    for (const install of Array.isArray(installs) ? installs : []) {
      if (typeof install?.installPath !== 'string') continue
      const repo = await pluginRepo(files, install.installPath, marketplace, known)
      for (const s of await skillsIn(files, `${install.installPath}/skills`)) {
        add({ name: `${plugin}:${s.name}`, description: s.description, origin: 'plugin', plugin: id, repo }, `${install.installPath}/${s.name}`)
      }
    }
  }

  return skills.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id))
}

const sourceLabel = (s: Skill) => (s.origin === 'plugin' ? (s.plugin ?? 'plugin') : s.origin)

// Shows the source next to a name that more than one installed skill carries
export function displayName(skill: Skill, all: readonly Skill[]): string {
  const clash = all.some(o => o.id !== skill.id && o.name.toLowerCase() === skill.name.toLowerCase())

  return clash ? `${skill.name} (${sourceLabel(skill)})` : skill.name
}

export const sourceText = (s: Skill) =>
  s.origin === 'plugin' ? `plugin ${s.plugin}` : s.origin === 'user' ? 'user skill ($CLAUDE_CONFIG_DIR/skills)' : 'project skill (.claude/skills)'

export function search(skills: readonly Skill[], query: string): Skill[] {
  const q = query.trim().toLowerCase()

  return q
    ? skills.filter(s => [s.name, s.description, s.plugin ?? '', s.repo ? `${s.repo.owner}/${s.repo.name}` : ''].some(f => f.toLowerCase().includes(q)))
    : [...skills]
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

import type { LoadedFile } from '../types'


export type TreeEntry = { parts: string[]; label: string }
type Folder = Map<string, Folder | string>

export const count = (n: number) => n.toLocaleString('en-US')

export function displayParts(path: string, home: string): string[] {
  const inHome = home !== '' && (path === home || path.startsWith(`${home}/`))
  const rest = inHome ? path.slice(home.length) : path

  return [inHome ? '~' : '/', ...rest.split('/').filter(Boolean)]
}

// Paths drawn as one directory tree: folders end in `/`, each file carries its label
export function drawTree(entries: TreeEntry[]): string[] {
  const root: Folder = new Map()
  for (const { parts, label } of entries) {
    let node = root
    for (const folder of parts.slice(0, -1)) {
      const name = folder.endsWith('/') ? folder : `${folder}/`
      const child = node.get(name)
      const next = child instanceof Map ? child : new Map<string, Folder | string>()
      node.set(name, next)
      node = next
    }
    node.set(parts.at(-1) ?? '', label)
  }
  const lines: string[] = []
  const walk = (node: Folder, prefix: string) => {
    const items = [...node.entries()]
    items.forEach(([name, value], index) => {
      const isLast = index === items.length - 1
      const branch = isLast ? '└── ' : '├── '
      if (value instanceof Map) {
        lines.push(`${prefix}${branch}${name}`)
        walk(value, prefix + (isLast ? '    ' : '│   '))
      } else {
        lines.push(`${prefix}${branch}${name}  (${value})`)
      }
    })
  }
  walk(root, '')

  return lines
}

// The first report of a path wins: the session-start list knows the file's tier, a later event only adds new files
export function mergeFiles(known: LoadedFile[], found: LoadedFile[]): LoadedFile[] {
  const paths = new Set(known.map(file => file.path))

  return [...known, ...found.filter(file => !paths.has(file.path))]
}

export function fileLabel(file: LoadedFile): string {
  const parts = [file.chars === undefined ? null : `${count(file.chars)} chars`, file.kind, file.reason === 'session start' ? null : file.reason]
  if (file.parent) parts.push(`@import from ${file.parent.split('/').pop()}`)

  return parts.filter(Boolean).join(', ')
}

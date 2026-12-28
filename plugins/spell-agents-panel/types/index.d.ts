export type Agent = {
  id: string
  name: string
  description: string
  origin: 'project' | 'user' | 'plugin'
  plugin?: string
  path: string
  // Why Claude Code would not load this file, or why the panel could not read it fully
  problem?: string
  // The source of the same-named agent that wins over this one
  shadowedBy?: string
}

declare module 'claude-code' {
  interface PluginState {
    'spell-agents-panel': {
      agents: Agent[] | null
      error: string | null
      home: string
      query: string
      selected: string | null
      isSearching: boolean
      background: string
      pinned: string[]
    }
  }
}

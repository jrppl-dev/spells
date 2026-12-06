// An instruction file Claude Code loaded itself (CLAUDE.md chain, rules, @imports), as its own events report it
export type LoadedFile = { path: string; kind: string; reason: string; parent?: string; chars?: number }



// Only metadata from a settings hook result; its text is never retained.
export type HookOutput = { event: string; chars: number }

// One thing that entered the model's context with a prompt, measured as sent
export type Item = { kind: string; name: string; origin: string; chars: number; isDropped?: boolean }

export type SystemSection = { id: string; scope: string; chars: number }
export type SystemPrompt = { model: string; outputStyle: string; tools: number; sections: SystemSection[]; signature: string }

export type Usage = { tokens: number | null; window: number; percent: number | null }

// index 0 is the session start; each prompt the person sends opens the next one
export type PromptRecord = { index: number; items: Item[]; hookOutputs: HookOutput[]; system: SystemPrompt | null; usage: Usage | null }

export type TokenRow = { group: string; name: string; tokens: number }
export type Breakdown = { index: number; total: number; max: number; categories: TokenRow[]; items: TokenRow[] }

declare module 'claude-code' {
  interface PluginState {
    'spell-instructions-panel': {
      isOn: boolean
      records: PromptRecord[]
      viewing: number | null
      lastSystem: SystemPrompt | null
      files: LoadedFile[]
      breakdown: Breakdown | null
    }
  }
}

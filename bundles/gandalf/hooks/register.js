// Claude Code loads one module per plugin, so this one starts the others
import { register as registerProfileSwitch } from '../profile-switch/register.js'
import { register as registerStatusLine } from '../statusline/register.js'

export function register(on) {
  registerStatusLine(on)
  registerProfileSwitch(on)
}

#!/usr/bin/env bash
# Shows the spell welcome banner once per machine, then stays silent. Delete the marker file to see it again.
set -euo pipefail
dir=${CLAUDE_PLUGIN_DATA:-${CLAUDE_CONFIG_DIR:-$HOME/.claude}/plugins/data/spell}
marker=$dir/banner-shown
[ -e "$marker" ] && exit 0
mkdir -p "$dir" && : >"$marker"
banner=$(cat <<'ART'
          .
         /_\
        /___\       spell
       /_____\      Skills for Claude Code and Codex
        (o o)
     .-./|=|\.-.    "A wizard is never late, nor is he early."
    /  /  |  \  \
   (  (  /_\  )  )  /spell:standards  /spell:code-review  /spell:handoff
    \__\_/___\_/__/
        |||||
ART
)
jq -n --arg m "$banner" '{systemMessage: $m}'

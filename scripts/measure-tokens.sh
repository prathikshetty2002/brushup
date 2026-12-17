#!/usr/bin/env bash
# Measures what Claude Code spends on small UI tweaks, for the token figures in the guide and src/core/savings.ts.
# Each run is a fresh `claude -p` session on a throwaway copy of examples/haveli. Uses your Claude account.
# Usage: scripts/measure-tokens.sh [extra claude flags, e.g. --strict-mcp-config --disable-slash-commands]
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
tasks=(
  'In this site, change the hero button text "See the rooms" to "Choose your room".'
  'Make the hero headline one size smaller.'
  'Add a bit more space between the room cards.'
)
for i in "${!tasks[@]}"; do
  dir="$work/run$i"
  rsync -a --exclude node_modules --exclude .brushup "$root/examples/haveli/" "$dir/"
  (cd "$dir" && git init -q && git add -A && git -c user.name=m -c user.email=m@m commit -qm start)
  (cd "$dir" && claude -p "${tasks[$i]}" --output-format json --permission-mode acceptEdits "$@") > "$work/run$i.json"
  node -e '
    const d = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")), u = d.usage;
    const total = u.input_tokens + u.cache_creation_input_tokens + u.cache_read_input_tokens + u.output_tokens;
    console.log(`${process.argv[2]}\n  ${total.toLocaleString("en")} tokens over ${d.num_turns} requests ($${d.total_cost_usd.toFixed(2)})`);
  ' "$work/run$i.json" "${tasks[$i]}"
  (cd "$dir" && git diff --stat | tail -1)
done

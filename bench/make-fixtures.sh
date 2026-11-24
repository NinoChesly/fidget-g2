#!/usr/bin/env bash
# Writes one WAV per bench line with macOS's own voice (and a second, <id>-q.wav, of a run-on line's question alone): PCM, 16 kHz, 16-bit little-endian, mono.
# The bench types its world lines; their WAVs are for the simulator's scripts, which speak one during a hold.
# A WAV that already exists is kept, so adding a line adds one file. Pass --force to write them all again.
# Needs macOS (say) and Node 22.18 or later (it reads lines.ts directly).
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
out="$here/fixtures"
force=0
[[ "${1:-}" == "--force" ]] && force=1

command -v say >/dev/null || { echo "make-fixtures: needs macOS's say command" >&2; exit 1; }
mkdir -p "$out"

made=0
while IFS=$'\t' read -r id line; do
  [[ -z "$id" ]] && continue
  file="$out/$id.wav"
  if [[ $force -eq 1 || ! -f "$file" ]]; then
    say -v Samantha --data-format=LEI16@16000 -o "$file" "$line"
    made=$((made + 1))
  fi
done < <(node --input-type=module -e "
  const { LINES, NAMED, RUN_ON, THINKING, WORLD_LINES } = await import(process.argv[1]);
  for (const l of [...LINES, ...NAMED, ...THINKING, ...WORLD_LINES]) console.log(l.id + '\t' + l.say);
  for (const l of RUN_ON) console.log(l.id + '\t' + l.say + '\n' + l.id + '-q\t' + l.question);
" "$here/lines.ts")

echo "make-fixtures: wrote $made, $(ls "$out" | grep -c '\.wav$') in $out"

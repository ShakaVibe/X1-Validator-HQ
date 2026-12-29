#!/usr/bin/env bash
# Runs scripts/check-published-data.js in the two workflows that publish data, and makes sure that
# nothing unchecked can be published (audit 2026-12-28).
#
#   bash scripts/run-data-check.sh scores
#   bash scripts/run-data-check.sh terminal delegation rewards
#
# The check ends with 0 (all files fine) or 1 (at least one file held back; the check has already
# put it back to the published version). Anything else means the check itself did not finish:
# exit 2, a crash while loading (Node also exits with 1 for that!), out of memory, killed. In that
# case EVERY file this run could publish goes back to the published version.
#
# Writes publish=yes|no to $GITHUB_OUTPUT; the commit step runs only on "yes". If this step is
# killed before it gets there, there is no output at all and the commit step does not run either.
# Exit code: 0 = fine, 1 = held back, 2 = the check did not finish. Both 1 and 2 fail the run.
set -u
cd "$(dirname "$0")/.." || exit 2

files=()
for name in "$@"; do
  case "$name" in
    scores)     files+=(data/scores.json data/history.json) ;;
    terminal)   files+=(data/terminal.json) ;;
    delegation) files+=(data/delegation.json) ;;
    rewards)    files+=(data/rewards.json) ;;
    *) echo "::error::run-data-check.sh: unknown file name '$name'"; exit 2 ;;
  esac
done
[ "${#files[@]}" -gt 0 ] || { echo "usage: run-data-check.sh scores|terminal|delegation|rewards ..." >&2; exit 2; }

publish() { if [ -n "${GITHUB_OUTPUT:-}" ]; then echo "publish=$1" >> "$GITHUB_OUTPUT"; fi; }

# The check writes its result here as its very last act. Exit code 1 without it is a crash.
result=$(mktemp) || exit 2
GATE_RESULT="$result" node scripts/check-published-data.js "$@"
code=$?
finished=$(cat "$result" 2>/dev/null); rm -f "$result"

# A published file that is gone now means putting it back failed; committing would delete it.
missing=""
for f in "${files[@]}"; do
  if [ ! -f "$f" ] && git cat-file -e "HEAD:$f" 2>/dev/null; then missing="$missing $f"; fi
done

if { [ "$code" -eq 0 ] || [ "$code" -eq 1 ]; } && [ "$finished" = "$code" ] && [ -z "$missing" ]; then
  publish yes
  exit "$code"
fi

publish no
for f in "${files[@]}"; do
  if git cat-file -e "HEAD:$f" 2>/dev/null; then
    git checkout HEAD -- "$f" || rm -f -- "$f"
  else
    rm -f -- "$f"          # never published before
  fi
done
msg="The data check itself did not finish (exit code $code), so nothing from this run was published. Put back: ${files[*]}"
echo "::error::$msg"
for report in "${GATE_REPORT:-}" "${GITHUB_STEP_SUMMARY:-}"; do
  if [ -n "$report" ]; then printf '%s\n\n' "$msg" >> "$report" || true; fi
done
exit 2

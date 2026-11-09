#!/bin/zsh
# Automated implementation loop: planner -> writer -> reviewer.
# Agents never run git; the human reviews and commits.

set -uo pipefail

REPO_ROOT=${0:A:h:h}
CURRENT_PLAN=docs/plans/current.md
ARCHIVE_DIR=docs/plans/archive

PLANNER_MODEL=${PLANNER_MODEL:-zai/glm-5.3}
WRITER_MODEL=${WRITER_MODEL:-deepseek/deepseek-flash}
REVIEWER_MODEL=${REVIEWER_MODEL:-zai/glm-5.3}

MAX_CYCLES=${MAX_CYCLES:-10}
MAX_FIX_ROUNDS=${MAX_FIX_ROUNDS:-3}
MAX_STALL=${MAX_STALL:-2}

log() { print -u2 -- "[dev-loop] $*" }

# Runs one agent, captures its text reply on stdout, and streams one
# progress line per tool call to stderr so the loop is observable live.
agent_text() { # agent model title prompt -> assistant text
  local agent=$1 model=$2 title=$3 prompt=$4
  opencode run --agent "$agent" --model "$model" --auto --format json \
    --title "$title" "$prompt" |
    jq -r 'def tool_arg:
      (.part.state.input // {}) as $in |
      (if ($in | type) == "object"
       then ($in.path // $in.command // $in.pattern // $in.query // "")
       else ($in | tostring) end) |
      if length > 100 then .[0:97] + "..." else . end;
      if .type == "text" then .part.text
      elif .type == "tool_use" then ("  → \(.part.tool) \(tool_arg)" | stderr | empty)
      else empty end'
}

unchecked_count() {
  local count
  count=$(grep -c '^- \[ \]' "$CURRENT_PLAN" 2>/dev/null) || count=0
  print -- "$count"
}

if ! command -v jq >/dev/null; then
  log "jq is required (brew install jq)"
  exit 1
fi

cd "$REPO_ROOT" || exit 1
mkdir -p "$ARCHIVE_DIR"

cycle=0
fix_rounds=0

while ((cycle < MAX_CYCLES)); do
  # Start a new plan when the current one is finished or missing.
  if [[ ! -f $CURRENT_PLAN ]] || (( $(unchecked_count) == 0 )); then
    if [[ -f $CURRENT_PLAN ]]; then
      mv "$CURRENT_PLAN" "$ARCHIVE_DIR/$(date +%Y%m%d-%H%M%S).md"
      log "plan complete, archived"
    fi

    log "planner: planning next roadmap item"
    planner_reply=$(agent_text planner "$PLANNER_MODEL" "dev-loop: plan" \
      "Plan the next roadmap item into $CURRENT_PLAN.") || {
      log "planner run failed"
      exit 1
    }
    print -- "$planner_reply"

    if print -r -- "$planner_reply" | grep -q 'PLAN: DONE'; then
      log "roadmap complete"
      exit 0
    fi
    if print -r -- "$planner_reply" | grep -q '^BLOCKED:'; then
      log "planner blocked, stopping for human"
      exit 1
    fi
    if (( $(unchecked_count) == 0 )); then
      log "planner wrote no steps, stopping for human"
      exit 1
    fi
  fi

  ((cycle += 1))

  log "cycle $cycle: implementing plan (writer)"

  # Writer runs one plan step at a time until the whole plan is implemented.
  stall=0
  step=0
  while (( $(unchecked_count) > 0 )); do
    ((step += 1))
    steps_before=$(unchecked_count)
    writer_reply=$(agent_text writer "$WRITER_MODEL" \
      "dev-loop: write #$cycle.$step" \
      "Implement the first unchecked step of $CURRENT_PLAN.") || {
      log "writer run failed"
      exit 1
    }
    print -- "$writer_reply"

    if print -r -- "$writer_reply" | grep -q '^BLOCKED:'; then
      log "writer blocked, stopping for human"
      exit 1
    fi

    if (( $(unchecked_count) >= steps_before )); then
      ((stall += 1))
      if ((stall >= MAX_STALL)); then
        log "writer made no progress for $stall runs, stopping for human"
        exit 1
      fi
      log "warning: step count unchanged at $steps_before (stall $stall/$MAX_STALL)"
    else
      stall=0
    fi
  done

  # Review only after the plan is fully implemented: one plan = one roadmap item.
  log "cycle $cycle: plan complete, reviewing"

  while true; do
    log "cycle $cycle: reviewer"
    review=$(agent_text reviewer "$REVIEWER_MODEL" "dev-loop: review #$cycle" \
      "Review the completed plan in $CURRENT_PLAN.") || {
      log "reviewer run failed"
      exit 1
    }
    print -- "$review"

    if print -r -- "$review" | grep -q 'VERDICT: NEEDS_HUMAN'; then
      log "reviewer requests a human decision, stopping"
      exit 1
    fi
    if print -r -- "$review" | grep -q 'VERDICT: FIX'; then
      ((fix_rounds += 1))
      if ((fix_rounds > MAX_FIX_ROUNDS)); then
        log "too many fix rounds, stopping for human"
        exit 1
      fi
      log "cycle $cycle: writer fixes review findings (round $fix_rounds)"
      writer_reply=$(agent_text writer "$WRITER_MODEL" "dev-loop: fix #$cycle" \
        "Fix the reviewer findings below. Do not start a new plan step.

$review") || {
        log "writer fix run failed"
        exit 1
      }
      print -- "$writer_reply"
      continue
    fi
    if print -r -- "$review" | grep -q 'VERDICT: CONTINUE'; then
      fix_rounds=0
      break
    fi
    log "reviewer gave no verdict, stopping for human"
    exit 1
  done
done

if [[ -f $CURRENT_PLAN ]] && (( $(unchecked_count) == 0 )); then
  log "plan complete, re-run to continue with the next roadmap item"
else
  log "reached MAX_CYCLES=$MAX_CYCLES, stopping"
fi

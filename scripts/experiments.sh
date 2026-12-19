#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
prefix=${1:-run}
case "$prefix" in ""|*[!A-Za-z0-9]*) exit 2 ;; esac
out=experiments/results/$prefix-resources.tsv
test ! -e "$out"
db=$(docker compose ps -q db)
test -n "$db"
sample() {
  while true; do
    ids=$(docker ps -q --filter label=com.docker.compose.project=querylens-phase0)
    if [ -n "$ids" ]; then
      stamp=$(date -u +%FT%TZ)
      docker stats --no-stream --format '{{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.BlockIO}}' $ids |
        awk -v t="$stamp" '{print t "\t" $0}'
    fi
    sleep 1
  done
}
disk() { docker compose exec -T db du -sk /var/lib/postgresql/data; }
disk > "$out"
sample >> "$out" &
sampler=$!
trap 'kill "$sampler" 2>/dev/null || true' EXIT
for session in 1 2 3; do
  scripts/lab -m feasibility.run_experiments "$prefix$session"
done
kill "$sampler" 2>/dev/null || true
wait "$sampler" 2>/dev/null || true
trap - EXIT
disk >> "$out"

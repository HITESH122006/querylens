#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
for scale in small standard; do
  scripts/lab -m feasibility.datasets.generator "$scale" --verify > ".lab/$scale.json"
  cp ".lab/$scale.json" "experiments/results/$scale.json"
done

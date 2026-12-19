#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
umask 077
mkdir -p .lab experiments/results
for role in admin reader; do
  if [ ! -s ".lab/$role" ]; then openssl rand -hex 32 > ".lab/$role"; fi
done
docker compose build tools
docker compose up -d --wait db

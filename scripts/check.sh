#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
scripts/setup.sh
scripts/lab -m pytest -v -m 'not integration'
scripts/datasets.sh
docker compose run --rm -T reader -c 'from pathlib import Path
from feasibility.database import reader
assert not Path("/run/secrets/admin").exists()
with reader("baseline") as conn:
    assert conn.execute("SELECT count(*) FROM shop.orders").fetchone() == (100000,)'
scripts/lab -m pytest -v -s -m integration

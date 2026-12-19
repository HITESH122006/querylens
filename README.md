# QueryLens

Phase 0 establishes the feasibility of a local PostgreSQL query analysis and benchmarking lab. It contains Python experiments, synthetic data and recorded ARM64 measurements. There is no web service, hosted SQL execution or frontend.

## Run locally

Use Docker with Compose v2 or newer, a POSIX shell and OpenSSL. The pinned containers supply Python, PostgreSQL and all Python packages. Start Docker Desktop and run from the repository root.

```sh
scripts/check.sh
scripts/experiments.sh local
scripts/lab -m feasibility.audit local
```

The check builds the tools, creates private credentials, starts PostgreSQL, runs unit tests, independently regenerates both scales twice and runs integration tests on standard data. Experiments add three separate sessions. Use a fresh alphanumeric prefix for each batch. Only the private QueryLens databases are rebuilt. Do not run the reset and experiment commands concurrently.

Inspect the committed evidence without taking new measurements after setup.

```sh
scripts/setup.sh
scripts/lab -m feasibility.audit verified
```

Stop with `docker compose stop db`. To delete only this project's disposable lab volumes and containers use `docker compose down --volumes`. The next check recreates them. Credentials in `.lab/` stay local. No ports, remote data sources, API keys or host Python changes are required.

## Guide

- [Scope and SQL subset](REQUIREMENTS.md) and [architecture and trust boundaries](ARCHITECTURE.md)
- [Benchmark protocol and all outcomes](BENCHMARKS.md) and [verification commands](TESTING.md)
- [Decisions and licenses](DECISIONS.md) and [development record](DEVELOPMENT_LOG.md)
- [Gate evidence and handoff](HANDOFF.md) and [roadmap](ROADMAP.md)

The repository is MIT licensed. See [LICENSE](LICENSE) for the terms.

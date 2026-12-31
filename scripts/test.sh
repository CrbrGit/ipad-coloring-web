#!/usr/bin/env bash
# Runs all tests, or only the suites named: treatment, rules, play, lines, library, offline, container. Everything runs in Docker, without network.
# Only the suite live, which has to be named, uses the internet: it takes the pictures from GitHub like the real app.
# The browser tests want 2 GB of memory (MEMORY) or more, so GitHub runs them all at each push. Once, with network: scripts/test.sh prepare
set -euo pipefail
cd "$(dirname "$0")/.."
IMAGE=mcr.microsoft.com/playwright:v1.56.1-noble
as_me=(--rm --init -u "$(id -u):$(id -g)" -e HOME=/tmp)
if [ "${1:-}" = prepare ]; then
  mkdir -p .work/pw
  docker run "${as_me[@]}" -e PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 -v "$PWD/.work/pw:/pw" -w /pw "$IMAGE" sh -c 'npm init -y >/dev/null; npm i --no-fund --no-audit playwright@1.56.1'
  scripts/pack.sh
  exec docker build -t coloring-library .work/library
fi
python3 scripts/stamp.py --check
[ $# -gt 0 ] || set -- treatment rules container offline library lines play
mkdir -p shots
for suite in "$@"; do
  echo "== $suite"
  if [ "$suite" = container ]; then
    scripts/pack.sh
    docker build -q -t coloring-library .work/library >/dev/null
    docker run "${as_me[@]}" --network none -v "$PWD/tests:/tests:ro" --entrypoint python3 coloring-library -B /tests/library_test.py
  else
    # One process per suite, so that the browser starts with free memory.
    network=none
    [ "$suite" != live ] || network=bridge
    docker run "${as_me[@]}" --network "$network" --memory "${MEMORY:-2000m}" --shm-size 600m -e PLAYWRIGHT_DIR=/pw -v "$PWD:/w" -v "$PWD/.work/pw:/pw:ro" -w /w "$IMAGE" \
      node --test --test-timeout=600000 --test-reporter=spec ${ONLY:+--test-name-pattern="$ONLY"} "tests/$suite.test.mjs"
  fi
done

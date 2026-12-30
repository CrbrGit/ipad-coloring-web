#!/usr/bin/env bash
# Puts together what goes to the server: .work/library, the folder to build the container from.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf .work/library
mkdir -p .work/library
cp library/Dockerfile library/compose.yaml library/package.json library/prepare.py library/treat.mjs library/README.md site/js/treatment.js .work/library/

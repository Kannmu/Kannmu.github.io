#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 1 || ( "$1" != --check && "$1" != --write ) ]]; then
  printf 'Usage: bash scripts/games/infinite-castle-bundles.sh --check|--write\n' >&2
  exit 2
fi

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.."
castle=docs/games/infinite-castle
output=$(mktemp -d)
trap 'rm -r -- "$output"' EXIT
entries=('app app' 'view view' 'district district.worker' 'cluster-lights.worker cluster-lights.worker')
bundles=()

for entry in "${entries[@]}"; do
  read -r source target <<< "$entry"
  bundle="$target.min.js"
  npx --yes esbuild@0.28.2 "$castle/$source.js" --bundle --minify --target=es2022 \
    --format=esm --legal-comments=eof "--metafile=$output/inputs.json" "--outfile=$output/$bundle"
  node -e 'const files = Object.keys(require(process.argv[1]).inputs); for (const path of files) if (!path.startsWith("docs/games/infinite-castle/") && !path.startsWith("docs/assets/vendor/three/")) throw Error(`Infinite Castle imports unexpected dependency ${path}`)' "$output/inputs.json"
  bundles+=("$bundle")
done

if [[ "$1" == --write ]]; then
  for bundle in "${bundles[@]}"; do
    cp -- "$output/$bundle" "$castle/$bundle"
  done
else
  stale=0
  for bundle in "${bundles[@]}"; do
    if ! cmp -s -- "$output/$bundle" "$castle/$bundle"; then
      printf 'Missing or out-of-date bundle: %s\n' "$castle/$bundle" >&2
      stale=1
    fi
  done
  if (( stale )); then
    printf 'Run bash scripts/games/infinite-castle-bundles.sh --write and python -B scripts/asset-versions.py --write.\n' >&2
    exit 1
  fi
fi

#!/usr/bin/env bash
# Convert the certified Blender model into the canonical asset consumed by /camping.
set -euo pipefail
cd "$(dirname "$0")/../.."

bash scripts/install-3d-toolchain.sh
[ ! -f scripts/3d/env.sh ] || . scripts/3d/env.sh
KTX_VERSION=$(printenv KTX_VERSION || printf '4.4.2')
TOOLS_ROOT=$(printenv CAMPING_TOOLS_ROOT || printf '%s' "$HOME/tools")
KTX_BIN="$TOOLS_ROOT/ktx/KTX-Software-$KTX_VERSION-Linux-x86_64/bin"
if [ -d "$KTX_BIN" ]; then export PATH="$KTX_BIN:$PATH"; fi
command -v ktx >/dev/null
command -v toktx >/dev/null

mkdir -p art/out/optimized
node scripts/build-3d.mjs art/source/xoyens-studio.raw.glb art/out/optimized
for tier in high mid low; do
  node scripts/verify-glb-contract.mjs "art/out/optimized/xoyens-studio.${tier}.glb" docs/camping-v3/scene-bible.json --frontend-optimized
  node scripts/check-3d-budgets.mjs "art/out/optimized/xoyens-studio.${tier}.glb" "$tier"
done
node scripts/3d/publish-photo-studio.mjs art/out/optimized public/models/camping
node scripts/verify-glb-contract.mjs public/models/camping/xoyens-studio.glb docs/camping-v3/scene-bible.json --frontend-optimized
node scripts/check-3d-budgets.mjs public/models/camping/xoyens-studio.glb high

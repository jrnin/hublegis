#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

# Provision only the additive session audio tables in the confirmed development database.
npx tsx scripts/setup-session-ai-development.ts
npx tsx scripts/setup-session-speaker-recordings-development.ts

# Confirm that the merged application can be built successfully.
npm run build
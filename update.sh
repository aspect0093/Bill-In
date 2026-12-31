#!/usr/bin/env bash
set -euo pipefail

echo "=== Bill-In update ==="
git pull
npm install
npm run build
npx tsx setup.ts --migrate
echo "Update complete. Restart the app with: npm start"

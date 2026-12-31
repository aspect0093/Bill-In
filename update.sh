#!/usr/bin/env bash
set -euo pipefail

echo "=== Bill-In update ==="

# Create a timestamped backup before changing anything.
BACKUP_TS="$(date +%Y%m%d-%H%M%S)"
BACKUP_DIR="backups/$BACKUP_TS"
mkdir -p "$BACKUP_DIR"
cp .env "$BACKUP_DIR/.env" 2>/dev/null || true
if [ -d uploads ]; then cp -a uploads "$BACKUP_DIR/uploads"; fi
if [ -f .env ]; then set -a; . ./.env; set +a; fi
if command -v pg_dump >/dev/null 2>&1 && [ -n "${DATABASE_URL:-}" ]; then
  pg_dump "$DATABASE_URL" > "$BACKUP_DIR/database.sql" 2>/dev/null || true
fi
# Archive the backup if it contains more than one file.
FILE_COUNT="$(find "$BACKUP_DIR" -type f | wc -l)"
if [ "$FILE_COUNT" -gt 1 ]; then
  tar -czf "backups/$BACKUP_TS.tar.gz" -C backups "$BACKUP_TS"
  echo "Backup saved to backups/$BACKUP_TS and backups/$BACKUP_TS.tar.gz"
else
  echo "Backup saved to $BACKUP_DIR"
fi

git pull
npm install
npm run build
npx tsx setup.ts --migrate
echo "Update complete. Restart the app with: npm start"

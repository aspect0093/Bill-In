#!/usr/bin/env bash
set -euo pipefail

# Defaults you can change later.
REPO_URL="${REPO_URL:-https://github.com/aspect0093/Bill-In.git}"
BRANCH="${BRANCH:-Release}"

fail() {
  echo ""
  echo "ERROR: $1" >&2
  exit 1
}

progress_bar() {
  local current="$1"
  local total="$2"
  local width=30
  local filled=$(( current * width / total ))
  local empty=$(( width - filled ))
  printf "["
  printf '%*s' "$filled" '' | tr ' ' '#'
  printf '%*s' "$empty" '' | tr ' ' '-'
  printf "] %d%%\n" $(( current * 100 / total ))
}

trap 'echo ""; echo "Setup failed. Please check the error above." >&2' ERR

echo "=== Bill-In setup ==="

# 1. Download the project into the current directory.
echo ""
progress_bar 1 8
echo "[1/8] Downloading project from $REPO_URL (branch $BRANCH)..."
if [ ! -d ".git" ]; then
  if git clone --branch "$BRANCH" --progress "$REPO_URL" .; then
    echo "Download complete."
  else
    TMP_DIR="$(mktemp -d)"
    if git clone --branch "$BRANCH" --progress "$REPO_URL" "$TMP_DIR"; then
      cp -a "$TMP_DIR/." .
      rm -rf "$TMP_DIR"
      echo "Download complete."
    else
      fail "Could not download the project."
    fi
  fi
else
  echo "Project already downloaded."
fi

# 2. Choose local or remote database.
echo ""
progress_bar 2 8
echo "[2/8] Database setup..."
if command -v apt-get >/dev/null 2>&1; then
  read -r -p "Use local PostgreSQL and Redis? (Y/n): " USE_LOCAL
  USE_LOCAL="${USE_LOCAL:-Y}"
else
  USE_LOCAL="n"
  echo "apt-get not found. Please provide database URLs."
fi

if [[ "${USE_LOCAL,,}" == "y" || "${USE_LOCAL,,}" == "yes" || -z "$USE_LOCAL" ]]; then
  if [ "$(id -u)" -eq 0 ]; then SUDO=""; else SUDO="sudo"; fi
  echo "Installing PostgreSQL and Redis..."
  $SUDO apt-get update
  $SUDO apt-get install -y postgresql postgresql-contrib redis-server
  echo "Starting services..."
  $SUDO service postgresql start || true
  $SUDO service redis-server start || true
  $SUDO -u postgres psql -c "ALTER USER postgres PASSWORD 'postgres';" >/dev/null 2>&1 || true
  $SUDO -u postgres psql -c "CREATE DATABASE billin;" >/dev/null 2>&1 || true
  DATABASE_URL="postgresql://postgres:postgres@localhost:5432/billin"
  REDIS_URL="redis://127.0.0.1:6379/1"
  echo "Local database ready."
else
  read -r -p "Database URL: " DATABASE_URL
  read -r -p "Redis URL: " REDIS_URL
  [ -n "${DATABASE_URL:-}" ] || fail "Database URL is required."
  [ -n "${REDIS_URL:-}" ] || fail "Redis URL is required."
fi

# 3. Ask for app port and dev port.
echo ""
progress_bar 3 8
echo "[3/8] Port setup..."
read -r -p "App port (default 3001): " APP_PORT
APP_PORT="${APP_PORT:-3001}"
read -r -p "Frontend dev port (default 5173): " DEV_PORT
DEV_PORT="${DEV_PORT:-5173}"

# 4. Ask for JWT secret.
echo ""
progress_bar 4 8
echo "[4/8] JWT secret..."
read -r -p "JWT secret (leave blank to auto-generate): " JWT_SECRET
if [ -z "${JWT_SECRET:-}" ]; then
  if command -v openssl >/dev/null 2>&1; then
    JWT_SECRET="$(openssl rand -hex 48)"
  else
    JWT_SECRET="$(head -c 48 /dev/urandom | base64 | tr -d '=/' | head -c 64)"
  fi
  echo "Generated a secure JWT secret."
fi

# 5. Write .env.
echo ""
progress_bar 5 8
echo "[5/8] Writing .env..."
cat > .env <<ENV
PORT=$APP_PORT
FRONTEND_PORT=$DEV_PORT
DATABASE_URL=$DATABASE_URL
REDIS_URL=$REDIS_URL
JWT_SECRET=$JWT_SECRET
ENV
echo ".env created."

# 6. Install dependencies.
echo ""
progress_bar 6 8
echo "[6/8] Installing dependencies..."
npm install
if [ -d "website" ]; then
  echo "Installing website dependencies..."
  (cd website && npm install)
fi
echo "Dependencies installed."

# 7. Build the app.
echo ""
progress_bar 7 8
echo "[7/8] Building app..."
npm run build
if [ -d "website" ]; then
  echo "Building website..."
  (cd website && npm run build)
fi
echo "Build complete."

# 8. Run database setup and create owner.
echo ""
progress_bar 8 9
echo "[8/9] Setting up database and owner..."
npx tsx setup.ts

echo ""
progress_bar 9 9
echo "[9/9] Creating auto-restart service..."
PROJECT_DIR="$(pwd)"
NPM_PATH="$(command -v npm)"
NODE_PATH="$(command -v node)"
if [ "$(id -u)" -eq 0 ]; then SUDO=""; else SUDO="sudo"; fi
if command -v systemctl >/dev/null 2>&1; then
  $SUDO tee /etc/systemd/system/billin.service >/dev/null <<SERVICE
[Unit]
Description=Bill-In app
After=network.target postgresql.service redis-server.service

[Service]
Type=simple
WorkingDirectory=$PROJECT_DIR
EnvironmentFile=$PROJECT_DIR/.env
ExecStart=$NPM_PATH start
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
SERVICE
  $SUDO systemctl daemon-reload
  $SUDO systemctl enable postgresql redis-server billin >/dev/null 2>&1 || true
  $SUDO systemctl restart postgresql redis-server >/dev/null 2>&1 || true
  $SUDO systemctl enable --now billin >/dev/null 2>&1 || true
  if [ -d "$PROJECT_DIR/website" ]; then
    $SUDO tee /etc/systemd/system/billin-website.service >/dev/null <<WEBSITE
[Unit]
Description=Bill-In website
After=network.target

[Service]
Type=simple
WorkingDirectory=$PROJECT_DIR/website
ExecStart=$NODE_PATH $PROJECT_DIR/website/node_modules/.bin/next start -H 0.0.0.0 -p 4174
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
WEBSITE
    $SUDO systemctl daemon-reload
    $SUDO systemctl enable billin-website >/dev/null 2>&1 || true
    $SUDO systemctl restart billin-website >/dev/null 2>&1 || true
  fi
  echo "Auto-restart service created and enabled."
else
  echo "systemctl not found. Skipping service creation."
fi

echo ""
echo "=== Setup complete ==="
echo "The app will start automatically on boot."
echo "Start now with: sudo systemctl start billin"
echo "Or run in dev mode with: npm run dev"
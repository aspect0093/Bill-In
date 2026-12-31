# Bill-In

A billing and inventory app with a React frontend and an Express API.

- **Frontend:** React 19, Vite, Tailwind CSS v4, React Router
- **Backend:** Express, Drizzle ORM, PostgreSQL
- **Cache and OTP storage:** Redis (DB 1)
- **Images:** uploaded files are stored in `uploads/`

## Requirements

- Node.js 20 or newer
- PostgreSQL 16, installed on the machine and listening on port 5432
- Redis running locally on port 6379

### Install PostgreSQL without Docker (Ubuntu)

```bash
sudo apt-get update
sudo apt-get install -y postgresql
sudo systemctl enable --now postgresql
```

Set the `postgres` user password to match your `DATABASE_URL`, then create the
`billin` database:

```bash
sudo -u postgres psql -c "ALTER USER postgres WITH PASSWORD 'postgres';"
sudo -u postgres psql -c "CREATE DATABASE billin;"
```

### Migrate data from the old Docker database

1. Stop the app and the Docker container, then start the local PostgreSQL.
2. Dump the old database:

   ```bash
   docker start bill-in-kilo-clear-node-cuv-db-1
   docker exec bill-in-kilo-clear-node-cuv-db-1 pg_dumpall -U postgres > billin-old-db.sql
   docker stop bill-in-kilo-clear-node-cuv-db-1
   ```

3. Restore it into the local PostgreSQL:

   ```bash
   sudo -u postgres psql -f billin-old-db.sql
   ```

## Setup

1. Install packages:

   ```bash
   npm install
   ```

2. Create your `.env` file from the example and set real values:

   ```bash
   cp .env.example .env
   ```

   Required variables:

   | Variable | Purpose |
   | --- | --- |
   | `PORT` | API and production server port (default `3001`) |
   | `FRONTEND_PORT` | Vite dev server port (default `5173`) |
   | `DATABASE_URL` | PostgreSQL connection string |
   | `REDIS_URL` | Redis connection string, use DB 1 |
   | `JWT_SECRET` | Secret for signing login tokens |

3. Create the database tables and the first owner account:

   ```bash
   npm run setup
   ```

   The server also checks and creates missing tables when it starts.

## Run

Development (API + Vite dev server):

```bash
npm run dev
```

Open `http://localhost:5173`.

Production build:

```bash
npm run build
npm start
```

The production server serves the API and the built frontend from `client/dist` on `PORT`.

## Settings in the app

SMTP settings, email templates, theme, roles, and other app settings are stored in the database. Change them from the app pages, not from `.env`.

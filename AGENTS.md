# AGENTS.md

This file helps AI agents and contributors work on Bill-In safely.

## Project summary

Bill-In is an open-source billing and inventory app for shop counters.
It has a React frontend and an Express API. PostgreSQL stores data. Redis stores cache and OTP data.

## Repo layout

- `client/`: React app (Vite, Tailwind CSS v4, React Router)
- `server/`: Express API, Drizzle ORM, routes, auth, settings
- `setup.ts`: creates schema, roles, and owner account
- `setup.sh`: installs system deps and runs setup
- `update.sh`: backup, pull, install, build, migrate
- `assets/`: screenshots used in README
- `website/`: separate marketing website (gitignored)

## Commands

- `npm install`: install deps
- `npm run dev`: API + Vite dev server
- `npm run build`: build client and server
- `npm start`: run production server
- `npm run setup`: create schema and owner
- `bash setup.sh`: full system setup
- `./update.sh`: update app

## Environment

Copy `.env.example` to `.env`. Set `PORT`, `FRONTEND_PORT`, `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`.

## Database

PostgreSQL 16. Schema is created by `setup.ts` and `ensureSchema.ts`. Do not drop tables without backup. Use Drizzle ORM. Keep migrations safe and idempotent.

## Auth and permissions

- JWT tokens with token version.
- Roles have permission keys.
- Check permissions on both client and server.
- Routes show Access Denied on 403 from API.

## Style

See `styling.md`.

## Testing

Client typecheck has 27 pre-existing errors. Do not fix unless asked. Run focused checks only.

## Safety

- Do not commit secrets.
- Do not push without request.
- Keep backups before schema changes.
- Preserve full history on Release branch.
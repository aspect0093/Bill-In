# Bill-In

![Bill-In](client/public/brand/bill-in-logo.png)

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache%202.0-orange.svg)](https://www.apache.org/licenses/LICENSE-2.0)
[![Node 20+](https://img.shields.io/badge/Node-20%2B-green.svg)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-blue.svg)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-DB%201-red.svg)](https://redis.io/)

Bill-In is an open-source billing and inventory app for shop counters. Make a sale, print the receipt, and watch stock update automatically.

## Screenshots

![Dashboard](assets/screenshots/dashboard.webp)
![Sales](assets/screenshots/sales.webp)
![Inventory](assets/screenshots/inventory.webp)
![Cart](assets/screenshots/cart.webp)

## Features

- Fast counter sales with cart, discounts, and custom items
- Invoices with PDF and PNG export
- Inventory with categories, images, and stock tracking
- Dashboard with revenue, top products, and low stock
- Users and roles with permission keys
- Settings for branding, currency, printer width, and theme
- Auth settings, rate limiting, and security headers
- One-command setup with PostgreSQL and Redis

## Quick start

```bash
bash setup.sh
```

The installer downloads Bill-In, sets up PostgreSQL and Redis, writes `.env`, installs dependencies, builds the app, and creates your owner account.

Then start the app:

```bash
npm start
```

Open `http://localhost:3001`. For development, use `npm run dev` and open `http://localhost:5173`.

## Requirements

- Node.js 20 or newer
- PostgreSQL 16
- Redis

On Debian or Ubuntu, `setup.sh` installs PostgreSQL and Redis for you.

## Update

```bash
./update.sh
```

The update script backs up your data, pulls the latest code, installs dependencies, builds, and runs migrations.

## Settings in the app

SMTP settings, email templates, theme, roles, and other app settings are stored in the database. Change them from the app pages, not from `.env`.

## License

Apache License 2.0. See [LICENSE](LICENSE).

## Links

- [Website](https://bill-in.aniflow.in)
- [Documentation](https://bill-in.aniflow.in/docs)
- [GitHub](https://github.com/aspect0093/Bill-In)

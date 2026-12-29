# Limbo Backend — InfinityFree edition

This directory contains the PHP + MySQL deployment edition. The original Node.js backend remains unchanged.

## Hosting model

- PHP 8.1+ and MySQL/MariaDB through PDO.
- No Node process, daemon, UDP listener, or long-lived socket is required.
- All gameplay state is persisted in MySQL.
- Real-time-style features will use authenticated short HTTP polling (chat, presence, session refresh).
- Game data remains read-only JSON under `common/game_data`; player state is never written to those files.

## Setup

1. Create a MySQL database and database user in the hosting control panel.
2. Import `schema.sql` using phpMyAdmin.
3. Copy `config.example.php` to `config.php` and enter the database credentials and a long random JWT secret.
4. Upload this directory so that `public/` is the web document root. If the host does not allow a separate document root, place the contents of `public/` in `htdocs/` and keep `app/` and `config.php` outside the public directory.
5. Test `/health`.

Never commit `config.php`.

## Porting status

The initial commit establishes the deployment layout and durable data model. It is **not yet a full game-compatible replacement**. Endpoints are being ported in groups and must preserve the Node edition's request/response shapes.

Planned compatibility groups:
1. Account creation, OAuth token exchange, token verification and account lookup.
2. Profile read/write, cloud storage, inventory and rewards.
3. Campaign/world/quest, homebase, outpost and progression routes.
4. Matchmaking sessions and player discovery.
5. Friends, presence and chat using polling in place of persistent XMPP.
6. Regression tests against the Node edition's existing OT6.5 fixtures.

## Security notes

- Password hashes use PHP's `password_hash` / `password_verify` (bcrypt-compatible with the Node bcrypt hashes).
- All SQL values must use prepared statements.
- Never expose database credentials or JWT signing secrets under the public web root.
- Do not trust client-supplied account IDs; authenticated routes must derive identity from a verified token.

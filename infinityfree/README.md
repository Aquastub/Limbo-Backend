# Limbo Backend — InfinityFree edition

This directory is a separate PHP/MySQL deployment target. The Node.js edition at the repository root is unchanged.

## Deployment
1. Create a MySQL database in the hosting control panel.
2. Import `schema.sql` using phpMyAdmin.
3. Copy `config.example.php` to `config.php` and fill in the database credentials and a long random JWT secret.
4. Upload this directory into the website's document root (or point the domain at it).
5. Set the rewrite rules in `.htaccess` so requests reach `index.php`.

## Current port status
The current foundation adds MySQL persistence, JSON profile storage, password hashing, signed bearer tokens, initial OAuth token/verify endpoints, profile0/theater0 creation, and a first PHP port of the deterministic starter grants (tutorial resources, onboarding/outpost quests, starter schematic IDs, and optional starter stock). Profile query and a basic homebase response are also present. It is not yet a complete OT6.5 replacement: the full game-data-backed building/resource catalog, verified schematic-definition filtering, hero-slot provisioning, profile mutation/MCP operations, cloud storage, matchmaking, and chat compatibility remain to be ported. Do not point a live game client at this edition until the parity checklist is complete.

## Hosting adaptation
HTTP requests only; no Node process, UDP discovery, or long-lived XMPP socket is required. Presence/chat will be implemented as short HTTP polling endpoints in a later milestone.

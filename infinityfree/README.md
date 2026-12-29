# Limbo Backend — InfinityFree edition

This directory is a separate PHP/MySQL deployment target. The Node.js edition at the repository root is unchanged.

## Deployment
1. From the repository root, run `node tools/build-infinityfree-starter-catalog.js` to generate `infinityfree/data/starter_catalog.json` from the checked-in OT6.5 game data. Upload the generated `data/starter_catalog.json` with this directory; without it, game-data-dependent starter items are deliberately skipped rather than fabricated.\n2. Create a MySQL database in the hosting control panel.
3. Import `schema.sql` using phpMyAdmin.
4. Copy `config.example.php` to `config.php` and fill in the database credentials and a long random JWT secret.
5. Upload this directory into the website's document root (or point the domain at it).
6. Set the rewrite rules in `.htaccess` so requests reach `index.php`.

## Current port status
The current foundation adds MySQL persistence, JSON profile storage, password hashing, signed bearer tokens, initial OAuth token/verify endpoints, profile0/theater0 creation, and a game-data-backed starter catalog generator. The PHP starter seed now filters grants against the generated catalog, provisions the original MyFortBuilding catalog with only Command Center built, includes the original zero-quantity resource stacks and tier-one build pieces, and applies the onboarding objective state. Profile query and a basic homebase response are also present. The first persistent MCP client mutations are now wired: `MarkItemSeen`, `SetDefaultHero`, and `SetHomebaseMeta`; they validate account ownership, update profile JSON in MySQL, and return profile-change records/revisions. Quest definitions and their reward definitions are now included in the generated game-data catalog. `UpdateQuestClientObjectives` advances matching active quest objectives and marks fully completed quests; `ClaimQuestReward` marks completed quests claimed, grants catalog-verified item rewards with stack handling, and synchronizes earned Storm Shield levels. `UpgradeItem` consumes the exact data-table schematic XP cost and increments a valid schematic level; `RecycleItem` removes resource/ingredient stacks or recycles schematics and traps for data-table schematic XP and consumed crafting-material refunds. `RetireHero` removes heroes and workers, returns the matching People XP, clears the default hero or Homebase worker assignments, and includes an ItemReward notification. The catalog generator exports hero/worker definitions and the hero/item XP tables. It is not yet a complete OT6.5 replacement: the full game-data-backed building/resource catalog, verified schematic-definition filtering, hero-slot provisioning, profile mutation/MCP operations, cloud storage, matchmaking, and chat compatibility remain to be ported. Do not point a live game client at this edition until the parity checklist is complete.

## Hosting adaptation
HTTP requests only; no Node process, UDP discovery, or long-lived XMPP socket is required. Presence/chat will be implemented as short HTTP polling endpoints in a later milestone.

# Limbo Progression Edition

This branch develops a fair, persistent campaign progression layer for the Limbo OT6.5 backend.

## Design goals

- A new account begins with a deliberately small, documented starter profile.
- Progress is earned through completed missions and explicit quest rewards.
- Currency and resources are finite, validated server-side, and persisted.
- No admin/test grants are applied during ordinary account creation.
- Repeated requests must not duplicate mission rewards.
- A player's campaign can be reset intentionally without deleting unrelated server data.
- Existing co-op, chat, login, and profile compatibility should be preserved.

## Initial implementation scope

1. **Starter profiles** — define one baseline profile and remove test-only starter grants from normal account creation.
2. **Currency ledger** — centralize balance changes; reject negative costs, insufficient balances, overflow, and duplicate reward claims.
3. **Resource inventory** — centralize earned/spent quantities and enforce capacity/availability rules for supported non-combat progression resources.
4. **Quest progression** — validate prerequisites and completion on the server; award each quest once.
5. **Homebase progression** — make building and survivor-slot upgrades require their configured costs and prerequisites.
6. **Persistence and migration** — safely initialize older accounts with missing progression fields without wiping existing data.
7. **Testing** — cover fresh accounts, reward replay, insufficient funds, concurrent requests, restart persistence, and legacy-account migration.

## Balance principles

- No infinite balances or automatic maximum-level account state.
- No free rewards on reconnect or repeated mission completion.
- Mission rewards are defined in server-side configuration, not trusted from the client.
- Costs and rewards are data-driven so the campaign can be tuned without rewriting handlers.
- Test/admin tools must be explicitly separated from normal player flows.

## Compatibility

Keep the existing Limbo authentication, local-file account storage, co-op, and XMPP/chat behavior working. Back up account data before migrations. Do not silently reset existing player profiles.

## Out of scope for this initial branch

This branch focuses on account economy, quests, Homebase, and survivor/building progression. It does not modify combat-item or weapon-related systems.

# Progression API

This is the first progression slice for the `progression-foundation` branch. It adds a separate, persistent Homebase economy without rewriting existing OT6.5 profile inventory data.

## Authentication

Both endpoints require the normal Limbo bearer access token:

`Authorization: bearer eg1~<access-token>`

The account ID in the URL must match the authenticated account.

## Read progression

`GET /fortnite/api/progression/:accountId`

Returns the account's progression wallet, Homebase building levels, and server-defined building rules. The first read safely initializes the progression fields for older profiles that do not have them yet. Existing profile inventory is preserved.

## Upgrade a Homebase building

`POST /fortnite/api/progression/:accountId/homebase/upgrade`

JSON body:

```json
{ "buildingId": "commandCenter" }
```

Supported building IDs are `commandCenter`, `trainingHall`, and `expeditionBoard`. The server selects the cost, checks prerequisites and available balances, then saves the new level and deducted resources. The client cannot submit its own price or reward amount.

## Starter balance

New progression state starts with 250 credits, 200 wood, 100 stone, and 50 metal. The three Homebase buildings start at level 1. Each building has a maximum level of 5. New game profiles also receive finite generic starter balances (100 currency units, 100 each of account resources and resources, 50 ingredients, and 25 tokens) instead of the previous very large generic grants. Automatic Homebase max-out on account creation and login has been disabled.

## Tests

Run `npm test` to check starter balances, upgrade spending, prerequisites, and insufficient-resource handling.

## Scope

This is an initial economy and Homebase-upgrade foundation. Existing accounts are not forcibly reset: already-maxed buildings and previously granted inventory remain as-is. The new progression wallet is initialized lazily for older profiles. Mission completion/reward integration is intentionally not exposed as a client-claim endpoint: rewards must be connected to a trusted server-side mission completion signal before they can be safely granted.

# OT6.5 Gameserver Integration Research

Status: research and architecture proposal. This document does not implement a gameserver protocol or claim that the reconstructed project is runnable.

## Reference

Primary reference: [ApfelTeeSaft/OT6-Reconstruction](https://github.com/ApfelTeeSaft/OT6-Reconstruction).

The repository describes itself as a documentation/decompilation project based on 32-bit Fortnite Online Test 6.5 Alpha (2016) binary analysis for Unreal Engine 4.12. Its README explicitly warns that the reconstructed code is not production-ready and will not compile or run without substantial work. Treat names, pseudocode, and inferred behavior as research evidence, not as a verified original Epic Games implementation.

## Findings relevant to a backend

### 1. Game session and networking are separate from account persistence

The README documents a reconstructed networking layer with:

- A NetDriver managing client connections.
- Per-connection actor, control, and voice channels.
- A package-map component for network object identity.
- Replication layout logic that compares current object properties with a stored shadow state and marks changed properties for replication.
- Static versus runtime-created network objects represented with different GUID flags.

The README also reports RPC and replication callback counts. Those counts are repository-wide analysis claims, not a protocol specification for Limbo.

**Design implication:** Limbo should not attempt to emulate Unreal's live replication layer. The game process owns the live session and world simulation; Limbo owns durable account/profile state. A future integration should pass validated, coarse-grained gameplay outcomes across that boundary rather than trying to mirror every replicated property.

### 2. Session lifecycle clues in the reconstructed GameMode files

The repository contains `FortniteGame/Public/FortGameMode.h` and `FortniteGame/Private/FortGameMode.cpp`. They describe the following Unreal GameMode lifecycle hooks:

1. `InitGame` — initialize the map/game mode.
2. `PreLogin` — perform admission checks before a player joins.
3. `Login` — create/register the player's controller.
4. `PostLogin` — finish player initialization.
5. `ReadyToStartMatch` — determine whether the match can begin.
6. `StartPlay` — begin world play and record match-start state/time.
7. `Logout` — remove a departing player and perform session bookkeeping.

The header also describes connected-player tracking and per-player session data. The implementation shows a frontend GameMode variant updating the lobby player count. These are useful lifecycle concepts for planning an integration.

**Important confidence warning:** these particular files contain placeholder-style comments and simplified illustrative behavior (for example, a team-chat TODO and sample score-to-XP logic). They should not be treated as verified OT6.5 production behavior or as proof that the historical build used these exact callbacks and fields. The repository's own README says its reconstructed code is not production-ready. Confirm all lifecycle assumptions against the actual target server before implementation.

### 3. Gameplay systems produce events; they do not define backend trust

The README describes a building system with grid placement, editing, repair, health/material properties, and mission-objective buildings. It also describes game-state and encounter systems.

**Design implication:** events such as a server-confirmed mission completion or a validated Homebase change can be candidates for durable persistence. A client-side notification, UI action, or locally calculated result is not sufficient evidence that an event occurred.

### 4. Reconstruction confidence is not uniform

The README gives different confidence levels to different subsystems and describes the work as reconstructed from binary analysis. Some code fragments are explicitly labeled reconstructed patterns.

**Design implication:** use this repository to guide questions and architecture, but verify behavior against the actual OT6.5 client/server environment before relying on a particular function name, field, formula, or message format.

## Proposed Limbo boundary

OT6.5 game client -> Authoritative game session -> Limbo Backend -> Persistent profile / progression.

The authoritative game session validates session state and gameplay outcomes, then emits server-originated outcome events. Limbo validates service identity, session/account binding, event allowlist, replay protection and idempotency before updating persistent state.

Limbo remains responsible for account authentication, profile storage, quest state, wallet balances, and Homebase progression. The gameserver remains responsible for the live match/session and deciding whether a gameplay event actually happened.

## Proposed session registry

Before accepting gameplay events, Limbo needs a backend-owned record of sessions. A minimal conceptual record is:

- `sessionId`: unique identifier issued by the trusted session coordinator.
- `serverId`: registered gameserver identity.
- `status`: `starting`, `active`, `ending`, or `ended`.
- `createdAt`, `startedAt`, and `endedAt`: server timestamps.
- `participants`: account IDs admitted to the session, plus join/leave timestamps and participant status.
- `mode` and `mapId`: allowlisted identifiers, not arbitrary client text.

Only authenticated server services should be able to create, activate, update, or end these records. A player-facing endpoint must never be able to add an account to a session or mark a session complete. Session lifecycle transitions should be validated, and ended sessions should be immutable except for narrowly defined late-arriving event reconciliation.

## Proposed event contract (not yet an API)

A future server-to-server event envelope should contain only the minimum data needed to apply a durable result:

- `eventId`: globally unique identifier used for idempotency.
- `sessionId`: server-issued session identifier.
- `accountId`: account bound to that player in the session.
- `eventType`: a strict allowlisted event name, initially limited to safe progression events such as `mission.completed` and validated objective progress.
- `occurredAt`: server timestamp.
- `payload`: a small, schema-validated object containing identifiers and bounded result values.

The backend must not accept arbitrary reward definitions, quantities, profile paths, item template IDs, or client-provided account/session bindings. Reward amounts and allowed reward categories must remain backend-defined.

## Required trust and persistence controls

Before enabling any event-ingestion endpoint:

1. Authenticate the gameserver as a service, not as an ordinary player. Use a dedicated service credential with rotation; consider mTLS or signed requests with timestamp and nonce.
2. Reject stale timestamps, invalid signatures, unknown server identities, and replayed nonces.
3. Resolve the session on the backend and verify that the account is a participant in that session.
4. Allowlist event types and validate each payload against a fixed schema with strict numeric bounds.
5. Derive rewards and objective changes from backend-owned definitions; never trust a client-supplied reward amount.
6. Apply the event and record its `eventId` atomically. A repeated event must return the prior result without granting progression twice.
7. Keep an audit record sufficient to investigate rejected and accepted events without logging credentials.
8. Make the operation safe under retries and concurrent requests. A process-local JavaScript queue alone is not a distributed lock.

## Current Limbo status

The progression-foundation branch currently provides authenticated player-facing progression reads and Homebase upgrades. Those endpoints are useful for the player UI, but they are not a gameserver trust boundary.

The existing `verifyDedicated` middleware checks a dedicated-account flag on an authenticated user. It is not, by itself, proof that a request came from a trusted game process. The current branch has no verified session registry or documented gameserver service-authentication contract. Do not expose mission reward grants through the existing player-facing progression route.

No event-ingestion endpoint is added in this milestone. The repository currently lacks a documented, verified gameserver identity/session protocol and deployment secret configuration. Adding a public endpoint before those pieces exist would create a reward-claim vulnerability.

## Implementation sequence

1. Verify the actual OT6.5 session lifecycle and trusted server-side completion callback in the environment being used.
2. Define service authentication and a server-issued session registry.
3. Add a narrow server-to-server event endpoint with an allowlist and durable idempotency storage.
4. Connect only verified, safe progression events to backend-owned reward definitions.
5. Add integration tests for invalid service identity, account/session mismatch, replay, duplicate delivery, malformed payloads, and concurrent delivery.
6. Only then connect quest completion and wallet updates to the verified event stream.

## Scope

This milestone is documentation and architecture only. It does not recreate the OT6.5 gameserver, implement Unreal replication, provide game-client modification instructions, or add a client-callable reward endpoint.


## Limbo storage and runtime constraints discovered during inspection

The current `src/db.js` is a lightweight custom in-memory/file-backed model layer, not a MongoDB connection. Persistent collections are loaded into process memory and saved as individual JSON files. Models with a TTL index are kept in memory only and are swept by a timer. The adapter implements a limited query/update subset and does not expose database transactions or atomic compare-and-set operations.

This changes the implementation decision: do not build the session registry or event deduplication on top of assumptions about MongoDB transactions, durable TTL records, or cross-process locks. A process restart would clear TTL-backed in-memory session records, and multiple backend processes would not share their in-memory maps. The current file persistence also does not provide a cross-process atomic transaction for updating a profile and recording an event receipt together.

Before production event ingestion, choose and document one of these approaches:

- Move session registry and event receipts to a transactional shared datastore with unique constraints and atomic writes; or
- Keep this branch single-process for local development only and explicitly mark the integration as non-production until a shared transactional store is added.

A process-local promise queue can reduce duplicate writes within one Node process, but it does not solve multi-process races or crash consistency. Therefore, this milestone remains documentation-only and does not pretend that idempotent reward delivery can already be guaranteed by the current storage adapter.

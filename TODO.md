# OT6.5 Backend TODO

Target branch: `port/fortress-full-feature-set`

## Daily mission rewards
- [ ] Verify the OT6.5 V-Bucks currency template and profile representation from the game's own data.
- [ ] Add V-Bucks (and schematics) to the daily mission reward pool after the identifier is verified.
- [ ] Keep the reward shown on the mission tile identical to the reward granted after mission completion.
- [ ] Preserve the existing per-day, per-theater, per-mission deterministic selection.
- [ ] Confirm the daily reset boundary and make it consistent between reward display and mission completion.
- [ ] Verify mission-alert rewards remain visible and are still granted alongside the daily bonus.
- [ ] Keep onboarding and outpost missions excluded from the daily bonus unless explicitly configured.

## Mission board and map rotation
- [ ] Trace the native OT6.5 mission-board UI to confirm which `missionRewards` response it actually renders.
- [ ] Test reward visibility in-game; backend responses alone do not prove the UI displays the reward.
- [ ] Verify the exact cooked asset path for `AITestbed_2` in the supplied game data before using it.
- [ ] Implement deterministic daily map/theme rotation per mission tile once the valid map and theme identifiers are confirmed.
- [ ] Confirm the selected map/theme sent to the client matches the mission tile shown in the lobby.

## Backend correctness and cleanup
- [ ] Add focused tests for daily reward selection, daily rollover, and repeatability across server restarts.
- [ ] Test that previewed rewards and mission-completion grants resolve to the same valid profile item.
- [ ] Handle missing or invalid reward definitions without silently displaying ungrantable items.
- [ ] Check for duplicate reward entries when base mission rewards and mission-alert rewards are combined.
- [ ] Add clear server logs for reward selection and grant failures, without logging sensitive player data.
- [ ] Run the backend test suite and a full mission-completion smoke test before marking this work complete.

## Scope note
This list tracks V-Bucks, mission-board visibility, map rotation, and backend reliability. It does not schedule weapon or trap schematic reward implementation.

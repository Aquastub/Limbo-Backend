const test = require("node:test");
const assert = require("node:assert/strict");
const { createStarterState, getUpgradeQuote, applyUpgrade } = require("./progression");

test("starter progression has finite, modest balances", () => {
    const state = createStarterState();
    assert.deepEqual(state.wallet, { credits: 250, wood: 200, stone: 100, metal: 50 });
    assert.deepEqual(state.homebase, { commandCenter: 1, trainingHall: 1, expeditionBoard: 1 });
});

test("command center upgrade spends its configured cost", () => {
    const state = createStarterState();
    const quote = getUpgradeQuote(state, "commandCenter");
    assert.equal(quote.ok, true);
    applyUpgrade(state, quote);
    assert.equal(state.homebase.commandCenter, 2);
    assert.equal(state.wallet.credits, 150);
    assert.equal(state.wallet.wood, 100);
    assert.equal(state.wallet.stone, 50);
});

test("dependent buildings require command center level two", () => {
    const state = createStarterState();
    assert.equal(getUpgradeQuote(state, "trainingHall").error, "prerequisite_not_met");
    applyUpgrade(state, getUpgradeQuote(state, "commandCenter"));
    assert.equal(getUpgradeQuote(state, "trainingHall").ok, true);
});

test("insufficient resources never produce a payable upgrade", () => {
    const state = createStarterState();
    state.wallet.credits = 0;
    assert.equal(getUpgradeQuote(state, "commandCenter").error, "insufficient_resources");
    assert.equal(state.homebase.commandCenter, 1);
});

const STARTER_STATE = Object.freeze({
    schemaVersion: 1,
    wallet: { credits: 250, wood: 200, stone: 100, metal: 50 },
    homebase: { commandCenter: 1, trainingHall: 1, expeditionBoard: 1 },
    updatedAt: null
});

const BUILDINGS = Object.freeze({
    commandCenter: {
        maxLevel: 5,
        costs: [
            null,
            { credits: 100, wood: 100, stone: 50, metal: 0 },
            { credits: 175, wood: 150, stone: 100, metal: 25 },
            { credits: 275, wood: 225, stone: 150, metal: 50 },
            { credits: 400, wood: 300, stone: 225, metal: 100 }
        ]
    },
    trainingHall: {
        maxLevel: 5,
        requires: { commandCenter: 2 },
        costs: [
            null,
            { credits: 75, wood: 75, stone: 25, metal: 0 },
            { credits: 125, wood: 125, stone: 75, metal: 25 },
            { credits: 200, wood: 175, stone: 125, metal: 50 },
            { credits: 300, wood: 250, stone: 175, metal: 75 }
        ]
    },
    expeditionBoard: {
        maxLevel: 5,
        requires: { commandCenter: 2 },
        costs: [
            null,
            { credits: 75, wood: 50, stone: 50, metal: 0 },
            { credits: 125, wood: 100, stone: 75, metal: 25 },
            { credits: 200, wood: 150, stone: 125, metal: 50 },
            { credits: 300, wood: 225, stone: 175, metal: 75 }
        ]
    }
});

function createStarterState() {
    return JSON.parse(JSON.stringify(STARTER_STATE));
}

// Adds the progression data without replacing existing profile fields or inventory.
function ensureProgression(profile) {
    profile.stats ??= {};
    profile.stats.attributes ??= {};
    const current = profile.stats.attributes.progression;

    if (!current || current.schemaVersion !== STARTER_STATE.schemaVersion) {
        const starter = createStarterState();
        profile.stats.attributes.progression = {
            ...starter,
            ...(current && typeof current === "object" ? current : {}),
            wallet: { ...starter.wallet, ...(current?.wallet || {}) },
            homebase: { ...starter.homebase, ...(current?.homebase || {}) }
        };
        profile.markModified("stats.attributes.progression");
    }

    return profile.stats.attributes.progression;
}

function getUpgradeQuote(state, buildingId) {
    const definition = BUILDINGS[buildingId];
    if (!definition) return { ok: false, error: "unknown_building" };

    const currentLevel = state.homebase[buildingId] || 1;
    if (currentLevel >= definition.maxLevel) {
        return { ok: false, error: "max_level", level: currentLevel };
    }

    for (const [requiredBuilding, requiredLevel] of Object.entries(definition.requires || {})) {
        if ((state.homebase[requiredBuilding] || 1) < requiredLevel) {
            return { ok: false, error: "prerequisite_not_met", requiredBuilding, requiredLevel };
        }
    }

    const cost = definition.costs[currentLevel];
    const missing = Object.fromEntries(
        Object.entries(cost).filter(([resource, amount]) => (state.wallet[resource] || 0) < amount)
    );
    if (Object.keys(missing).length) {
        return { ok: false, error: "insufficient_resources", missing, cost };
    }

    return { ok: true, buildingId, fromLevel: currentLevel, toLevel: currentLevel + 1, cost };
}

function applyUpgrade(state, quote) {
    if (!quote?.ok) throw new Error("A valid upgrade quote is required");
    for (const [resource, amount] of Object.entries(quote.cost)) {
        state.wallet[resource] -= amount;
    }
    state.homebase[quote.buildingId] = quote.toLevel;
    state.updatedAt = new Date().toISOString();
    return state;
}

module.exports = { BUILDINGS, createStarterState, ensureProgression, getUpgradeQuote, applyUpgrade };

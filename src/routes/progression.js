const ProfileModel = require("../model/profile");
const { verifyToken } = require("../util/middleware");
const { BUILDINGS, ensureProgression, getUpgradeQuote, applyUpgrade } = require("../util/progression");

// Serialize writes per account in this Node process so two upgrade requests cannot spend the same balance.
const accountQueues = new Map();
async function withAccountLock(accountId, task) {
    const previous = accountQueues.get(accountId) || Promise.resolve();
    let release;
    const current = new Promise((resolve) => { release = resolve; });
    const queued = previous.then(() => current);
    accountQueues.set(accountId, queued);
    await previous;
    try {
        return await task();
    } finally {
        release();
        if (accountQueues.get(accountId) === queued) accountQueues.delete(accountId);
    }
}

module.exports = (app) => {
    app.get("/fortnite/api/progression/:accountId", verifyToken, async (req, res) => {
        if (req.user.accountId !== req.params.accountId) {
            return res.status(403).send({ error: "account_mismatch" });
        }

        const profile = await ProfileModel.findOne({ accountId: req.user.accountId, profileId: "profile0" });
        if (!profile) return res.status(404).send({ error: "profile_not_found" });

        const state = ensureProgression(profile);
        await profile.save();
        return res.json({ progression: state, buildings: BUILDINGS });
    });

    app.post("/fortnite/api/progression/:accountId/homebase/upgrade", verifyToken, async (req, res) => {
        if (req.user.accountId !== req.params.accountId) {
            return res.status(403).json({ error: "account_mismatch" });
        }

        const buildingId = req.body?.buildingId;
        if (typeof buildingId !== "string") {
            return res.status(400).send({ error: "building_id_required" });
        }

        try {
            const result = await withAccountLock(req.user.accountId, async () => {
                const profile = await ProfileModel.findOne({ accountId: req.user.accountId, profileId: "profile0" });
                if (!profile) return { status: 404, body: { error: "profile_not_found" } };

                const state = ensureProgression(profile);
                const quote = getUpgradeQuote(state, buildingId);
                if (!quote.ok) {
                    const status = quote.error === "unknown_building" ? 404
                        : quote.error === "insufficient_resources" ? 409
                        : 400;
                    return { status, body: quote };
                }

                applyUpgrade(state, quote);
                await profile.save();
                return { status: 200, body: { success: true, upgrade: quote, progression: state } };
            });
            return res.status(result.status).send(result.body);
        } catch (error) {
            console.error("Progression upgrade failed:", error);
            return res.status(500).send({ error: "progression_update_failed" });
        }
    });
};

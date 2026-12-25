const { checkForCompleteQuests } = require("../../../util/quests");

module.exports = {
    name: "QuestLogin",
    handle: async (req, res, profile) => {
        // Reconcile objectives before the client builds its quest journal. This also repairs
        // quests that reached their final count before a previous server restart.
        const changed = checkForCompleteQuests(profile, req.mcp.profileChanges);
        if (changed) await profile.save();
    }
};

const { claimQuestRewards } = require("../../../util/quests");

module.exports = {
    name: "ClaimQuestReward",
    handle: async (req, res, profile) => {
        const questId = req.body?.questId;
        if (!questId) return res.status(400).json({ error: "missing_quest_id" });

        const result = claimQuestRewards(profile, questId, req.mcp.profileChanges);
        if (!result.ok) return res.status(400).json({ error: result.error });

        req.mcp.notifications = [{
            client_request_id: "",
            questId: result.questId,
            loot: {
                persistentItems: result.loot,
                worldItems: [],
                tierGroupName: result.questId.split(".")[1]
            },
            primary: true,
            type: "questClaim"
        }];

        await profile.save();
    }
};

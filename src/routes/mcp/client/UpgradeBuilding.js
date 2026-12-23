const { getItem, generateAttributes } = require("../../../util/gameData");
const ProfileWrapper = require("../../../util/ProfileWrapper");
const homebaseCosts = require("../../../util/homebaseCosts");

module.exports = {
    name: "UpgradeBuilding",
    handle: async (req, res, profile) => {
        const { buildingId } = req.body;
        if (!buildingId) return res.status(400).json({ error: "missing_target_item_id" });

        const profileWrapper = new ProfileWrapper(profile);
        const targetItem = profile.items[buildingId];
        if (!targetItem || !targetItem.templateId.startsWith("MyFortBuilding.")) return res.status(400).json({ error: "invalid_target_item" });
        const level = Number(targetItem.attributes.level || 0);
        if (targetItem.attributes.buildingState !== "CanUpgrade" && targetItem.attributes.buildingState !== "Idle") {
            return res.status(400).json({ error: "building_cannot_upgrade" });
        }
        if (level >= 5) return res.status(400).json({ error: "max_level" });

        const payment = homebaseCosts.pay(profile, targetItem.templateId, level + 1);
        if (payment.error) return res.status(400).json(payment);
        req.mcp.profileChanges.push(...payment.changes);

        profileWrapper.updateAttribute(buildingId, "level", level + 1, req.mcp.profileChanges);

        if (level + 1 >= 5) {
            profileWrapper.updateAttribute(buildingId, "buildingState", "Idle", req.mcp.profileChanges);
        }

        await profile.save();
    }
};
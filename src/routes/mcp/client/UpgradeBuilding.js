const { getItem } = require("../../../util/gameData");
const ProfileWrapper = require("../../../util/ProfileWrapper");
const { getUpgradeRow, validateAndPay } = require("../../../util/buildingProgression");

module.exports = {
    name: "UpgradeBuilding",
    handle: async (req, res, profile) => {
        const { buildingId } = req.body;
        if (!buildingId) return res.status(400).json({ error: "missing_target_item_id" });

        const targetItem = profile.items[buildingId];
        if (!targetItem || !targetItem.templateId.startsWith("MyFortBuilding.")) {
            return res.status(400).json({ error: "invalid_target_item" });
        }
        if (targetItem.attributes.buildingState !== "CanUpgrade") {
            return res.status(400).json({ error: "building_cannot_upgrade" });
        }

        const definition = getItem(targetItem.templateId);
        const maxLevel = definition?.Properties?.StaticGameplayEffectsByLevel?.length || 0;
        const currentLevel = Number(targetItem.attributes.level || 0);
        const nextLevel = currentLevel + 1;
        if (!maxLevel || nextLevel > maxLevel) {
            return res.status(400).json({ error: "max_level" });
        }

        const upgrade = getUpgradeRow(targetItem.templateId, nextLevel);
        if (!upgrade) return res.status(400).json({ error: "building_upgrade_data_missing" });

        const profileWrapper = new ProfileWrapper(profile);
        const payment = validateAndPay(profile, profileWrapper, upgrade, req.mcp.profileChanges);
        if (!payment.ok) return res.status(400).json({ error: payment.error });

        profileWrapper.updateAttribute(buildingId, "level", nextLevel, req.mcp.profileChanges);
        profileWrapper.updateAttribute(
            buildingId,
            "buildingState",
            nextLevel >= maxLevel ? "Idle" : "CanUpgrade",
            req.mcp.profileChanges
        );

        await profile.save();
    }
};

const ProfileWrapper = require("../../../util/ProfileWrapper");
const {
    getMaxBuildingLevel,
    checkBuildingUpgrade,
    chargeBuildingUpgrade,
} = require("../../../util/homebase");

module.exports = {
    name: "UpgradeBuilding",
    handle: async (req, res, profile) => {
        const { buildingId } = req.body;
        if (!buildingId) return res.status(400).json({ error: "missing_target_item_id" });

        const targetItem = profile.items[buildingId];
        if (!targetItem || !targetItem.templateId?.startsWith("MyFortBuilding.")) {
            return res.status(400).json({ error: "invalid_target_item" });
        }

        const currentLevel = Number(targetItem.attributes?.level || 0);
        const nextLevel = currentLevel + 1;
        const maxLevel = getMaxBuildingLevel(targetItem.templateId);

        if (maxLevel < 1) return res.status(400).json({ error: "missing_building_level_data" });
        if (nextLevel > maxLevel) return res.status(400).json({ error: "max_level" });
        if (currentLevel < 1) return res.status(400).json({ error: "building_not_built" });

        const profileWrapper = new ProfileWrapper(profile);
        const profileChanges = req.mcp.profileChanges || [];
        const requirement = checkBuildingUpgrade(profile, targetItem.templateId, nextLevel, profileWrapper);
        if (!requirement.ok) {
            return res.status(400).json(requirement);
        }

        chargeBuildingUpgrade(profileWrapper, requirement, profileChanges);
        profileWrapper.updateAttribute(buildingId, "level", nextLevel, profileChanges);
        profileWrapper.updateAttribute(
            buildingId,
            "buildingState",
            nextLevel >= maxLevel ? "Idle" : "CanUpgrade",
            profileChanges
        );

        await profile.save();
    }
};

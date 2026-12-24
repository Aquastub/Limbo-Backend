const ProfileWrapper = require("../../../util/ProfileWrapper");
const { validateBuildingRequirements, consumeBuildingRequirements } = require("../../../util/homebaseBuildings");

module.exports = {
    name: "UpgradeBuilding",
    handle: async (req, res, profile) => {
        const { buildingId } = req.body;
        if (!buildingId) return res.status(400).json({ error: "missing_target_item_id" });

        const targetItem = profile.items[buildingId];
        if (!targetItem || !targetItem.templateId.startsWith("MyFortBuilding.")) return res.status(400).json({ error: "invalid_target_item" });

        const currentLevel = Number(targetItem.attributes.level) || 0;
        const nextLevel = currentLevel + 1;
        if (nextLevel > 5) return res.status(400).json({ error: "max_level" });
        if (targetItem.attributes.buildingState !== "CanUpgrade") return res.status(400).json({ error: "building_cannot_upgrade" });

        const buildingName = targetItem.templateId.slice("MyFortBuilding.".length);
        const requirements = validateBuildingRequirements(profile, buildingName, nextLevel);
        if (requirements.error) return res.status(400).json({ error: requirements.error, ...requirements });

        const profileWrapper = new ProfileWrapper(profile);
        consumeBuildingRequirements(profile, requirements.costs, req.mcp.profileChanges);
        profileWrapper.updateAttribute(buildingId, "level", nextLevel, req.mcp.profileChanges);
        profileWrapper.updateAttribute(buildingId, "buildingState", nextLevel >= 5 ? "Idle" : "CanUpgrade", req.mcp.profileChanges);

        await profile.save();
    }
};

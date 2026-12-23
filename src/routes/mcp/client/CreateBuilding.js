const { getItem } = require("../../../util/gameData");
const ProfileWrapper = require("../../../util/ProfileWrapper");
const {
    getMaxBuildingLevel,
    checkBuildingUpgrade,
    chargeBuildingUpgrade,
} = require("../../../util/homebase");

module.exports = {
    name: "CreateBuilding",
    handle: async (req, res, profile) => {
        const { templateId } = req.body;

        if (!templateId) return res.status(400).json({ error: "missing_parameters" });
        if (!templateId.startsWith("MyFortBuilding.")) {
            return res.status(400).json({ error: "invalid_building_template_id" });
        }

        const definition = getItem(templateId);
        if (!definition) return res.status(400).json({ error: "invalid_building_template_id" });

        const profileWrapper = new ProfileWrapper(profile);
        const building = profileWrapper.findTemplateId(templateId);
        if (!building) return res.status(400).json({ error: "building_not_found" });
        if (building.value.attributes.buildingState !== "CanBuild") {
            return res.status(400).json({ error: "building_cannot_build" });
        }

        const maxLevel = getMaxBuildingLevel(templateId);
        if (maxLevel < 1) return res.status(400).json({ error: "missing_building_level_data" });

        const profileChanges = req.mcp.profileChanges || [];
        const requirement = checkBuildingUpgrade(profile, templateId, 1, profileWrapper);
        if (!requirement.ok) {
            return res.status(400).json(requirement);
        }

        chargeBuildingUpgrade(profileWrapper, requirement, profileChanges);
        profileWrapper.updateAttribute(building.key, "level", 1, profileChanges);
        profileWrapper.updateAttribute(
            building.key,
            "buildingState",
            maxLevel === 1 ? "Idle" : "CanUpgrade",
            profileChanges
        );
        profileWrapper.updateAttribute(building.key, "item_seen", true, profileChanges);
        profileWrapper.updateAttribute(building.key, "bItemSeen", 1, profileChanges);

        await profile.save();
    }
};

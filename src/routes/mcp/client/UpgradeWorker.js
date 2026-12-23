const { getItem, getTable } = require("../../../util/gameData");
const ProfileWrapper = require("../../../util/ProfileWrapper");
const buildCosts = require("../../../util/buildCosts");

module.exports = {
    name: "UpgradeWorker",
    handle: async (req, res, profile) => {
        const { targetWorkerId } = req.body;
        if (!targetWorkerId) return res.status(400).json({ error: "missing_target_item_id" });

        const targetItem = profile.items[targetWorkerId];
        if (!targetItem || !targetItem.templateId.startsWith("Worker.")) {
            return res.status(400).json({ error: "invalid_target_item" });
        }

        const definition = getItem(targetItem.templateId);
        const level = targetItem.attributes?.level;
        const maxLevel = definition?.Properties?.MaxLevel;
        if (!Number.isSafeInteger(level) || level < 1 || !Number.isSafeInteger(maxLevel) || level >= maxLevel) {
            return res.status(400).json({ error: "max_level" });
        }

        // Limbo stores assignments as Slotted_Building_Id (not Fortress's parentBuildingId).
        const buildingId = targetItem.attributes?.Slotted_Building_Id || targetItem.attributes?.parentBuildingId;
        const building = buildingId && profile.items[buildingId];
        if (building && building.attributes?.buildingState !== "Idle") {
            return res.status(400).json({ error: "worker_assigned_to_busy_building" });
        }

        const rowName = definition?.Properties?.LevelToXpHandle?.RowName;
        const row = getTable("XPAccountItemLevels")?.Rows?.[rowName];
        const xpCost = row?.Keys?.find((entry) => entry.Time === level)?.Value;
        if (!Number.isSafeInteger(xpCost) || xpCost <= 0) {
            return res.status(400).json({ error: "missing_xp_cost" });
        }

        const changes = buildCosts.charge(profile, [
            { templateId: "AccountResource.personnelxp", quantity: xpCost },
        ]);
        if (changes === null) return res.status(400).json({ error: "insufficient_personnel_xp" });

        const profileWrapper = new ProfileWrapper(profile);
        req.mcp.profileChanges.push(...changes);
        profileWrapper.updateAttribute(targetWorkerId, "level", level + 1, req.mcp.profileChanges);
        await profile.save();
    }
};

const { getTable, getItem } = require("./gameData");
const ProfileWrapper = require("./ProfileWrapper");

const RESOURCE_TEMPLATES = {
    CostPower: "AccountResource.poweritemdata",
    CostManufacturingParts: "AccountResource.manufacturingpartsitemdata",
    CostSupplies: "AccountResource.suppliesitemdata",
    CostFood: "AccountResource.fooditemdata"
};

function getUpgradeRow(buildingName, level) {
    const table = getTable("MyFortBuildingUpgrades");
    if (!table || !table.Rows) return null;
    return Object.values(table.Rows).find(row =>
        row.BuildingName === buildingName && Number(row.BuildingLevel) === Number(level)
    ) || null;
}

function getBuildingLevel(profile, attributeName) {
    const buildingKey = attributeName.replace(/_Level$/i, "");
    const buildingName = `Building_${buildingKey === "Workshop" ? "Blacksmith" : buildingKey}`;
    let level = 0;
    for (const item of Object.values(profile.items || {})) {
        if (item.templateId === `MyFortBuilding.${buildingName}`) {
            level = Math.max(level, Number(item.attributes?.level) || 0);
        }
    }
    return level;
}

function getAccountLevel(profile) {
    const stats = profile.stats?.attributes || {};
    for (const key of ["accountLevel", "commanderLevel", "level"]) {
        const value = Number(stats[key]);
        if (Number.isFinite(value)) return value;
    }
    return 0;
}

function parseRequirements(row) {
    const costs = [];
    for (const [field, templateId] of Object.entries(RESOURCE_TEMPLATES)) {
        const quantity = Number(row[field]) || 0;
        if (quantity > 0) costs.push({ templateId, quantity });
    }

    const requiredItems = String(row.RequiredItems || "").split(";").filter(Boolean);
    for (const entry of requiredItems) {
        const [assetPath, rawQuantity] = entry.split("=");
        const item = getItem(assetPath);
        if (!item?.templateId) {
            return { error: `Unknown required item: ${assetPath}` };
        }
        const quantity = Number(rawQuantity);
        if (!Number.isFinite(quantity) || quantity <= 0) {
            return { error: `Invalid required item quantity: ${entry}` };
        }
        costs.push({ templateId: item.templateId, quantity });
    }
    return { costs };
}

function validateBuildingRequirements(profile, buildingName, level) {
    const row = getUpgradeRow(buildingName, level);
    if (!row) return { error: "building_upgrade_data_not_found" };

    if (Number(row.RequiredAccountLevel) > getAccountLevel(profile)) {
        return { error: "insufficient_account_level" };
    }

    const townRequirements = String(row.RequiredTownGPAttributes || "").split(";").filter(Boolean);
    for (const requirement of townRequirements) {
        const match = requirement.match(/^(.+)_Level=(\d+)$/);
        if (!match) return { error: "invalid_town_requirement" };
        const [, attributeName, requiredLevel] = match;
        if (getBuildingLevel(profile, `${attributeName}_Level`) < Number(requiredLevel)) {
            return { error: "insufficient_building_level", requirement };
        }
    }

    const parsed = parseRequirements(row);
    if (parsed.error) return parsed;
    const wrapper = new ProfileWrapper(profile);
    for (const cost of parsed.costs) {
        const available = wrapper.getQuantity(cost.templateId);
        if (available < cost.quantity) {
            return { error: "insufficient_resources", templateId: cost.templateId, required: cost.quantity, available };
        }
    }

    return { row, costs: parsed.costs };
}

function consumeBuildingRequirements(profile, costs, changes) {
    const wrapper = new ProfileWrapper(profile);
    for (const cost of costs) wrapper.removeQuantity(cost.templateId, cost.quantity, changes);
}

module.exports = { validateBuildingRequirements, consumeBuildingRequirements };

const { getItem, getTable } = require("./gameData");

const upgradeTable = getTable("MyFortBuildingUpgrades");

function getMaxBuildingLevel(templateId) {
    const definition = getItem(templateId);
    return definition?.Properties?.StaticGameplayEffectsByLevel?.length || 0;
}

function getUpgradeRow(templateId, level) {
    const definition = getItem(templateId);
    if (!definition || !upgradeTable?.Rows) return null;

    return Object.values(upgradeTable.Rows).find((row) =>
        row.BuildingName === definition.Name && Number(row.BuildingLevel) === Number(level)
    ) || null;
}

function getRequiredBuildingLevel(profile, requirementName) {
    const wanted = requirementName.replace(/_Level$/, "");
    const buildings = Object.values(profile.items || {}).filter((item) =>
        item.templateId?.startsWith("MyFortBuilding.")
    );

    const found = buildings.find((item) => {
        const name = item.templateId.slice("MyFortBuilding.".length).replace(/^Building_/, "");
        return name === wanted || name.endsWith(`_${wanted}`);
    });

    return Number(found?.attributes?.level || 0);
}

function parseRequiredItems(value) {
    if (!value) return [];
    return value.split(";").filter(Boolean).map((entry) => {
        const [assetPath, rawQuantity] = entry.split("=");
        const assetName = assetPath.slice(assetPath.lastIndexOf("/") + 1);
        const itemName = assetName.split(".").pop();
        const definition = getItem(itemName);

        return {
            templateId: definition?.templateId || null,
            quantity: Math.max(1, Number(rawQuantity) || 1),
        };
    });
}

function checkBuildingUpgrade(profile, templateId, targetLevel, profileWrapper) {
    const row = getUpgradeRow(templateId, targetLevel);
    if (!row) return { ok: false, error: "missing_upgrade_data" };

    const accountLevel = Number(profile.stats?.attributes?.level || 1);
    const requiredAccountLevel = Number(row.RequiredAccountLevel || 0);
    if (requiredAccountLevel > accountLevel) {
        return { ok: false, error: "account_level_too_low", required: requiredAccountLevel };
    }

    const townRequirements = String(row.RequiredTownGPAttributes || "")
        .split(";")
        .filter(Boolean);

    for (const requirement of townRequirements) {
        const [name, rawLevel] = requirement.split("=");
        const requiredLevel = Number(rawLevel);
        if (!name || !Number.isFinite(requiredLevel)) {
            return { ok: false, error: "invalid_building_requirement" };
        }

        if (getRequiredBuildingLevel(profile, name) < requiredLevel) {
            return { ok: false, error: "building_prerequisite_not_met", prerequisite: name, required: requiredLevel };
        }
    }

    const costs = [
        { field: "CostPower", templateId: "AccountResource.poweritemdata" },
        { field: "CostManufacturingParts", templateId: "AccountResource.manufacturingpartsitemdata" },
    ].map((cost) => ({
        templateId: cost.templateId,
        quantity: Number(row[cost.field] || 0),
    })).filter((cost) => cost.quantity > 0);

    const requiredItems = parseRequiredItems(row.RequiredItems);
    if (requiredItems.some((item) => !item.templateId)) {
        return { ok: false, error: "missing_required_item_definition" };
    }

    for (const cost of costs) {
        if (profileWrapper.getQuantity(cost.templateId) < cost.quantity) {
            return { ok: false, error: "insufficient_resources", resource: cost.templateId, required: cost.quantity };
        }
    }

    for (const item of requiredItems) {
        if (profileWrapper.getQuantity(item.templateId) < item.quantity) {
            return { ok: false, error: "missing_required_item", item: item.templateId, required: item.quantity };
        }
    }

    return { ok: true, row, costs, requiredItems };
}

function chargeBuildingUpgrade(profileWrapper, requirement, profileChanges) {
    for (const cost of requirement.costs) {
        profileWrapper.removeQuantity(cost.templateId, cost.quantity, profileChanges);
    }

    for (const item of requirement.requiredItems) {
        profileWrapper.removeQuantity(item.templateId, item.quantity, profileChanges);
    }
}

module.exports = {
    getMaxBuildingLevel,
    getUpgradeRow,
    checkBuildingUpgrade,
    chargeBuildingUpgrade,
};

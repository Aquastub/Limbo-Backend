const { getItem, getTable, getAllItems } = require("./gameData");

const RESOURCE_FIELDS = {
    CostPower: ["power"],
    CostManufacturingParts: ["manufacturingparts", "manufacturing_parts"],
    CostSupplies: ["supplies"],
    CostFood: ["food"],
};

function normalize(value) {
    return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function getUpgradeRow(templateId, level) {
    const definition = getItem(templateId);
    const table = getTable("MyFortBuildingUpgrades");
    if (!definition || !table || !table.Rows) return null;

    return Object.values(table.Rows).find((row) =>
        row.BuildingName === definition.Name && Number(row.BuildingLevel) === Number(level)
    ) || null;
}

function findResource(templateCandidates) {
    const resources = getAllItems("AccountResource");
    for (const candidate of templateCandidates) {
        const wanted = normalize(candidate);
        const found = resources.find((item) =>
            normalize(item.Name) === wanted ||
            normalize(item.templateId.split(".").pop()) === wanted
        );
        if (found) return found.templateId;
    }
    return null;
}

function getPrerequisites(row, profile) {
    const requirements = String(row.RequiredTownGPAttributes || "")
        .split(";").map((part) => part.trim()).filter(Boolean);

    for (const requirement of requirements) {
        const match = requirement.match(/^(.+)_Level=(\d+)$/i);
        if (!match) continue;

        const buildingName = match[1];
        const requiredLevel = Number(match[2]);
        const target = "MyFortBuilding.Building_" + buildingName;
        const building = Object.values(profile.items).find((item) =>
            item.templateId === target
        );
        if (!building || Number(building.attributes.level || 0) < requiredLevel) {
            return { ok: false, error: "building_prerequisite_not_met" };
        }
    }
    return { ok: true };
}

function getCosts(row) {
    const costs = [];
    for (const [field, amountValue] of Object.entries(row)) {
        if (!Object.prototype.hasOwnProperty.call(RESOURCE_FIELDS, field)) continue;
        const amount = Number(amountValue || 0);
        if (amount <= 0) continue;
        const templateId = findResource(RESOURCE_FIELDS[field]);
        if (!templateId) return { error: "building_resource_definition_missing" };
        costs.push({ templateId, amount });
    }

    const requiredItems = String(row.RequiredItems || "").split(";").filter(Boolean);
    for (const requirement of requiredItems) {
        const match = requirement.match(/([^/=]+)=([0-9]+)$/);
        if (!match) continue;
        const itemName = match[1].split(/[./]/).filter(Boolean).pop();
        const item = getItem(itemName);
        if (!item) return { error: "building_required_item_definition_missing" };
        costs.push({ templateId: item.templateId, amount: Number(match[2]) });
    }
    return { costs };
}

function validateAndPay(profile, wrapper, row, changes) {
    const prerequisites = getPrerequisites(row, profile);
    if (!prerequisites.ok) return prerequisites;

    const result = getCosts(row);
    if (result.error) return { ok: false, error: result.error };

    for (const cost of result.costs) {
        if (wrapper.getQuantity(cost.templateId) < cost.amount) {
            return { ok: false, error: "insufficient_building_resources" };
        }
    }

    for (const cost of result.costs) {
        wrapper.removeQuantity(cost.templateId, cost.amount, changes);
    }
    return { ok: true };
}

module.exports = { getUpgradeRow, validateAndPay };

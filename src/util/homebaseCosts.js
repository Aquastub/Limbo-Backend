const { getTable, getItem } = require("./gameData");
const { charge } = require("./buildCosts");

// Prices come from the OT6.5 MyFortBuildingUpgrades data table. Do not invent a price when a row is missing
// or contains a cost type this backend cannot represent yet.
function price(templateId, level) {
    const name = String(templateId || "").split(".")[1];
    const table = getTable("MyFortBuildingUpgrades");
    if (!name || !table?.Rows) return null;
    const row = Object.values(table.Rows).find((entry) =>
        entry.BuildingName === name && Number(entry.BuildingLevel) === Number(level)
    );
    if (!row) return null;

    const debits = [];
    for (const [field, templateId] of [
        ["CostPower", "AccountResource.poweritemdata"],
        ["CostManufacturingParts", "AccountResource.manufacturingpartsitemdata"],
    ]) {
        const quantity = Number(row[field] || 0);
        if (!Number.isSafeInteger(quantity) || quantity < 0) return null;
        if (quantity > 0) debits.push({ templateId, quantity });
    }

    for (const required of String(row.RequiredItems || "").split(";").filter(Boolean)) {
        const separator = required.lastIndexOf("=");
        if (separator <= 0) return null;
        const asset = required.slice(0, separator);
        const quantity = Number(required.slice(separator + 1));
        const item = getItem(asset);
        if (!item || !Number.isSafeInteger(quantity) || quantity <= 0) return null;
        debits.push({ templateId: item.templateId, quantity });
    }

    // Supplies and food are not mapped to profile resources in this OT6.5 backend yet.
    if (Number(row.CostSupplies || 0) > 0 || Number(row.CostFood || 0) > 0) return null;
    return debits;
}

function pay(profile, templateId, level) {
    const debits = price(templateId, level);
    if (!debits) return { error: "no_material_price" };
    const changes = debits.length ? charge(profile, debits) : [];
    return changes === null ? { error: "insufficient_materials", needed: debits } : { changes };
}

module.exports = { price, pay };

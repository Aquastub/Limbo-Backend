const test = require("node:test");
const assert = require("node:assert/strict");
const {
    getMaxBuildingLevel,
    getUpgradeRow,
    checkBuildingUpgrade,
} = require("./homebase");

function mockProfileWrapper(balances = {}) {
    return {
        getQuantity(templateId) {
            return balances[templateId] || 0;
        },
    };
}

test("Homebase maximum levels come from OT6 building definitions", () => {
    assert.equal(getMaxBuildingLevel("MyFortBuilding.Building_CommandCenter"), 5);
    assert.equal(getMaxBuildingLevel("MyFortBuilding.Building_MilitaryHQ"), 5);
});

test("Homebase upgrade costs come from the original upgrade table", () => {
    const row = getUpgradeRow("MyFortBuilding.Building_CommandCenter", 2);
    assert.equal(row.CostPower, 4000);
    assert.equal(row.CostManufacturingParts, 4000);
    assert.match(row.RequiredItems, /ConstructionPlans_CommandCenter/);
});

test("building upgrades enforce other-building prerequisites", () => {
    const profile = {
        stats: { attributes: { level: 2 } },
        items: {
            warehouse: {
                templateId: "MyFortBuilding.Building_CommandCenter_Warehouse",
                attributes: { level: 1 },
            },
            manufacturing: {
                templateId: "MyFortBuilding.Building_CommandCenter_ManufacturingPlant",
                attributes: { level: 1 },
            },
        },
    };
    const wrapper = mockProfileWrapper({
        "AccountResource.poweritemdata": 1000,
        "AccountResource.manufacturingpartsitemdata": 1000,
    });

    const result = checkBuildingUpgrade(
        profile,
        "MyFortBuilding.Building_CommandCenter_ExpeditionTeam",
        1,
        wrapper
    );
    assert.equal(result.ok, true);
});

test("building upgrades reject missing prerequisites", () => {
    const profile = {
        stats: { attributes: { level: 2 } },
        items: {
            warehouse: {
                templateId: "MyFortBuilding.Building_CommandCenter_Warehouse",
                attributes: { level: 1 },
            },
        },
    };
    const wrapper = mockProfileWrapper({
        "AccountResource.poweritemdata": 1000,
        "AccountResource.manufacturingpartsitemdata": 1000,
    });

    const result = checkBuildingUpgrade(
        profile,
        "MyFortBuilding.Building_CommandCenter_ExpeditionTeam",
        1,
        wrapper
    );
    assert.equal(result.error, "building_prerequisite_not_met");
});

test("building upgrades reject insufficient resources", () => {
    const profile = { stats: { attributes: { level: 1 } }, items: {} };
    const result = checkBuildingUpgrade(
        profile,
        "MyFortBuilding.Building_CommandCenter",
        2,
        mockProfileWrapper()
    );
    assert.equal(result.error, "insufficient_resources");
});

const test = require("node:test");
const assert = require("node:assert/strict");
const { charge, parseCosts, total, syncZoneStock } = require("../src/util/buildCosts");
const { price } = require("../src/util/homebaseCosts");

function fakeProfile(items) {
    return { items, markModified() {} };
}

test("resource charging consumes multiple stacks and reports profile changes", () => {
    const profile = fakeProfile({
        first: { templateId: "Resource.WoodItemData", quantity: 4 },
        second: { templateId: "Resource.WoodItemData", quantity: 9 },
    });

    const changes = charge(profile, [{ templateId: "Resource.WoodItemData", quantity: 10 }]);
    assert.ok(Array.isArray(changes));
    assert.equal(profile.items.first, undefined);
    assert.equal(profile.items.second.quantity, 3);
    assert.equal(changes.length, 2);
});

test("an unaffordable multi-resource payment does not partially deduct inventory", () => {
    const profile = fakeProfile({
        wood: { templateId: "Resource.WoodItemData", quantity: 20 },
        power: { templateId: "AccountResource.poweritemdata", quantity: 0 },
    });

    const changes = charge(profile, [
        { templateId: "Resource.WoodItemData", quantity: 10 },
        { templateId: "AccountResource.poweritemdata", quantity: 5 },
    ]);
    assert.equal(changes, null);
    assert.equal(profile.items.wood.quantity, 20);
});

test("Command Center upgrade prices are read from the OT6.5 game data", () => {
    const debits = price("MyFortBuilding.Building_CommandCenter", 2);
    assert.ok(Array.isArray(debits));
    assert.ok(debits.some((entry) => entry.templateId === "AccountResource.poweritemdata" && entry.quantity === 4000));
    assert.ok(debits.some((entry) => entry.templateId === "AccountResource.manufacturingpartsitemdata" && entry.quantity === 4000));
    assert.ok(debits.some((entry) => entry.templateId === "AccountResource.constructionplans_commandcenter" && entry.quantity === 1));
});

test("mission building pieces charge ten units of their selected material", () => {
    const parsed = parseCosts([
        { name: "itemdata.wall_wood" },
        { name: "itemdata.floor_stone" },
        { name: "itemdata.stairs_metal" },
    ]);
    assert.deepEqual([...total(parsed.debits)], [
        ["Resource.WoodItemData", 10],
        ["Resource.StoneItemData", 10],
        ["Resource.MetalItemData", 10],
    ]);
    assert.deepEqual(parsed.unpriced, []);
});

test("explicit mission costs are combined by material", () => {
    const parsed = parseCosts([
        { name: "itemdata.wall_wood", cost: { wood: 10 } },
        { name: "itemdata.floor_wood", cost: { wood: 10 } },
    ]);
    assert.deepEqual([...total(parsed.debits)], [["Resource.WoodItemData", 20]]);
});

test("zone stock reconciliation writes the final count instead of charging twice", () => {
    const profile = fakeProfile({
        wood: { templateId: "Resource.WoodItemData", quantity: 80 },
        stone: { templateId: "Resource.StoneItemData", quantity: 40 },
    });
    syncZoneStock(profile, [
        { name: "WoodItemData", quantity: 65 },
        { name: "StoneItemData", quantity: 35 },
    ]);
    assert.equal(profile.items.wood.quantity, 65);
    assert.equal(profile.items.stone.quantity, 35);
});

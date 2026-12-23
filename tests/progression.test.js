const test = require("node:test");
const assert = require("node:assert/strict");
const { charge } = require("../src/util/buildCosts");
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

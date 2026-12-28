"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const tutorial = require("../src/util/tutorial");

test("skipping the tutorial recruits all four starter heroes at level one", () => {
    const profile = {
        items: {},
        stats: { attributes: {} },
        markModified() {},
    };

    tutorial.skip(profile, "Progression Test");

    const heroes = Object.values(profile.items).filter((item) =>
        String(item.templateId || "").startsWith("Hero.")
    );

    assert.equal(heroes.length, 4);
    for (const hero of heroes) {
        assert.equal(hero.attributes.level, 1, hero.templateId);
    }

    const commando = heroes.find((hero) => hero.templateId === "Hero.class_commando");
    assert.ok(commando);
    assert.ok(profile.stats.attributes.defaultHeroId);
    assert.equal(profile.items[profile.stats.attributes.defaultHeroId].templateId, commando.templateId);
});

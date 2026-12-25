const test = require("node:test");
const assert = require("node:assert/strict");
const quests = require("./quests");
const ProfileWrapper = require("./ProfileWrapper");

function makeProfile() {
    return {
        items: {},
        stats: { attributes: {} },
        markModified() {}
    };
}

test("TestQuest2 advances, completes, and grants its configured rewards exactly once", () => {
    const profile = makeProfile();
    const guid = quests.addQuest(profile, "Quest.testquest2");
    assert.ok(guid);
    assert.equal(profile.items[guid].attributes.quest_state, "Active");

    const wrapper = new ProfileWrapper(profile);
    assert.equal(wrapper.getQuantity("Currency.mtxgiveaway"), 0);

    assert.equal(quests.advanceObjectives(profile, [{ statName: "kill_husk", count: 1 }]), true);
    assert.equal(profile.items[guid].attributes.completion_kill_husk, 1);
    assert.equal(profile.items[guid].attributes.quest_state, "Active");

    assert.equal(quests.advanceObjectives(profile, [{ statName: "kill_husk", count: 99 }]), true);
    assert.equal(profile.items[guid].attributes.completion_kill_husk, 2);
    assert.equal(profile.items[guid].attributes.quest_state, "Completed");
    assert.equal(wrapper.getQuantity("Currency.mtxgiveaway"), 0);

    const claim = quests.claimQuestRewards(profile, guid);
    assert.equal(claim.ok, true);
    assert.equal(profile.items[guid].attributes.quest_state, "Claimed");
    assert.equal(wrapper.getQuantity("Currency.mtxgiveaway"), 100);
    assert.equal(wrapper.getQuantity("CardPack.cardpack_bronze"), 1);

    const secondClaim = quests.claimQuestRewards(profile, guid);
    assert.equal(secondClaim.ok, false);
    assert.equal(secondClaim.error, "quest_already_claimed");
    assert.equal(wrapper.getQuantity("Currency.mtxgiveaway"), 100);
});

test("TestQuest advances class, mission, and Stonewood objectives", () => {
    const profile = makeProfile();
    const guid = quests.addQuest(profile, "Quest.testquest");
    assert.ok(guid);

    const events = [
        { statName: "kill_husk", count: 5 },
        { statName: "kill_husk_constructor", count: 5 },
        { statName: "kill_husk_commando", count: 5 },
        { statName: "complete_gate", count: 1 },
        { statName: "complete_retrievedata", count: 1 },
        { statName: "complete_pve01", count: 1 }
    ];
    assert.equal(quests.advanceObjectives(profile, events), true);
    assert.equal(profile.items[guid].attributes.quest_state, "Completed");
    assert.equal(profile.items[guid].attributes.completion_complete_pve01, 1);

    const claim = quests.claimQuestRewards(profile, guid);
    assert.equal(claim.ok, true);
    const wrapper = new ProfileWrapper(profile);
    assert.equal(wrapper.getQuantity("Currency.mtxgiveaway"), 150);
    assert.equal(wrapper.getQuantity("CardPack.cardpack_bronze"), 1);
});

test("quest objective progress is bounded by the configured target", () => {
    const profile = makeProfile();
    const guid = quests.addQuest(profile, "Quest.testquest2");
    quests.advanceObjectives(profile, [{ statName: "kill_husk", count: 5000 }]);
    assert.equal(profile.items[guid].attributes.completion_kill_husk, 2);
    assert.equal(profile.items[guid].attributes.quest_state, "Completed");
});

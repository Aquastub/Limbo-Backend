const test = require("node:test");
const assert = require("node:assert/strict");

const worldInfo = require("../common/world_info.json");
const { getItem } = require("../src/util/gameData");
const {
    displayedRewards,
    missionRewardTier,
} = require("../src/util/dailyMissionRewards");
const { profileItemOf } = require("../src/routes/ot65");

test("mission reward tiers cover OT6.5 world-info difficulty row names", () => {
    const cases = [
        ["TheaterStartZone1", "t01"],
        ["TheaterNormalZone1", "t06"],
        ["Theater_Hard_Zone2", "t12"],
        ["Theater_Nightmare_Zone3", "t18"],
        ["TheaterExpertZone5", "t20"],
        ["Theater_Tutorial_Zone1", "t01"],
        ["OutpostNormalZone1", null],
    ];

    for (const [rowName, expected] of cases) {
        assert.equal(
            missionRewardTier({ missionDifficultyInfo: { rowName } }),
            expected,
            rowName
        );
    }
});

test("Stonewood Deliver the Goods previews resolve to OT6.5 card-pack definitions", () => {
    const theater = worldInfo.missions.find((entry) =>
        entry.availableMissions.some((mission) =>
            /MissionGen_DeliverTheGoods/.test(mission.missionGenerator || "") &&
            mission.missionDifficultyInfo?.rowName === "TheaterStartZone1" &&
            (mission.missionRewards?.items || []).length > 0
        )
    );

    assert.ok(theater, "expected a Stonewood Deliver the Goods mission");

    const mission = theater.availableMissions.find((entry) =>
        /MissionGen_DeliverTheGoods/.test(entry.missionGenerator || "") &&
        entry.missionDifficultyInfo?.rowName === "TheaterStartZone1" &&
        (entry.missionRewards?.items || []).length > 0
    );

    const rewards = displayedRewards(mission, theater.theaterId, new Date("2026-12-28T12:00:00.000Z"));

    assert.equal(rewards.tierGroupName, "Mission_Select_T01");
    assert.ok(rewards.items.length >= 2);

    for (const reward of rewards.items) {
        const templateId = String(reward.itemType || "").replace(":", ".");
        assert.ok(
            getItem(templateId),
            `reward does not resolve to game data: ${reward.itemType}`
        );
    }
});

test("Outpost previews do not receive the daily mission bonus", () => {
    const theater = worldInfo.missions.find((entry) =>
        entry.availableMissions.some((mission) =>
            /MissionGen_TheOutpost_/.test(mission.missionGenerator || "")
        )
    );

    assert.ok(theater, "expected an Outpost mission");
    const mission = theater.availableMissions.find((entry) =>
        /MissionGen_TheOutpost_/.test(entry.missionGenerator || "")
    );
    const baseCount = mission.missionRewards?.items?.length || 0;
    const rewards = displayedRewards(mission, theater.theaterId, new Date("2026-12-28T12:00:00.000Z"));

    assert.equal(rewards.items.length, baseCount);
});

test("mission completion grants the same normalized tier shown in the preview", () => {
    const theater = worldInfo.missions.find((entry) =>
        entry.availableMissions.some((mission) =>
            /MissionGen_DeliverTheGoods/.test(mission.missionGenerator || "") &&
            mission.missionDifficultyInfo?.rowName === "TheaterStartZone1" &&
            (mission.missionRewards?.items || []).length > 0
        )
    );
    const mission = theater.availableMissions.find((entry) =>
        /MissionGen_DeliverTheGoods/.test(entry.missionGenerator || "") &&
        entry.missionDifficultyInfo?.rowName === "TheaterStartZone1" &&
        (entry.missionRewards?.items || []).length > 0
    );
    const rewards = displayedRewards(mission, theater.theaterId, new Date("2026-12-28T12:00:00.000Z"));
    const first = rewards.items[0];
    const templateId = profileItemOf(first.itemType);

    assert.equal(templateId, "CardPack.zonecardpack_resources_personnelxp_t01");
});

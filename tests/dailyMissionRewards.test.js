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


const {
    dailyMapStyleForMission,
    rotateDailyMapStyles,
} = require("../src/util/dailyMapRotation");

test("standard mission map styles rotate once per UTC day without changing mission data", () => {
    const missionTheater = worldInfo.missions.find((entry) =>
        entry.availableMissions.some((mission) => {
            const theater = worldInfo.theaters.find((item) => item.uniqueId === entry.theaterId);
            return theater?.tiles?.[mission.tileIndex]?.tileType === "Normal";
        })
    );
    assert.ok(missionTheater, "expected a standard mission theater");

    const theater = worldInfo.theaters.find((entry) => entry.uniqueId === missionTheater.theaterId);
    const mission = missionTheater.availableMissions.find((entry) =>
        theater.tiles?.[entry.tileIndex]?.tileType === "Normal"
    );
    const originalMission = JSON.stringify(mission);
    const originalZoneTheme = theater.tiles[mission.tileIndex].zoneTheme;
    const firstDay = new Date("2026-12-29T00:00:00.000Z");
    const secondDay = new Date("2026-12-30T00:00:00.000Z");

    const firstStyle = dailyMapStyleForMission(theater, mission, firstDay);
    const secondStyle = dailyMapStyleForMission(theater, mission, secondDay);

    assert.ok(firstStyle, "expected a daily style for a standard mission tile");
    assert.notEqual(secondStyle, firstStyle, "the style must advance on the next UTC day");

    const rotated = rotateDailyMapStyles(worldInfo, firstDay);
    const rotatedTheater = rotated.theaters.find((entry) => entry.uniqueId === theater.uniqueId);

    assert.equal(rotatedTheater.tiles[mission.tileIndex].zoneTheme, firstStyle);
    assert.equal(theater.tiles[mission.tileIndex].zoneTheme, originalZoneTheme, "source map data must not be mutated");
    assert.equal(JSON.stringify(mission), originalMission, "source mission data must not be mutated");
    const rotatedMission = rotated.missions.find((entry) =>
        entry.theaterId === missionTheater.theaterId
    ).availableMissions.find((entry) => entry.missionGuid === mission.missionGuid);
    assert.deepEqual(rotatedMission, mission, "mission identity, objective, difficulty, and rewards must stay unchanged");
});

test("daily mission map rotation cycles through only authored standard themes", () => {
    const missionTheater = worldInfo.missions.find((entry) =>
        entry.availableMissions.some((mission) => {
            const theater = worldInfo.theaters.find((item) => item.uniqueId === entry.theaterId);
            return theater?.tiles?.[mission.tileIndex]?.tileType === "Normal";
        })
    );
    const theater = worldInfo.theaters.find((entry) => entry.uniqueId === missionTheater.theaterId);
    const mission = missionTheater.availableMissions.find((entry) =>
        theater.tiles?.[entry.tileIndex]?.tileType === "Normal"
    );
    const styles = Array.from({ length: 5 }, (_, day) =>
        dailyMapStyleForMission(
            theater,
            mission,
            new Date(Date.UTC(2026, 11, 29 + day))
        )
    );

    assert.equal(new Set(styles).size, 5);
    for (const style of styles) {
        assert.ok(
            theater.tiles.some((tile) => tile.tileType === "Normal" && tile.zoneTheme === style),
            `rotation selected a theme not authored for this theater: ${style}`
        );
    }
});

test("special mission tiles keep their authored map style", () => {
    const missionTheater = worldInfo.missions.find((entry) =>
        entry.availableMissions.some((mission) =>
            /MissionGen_TheOutpost_/.test(mission.missionGenerator || "")
        )
    );
    assert.ok(missionTheater, "expected an Outpost mission");

    const theater = worldInfo.theaters.find((entry) => entry.uniqueId === missionTheater.theaterId);
    const mission = missionTheater.availableMissions.find((entry) =>
        /MissionGen_TheOutpost_/.test(entry.missionGenerator || "")
    );
    const originalStyle = theater.tiles[mission.tileIndex].zoneTheme;

    assert.equal(dailyMapStyleForMission(theater, mission, new Date("2026-12-29T12:00:00.000Z")), null);

    const rotated = rotateDailyMapStyles(worldInfo, new Date("2026-12-29T12:00:00.000Z"));
    const rotatedTheater = rotated.theaters.find((entry) => entry.uniqueId === theater.uniqueId);
    assert.equal(rotatedTheater.tiles[mission.tileIndex].zoneTheme, originalStyle);
});

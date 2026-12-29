const crypto = require("crypto");

// These five zone themes are already present in the shipped world-info data
// for Stonewood, Plankerton, Canny Valley, and Twine Peaks.
const kRotatingZoneThemes = [
    "/Game/World/ZoneThemes/ZT_TheCity/BP_ZT_TheCity.BP_ZT_TheCity_C",
    "/Game/World/ZoneThemes/ZT_TheForest/BP_ZT_TheForest.BP_ZT_TheForest_C",
    "/Game/World/ZoneThemes/ZT_TheGrasslands/BP_ZT_TheGrasslands.BP_ZT_TheGrasslands_C",
    "/Game/World/ZoneThemes/ZT_TheIndustrialPark/BP_ZT_TheIndustrialPark.BP_ZT_TheIndustrialPark_C",
    "/Game/World/ZoneThemes/ZT_TheSuburbs/BP_ZT_TheSuburbs.BP_ZT_TheSuburbs_C",
];

function utcDayNumber(date = new Date()) {
    const value = date instanceof Date ? date : new Date(date);

    if (Number.isNaN(value.getTime())) {
        throw new TypeError("Invalid date supplied to daily map rotation");
    }

    return Math.floor(Date.UTC(
        value.getUTCFullYear(),
        value.getUTCMonth(),
        value.getUTCDate()
    ) / 86400000);
}

function dailyMapStyleForMission(theater, mission, date = new Date()) {
    if (!theater || !mission || !Number.isInteger(mission.tileIndex)) {
        return null;
    }

    const tile = theater.tiles?.[mission.tileIndex];

    // Special mission tiles (Outposts, Critical Missions, onboarding, etc.)
    // keep their authored theme. Only standard Normal mission tiles rotate.
    if (!tile || tile.tileType !== "Normal" || !kRotatingZoneThemes.includes(tile.zoneTheme)) {
        return null;
    }

    const availableThemes = new Set(
        (theater.tiles || [])
            .filter((entry) => entry.tileType === "Normal")
            .map((entry) => entry.zoneTheme)
    );
    const styles = kRotatingZoneThemes.filter((style) => availableThemes.has(style));

    if (styles.length < 2) {
        return null;
    }

    // Each mission has a stable offset, then advances one style per UTC day.
    // This keeps all players in sync while avoiding one identical style for
    // every mission in a theater.
    const identity = `${theater.uniqueId || ""}:${mission.missionGuid || mission.tileIndex}`;
    const offset = crypto.createHash("sha256")
        .update(identity)
        .digest()
        .readUInt32BE(0) % styles.length;
    const index = ((utcDayNumber(date) + offset) % styles.length + styles.length) % styles.length;

    return styles[index];
}

function rotateDailyMapStyles(worldInfo, date = new Date()) {
    const missionTheaters = new Map(
        (worldInfo.missions || []).map((entry) => [entry.theaterId, entry])
    );

    return {
        ...worldInfo,
        theaters: (worldInfo.theaters || []).map((theater) => {
            const missionTheater = missionTheaters.get(theater.uniqueId);
            if (!missionTheater) return theater;

            const stylesByTile = new Map();

            for (const mission of missionTheater.availableMissions || []) {
                const style = dailyMapStyleForMission(theater, mission, date);
                if (style) stylesByTile.set(mission.tileIndex, style);
            }

            if (!stylesByTile.size) return theater;

            return {
                ...theater,
                tiles: (theater.tiles || []).map((tile, index) => {
                    const style = stylesByTile.get(index);
                    return style ? { ...tile, zoneTheme: style } : tile;
                }),
            };
        }),
    };
}

module.exports = {
    dailyMapStyleForMission,
    rotateDailyMapStyles,
    utcDayNumber,
};

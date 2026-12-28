// Daily mission tile rewards. A tile's choice is deterministic for the UTC day, so it stays
// consistent across requests and backend restarts, then changes at the next UTC midnight.
const crypto = require("crypto");

function dailyMissionReward(mission, theaterId) {
    const day = new Date().toISOString().slice(0, 10);
    const tile = Number.isInteger(mission.tileIndex) ? mission.tileIndex : mission.missionGuid;
    const seed = crypto.createHash("sha256").update(`${day}:${theaterId}:${tile}`).digest();
    const tierMatch = String(mission.missionRewards?.tierGroupName || "").match(/T(\\d{2})$/i);
    const tier = tierMatch ? tierMatch[1] : "01";

    if (seed.readUInt32BE(0) % 2 === 0) {
        return { itemType: "AccountResource:currency_mtxgive", quantity: 50 };
    }
    return { itemType: `CardPack:zcp_personnel_t${tier}`, quantity: 1 };
}

module.exports = { dailyMissionReward };
